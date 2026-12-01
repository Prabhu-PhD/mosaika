import { buildChoreographyBeats, evaluateMorphFrame, type MorphBeat } from './bentoMorph.js';
import { exportToSvg } from './exporters.js';
import type { StudioSnapshot } from './studioHost.js';

export interface CardMotionFrame {
  opacity: number;
  offsetY: number;
  scale: number;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Pure deterministic motion curve for each card in the 60fps looping animation export.
 * Cards stagger in smoothly, hold crisp, and gently ease out at the tail of each slide segment.
 */
export function computeCardMotionState(
  cardIndex: number,
  elapsedInSlideSec: number,
  slideDurationSec = 3.2,
  staggerSec = 0.085,
  enterDurationSec = 0.52
): CardMotionFrame {
  const enterStart = cardIndex * staggerSec;
  const enterProgress = easeOutCubic((elapsedInSlideSec - enterStart) / enterDurationSec);

  const exitStart = Math.max(enterStart + enterDurationSec + 0.8, slideDurationSec - 0.35);
  const exitProgress =
    elapsedInSlideSec > exitStart
      ? Math.max(0, Math.min(1, (elapsedInSlideSec - exitStart) / 0.35))
      : 0;

  const opacity = Math.max(0, Math.min(1, enterProgress * (1 - exitProgress * 0.85)));
  const offsetY = (1 - enterProgress) * 28 - exitProgress * 8;
  const scale = 0.94 + enterProgress * 0.06 - exitProgress * 0.015;

  return { opacity, offsetY, scale };
}

async function loadImageUrl(url: string): Promise<HTMLImageElement | null> {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function svgStringToImage(svgString: string): Promise<HTMLImageElement> {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to rasterize SVG frame for video export.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface VideoExportOptions {
  fps?: number;
  slideDurationSec?: number;
  onProgress?: (ratio: number) => void;
}

/**
 * Wave 4 (#10): Renders a crisp 60fps looping `.webm` motion video directly in the browser
 * using Canvas 2D compositing + MediaRecorder (supports both single Bento grids & multi-slide decks).
 */
export async function exportDeckToWebmBlob(
  snapshots: readonly StudioSnapshot[],
  options?: VideoExportOptions
): Promise<Blob> {
  if (snapshots.length === 0) {
    throw new Error('No slides available to record.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  const fps = options?.fps ?? 60;
  const fallbackSlideSec = options?.slideDurationSec ?? 3.2;
  const first = snapshots[0]!;
  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(first.canvasWidth, first.canvasHeight));
  const outW = Math.max(320, Math.round((first.canvasWidth * scale) / 2) * 2);
  const outH = Math.max(240, Math.round((first.canvasHeight * scale) / 2) * 2);

  // Pre-rasterize background + per-Beat card layers for true 60fps Bento Morph video!
  const preparedSlides = await Promise.all(
    snapshots.map(async (snap) => {
      const bgSvg = exportToSvg({ ...snap, cards: [] });
      const beats: MorphBeat[] = buildChoreographyBeats(
        snap.activeDoc,
        snap.motionSettings?.choreography ?? 'off',
        snap.customBeats ?? []
      );
      const isMorphSlide = beats.length >= 2;
      const durationSec = isMorphSlide
        ? Math.max(4, snap.motionSettings?.loopDurationSec ?? 6)
        : fallbackSlideSec;

      const [bgImg, beatImages] = await Promise.all([
        svgStringToImage(bgSvg),
        isMorphSlide
          ? Promise.all(
              beats.map((beat) => {
                const beatSnap: StudioSnapshot = {
                  ...snap,
                  cards: snap.cards.map((c) => {
                    const r = beat.rectsBySlot[c.slotId];
                    return r ? { ...c, rect: r, svgPath: undefined } : c;
                  }),
                };
                return svgStringToImage(exportToSvg(beatSnap));
              })
            )
          : Promise.all([svgStringToImage(exportToSvg(snap))]),
      ]);

      const orderedCards = [...snap.cards].sort((a, b) => a.zOrderIndex - b.zOrderIndex);
      const slideshowImages = new Map<string, HTMLImageElement[]>();
      for (const card of orderedCards) {
        if (card.images && card.images.length >= 2 && card.blockType !== 'mockup') {
          const decoded = (await Promise.all(card.images.map(loadImageUrl))).filter(
            (im): im is HTMLImageElement => Boolean(im)
          );
          if (decoded.length >= 2) {
            slideshowImages.set(card.id, decoded);
          }
        }
      }
      return {
        snap,
        bgImg,
        beatImages,
        beats,
        isMorphSlide,
        durationSec,
        orderedCards,
        slideshowImages,
      };
    })
  );

  // Compute cumulative timeline offsets per slide
  let cursorSec = 0;
  const slideTimeline = preparedSlides.map((s) => {
    const startSec = cursorSec;
    cursorSec += s.durationSec;
    return { ...s, startSec, endSec: cursorSec };
  });
  const totalDurationSec = Math.max(0.5, cursorSec);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for video export.');
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('Motion video encoding failed.'));
  });

  recorder.start(100);

  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    const drawFrame = () => {
      const elapsedSec = (performance.now() - startMs) / 1000;
      const ratio = Math.min(1, elapsedSec / totalDurationSec);
      options?.onProgress?.(ratio);

      const current =
        slideTimeline.find((s) => elapsedSec < s.endSec) ??
        slideTimeline[slideTimeline.length - 1]!;
      const slideElapsed = Math.max(0, elapsedSec - current.startSec);
      const { snap, bgImg, beatImages, beats, isMorphSlide, durationSec, orderedCards, slideshowImages } =
        current;
      const sx = outW / snap.canvasWidth;
      const sy = outH / snap.canvasHeight;

      ctx.clearRect(0, 0, outW, outH);
      ctx.drawImage(bgImg, 0, 0, outW, outH);

      if (isMorphSlide) {
        const mf = evaluateMorphFrame(
          beats,
          slideElapsed,
          durationSec,
          snap.activeDoc,
          snap.motionSettings?.easing ?? 'expo',
          snap.motionSettings?.cameraMotion ?? 'none'
        );
        const fromBeat = beats[mf.beatIndex]!;
        const toBeat = beats[mf.nextBeatIndex]!;
        const fromImg = beatImages[mf.beatIndex]!;
        const toImg = beatImages[mf.nextBeatIndex]!;

        // Apply whole-canvas Camera Motion (Zoom In / Zoom Out / Drift) for Shotreel / Brand Identity feel
        ctx.save();
        if (mf.camera.scale !== 1 || mf.camera.tx !== 0 || mf.camera.ty !== 0) {
          ctx.translate(outW / 2 + mf.camera.tx * sx, outH / 2 + mf.camera.ty * sy);
          ctx.scale(mf.camera.scale, mf.camera.scale);
          ctx.translate(-outW / 2, -outH / 2);
          ctx.drawImage(bgImg, 0, 0, outW, outH);
        }

        orderedCards.forEach((card) => {
          const liveRect = mf.rectsBySlot[card.slotId] ?? card.rect;
          const rFrom = fromBeat.rectsBySlot[card.slotId] ?? liveRect;
          const rTo = toBeat.rectsBySlot[card.slotId] ?? liveRect;

          const dstX = liveRect.left * sx;
          const dstY = liveRect.top * sy;
          const dstW = Math.max(4, liveRect.width * sx);
          const dstH = Math.max(4, liveRect.height * sy);
          const radius = card.cornerAdjustment * Math.min(dstW, dstH);

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(dstX, dstY, dstW, dstH, radius);
          ctx.clip();

          // Smoothly crossfade Beat A & Beat B card interiors into the live morphing frame
          if (mf.morphFactor < 0.99) {
            ctx.globalAlpha = 1 - mf.morphFactor;
            ctx.drawImage(
              fromImg,
              rFrom.left,
              rFrom.top,
              rFrom.width,
              rFrom.height,
              dstX,
              dstY,
              dstW,
              dstH
            );
          }
          if (mf.morphFactor > 0.01) {
            ctx.globalAlpha = mf.morphFactor;
            ctx.drawImage(
              toImg,
              rTo.left,
              rTo.top,
              rTo.width,
              rTo.height,
              dstX,
              dstY,
              dstW,
              dstH
            );
          }

          // Adaptive multi-image slideshow with subtle Ken Burns reframing inside morphing tile
          const slides = slideshowImages.get(card.id);
          if (slides && slides.length >= 2) {
            const imgIdx = (snap.motionSettings?.syncSlideshows ? mf.beatIndex : Math.floor(slideElapsed / 2)) % slides.length;
            const nextIdx = (imgIdx + 1) % slides.length;
            const imA = slides[imgIdx]!;
            const imB = slides[nextIdx]!;
            const drawCoverKenBurns = (im: HTMLImageElement, alpha: number, kbZoom: number) => {
              if (alpha <= 0.01) return;
              ctx.save();
              ctx.globalAlpha = alpha;
              const cover = Math.max(dstW / im.width, dstH / im.height) * kbZoom;
              const dw = im.width * cover;
              const dh = im.height * cover;
              ctx.drawImage(im, dstX + (dstW - dw) / 2, dstY + (dstH - dh) / 2, dw, dh);
              ctx.restore();
            };
            const kb = 1 + mf.beatProgress * 0.08;
            drawCoverKenBurns(imA, 1 - mf.morphFactor, kb);
            if (mf.morphFactor > 0.01) {
              drawCoverKenBurns(imB, mf.morphFactor, 1.0);
            }
          }

          ctx.restore();
        });

        // Living Canvas diagonal Light Sweep sheen
        if (snap.motionSettings?.lightSweep) {
          ctx.save();
          const sweepX = -outW * 0.4 + mf.sweepPhase * outW * 1.8;
          const sweepW = outW * 0.34;
          const grad = ctx.createLinearGradient(sweepX, 0, sweepX + sweepW, outH * 0.35);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(0.5, 'rgba(255,255,255,0.20)');
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, outW, outH);
          ctx.restore();
        }
        ctx.restore();
      } else {
        const fullImg = beatImages[0]!;
        orderedCards.forEach((card, idx) => {
          const frame = computeCardMotionState(idx, slideElapsed, durationSec);
          if (frame.opacity <= 0.01) return;

          const padBleed = 6;
          const srcX = Math.max(0, card.rect.left - padBleed);
          const srcY = Math.max(0, card.rect.top - padBleed);
          const srcW = Math.min(snap.canvasWidth - srcX, card.rect.width + padBleed * 2);
          const srcH = Math.min(snap.canvasHeight - srcY, card.rect.height + padBleed * 2);

          const dstX = srcX * sx;
          const dstY = srcY * sy;
          const dstW = srcW * sx;
          const dstH = srcH * sy;
          const cx = dstX + dstW / 2;
          const cy = dstY + dstH / 2;

          ctx.save();
          ctx.globalAlpha = frame.opacity;
          ctx.translate(cx, cy + frame.offsetY * sy);
          ctx.scale(frame.scale, frame.scale);
          ctx.drawImage(fullImg, srcX, srcY, srcW, srcH, -dstW / 2, -dstH / 2, dstW, dstH);

          // Smooth multi-image slideshow crossfade overlay during video export
          const slides = slideshowImages.get(card.id);
          if (slides && slides.length >= 2) {
            const interval = Math.max(1.2, Math.min(durationSec / 1.5, card.slideshowIntervalSec ?? 1.6));
            const phase = (slideElapsed / interval) % slides.length;
            const imgIdx = Math.floor(phase) % slides.length;
            const nextIdx = (imgIdx + 1) % slides.length;
            const frac = phase - Math.floor(phase);
            const blend = frac > 0.72 ? (frac - 0.72) / 0.28 : 0;
            const cw = card.rect.width * sx;
            const ch = card.rect.height * sy;
            const r = card.cornerAdjustment * Math.min(cw, ch);
            ctx.beginPath();
            ctx.roundRect(-cw / 2, -ch / 2, cw, ch, r);
            ctx.clip();
            const drawCover = (im: HTMLImageElement, alpha: number) => {
              if (alpha <= 0.01) return;
              ctx.save();
              ctx.globalAlpha = frame.opacity * alpha;
              const scaleCover = Math.max(cw / im.width, ch / im.height);
              const dw = im.width * scaleCover;
              const dh = im.height * scaleCover;
              ctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
              ctx.restore();
            };
            drawCover(slides[imgIdx]!, 1);
            if (blend > 0) drawCover(slides[nextIdx]!, blend);
          }

          ctx.restore();
        });
      }

      if (elapsedSec < totalDurationSec) {
        requestAnimationFrame(drawFrame);
      } else {
        options?.onProgress?.(1);
        resolve();
      }
    };

    requestAnimationFrame(drawFrame);
  });

  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  return recordingDone;
}

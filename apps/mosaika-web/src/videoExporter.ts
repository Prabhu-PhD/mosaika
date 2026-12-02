import { buildChoreographyBeats, evaluateMorphFrame, type MorphBeat } from './bentoMorph.js';
import { exportToSvg } from './exporters.js';
import { evaluateCardAtTime } from './stageTimeline.js';
import type { StudioCard, StudioSnapshot } from './studioHost.js';

export type VideoExportResolution = '720p' | '1080p' | '4k';
export type VideoExportFormat = 'mp4' | 'webm';

export interface CardMotionFrame {
  opacity: number;
  offsetY: number;
  scale: number;
}

export interface VideoExportOptions {
  fps?: number;
  resolution?: VideoExportResolution;
  format?: VideoExportFormat;
  loops?: 1 | 2;
  slideDurationSec?: number;
  onProgress?: (ratio: number) => void;
}

export interface ReelExportResult {
  blob: Blob;
  extension: 'mp4' | 'webm';
  mimeType: string;
  width: number;
  height: number;
  fellBackToWebm: boolean;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Resolves even-pixel output dimensions and target encoding bitrate for 720p / 1080p / 4K reels,
 * preserving the exact artboard aspect ratio.
 */
export function resolveVideoResolution(
  canvasWidth: number,
  canvasHeight: number,
  resolution: VideoExportResolution = '1080p'
): { width: number; height: number; videoBitsPerSecond: number } {
  const safeW = Math.max(160, canvasWidth || 1440);
  const safeH = Math.max(120, canvasHeight || 900);
  const maxDim = resolution === '4k' ? 3840 : resolution === '720p' ? 1280 : 1920;
  const videoBitsPerSecond =
    resolution === '4k' ? 24_000_000 : resolution === '720p' ? 6_000_000 : 12_000_000;

  const scale = maxDim / Math.max(safeW, safeH);
  const width = Math.max(320, Math.round((safeW * scale) / 2) * 2);
  const height = Math.max(240, Math.round((safeH * scale) / 2) * 2);
  return { width, height, videoBitsPerSecond };
}

/**
 * Selects the best browser-supported MediaRecorder MIME type & container extension.
 * Prefers native H.264 MP4 when requested and supported (Chrome/Edge 126+, Safari),
 * gracefully falling back to VP9/VP8 WebM with an accurate `fellBackToWebm` flag.
 */
export function resolveVideoMimeAndExt(
  preferred: VideoExportFormat = 'mp4',
  isSupported?: (mime: string) => boolean
): { mimeType: string; extension: 'mp4' | 'webm'; fellBackToWebm: boolean } {
  const check =
    isSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime));

  if (preferred === 'mp4') {
    const mp4Candidates = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4;codecs=h264',
      'video/mp4',
    ];
    for (const candidate of mp4Candidates) {
      if (check(candidate)) {
        return { mimeType: candidate, extension: 'mp4', fellBackToWebm: false };
      }
    }
  }

  const webmCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const candidate of webmCandidates) {
    if (check(candidate)) {
      return { mimeType: candidate, extension: 'webm', fellBackToWebm: preferred === 'mp4' };
    }
  }

  return {
    mimeType: 'video/webm',
    extension: 'webm',
    fellBackToWebm: preferred === 'mp4',
  };
}

/**
 * Computes destination draw rect for `cover` or `contain` media framing with a 0..100 focal point anchor.
 */
export function computeMediaFrameRect(
  mediaW: number,
  mediaH: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  fit: 'cover' | 'contain' = 'cover',
  focalX = 50,
  focalY = 50,
  zoom = 1
): { dx: number; dy: number; dw: number; dh: number } {
  const safeMediaW = Math.max(1, mediaW);
  const safeMediaH = Math.max(1, mediaH);
  const scale =
    (fit === 'contain'
      ? Math.min(dstW / safeMediaW, dstH / safeMediaH)
      : Math.max(dstW / safeMediaW, dstH / safeMediaH)) * Math.max(0.1, zoom);
  const dw = safeMediaW * scale;
  const dh = safeMediaH * scale;
  const fx = Math.max(0, Math.min(100, focalX)) / 100;
  const fy = Math.max(0, Math.min(100, focalY)) / 100;
  return {
    dx: dstX + (dstW - dw) * fx,
    dy: dstY + (dstH - dh) * fy,
    dw,
    dh,
  };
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
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function loadVideoUrl(url: string): Promise<HTMLVideoElement | null> {
  return new Promise<HTMLVideoElement | null>((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';

    let settled = false;
    const finish = (val: HTMLVideoElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };

    const timer = window.setTimeout(() => {
      finish(video.readyState >= 2 ? video : null);
    }, 2500);

    video.onloadeddata = () => finish(video);
    video.onerror = () => finish(null);
    video.src = url;
    video.load();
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

interface PreparedSlide {
  snap: StudioSnapshot;
  bgImg: HTMLImageElement;
  beatImages: HTMLImageElement[];
  beats: MorphBeat[];
  isStageKeyframeSlide: boolean;
  isMorphSlide: boolean;
  durationSec: number;
  orderedCards: StudioCard[];
  stageCardImages: Map<string, HTMLImageElement>;
  slideshowImages: Map<string, HTMLImageElement[]>;
  framedSingleImages: Map<string, HTMLImageElement>;
  videoClips: Map<string, HTMLVideoElement>;
  startSec: number;
  endSec: number;
}

function drawScrimOverlay(
  ctx: CanvasRenderingContext2D,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number
): void {
  const grad = ctx.createLinearGradient(dstX, dstY, dstX, dstY + dstH);
  grad.addColorStop(0, 'rgba(0,0,0,0.06)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0.70)');
  ctx.fillStyle = grad;
  ctx.fillRect(dstX, dstY, dstW, dstH);
}

function drawCardMediaOverlayText(
  ctx: CanvasRenderingContext2D,
  card: StudioCard,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  alpha: number
): void {
  const raw = (card.text || '').trim();
  const kicker = (card.kicker || '').trim();
  if (!raw && !kicker) return;

  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  const title = lines[0] ?? '';
  const body = lines.slice(1).join(' ');
  const padX = Math.max(14, dstW * 0.06);
  const padY = Math.max(14, dstH * 0.075);
  const scaleMult = card.textScale === 'sm' ? 0.84 : card.textScale === 'lg' ? 1.18 : 1;
  const titlePx = Math.round(
    (card.role === 'hero'
      ? Math.max(18, Math.min(44, dstW * 0.052))
      : Math.max(14, Math.min(26, dstW * 0.048))) * scaleMult
  );
  const bodyPx = Math.max(11, Math.round(titlePx * 0.56));
  const kickerPx = Math.max(9, Math.round(titlePx * 0.36));

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = '#FFFFFF';
  const align = card.textAlign ?? 'tl';
  ctx.textAlign = align === 'center' ? 'center' : 'left';
  const anchorX = align === 'center' ? dstX + dstW / 2 : dstX + padX;
  const maxTextW = Math.max(40, dstW - padX * 2);

  let y = align === 'bl' ? dstY + dstH - padY : align === 'center' ? dstY + dstH / 2 : dstY + padY + titlePx;
  if (align === 'bl') {
    if (body) {
      ctx.font = `500 ${bodyPx}px Inter, system-ui, sans-serif`;
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.82));
      ctx.fillText(body.slice(0, 80), anchorX, y, maxTextW);
      y -= bodyPx * 1.45;
    }
    if (title) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.font = `700 ${titlePx}px Inter, system-ui, sans-serif`;
      ctx.fillText(title.slice(0, 64), anchorX, y, maxTextW);
      y -= titlePx * 1.25;
    }
    if (kicker) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.78));
      ctx.font = `600 ${kickerPx}px Inter, system-ui, sans-serif`;
      ctx.fillText(kicker.toUpperCase(), anchorX, y, maxTextW);
    }
  } else {
    if (kicker) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.78));
      ctx.font = `600 ${kickerPx}px Inter, system-ui, sans-serif`;
      ctx.fillText(kicker.toUpperCase(), anchorX, y - titlePx * 0.9, maxTextW);
    }
    if (title) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.font = `700 ${titlePx}px Inter, system-ui, sans-serif`;
      ctx.fillText(title.slice(0, 64), anchorX, y, maxTextW);
      y += bodyPx * 1.5;
    }
    if (body) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.82));
      ctx.font = `500 ${bodyPx}px Inter, system-ui, sans-serif`;
      ctx.fillText(body.slice(0, 80), anchorX, y, maxTextW);
    }
  }
  ctx.restore();
}

function drawFramedMedia(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  mediaW: number,
  mediaH: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  card: StudioCard,
  alpha: number,
  zoom = 1
): void {
  if (alpha <= 0.01 || mediaW <= 0 || mediaH <= 0) return;
  const fit = card.mediaFit ?? 'cover';
  const focalX = card.mediaFocalX ?? 50;
  const focalY = card.mediaFocalY ?? 50;
  const frame = computeMediaFrameRect(
    mediaW,
    mediaH,
    dstX,
    dstY,
    dstW,
    dstH,
    fit,
    focalX,
    focalY,
    zoom
  );

  ctx.save();
  ctx.globalAlpha = alpha;
  if (fit === 'contain') {
    ctx.fillStyle = card.style.fillHex ?? '#111216';
    ctx.fillRect(dstX, dstY, dstW, dstH);
  }
  ctx.drawImage(source, frame.dx, frame.dy, frame.dw, frame.dh);
  ctx.restore();
}

function renderPreparedSlide(
  ctx: CanvasRenderingContext2D,
  slide: PreparedSlide,
  slideElapsed: number,
  outW: number,
  outH: number
): void {
  const {
    snap,
    bgImg,
    beatImages,
    beats,
    isStageKeyframeSlide,
    isMorphSlide,
    durationSec,
    orderedCards,
    stageCardImages,
    slideshowImages,
    framedSingleImages,
    videoClips,
  } = slide;
  const sx = outW / snap.canvasWidth;
  const sy = outH / snap.canvasHeight;

  ctx.clearRect(0, 0, outW, outH);
  ctx.drawImage(bgImg, 0, 0, outW, outH);

  if (isStageKeyframeSlide) {
    orderedCards.forEach((card) => {
      const pose = evaluateCardAtTime(card, slideElapsed, snap.canvasWidth, snap.canvasHeight);
      if (!pose.isOnStage || pose.opacity <= 0.01) return;

      const dstW = Math.max(4, pose.width * sx);
      const dstH = Math.max(4, pose.height * sy);
      const cx = (pose.x + pose.width / 2) * sx;
      const cy = (pose.y + pose.height / 2) * sy;
      const radius = card.cornerAdjustment * Math.min(dstW, dstH);

      ctx.save();
      ctx.globalAlpha = pose.opacity;
      ctx.translate(cx, cy);
      if (pose.scale !== 1) ctx.scale(pose.scale, pose.scale);
      if (pose.rotation !== 0) ctx.rotate((pose.rotation * Math.PI) / 180);
      ctx.beginPath();
      ctx.roundRect(-dstW / 2, -dstH / 2, dstW, dstH, radius);
      ctx.clip();

      const liveVideo = videoClips.get(card.id);
      const slides = slideshowImages.get(card.id);
      const framedSingle = framedSingleImages.get(card.id);
      const cardImg = stageCardImages.get(card.id);

      if (liveVideo && liveVideo.videoWidth > 0 && liveVideo.videoHeight > 0) {
        drawFramedMedia(
          ctx,
          liveVideo,
          liveVideo.videoWidth,
          liveVideo.videoHeight,
          -dstW / 2,
          -dstH / 2,
          dstW,
          dstH,
          card,
          pose.opacity,
          1
        );
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, -dstW / 2, -dstH / 2, dstW, dstH);
        }
        drawCardMediaOverlayText(ctx, card, -dstW / 2, -dstH / 2, dstW, dstH, pose.opacity);
      } else if (slides && slides.length >= 2) {
        const interval = Math.max(1.2, card.slideshowIntervalSec ?? 2.2);
        const phase = (slideElapsed / interval) % slides.length;
        const imgIdx = Math.floor(phase) % slides.length;
        const nextIdx = (imgIdx + 1) % slides.length;
        const frac = phase - Math.floor(phase);
        const blend = frac > 0.72 ? (frac - 0.72) / 0.28 : 0;
        drawFramedMedia(
          ctx,
          slides[imgIdx]!,
          slides[imgIdx]!.width,
          slides[imgIdx]!.height,
          -dstW / 2,
          -dstH / 2,
          dstW,
          dstH,
          card,
          pose.opacity,
          1
        );
        if (blend > 0) {
          drawFramedMedia(
            ctx,
            slides[nextIdx]!,
            slides[nextIdx]!.width,
            slides[nextIdx]!.height,
            -dstW / 2,
            -dstH / 2,
            dstW,
            dstH,
            card,
            pose.opacity * blend,
            1
          );
        }
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, -dstW / 2, -dstH / 2, dstW, dstH);
        }
        drawCardMediaOverlayText(ctx, card, -dstW / 2, -dstH / 2, dstW, dstH, pose.opacity);
      } else if (framedSingle && framedSingle.width > 0 && framedSingle.height > 0) {
        drawFramedMedia(
          ctx,
          framedSingle,
          framedSingle.width,
          framedSingle.height,
          -dstW / 2,
          -dstH / 2,
          dstW,
          dstH,
          card,
          pose.opacity,
          1
        );
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, -dstW / 2, -dstH / 2, dstW, dstH);
        }
        drawCardMediaOverlayText(ctx, card, -dstW / 2, -dstH / 2, dstW, dstH, pose.opacity);
      } else if (cardImg) {
        ctx.drawImage(cardImg, -dstW / 2, -dstH / 2, dstW, dstH);
      }

      ctx.restore();
    });
    return;
  }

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

      const liveVideo = videoClips.get(card.id);
      const slides = slideshowImages.get(card.id);
      const framedSingle = framedSingleImages.get(card.id);

      // 1. Live looping video clip OR framed photo/slideshow behind/replacing card surface
      if (liveVideo && liveVideo.videoWidth > 0 && liveVideo.videoHeight > 0) {
        drawFramedMedia(
          ctx,
          liveVideo,
          liveVideo.videoWidth,
          liveVideo.videoHeight,
          dstX,
          dstY,
          dstW,
          dstH,
          card,
          1,
          1
        );
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, dstX, dstY, dstW, dstH);
        }
        drawCardMediaOverlayText(ctx, card, dstX, dstY, dstW, dstH, 1);
      } else if (slides && slides.length >= 2) {
        const imgIdx =
          (snap.motionSettings?.syncSlideshows
            ? mf.beatIndex
            : Math.floor(slideElapsed / Math.max(1.2, card.slideshowIntervalSec ?? 2.2))) %
          slides.length;
        const nextIdx = (imgIdx + 1) % slides.length;
        const imA = slides[imgIdx]!;
        const imB = slides[nextIdx]!;
        const kb = card.mediaFit === 'contain' ? 1 : 1 + mf.beatProgress * 0.08;
        drawFramedMedia(
          ctx,
          imA,
          imA.width,
          imA.height,
          dstX,
          dstY,
          dstW,
          dstH,
          card,
          1 - mf.morphFactor,
          kb
        );
        if (mf.morphFactor > 0.01) {
          drawFramedMedia(
            ctx,
            imB,
            imB.width,
            imB.height,
            dstX,
            dstY,
            dstW,
            dstH,
            card,
            mf.morphFactor,
            1
          );
        }
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, dstX, dstY, dstW, dstH);
        }
        drawCardMediaOverlayText(ctx, card, dstX, dstY, dstW, dstH, 1);
      } else if (framedSingle && framedSingle.width > 0 && framedSingle.height > 0) {
        drawFramedMedia(
          ctx,
          framedSingle,
          framedSingle.width,
          framedSingle.height,
          dstX,
          dstY,
          dstW,
          dstH,
          card,
          1,
          1
        );
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, dstX, dstY, dstW, dstH);
        }
        drawCardMediaOverlayText(ctx, card, dstX, dstY, dstW, dstH, 1);
      } else {
        // Standard vector/card interior morph crossfade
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

      const liveVideo = videoClips.get(card.id);
      const slides = slideshowImages.get(card.id);
      const framedSingle = framedSingleImages.get(card.id);

      const cw = card.rect.width * sx;
      const ch = card.rect.height * sy;
      const r = card.cornerAdjustment * Math.min(cw, ch);

      if (liveVideo && liveVideo.videoWidth > 0 && liveVideo.videoHeight > 0) {
        ctx.beginPath();
        ctx.roundRect(-cw / 2, -ch / 2, cw, ch, r);
        ctx.clip();
        drawFramedMedia(
          ctx,
          liveVideo,
          liveVideo.videoWidth,
          liveVideo.videoHeight,
          -cw / 2,
          -ch / 2,
          cw,
          ch,
          card,
          frame.opacity,
          1
        );
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, -cw / 2, -ch / 2, cw, ch);
        }
        drawCardMediaOverlayText(ctx, card, -cw / 2, -ch / 2, cw, ch, frame.opacity);
      } else if (slides && slides.length >= 2) {
        const interval = Math.max(
          1.2,
          Math.min(durationSec / 1.5, card.slideshowIntervalSec ?? 1.6)
        );
        const phase = (slideElapsed / interval) % slides.length;
        const imgIdx = Math.floor(phase) % slides.length;
        const nextIdx = (imgIdx + 1) % slides.length;
        const frac = phase - Math.floor(phase);
        const blend = frac > 0.72 ? (frac - 0.72) / 0.28 : 0;
        ctx.beginPath();
        ctx.roundRect(-cw / 2, -ch / 2, cw, ch, r);
        ctx.clip();
        drawFramedMedia(
          ctx,
          slides[imgIdx]!,
          slides[imgIdx]!.width,
          slides[imgIdx]!.height,
          -cw / 2,
          -ch / 2,
          cw,
          ch,
          card,
          frame.opacity,
          1
        );
        if (blend > 0) {
          drawFramedMedia(
            ctx,
            slides[nextIdx]!,
            slides[nextIdx]!.width,
            slides[nextIdx]!.height,
            -cw / 2,
            -ch / 2,
            cw,
            ch,
            card,
            frame.opacity * blend,
            1
          );
        }
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, -cw / 2, -ch / 2, cw, ch);
        }
        drawCardMediaOverlayText(ctx, card, -cw / 2, -ch / 2, cw, ch, frame.opacity);
      } else if (framedSingle && framedSingle.width > 0 && framedSingle.height > 0) {
        ctx.beginPath();
        ctx.roundRect(-cw / 2, -ch / 2, cw, ch, r);
        ctx.clip();
        drawFramedMedia(
          ctx,
          framedSingle,
          framedSingle.width,
          framedSingle.height,
          -cw / 2,
          -ch / 2,
          cw,
          ch,
          card,
          frame.opacity,
          1
        );
        if (card.hasScrim !== false) {
          drawScrimOverlay(ctx, -cw / 2, -ch / 2, cw, ch);
        }
        drawCardMediaOverlayText(ctx, card, -cw / 2, -ch / 2, cw, ch, frame.opacity);
      } else {
        ctx.drawImage(fullImg, srcX, srcY, srcW, srcH, -dstW / 2, -dstH / 2, dstW, dstH);
      }

      ctx.restore();
    });
  }
}

/**
 * Mosaika Pro Reel Exporter (Phase 3):
 * Records 720p / 1080p / 4K, 30fps or 60fps, native MP4 (H.264) or WebM (VP9) reels
 * directly in the browser — supporting Bento Morph choreography, custom easing & camera motion,
 * live looping <video> clips inside cards, focal-point framing, seamless 1× / 2× loops,
 * and smooth multi-scene Storyboard transitions.
 */
export async function exportDeckToReel(
  snapshots: readonly StudioSnapshot[],
  options?: VideoExportOptions
): Promise<ReelExportResult> {
  if (snapshots.length === 0) {
    throw new Error('No slides available to record.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  const fps = options?.fps === 30 ? 30 : 60;
  const resolution: VideoExportResolution = options?.resolution ?? '1080p';
  const preferredFormat: VideoExportFormat = options?.format ?? 'mp4';
  const loops: 1 | 2 = options?.loops === 2 ? 2 : 1;
  const fallbackSlideSec = options?.slideDurationSec ?? 3.2;

  const first = snapshots[0]!;
  const { width: outW, height: outH, videoBitsPerSecond } = resolveVideoResolution(
    first.canvasWidth,
    first.canvasHeight,
    resolution
  );
  const { mimeType, extension, fellBackToWebm } = resolveVideoMimeAndExt(preferredFormat);

  const activeVideos: HTMLVideoElement[] = [];

  try {
    // Pre-rasterize background + per-Beat card layers + live video/photo media
    const rawPrepared = await Promise.all(
      snapshots.map(async (snap) => {
        const bgSvg = exportToSvg({ ...snap, cards: [] });
        const orderedCards = [...snap.cards].sort((a, b) => a.zOrderIndex - b.zOrderIndex);
        const isStageKeyframeSlide =
          snap.studioMode === 'stage' &&
          orderedCards.some((c) => c.keyframes && c.keyframes.length > 0);
        const beats: MorphBeat[] = isStageKeyframeSlide
          ? []
          : buildChoreographyBeats(
              snap.activeDoc,
              snap.motionSettings?.choreography ?? 'off',
              snap.customBeats ?? []
            );
        const isMorphSlide = !isStageKeyframeSlide && beats.length >= 2;
        const durationSec = isStageKeyframeSlide
          ? Math.max(2, snap.stageDurationSec || 6)
          : isMorphSlide
            ? Math.max(4, snap.motionSettings?.loopDurationSec ?? 6)
            : fallbackSlideSec;

        const [bgImg, beatImages] = await Promise.all([
          svgStringToImage(bgSvg),
          isStageKeyframeSlide
            ? Promise.resolve<HTMLImageElement[]>([])
            : isMorphSlide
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

        const stageCardImages = new Map<string, HTMLImageElement>();
        if (isStageKeyframeSlide) {
          await Promise.all(
            orderedCards.map(async (card) => {
              const refW = Math.max(80, Math.round(card.keyframes?.[0]?.width ?? card.rect.width));
              const refH = Math.max(80, Math.round(card.keyframes?.[0]?.height ?? card.rect.height));
              const singleSnap: StudioSnapshot = {
                ...snap,
                canvasWidth: refW,
                canvasHeight: refH,
                canvasPadding: 0,
                backdrop: 'paper',
                canvasBgHex: 'transparent',
                cards: [
                  {
                    ...card,
                    rect: { left: 0, top: 0, width: refW, height: refH },
                    svgPath: undefined,
                  },
                ],
              };
              try {
                const img = await svgStringToImage(exportToSvg(singleSnap));
                stageCardImages.set(card.id, img);
              } catch {
                // Ignore fallback card raster failure
              }
            })
          );
        }

        const slideshowImages = new Map<string, HTMLImageElement[]>();
        const framedSingleImages = new Map<string, HTMLImageElement>();
        const videoClips = new Map<string, HTMLVideoElement>();

        for (const card of orderedCards) {
          if (card.blockType === 'mockup') continue;

          if (card.videoUrl) {
            const vid = await loadVideoUrl(card.videoUrl);
            if (vid) {
              activeVideos.push(vid);
              videoClips.set(card.id, vid);
            }
            continue;
          }

          if (card.images && card.images.length >= 2) {
            const decoded = (await Promise.all(card.images.map(loadImageUrl))).filter(
              (im): im is HTMLImageElement => Boolean(im)
            );
            if (decoded.length >= 2) {
              slideshowImages.set(card.id, decoded);
            }
            continue;
          }

          // Respect custom Media Framing (Fit or off-center focal point) for single photos
          if (
            card.imageDataUrl &&
            (card.mediaFit === 'contain' ||
              (card.mediaFocalX !== undefined && card.mediaFocalX !== 50) ||
              (card.mediaFocalY !== undefined && card.mediaFocalY !== 50))
          ) {
            const img = await loadImageUrl(card.imageDataUrl);
            if (img) {
              framedSingleImages.set(card.id, img);
            }
          }
        }

        return {
          snap,
          bgImg,
          beatImages,
          beats,
          isStageKeyframeSlide,
          isMorphSlide,
          durationSec,
          orderedCards,
          stageCardImages,
          slideshowImages,
          framedSingleImages,
          videoClips,
        };
      })
    );

    // Start playing all embedded live video clips before MediaRecorder begins
    await Promise.all(
      activeVideos.map((v) => {
        try {
          v.currentTime = 0;
          return v.play().catch(() => undefined);
        } catch {
          return Promise.resolve();
        }
      })
    );

    let cursorSec = 0;
    const slideTimeline: PreparedSlide[] = rawPrepared.map((s) => {
      const startSec = cursorSec;
      cursorSec += s.durationSec;
      return { ...s, startSec, endSec: cursorSec };
    });
    const singlePassSec = Math.max(0.5, cursorSec);
    const totalDurationSec = singlePassSec * loops;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for video export.');
    }

    // Offscreen scratch buffer for crisp multi-scene transitions
    const transitionCanvas = slideTimeline.length > 1 ? document.createElement('canvas') : null;
    if (transitionCanvas) {
      transitionCanvas.width = outW;
      transitionCanvas.height = outH;
    }
    const transitionCtx = transitionCanvas?.getContext('2d') ?? null;
    const transitionWindowSec = 0.42;

    const stream = canvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond,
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

        const passSec = elapsedSec % singlePassSec;
        const currentIdx = Math.max(
          0,
          slideTimeline.findIndex((s) => passSec < s.endSec)
        );
        const safeIdx = currentIdx >= 0 ? currentIdx : slideTimeline.length - 1;
        const current = slideTimeline[safeIdx]!;
        const slideElapsed = Math.max(0, passSec - current.startSec);

        renderPreparedSlide(ctx, current, slideElapsed, outW, outH);

        // Smooth 0.42s multi-scene Storyboard crossfade + subtle horizontal slide into next scene
        if (slideTimeline.length > 1 && transitionCanvas && transitionCtx) {
          const remaining = current.endSec - passSec;
          const isFinalTail = elapsedSec >= totalDurationSec - transitionWindowSec;
          if (remaining < transitionWindowSec && !isFinalTail) {
            const nextSlide = slideTimeline[(safeIdx + 1) % slideTimeline.length]!;
            const rawT = 1 - remaining / transitionWindowSec;
            const eased = easeInOutCubic(rawT);
            renderPreparedSlide(transitionCtx, nextSlide, 0, outW, outH);

            ctx.save();
            ctx.globalAlpha = eased;
            const slideShiftX = (1 - eased) * (outW * 0.045);
            ctx.drawImage(transitionCanvas, slideShiftX, 0, outW, outH);
            ctx.restore();
          }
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
    const blob = await recordingDone;

    return {
      blob,
      extension,
      mimeType,
      width: outW,
      height: outH,
      fellBackToWebm,
    };
  } finally {
    for (const v of activeVideos) {
      try {
        v.pause();
        v.removeAttribute('src');
        v.load();
      } catch {
        // Ignore teardown errors
      }
    }
  }
}

/**
 * Backwards-compatible wrapper returning the recorded video Blob directly.
 */
export async function exportDeckToWebmBlob(
  snapshots: readonly StudioSnapshot[],
  options?: VideoExportOptions
): Promise<Blob> {
  const result = await exportDeckToReel(snapshots, {
    ...options,
    format: options?.format ?? 'webm',
  });
  return result.blob;
}

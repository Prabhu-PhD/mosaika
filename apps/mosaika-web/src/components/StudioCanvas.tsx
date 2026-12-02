import { useEffect, useMemo, useRef, useState } from 'react';
import type { RectPt, SplitAxis } from '@bento/contract';
import {
  computeGridLattice,
  resolveSplitHandles,
  type ResolvedSplitHandle,
} from '@bento/core';
import { Copy, Download, FileText, GripVertical, Lock, Plus, Sparkles } from 'lucide-react';
import {
  buildChoreographyBeats,
  evaluateMorphFrame,
  type MorphFrameResult,
} from '../bentoMorph.js';
import { computeGradientStops } from '../cardBlocks.js';
import type { StudioCard, StudioSnapshot } from '../studioHost.js';
import {
  buildSquirclePath,
  computeBackdropPalette,
  getFontPairing,
  getMotionDurationSec,
} from '../visualCraft.js';
import { CardIcon } from './CardIcon.js';
import { CardSlideshowMedia } from './CardSlideshowMedia.js';
import { CardWidgetContent } from './CardWidgetContent.js';

export interface StudioCanvasProps {
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  showGridOverlay: boolean;
  previewMode: 'desktop' | 'mobile';
  onSelectCards: (ids: string[]) => void;
  onUpdateCardText: (cardId: string, text: string) => void;
  onSetCardImage: (cardId: string, dataUrl: string) => void;
  onAddCardImages?: (cardId: string, dataUrls: string[]) => void;
  onSetCardVideo?: (cardId: string, videoUrl: string, fileName?: string) => void;
  onSwapCardContents: (sourceId: string, targetId: string) => void;
  onDeleteCard: (cardId: string) => void;
  onResizeSplit: (
    nodeId: string,
    nextRatio: number,
    snapHarmonic: boolean,
    commit: boolean
  ) => void;
  onAddCard: () => void;
  onOpenTemplates: (tab: 'showcases' | 'notes') => void;
  onRenameArtboard: (title: string) => void;
  onDuplicateArtboard: () => void;
  onExportArtboard: () => void;
  embeddedInWhiteboard?: boolean;
  readOnly?: boolean;
  externalZoom?: number;
  /** Optional playhead time in seconds when scrubbing the Bottom Director Timeline */
  scrubElapsedSec?: number | null;
  /** Live playback time callback for keeping the Bottom Director Timeline playhead in sync */
  onPlayheadTick?: (elapsedSec: number) => void;
  children?: React.ReactNode;
}

function hexToRgba(hex: string, transparency: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const alpha = Math.max(0, Math.min(1, 1 - transparency));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function formatHarmonicBadge(ratio: number): string {
  const presets: ReadonlyArray<[number, string]> = [
    [0.25, '1:3'],
    [1 / 3, '1:2'],
    [0.4, '2:3'],
    [0.5, '1:1'],
    [0.6, '3:2'],
    [2 / 3, '2:1'],
    [0.75, '3:1'],
  ];
  for (const [val, label] of presets) {
    if (Math.abs(ratio - val) < 0.008) return label;
  }
  return `${Math.round(ratio * 100)}%`;
}

function computeNotchSafePadding(
  card: StudioCard,
  allCards: readonly StudioCard[],
  basePadX: number,
  basePadY: number
): { padLeft: number; padTop: number; padRight: number; padBottom: number } {
  let padLeft = basePadX;
  let padTop = basePadY;
  const padRight = basePadX;
  const padBottom = basePadY;

  if (!card.svgPath || card.shapeKind === 'circle') {
    return { padLeft, padTop, padRight, padBottom };
  }

  for (const other of allCards) {
    if (other.id === card.id) continue;
    const ox1 = Math.max(card.rect.left, other.rect.left);
    const oy1 = Math.max(card.rect.top, other.rect.top);
    const ox2 = Math.min(card.rect.left + card.rect.width, other.rect.left + other.rect.width);
    const oy2 = Math.min(card.rect.top + card.rect.height, other.rect.top + other.rect.height);
    if (ox2 <= ox1 || oy2 <= oy1) continue;

    const intrudesTopLeft =
      ox1 <= card.rect.left + basePadX + 48 && oy1 <= card.rect.top + basePadY + 48;
    if (!intrudesTopLeft) continue;

    const clearRightX = ox2 - card.rect.left + 20;
    const clearBelowY = oy2 - card.rect.top + 18;
    const remainW = card.rect.width - clearRightX - padRight;
    const remainH = card.rect.height - clearBelowY - padBottom;

    if (remainW >= card.rect.width * 0.42) {
      padLeft = Math.max(padLeft, Math.round(clearRightX));
    } else if (remainH >= card.rect.height * 0.35) {
      padTop = Math.max(padTop, Math.round(clearBelowY));
    } else {
      padLeft = Math.max(padLeft, Math.round(clearRightX));
    }
  }

  return { padLeft, padTop, padRight, padBottom };
}

function readImageFileAsDataUrl(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function StudioCanvas({
  snapshot,
  isDarkTheme,
  showGridOverlay,
  previewMode,
  onSelectCards,
  onUpdateCardText,
  onSetCardImage,
  onAddCardImages,
  onSetCardVideo,
  onSwapCardContents,
  onDeleteCard,
  onResizeSplit,
  onAddCard,
  onOpenTemplates,
  onRenameArtboard,
  onDuplicateArtboard,
  onExportArtboard,
  embeddedInWhiteboard = false,
  readOnly = false,
  externalZoom,
  scrubElapsedSec = null,
  onPlayheadTick,
  children,
}: StudioCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cardImgPickerRef = useRef<HTMLInputElement | null>(null);
  const cardVidPickerRef = useRef<HTMLInputElement | null>(null);
  const pickerCardIdRef = useRef<string | null>(null);
  const [stageBox, setStageBox] = useState<{ w: number; h: number }>({ w: 1020, h: 700 });
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [renamingBoard, setRenamingBoard] = useState(false);
  const [boardNameDraft, setBoardNameDraft] = useState('');
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [hoverPointer, setHoverPointer] = useState<{
    cardId: string;
    nx: number;
    ny: number;
  } | null>(null);
  const [dragSwapSourceId, setDragSwapSourceId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [hoveredGutterId, setHoveredGutterId] = useState<string | null>(null);
  const [draggingGutter, setDraggingGutter] = useState<{
    nodeId: string;
    axis: SplitAxis;
    parentRect: RectPt;
    gutterPt: number;
    lastRatio: number;
  } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBox({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Delete / Escape keyboard ergonomics
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName.toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && snapshot.selectedCardIds.length > 0) {
        e.preventDefault();
        for (const id of snapshot.selectedCardIds) {
          onDeleteCard(id);
        }
      } else if (e.key === 'Escape') {
        setEditingCardId(null);
        onSelectCards([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDeleteCard, onSelectCards, snapshot.selectedCardIds]);

  const fittedArtboard = useMemo(() => {
    const availW = Math.max(240, stageBox.w - 64);
    const availH = Math.max(200, stageBox.h - 110);
    const scale = Math.min(availW / snapshot.canvasWidth, availH / snapshot.canvasHeight, 1.15);
    return {
      width: Math.round(snapshot.canvasWidth * scale),
      height: Math.round(snapshot.canvasHeight * scale),
      scale,
    };
  }, [stageBox.w, stageBox.h, snapshot.canvasWidth, snapshot.canvasHeight]);

  const bentoOverlays = useMemo(() => {
    if (!snapshot.activeDoc || snapshot.cards.length === 0) return null;
    const doc = snapshot.activeDoc;
    const handles = resolveSplitHandles(doc.tree, doc.anchorRect, doc.params.gutterPt);
    const lattice = computeGridLattice(doc.anchorRect, doc.params.gutterPt, doc.params.gridSystem);
    return { doc, handles, lattice };
  }, [snapshot.activeDoc, snapshot.cards.length]);

  const backdropPalette = useMemo(
    () => computeBackdropPalette(snapshot.brandAccentHex, isDarkTheme),
    [snapshot.brandAccentHex, isDarkTheme]
  );

  const fontSpec = useMemo(() => getFontPairing(snapshot.fontPairing), [snapshot.fontPairing]);
  const selectedSet = useMemo(() => new Set(snapshot.selectedCardIds), [snapshot.selectedCardIds]);

  // Pass 2: True Bento Morph 60fps Choreography Engine
  const choreographyBeats = useMemo(
    () =>
      buildChoreographyBeats(
        snapshot.activeDoc,
        snapshot.motionSettings.choreography,
        snapshot.customBeats
      ),
    [snapshot.activeDoc, snapshot.motionSettings.choreography, snapshot.customBeats]
  );

  const shouldRunMorph =
    choreographyBeats.length >= 2 &&
    !editingCardId &&
    !draggingGutter &&
    !snapshot.editingBeatId &&
    (snapshot.motionPlaying || readOnly);

  const isScrubbing =
    scrubElapsedSec !== null &&
    scrubElapsedSec !== undefined &&
    choreographyBeats.length >= 2 &&
    !shouldRunMorph &&
    !editingCardId &&
    !draggingGutter;

  const [morphFrame, setMorphFrame] = useState<MorphFrameResult | null>(null);
  const easing = snapshot.motionSettings.easing ?? 'expo';
  const cameraMotion = snapshot.motionSettings.cameraMotion ?? 'none';

  useEffect(() => {
    const loopSec = Math.max(3, snapshot.motionSettings.loopDurationSec || 6);
    if (isScrubbing && scrubElapsedSec !== null) {
      setMorphFrame(
        evaluateMorphFrame(
          choreographyBeats,
          scrubElapsedSec,
          loopSec,
          snapshot.activeDoc,
          easing,
          cameraMotion
        )
      );
      return;
    }
    if (!shouldRunMorph) {
      setMorphFrame(null);
      return;
    }
    let rafId = 0;
    const startTs = performance.now();
    let lastReportTs = 0;

    const tick = (now: number) => {
      const elapsedSec = (now - startTs) / 1000;
      setMorphFrame(
        evaluateMorphFrame(
          choreographyBeats,
          elapsedSec,
          loopSec,
          snapshot.activeDoc,
          easing,
          cameraMotion
        )
      );
      if (onPlayheadTick && now - lastReportTs >= 45) {
        lastReportTs = now;
        onPlayheadTick(elapsedSec % loopSec);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    shouldRunMorph,
    isScrubbing,
    scrubElapsedSec,
    choreographyBeats,
    snapshot.motionSettings.loopDurationSec,
    snapshot.activeDoc,
    easing,
    cameraMotion,
    onPlayheadTick,
  ]);

  const isMorphingLive = Boolean((shouldRunMorph || isScrubbing) && morphFrame);

  const renderCards = useMemo(() => {
    if (!morphFrame) return snapshot.cards;
    return snapshot.cards.map((card) => {
      const liveRect = morphFrame.rectsBySlot[card.slotId];
      if (!liveRect) return card;
      return {
        ...card,
        rect: liveRect,
        // Keep contour smoothly rounded/squircled while morphing proportions
        svgPath: undefined,
      };
    });
  }, [snapshot.cards, morphFrame]);

  const clientToCanvasPt = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = ((clientX - rect.left) / rect.width) * snapshot.canvasWidth;
    const y = ((clientY - rect.top) / rect.height) * snapshot.canvasHeight;
    return {
      x: Math.max(0, Math.min(snapshot.canvasWidth, x)),
      y: Math.max(0, Math.min(snapshot.canvasHeight, y)),
    };
  };

  const handleCardClick = (e: React.MouseEvent, card: StudioCard) => {
    e.stopPropagation();
    onSelectCards([card.id]);
  };

  const handleGutterDown = (
    e: React.PointerEvent<SVGGElement>,
    handle: ResolvedSplitHandle,
    gutterPt: number
  ) => {
    if (handle.locked) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setEditingCardId(null);
    setDraggingGutter({
      nodeId: handle.nodeId,
      axis: handle.axis,
      parentRect: handle.parentRect,
      gutterPt,
      lastRatio: handle.ratio,
    });
  };

  const handleGutterMove = (e: React.PointerEvent<SVGGElement>) => {
    if (!draggingGutter) return;
    e.stopPropagation();
    const pt = clientToCanvasPt(e.clientX, e.clientY);
    if (!pt) return;
    const pr = draggingGutter.parentRect;
    const g = draggingGutter.gutterPt;
    const nextRatio =
      draggingGutter.axis === 'vertical'
        ? (pt.x - pr.left - g / 2) / Math.max(1, pr.width - g)
        : (pt.y - pr.top - g / 2) / Math.max(1, pr.height - g);
    setDraggingGutter((prev) => (prev ? { ...prev, lastRatio: nextRatio } : null));
    onResizeSplit(draggingGutter.nodeId, nextRatio, !e.altKey, false);
  };

  const handleGutterUp = (e: React.PointerEvent<SVGGElement>) => {
    if (!draggingGutter) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const { nodeId, lastRatio } = draggingGutter;
    setDraggingGutter(null);
    onResizeSplit(nodeId, lastRatio, !e.altKey, true);
  };

  const handleCardDrop = async (e: React.DragEvent, targetCardId: string) => {
    if (readOnly) return;
    e.preventDefault();
    e.stopPropagation();
    setDragOverCardId(null);

    const swappedSource = e.dataTransfer.getData('application/x-mosaika-card') || dragSwapSourceId;
    setDragSwapSourceId(null);
    if (swappedSource && swappedSource !== targetCardId) {
      onSwapCardContents(swappedSource, targetCardId);
      return;
    }

    const droppedFiles = Array.from(e.dataTransfer.files ?? []);
    const videoFile = droppedFiles.find((f) => f.type.startsWith('video/'));
    if (videoFile && onSetCardVideo) {
      const objectUrl = URL.createObjectURL(videoFile);
      onSetCardVideo(targetCardId, objectUrl, videoFile.name);
      return;
    }

    const files = droppedFiles.filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    const urls = (await Promise.all(files.map(readImageFileAsDataUrl))).filter(
      (u): u is string => Boolean(u)
    );
    if (urls.length === 0) return;
    if (onAddCardImages) {
      onAddCardImages(targetCardId, urls);
    } else {
      onSetCardImage(targetCardId, urls[0]!);
    }
  };

  const effectiveScale = embeddedInWhiteboard ? (externalZoom ?? 0.65) : fittedArtboard.scale;
  const frameWidth = embeddedInWhiteboard ? snapshot.canvasWidth : fittedArtboard.width;
  const frameHeight = embeddedInWhiteboard ? snapshot.canvasHeight : fittedArtboard.height;
  const uiScaleInv = Math.max(0.75, Math.min(2.6, 1 / Math.max(0.25, effectiveScale)));
  const badgeFontPx = Math.round(11 * uiScaleInv);

  const handlePickedImageInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const cardId = pickerCardIdRef.current;
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!cardId || files.length === 0) return;
    const dataUrls = await Promise.all(
      files.map(
        (f) =>
          new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result ?? ''));
            r.onerror = () => reject(new Error('Could not read file.'));
            r.readAsDataURL(f);
          })
      )
    );
    if (onAddCardImages) {
      onAddCardImages(cardId, dataUrls);
    } else if (dataUrls[0]) {
      onSetCardImage(cardId, dataUrls[0]);
    }
  };

  const handlePickedVideoInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cardId = pickerCardIdRef.current;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!cardId || !file || !onSetCardVideo) return;
    onSetCardVideo(cardId, URL.createObjectURL(file), file.name);
  };

  // Mobile Responsive Preview Frame (Wave 4 #13)
  if (previewMode === 'mobile') {
    const mobileCards = [...snapshot.cards].sort((a, b) => {
      if (a.role === 'hero' && b.role !== 'hero') return -1;
      if (b.role === 'hero' && a.role !== 'hero') return 1;
      return a.zOrderIndex - b.zOrderIndex;
    });

    const phoneBgStyle: React.CSSProperties =
      snapshot.backdrop === 'aurora'
        ? {
            background: `radial-gradient(circle at 18% 12%, ${backdropPalette.blobA}44, transparent 58%), radial-gradient(circle at 86% 84%, ${backdropPalette.blobB}38, transparent 58%), ${backdropPalette.baseBg}`,
          }
        : snapshot.backdrop === 'dusk'
          ? {
              background: `linear-gradient(145deg, ${backdropPalette.baseBg}, ${backdropPalette.blobA}28, ${backdropPalette.blobB}22)`,
            }
          : snapshot.backdrop === 'dots'
            ? {
                backgroundColor: backdropPalette.baseBg,
                backgroundImage: `radial-gradient(${backdropPalette.dotColor} 1.4px, transparent 1.4px)`,
                backgroundSize: '18px 18px',
              }
            : snapshot.backdrop === 'photo' && snapshot.backdropImageUrl
              ? {
                  backgroundImage: `url(${snapshot.backdropImageUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : { backgroundColor: snapshot.canvasBgHex };

    return (
      <div
        ref={stageRef}
        className="relative flex-1 min-w-0 h-full flex flex-col items-center justify-center overflow-hidden select-none pb-14 pt-3"
        style={{ backgroundColor: isDarkTheme ? '#090A0D' : '#EEF0F4' }}
        onClick={() => {
          setEditingCardId(null);
          onSelectCards([]);
        }}
      >
        <input
          ref={cardImgPickerRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handlePickedImageInput(e)}
        />
        <input
          ref={cardVidPickerRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={handlePickedVideoInput}
        />
        <div
          className="flex items-center justify-between mb-2 px-1 text-[11px] font-mono tracking-tight"
          style={{ width: 390, color: isDarkTheme ? '#71717A' : '#64748B' }}
        >
          <span className="font-medium" style={{ color: isDarkTheme ? '#D4D4D8' : '#334155' }}>
            Mobile Preview · 390px
          </span>
          <span>Responsive Flow · {mobileCards.length} cards</span>
        </div>

        <div
          data-testid="mobile-preview-frame"
          className="relative w-[390px] max-h-[calc(100%-82px)] rounded-[40px] p-2.5 flex flex-col overflow-hidden"
          style={{
            backgroundColor: isDarkTheme ? '#181A20' : '#18181B',
            boxShadow: isDarkTheme
              ? '0 28px 70px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.12)'
              : '0 28px 70px rgba(15,23,42,0.22)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Phone Notch */}
          <div className="w-24 h-4 rounded-full bg-black/80 mx-auto mb-2 shrink-0" />

          {/* Scrollable Responsive Bento Screen */}
          <div
            className="flex-1 overflow-y-auto rounded-[30px] p-4"
            style={phoneBgStyle}
          >
            <div className="grid grid-cols-2 gap-3">
              {mobileCards.map((card) => {
                const isSelected = selectedSet.has(card.id);
                const isCompact =
                  card.role !== 'hero' &&
                  (card.blockType === 'kpi' || card.blockType === 'proof' || card.blockType === 'qr');
                const isGlass =
                  card.surfaceTreatment === 'glass' &&
                  ((!card.imageDataUrl && !card.videoUrl) ||
                    card.blockType === 'mockup' ||
                    card.blockType === 'logo');
                const bgStyle: React.CSSProperties = isGlass
                  ? {
                      backgroundColor: isDarkTheme
                        ? 'rgba(20,22,29,0.52)'
                        : 'rgba(255,255,255,0.68)',
                      backdropFilter: 'blur(20px)',
                      border: isDarkTheme
                        ? '1px solid rgba(255,255,255,0.16)'
                        : '1px solid rgba(255,255,255,0.88)',
                    }
                  : {
                      backgroundColor: card.style.fillHex ?? '#FFFFFF',
                      border:
                        card.style.borderColorHex && card.style.borderWeightPt > 0
                          ? `1px solid ${hexToRgba(card.style.borderColorHex, card.style.borderTransparency)}`
                          : 'none',
                    };

                return (
                  <div
                    key={card.id}
                    data-testid={`mobile-card-${card.slotId}`}
                    onClick={() => onSelectCards([card.id])}
                    className={`${isCompact ? 'col-span-1' : 'col-span-2'} relative rounded-[20px] p-4 overflow-hidden cursor-pointer transition-transform duration-200 ${
                      snapshot.hoverMode === 'lift' ? 'hover:-translate-y-1' : ''
                    }`}
                    style={{
                      ...bgStyle,
                      color:
                        (card.imageDataUrl || card.videoUrl) &&
                        card.blockType !== 'mockup' &&
                        card.blockType !== 'logo'
                          ? '#FFFFFF'
                          : card.style.textColorHex,
                      minHeight: card.role === 'hero' ? 170 : isCompact ? 128 : 136,
                      boxShadow: isSelected ? '0 0 0 2px #0EA5E9' : undefined,
                      fontFamily: fontSpec.bodyFamily,
                    }}
                  >
                    {(card.kicker?.trim() || (card.icon && card.icon !== 'none')) && (
                      <div className="flex items-center gap-1.5 mb-2 opacity-80">
                        {card.icon && card.icon !== 'none' && (
                          <CardIcon icon={card.icon} size={13} />
                        )}
                        {card.kicker?.trim() && (
                          <span className="text-[9.5px] uppercase tracking-[0.12em] font-semibold">
                            {card.kicker.trim()}
                          </span>
                        )}
                      </div>
                    )}
                    <CardWidgetContent
                      card={card}
                      brandAccentHex={snapshot.brandAccentHex}
                      headlineSize={card.role === 'hero' ? 22 : isCompact ? 15 : 17}
                      align={card.role === 'hero' ? 'bl' : 'tl'}
                      fontSpec={fontSpec}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {children}
      </div>
    );
  }

  const titleHeader = (
    <div
      data-testid="artboard-title-header"
      className="flex items-center justify-between mb-2.5 px-1 text-[11.5px] tracking-tight"
      style={{
        width: fittedArtboard.width,
        color: isDarkTheme ? '#9CA3AF' : '#64748B',
      }}
      onClick={(e) => e.stopPropagation()}
    >
        <div className="flex items-center gap-2 min-w-0">
          {renamingBoard ? (
            <input
              autoFocus
              type="text"
              data-testid="artboard-title-input"
              value={boardNameDraft}
              onChange={(e) => setBoardNameDraft(e.target.value)}
              onBlur={() => {
                if (boardNameDraft.trim()) onRenameArtboard(boardNameDraft);
                setRenamingBoard(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (boardNameDraft.trim()) onRenameArtboard(boardNameDraft);
                  setRenamingBoard(false);
                }
                if (e.key === 'Escape') setRenamingBoard(false);
              }}
              className="h-6 px-2 rounded-md text-[12px] font-semibold outline-none"
              style={{
                backgroundColor: isDarkTheme ? '#181A20' : '#FFFFFF',
                color: isDarkTheme ? '#F4F4F5' : '#18181B',
                border: `1px solid ${isDarkTheme ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.2)'}`,
              }}
            />
          ) : (
            <button
              type="button"
              data-testid="artboard-title-label"
              title="Double-click to rename artboard"
              onDoubleClick={() => {
                const currentTitle =
                  snapshot.slides[snapshot.activeSlideIndex]?.title ?? 'Artboard 1';
                setBoardNameDraft(currentTitle);
                setRenamingBoard(true);
              }}
              className="text-[12.5px] font-semibold truncate cursor-text hover:opacity-80"
              style={{ color: isDarkTheme ? '#F4F4F5' : '#18181B' }}
            >
              {snapshot.slides[snapshot.activeSlideIndex]?.title ?? 'Artboard 1'}
            </button>
          )}
          <span className="font-mono text-[11px] opacity-75 shrink-0">
            {snapshot.canvasWidth} × {snapshot.canvasHeight}
          </span>
          <span className="opacity-45">·</span>
          <span className="font-mono text-[11px] opacity-75 shrink-0">
            {snapshot.cards.length === 0
              ? 'Blank'
              : `${snapshot.cards.length} ${snapshot.cards.length === 1 ? 'card' : 'cards'}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {snapshot.cards.length > 0 && snapshot.cards.length < 12 && (
            <button
              type="button"
              data-testid="header-btn-add-card"
              onClick={onAddCard}
              className="h-6 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors hover:opacity-85"
              style={{
                backgroundColor: isDarkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.06)',
                color: isDarkTheme ? '#F4F4F5' : '#18181B',
              }}
            >
              <Plus className="w-3 h-3" />
              <span>Add card</span>
            </button>
          )}
          <button
            type="button"
            title="Duplicate this artboard"
            onClick={onDuplicateArtboard}
            className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Export this artboard"
            onClick={onExportArtboard}
            className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Download className="w-3 h-3" />
          </button>
        </div>
      </div>
  );

  const artboardFrame = (
      <div
        data-testid="studio-artboard-frame"
        className="relative rounded-xl overflow-hidden"
        style={{
          width: frameWidth,
          height: frameHeight,
          boxShadow: isDarkTheme
            ? '0 28px 70px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.10)'
            : '0 24px 64px rgba(15, 23, 42, 0.12), 0 0 0 1px rgba(15, 23, 42, 0.07)',
        }}
        onClick={(e) => {
          if (embeddedInWhiteboard) {
            e.stopPropagation();
            setEditingCardId(null);
            onSelectCards([]);
          }
        }}
      >
        <svg
          ref={svgRef}
          data-testid="studio-artboard-svg"
          viewBox={`0 0 ${snapshot.canvasWidth} ${snapshot.canvasHeight}`}
          width={frameWidth}
          height={frameHeight}
          className="block w-full h-full"
          style={
            morphFrame && (morphFrame.camera.scale !== 1 || morphFrame.camera.tx !== 0 || morphFrame.camera.ty !== 0)
              ? {
                  transform: `translate3d(${morphFrame.camera.tx.toFixed(2)}px, ${morphFrame.camera.ty.toFixed(2)}px, 0) scale(${morphFrame.camera.scale.toFixed(4)})`,
                  transformOrigin: '50% 50%',
                  willChange: 'transform',
                }
              : undefined
          }
        >
          <defs>
            <filter id="studio-card-shadow" x="-10%" y="-10%" width="120%" height="124%">
              <feDropShadow
                dx="0"
                dy="10"
                stdDeviation="14"
                floodColor="#0F172A"
                floodOpacity={isDarkTheme ? '0.42' : '0.09'}
              />
            </filter>
            <filter id="studio-card-shadow-deep" x="-14%" y="-12%" width="128%" height="136%">
              <feDropShadow
                dx="0"
                dy="18"
                stdDeviation="22"
                floodColor="#0F172A"
                floodOpacity={isDarkTheme ? '0.58' : '0.18'}
              />
            </filter>
            <filter id="studio-card-glow" x="-12%" y="-12%" width="124%" height="124%">
              <feDropShadow
                dx="0"
                dy="0"
                stdDeviation="10"
                floodColor={snapshot.brandAccentHex}
                floodOpacity="0.45"
              />
            </filter>
            <linearGradient id="studio-card-scrim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#000000" stopOpacity="0.06" />
              <stop offset="55%" stopColor="#000000" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.72" />
            </linearGradient>

            {/* Backdrop Aurora / Dusk Gradients */}
            <radialGradient id="studio-aurora-a" cx="18%" cy="18%" r="58%">
              <stop offset="0%" stopColor={backdropPalette.blobA} stopOpacity={isDarkTheme ? '0.52' : '0.48'} />
              <stop offset="100%" stopColor={backdropPalette.blobA} stopOpacity="0" />
            </radialGradient>
            <radialGradient id="studio-aurora-b" cx="84%" cy="24%" r="54%">
              <stop offset="0%" stopColor={backdropPalette.blobB} stopOpacity={isDarkTheme ? '0.42' : '0.45'} />
              <stop offset="100%" stopColor={backdropPalette.blobB} stopOpacity="0" />
            </radialGradient>
            <radialGradient id="studio-aurora-c" cx="55%" cy="88%" r="58%">
              <stop offset="0%" stopColor={backdropPalette.blobC} stopOpacity={isDarkTheme ? '0.46' : '0.42'} />
              <stop offset="100%" stopColor={backdropPalette.blobC} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="studio-dusk-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isDarkTheme ? '#0B0F1A' : '#FDFBF7'} />
              <stop offset="52%" stopColor={isDarkTheme ? '#131826' : '#F3F4F8'} />
              <stop offset="100%" stopColor={isDarkTheme ? '#1C1628' : '#EBF0F9'} />
            </linearGradient>
            <pattern id="studio-dots-pat" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="12" cy="12" r="1.4" fill={backdropPalette.dotColor} />
            </pattern>
            <filter id="studio-film-grain" x="0%" y="0%" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.78"
                numOctaves="3"
                stitchTiles="stitch"
              />
              <feColorMatrix type="saturate" values="0" />
            </filter>

            {/* Per-card Clip Paths & Gradients */}
            {renderCards.map((card) => {
              const rx = card.cornerAdjustment * Math.min(card.rect.width, card.rect.height);
              const useSquircle =
                snapshot.cornerStyle === 'squircle' &&
                !card.svgPath &&
                card.shapeKind !== 'circle' &&
                card.shapeKind !== 'pill';
              const contourPath =
                card.svgPath ??
                (useSquircle ? buildSquirclePath(card.rect.width, card.rect.height, rx) : null);

              const stops =
                card.style.fillHex &&
                (card.surfaceTreatment === 'sheen' || card.surfaceTreatment === 'mesh')
                  ? computeGradientStops(card.style.fillHex)
                  : null;

              return (
                <g key={`defs-${card.id}`}>
                  <clipPath id={`studio-clip-${card.id}`}>
                    {contourPath ? (
                      <path
                        d={contourPath}
                        transform={`translate(${card.rect.left} ${card.rect.top})`}
                      />
                    ) : (
                      <rect
                        x={card.rect.left}
                        y={card.rect.top}
                        width={card.rect.width}
                        height={card.rect.height}
                        rx={rx}
                        ry={rx}
                      />
                    )}
                  </clipPath>
                  {stops && (
                    <linearGradient id={`studio-grad-${card.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={stops.startHex} />
                      <stop offset="52%" stopColor={stops.midHex} />
                      <stop offset="100%" stopColor={stops.endHex} />
                    </linearGradient>
                  )}
                  {stops && card.surfaceTreatment === 'mesh' && (
                    <radialGradient id={`studio-mesh-${card.id}`} cx="85%" cy="18%" r="62%">
                      <stop offset="0%" stopColor={stops.glowHex} stopOpacity="0.44" />
                      <stop offset="100%" stopColor={stops.glowHex} stopOpacity="0" />
                    </radialGradient>
                  )}
                  {card.pattern === 'dots' && (
                    <pattern id={`studio-pat-${card.id}`} width="16" height="16" patternUnits="userSpaceOnUse">
                      <circle cx="8" cy="8" r="1.2" fill={card.style.textColorHex} fillOpacity="0.14" />
                    </pattern>
                  )}
                  {card.pattern === 'hatch' && (
                    <pattern
                      id={`studio-pat-${card.id}`}
                      width="12"
                      height="12"
                      patternUnits="userSpaceOnUse"
                      patternTransform="rotate(45)"
                    >
                      <line x1="0" y1="0" x2="0" y2="12" stroke={card.style.textColorHex} strokeOpacity="0.10" strokeWidth="1.2" />
                    </pattern>
                  )}
                  {card.pattern === 'rings' && (
                    <pattern id={`studio-pat-${card.id}`} width="56" height="56" patternUnits="userSpaceOnUse">
                      <circle cx="28" cy="28" r="10" fill="none" stroke={card.style.textColorHex} strokeOpacity="0.10" strokeWidth="1" />
                      <circle cx="28" cy="28" r="22" fill="none" stroke={card.style.textColorHex} strokeOpacity="0.07" strokeWidth="1" />
                    </pattern>
                  )}
                  {card.pattern === 'waves' && (
                    <pattern id={`studio-pat-${card.id}`} width="40" height="20" patternUnits="userSpaceOnUse">
                      <path d="M 0 10 Q 10 2 20 10 T 40 10" fill="none" stroke={card.style.textColorHex} strokeOpacity="0.10" strokeWidth="1.2" />
                    </pattern>
                  )}
                </g>
              );
            })}
          </defs>

          {/* Artboard Backdrop Layer */}
          <g
            onClick={() => {
              setEditingCardId(null);
              onSelectCards([]);
            }}
          >
            {snapshot.backdrop === 'aurora' ? (
              <>
                <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill={backdropPalette.baseBg} />
                <g
                  style={
                    snapshot.motionSettings?.ambient === 'aurora'
                      ? {
                          transformBox: 'fill-box',
                          transformOrigin: 'center',
                          animation: 'mosaika-aurora-drift 10s ease-in-out infinite',
                        }
                      : undefined
                  }
                >
                  <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill="url(#studio-aurora-a)" />
                  <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill="url(#studio-aurora-b)" />
                  <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill="url(#studio-aurora-c)" />
                </g>
              </>
            ) : snapshot.backdrop === 'dusk' ? (
              <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill="url(#studio-dusk-grad)" />
            ) : snapshot.backdrop === 'dots' ? (
              <>
                <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill={snapshot.canvasBgHex} />
                <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill="url(#studio-dots-pat)" />
              </>
            ) : snapshot.backdrop === 'photo' && snapshot.backdropImageUrl ? (
              <>
                <rect x={0} y={0} width={snapshot.canvasWidth} height={snapshot.canvasHeight} fill="#111216" />
                <image
                  href={snapshot.backdropImageUrl}
                  x={0}
                  y={0}
                  width={snapshot.canvasWidth}
                  height={snapshot.canvasHeight}
                  preserveAspectRatio="xMidYMid slice"
                />
              </>
            ) : (
              <rect
                x={0}
                y={0}
                width={snapshot.canvasWidth}
                height={snapshot.canvasHeight}
                fill={snapshot.canvasBgHex}
              />
            )}
          </g>

          {/* Cards */}
          {renderCards.map((card) => {
            const isSelected = selectedSet.has(card.id);
            const isHovered = hoveredCardId === card.id;
            const isEditing = editingCardId === card.id;
            const isDropTarget = dragOverCardId === card.id;
            const isMockup = card.blockType === 'mockup' || card.blockType === 'logo';
            const isGlass = card.surfaceTreatment === 'glass' && (!card.imageDataUrl || isMockup);
            const rx = card.cornerAdjustment * Math.min(card.rect.width, card.rect.height);

            const useSquircle =
              snapshot.cornerStyle === 'squircle' &&
              !card.svgPath &&
              card.shapeKind !== 'circle' &&
              card.shapeKind !== 'pill';
            const contourPath =
              card.svgPath ??
              (useSquircle ? buildSquirclePath(card.rect.width, card.rect.height, rx) : null);

            const hasGradientFill = Boolean(
              card.style.fillHex &&
                (card.surfaceTreatment === 'sheen' || card.surfaceTreatment === 'mesh')
            );
            const fill = isGlass
              ? isDarkTheme
                ? 'rgba(20, 22, 29, 0.42)'
                : 'rgba(255, 255, 255, 0.56)'
              : hasGradientFill
                ? `url(#studio-grad-${card.id})`
                : (card.style.fillHex ?? 'none');

            const defaultStroke = isGlass
              ? isDarkTheme
                ? 'rgba(255, 255, 255, 0.16)'
                : 'rgba(255, 255, 255, 0.88)'
              : card.style.borderColorHex && card.style.borderWeightPt > 0
                ? hexToRgba(card.style.borderColorHex, card.style.borderTransparency)
                : 'none';
            const borderOverride = card.borderStyle ?? 'default';
            const stroke =
              borderOverride === 'none'
                ? 'none'
                : borderOverride === 'glow'
                  ? snapshot.brandAccentHex
                  : borderOverride === 'hairline'
                    ? isDarkTheme
                      ? 'rgba(255,255,255,0.24)'
                      : 'rgba(15,23,42,0.16)'
                    : borderOverride === 'dashed'
                      ? isDarkTheme
                        ? 'rgba(255,255,255,0.34)'
                        : 'rgba(15,23,42,0.26)'
                      : defaultStroke;

            const strokeW =
              borderOverride === 'none'
                ? 0
                : borderOverride === 'glow'
                  ? 2
                  : borderOverride === 'hairline'
                    ? 1.1
                    : borderOverride === 'dashed'
                      ? 1.5
                      : isGlass
                        ? 1.25
                        : card.style.borderWeightPt;
            const isDashedStroke =
              borderOverride === 'dashed' || (borderOverride === 'default' && card.style.borderDashed);

            const shadowFilter =
              borderOverride === 'glow'
                ? 'url(#studio-card-glow)'
                : card.shadowDepth === 'flat'
                  ? undefined
                  : card.shadowDepth === 'floating'
                    ? 'url(#studio-card-shadow-deep)'
                    : card.shadowDepth === 'soft' || card.style.shadow
                      ? 'url(#studio-card-shadow)'
                      : undefined;

            // Deep Motion Studio calculation (speed, stagger, order, ambient float)
            const ms = snapshot.motionSettings;
            const motionOrderList = [...snapshot.cards].sort((a, b) => {
              if (ms?.order === 'hero-first') {
                if (a.role === 'hero' && b.role !== 'hero') return -1;
                if (b.role === 'hero' && a.role !== 'hero') return 1;
              } else if (ms?.order === 'center-out') {
                const cx = snapshot.canvasWidth / 2;
                const cy = snapshot.canvasHeight / 2;
                const da = Math.hypot(a.rect.left + a.rect.width / 2 - cx, a.rect.top + a.rect.height / 2 - cy);
                const db = Math.hypot(b.rect.left + b.rect.width / 2 - cx, b.rect.top + b.rect.height / 2 - cy);
                return da - db;
              }
              return a.rect.top - b.rect.top || a.rect.left - b.rect.left;
            });
            const motionIdx = motionOrderList.findIndex((c) => c.id === card.id);
            const anim = snapshot.activeAnimation;
            const animIndex = anim ? anim.orderedSlotIds.indexOf(card.slotId) : -1;

            let entranceAnimCss: string | undefined;
            if ((snapshot.animationRunId > 0 || readOnly) && ms && ms.style !== 'none') {
              const kfMap: Record<string, string> = {
                fade: 'mosaika-fade-cascade',
                stagger: 'mosaika-rise-stagger',
                hero: 'mosaika-zoom-pop',
                spring: 'mosaika-spring-pop',
                blur: 'mosaika-blur-reveal',
              };
              const kf = kfMap[ms.style] ?? 'mosaika-rise-stagger';
              const dur = getMotionDurationSec(ms.speed);
              const delay = ((Math.max(0, motionIdx) * ms.staggerMs) / 1000).toFixed(2);
              const ease =
                ms.style === 'spring'
                  ? 'cubic-bezier(0.34, 1.56, 0.64, 1)'
                  : 'cubic-bezier(0.22, 1, 0.36, 1)';
              entranceAnimCss = `${kf} ${dur}s ${ease} ${delay}s both`;
            } else if (anim && anim.preset !== 'none' && animIndex >= 0) {
              entranceAnimCss = `mosaika-${anim.preset} ${anim.durationSec}s cubic-bezier(0.22, 1, 0.36, 1) ${(animIndex * anim.staggerSec).toFixed(2)}s both`;
            }

            const ambientFloatCss =
              ms?.ambient === 'float'
                ? `mosaika-ambient-float ${(4.2 + (motionIdx % 3) * 0.6).toFixed(1)}s ease-in-out ${((motionIdx % 4) * 0.45).toFixed(2)}s infinite`
                : undefined;

            const combinedAnimation = [entranceAnimCss, ambientFloatCss].filter(Boolean).join(', ');

            const hoverMode = snapshot.hoverMode;
            const isHoverActive = isHovered && !isEditing && hoverMode !== 'none';
            const ptr = hoverPointer && hoverPointer.cardId === card.id ? hoverPointer : null;

            let hoverTransform: string | undefined;
            if (isHoverActive) {
              if (hoverMode === 'lift') {
                hoverTransform = 'translateY(-6px)';
              } else if (hoverMode === 'tilt') {
                const dx = ptr ? (ptr.nx - 0.5) * 2 : 0;
                const dy = ptr ? (ptr.ny - 0.5) * 2 : 0;
                hoverTransform = `translate(${(-dx * 4).toFixed(1)}px, ${(-dy * 4 - 2).toFixed(1)}px) scale(1.012) skewX(${(dx * 1.1).toFixed(2)}deg)`;
              }
            }

            const cardGroupStyle: React.CSSProperties = {
              transformBox: 'fill-box',
              transformOrigin: 'center',
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              ...(hoverTransform ? { transform: hoverTransform } : {}),
              ...(combinedAnimation ? { animation: combinedAnimation } : {}),
            };

            const scaleMult =
              card.textScale === 'sm' ? 0.84 : card.textScale === 'lg' ? 1.18 : 1;
            const headlineSize = Math.round(
              (card.role === 'hero'
                ? Math.max(22, Math.min(42, Math.round(card.rect.width * 0.052)))
                : Math.max(15, Math.min(24, Math.round(card.rect.width * 0.048)))) * scaleMult
            );
            const basePadX = Math.max(20, Math.round(card.rect.width * 0.058));
            const basePadY = Math.max(20, Math.round(card.rect.height * 0.072));
            const safePad = computeNotchSafePadding(card, snapshot.cards, basePadX, basePadY);
            const isCircle = card.shapeKind === 'circle';
            const align = isCircle ? 'center' : (card.textAlign ?? 'tl');

            const alignClasses =
              align === 'center'
                ? 'items-center justify-center text-center'
                : align === 'bl'
                  ? 'items-start justify-end text-left'
                  : align === 'split'
                    ? 'items-start justify-between text-left'
                    : 'items-start justify-start text-left';

            return (
              <g
                key={`${card.id}-${snapshot.animationRunId}`}
                data-testid={`studio-card-${card.slotId}`}
                className="cursor-pointer"
                style={cardGroupStyle}
                onMouseEnter={() => setHoveredCardId(card.id)}
                onMouseMove={(e) => {
                  if (hoverMode !== 'tilt' && hoverMode !== 'spotlight') return;
                  const svgEl = svgRef.current;
                  if (!svgEl) return;
                  const rect = svgEl.getBoundingClientRect();
                  if (rect.width <= 0 || rect.height <= 0) return;
                  const svgX = ((e.clientX - rect.left) / rect.width) * snapshot.canvasWidth;
                  const svgY = ((e.clientY - rect.top) / rect.height) * snapshot.canvasHeight;
                  const nx = Math.max(0, Math.min(1, (svgX - card.rect.left) / Math.max(1, card.rect.width)));
                  const ny = Math.max(0, Math.min(1, (svgY - card.rect.top) / Math.max(1, card.rect.height)));
                  setHoverPointer({ cardId: card.id, nx, ny });
                }}
                onMouseLeave={() => {
                  setHoveredCardId((prev) => (prev === card.id ? null : prev));
                  setHoverPointer((prev) => (prev?.cardId === card.id ? null : prev));
                }}
                onClick={(e) => {
                  if (!readOnly) handleCardClick(e, card);
                }}
                onDoubleClick={(e) => {
                  if (readOnly) return;
                  e.stopPropagation();
                  onSelectCards([card.id]);
                  setEditingCardId(card.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverCardId(card.id);
                }}
                onDragLeave={() => {
                  setDragOverCardId((prev) => (prev === card.id ? null : prev));
                }}
                onDrop={(e) => {
                  void handleCardDrop(e, card.id);
                }}
              >
                {/* Live GPU Backdrop Blur for Glassmorphism cards */}
                {isGlass && (
                  <g clipPath={`url(#studio-clip-${card.id})`} pointerEvents="none">
                    <foreignObject
                      x={card.rect.left}
                      y={card.rect.top}
                      width={card.rect.width}
                      height={card.rect.height}
                    >
                      <div
                        className="w-full h-full"
                        style={{
                          backdropFilter: 'blur(24px) saturate(150%)',
                          WebkitBackdropFilter: 'blur(24px) saturate(150%)',
                        }}
                      />
                    </foreignObject>
                  </g>
                )}

                {/* Base Vector Contour (Squircle / Cutout Path / Rounded Rect) */}
                {contourPath ? (
                  <path
                    d={contourPath}
                    transform={`translate(${card.rect.left} ${card.rect.top})`}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeW}
                    strokeDasharray={isDashedStroke ? '6 4' : undefined}
                    filter={shadowFilter}
                  />
                ) : (
                  <rect
                    x={card.rect.left}
                    y={card.rect.top}
                    width={card.rect.width}
                    height={card.rect.height}
                    rx={rx}
                    ry={rx}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeW}
                    strokeDasharray={isDashedStroke ? '6 4' : undefined}
                    filter={shadowFilter}
                  />
                )}

                {/* Optional Mesh Radial Glow */}
                {hasGradientFill && card.surfaceTreatment === 'mesh' && (
                  <g clipPath={`url(#studio-clip-${card.id})`} pointerEvents="none">
                    <rect
                      x={card.rect.left}
                      y={card.rect.top}
                      width={card.rect.width}
                      height={card.rect.height}
                      fill={`url(#studio-mesh-${card.id})`}
                    />
                  </g>
                )}

                {/* Optional Procedural Card Texture Pattern (#9) */}
                {card.pattern && card.pattern !== 'none' && (
                  <g clipPath={`url(#studio-clip-${card.id})`} pointerEvents="none">
                    <rect
                      x={card.rect.left}
                      y={card.rect.top}
                      width={card.rect.width}
                      height={card.rect.height}
                      fill={`url(#studio-pat-${card.id})`}
                    />
                  </g>
                )}

                {/* Clipped Live Looping Video Clip, Seamless Slideshow, or Framed Photo (Mockups render inside device bezel!) */}
                {!isMockup && card.videoUrl ? (
                  <g clipPath={`url(#studio-clip-${card.id})`} pointerEvents="none">
                    <foreignObject
                      x={card.rect.left}
                      y={card.rect.top}
                      width={card.rect.width}
                      height={card.rect.height}
                    >
                      <div className="relative w-full h-full overflow-hidden">
                        <video
                          data-testid={`card-video-media-${card.id}`}
                          src={card.videoUrl}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="w-full h-full block"
                          style={{
                            objectFit: card.mediaFit ?? 'cover',
                            objectPosition: `${card.mediaFocalX ?? 50}% ${card.mediaFocalY ?? 50}%`,
                          }}
                        />
                        {card.hasScrim !== false && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background:
                                'linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.22) 55%, rgba(0,0,0,0.70) 100%)',
                            }}
                          />
                        )}
                      </div>
                    </foreignObject>
                  </g>
                ) : !isMockup &&
                  ((card.images && card.images.length > 1) ||
                    (card.blockType === 'slideshow' &&
                      ((card.images && card.images.length > 0) || card.imageDataUrl)) ||
                    (card.imageDataUrl &&
                      (card.mediaFit === 'contain' ||
                        (card.mediaFocalX !== undefined && card.mediaFocalX !== 50) ||
                        (card.mediaFocalY !== undefined && card.mediaFocalY !== 50)))) ? (
                  <g clipPath={`url(#studio-clip-${card.id})`}>
                    <foreignObject
                      x={card.rect.left}
                      y={card.rect.top}
                      width={card.rect.width}
                      height={card.rect.height}
                    >
                      <CardSlideshowMedia
                        images={
                          card.images && card.images.length > 0
                            ? card.images
                            : card.imageDataUrl
                              ? [card.imageDataUrl]
                              : []
                        }
                        transition={card.slideshowTransition ?? 'crossfade'}
                        intervalSec={card.slideshowIntervalSec ?? 3.2}
                        hasScrim={card.hasScrim !== false}
                        showDots={!isEditing && !isMorphingLive}
                        mediaFit={card.mediaFit ?? 'cover'}
                        focalX={card.mediaFocalX ?? 50}
                        focalY={card.mediaFocalY ?? 50}
                        forcedIndex={
                          isMorphingLive && snapshot.motionSettings.syncSlideshows && morphFrame
                            ? morphFrame.beatIndex
                            : null
                        }
                      />
                    </foreignObject>
                  </g>
                ) : (
                  card.imageDataUrl &&
                  !isMockup && (
                    <g clipPath={`url(#studio-clip-${card.id})`} pointerEvents="none">
                      <image
                        href={card.imageDataUrl}
                        x={card.rect.left}
                        y={card.rect.top}
                        width={card.rect.width}
                        height={card.rect.height}
                        preserveAspectRatio="xMidYMid slice"
                      />
                      {card.hasScrim && (
                        <rect
                          x={card.rect.left}
                          y={card.rect.top}
                          width={card.rect.width}
                          height={card.rect.height}
                          fill="url(#studio-card-scrim)"
                        />
                      )}
                    </g>
                  )
                )}

                {/* Card Typography, Kicker, Icon & Live Inline Editor */}
                <g clipPath={`url(#studio-clip-${card.id})`}>
                  <foreignObject
                    x={card.rect.left}
                    y={card.rect.top}
                    width={card.rect.width}
                    height={card.rect.height}
                  >
                    <div
                      className={`w-full h-full flex flex-col ${alignClasses}`}
                      style={{
                        padding: `${safePad.padTop}px ${safePad.padRight}px ${safePad.padBottom}px ${safePad.padLeft}px`,
                        color: card.style.textColorHex,
                        fontFamily: fontSpec.bodyFamily,
                      }}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={card.text}
                          onChange={(e) => onUpdateCardText(card.id, e.target.value)}
                          onBlur={() => setEditingCardId(null)}
                          onClick={(e) => e.stopPropagation()}
                          placeholder="Line 1: Title — Line 2+: Body copy..."
                          className={`w-full h-full resize-none bg-transparent outline-none ${
                            align === 'center' ? 'text-center' : 'text-left'
                          }`}
                          style={{
                            color: card.style.textColorHex,
                            fontFamily: fontSpec.headingFamily,
                            fontSize: `${headlineSize}px`,
                            lineHeight: 1.25,
                            fontWeight: fontSpec.headingWeight,
                          }}
                        />
                      ) : (
                        <>
                          {/* Optional Eyebrow Kicker + Icon Badge */}
                          {(card.kicker?.trim() || (card.icon && card.icon !== 'none')) && (
                            <div
                              className={`flex items-center gap-2 mb-2.5 ${
                                align === 'center' ? 'justify-center' : 'justify-start'
                              }`}
                              style={{ opacity: 0.78 }}
                            >
                              {card.icon && card.icon !== 'none' && (
                                <span
                                  className="inline-flex items-center justify-center rounded-lg"
                                  style={{
                                    padding: '5px',
                                    backgroundColor: 'rgba(128,128,128,0.14)',
                                  }}
                                >
                                  <CardIcon icon={card.icon} size={Math.max(14, Math.round(headlineSize * 0.65))} />
                                </span>
                              )}
                              {card.kicker?.trim() && (
                                <span
                                  className="uppercase tracking-[0.12em] font-semibold"
                                  style={{
                                    fontSize: `${Math.max(10, Math.round(headlineSize * 0.36))}px`,
                                  }}
                                >
                                  {card.kicker.trim()}
                                </span>
                              )}
                            </div>
                          )}

                          <CardWidgetContent
                            card={card}
                            brandAccentHex={snapshot.brandAccentHex}
                            headlineSize={headlineSize}
                            align={align}
                            fontSpec={fontSpec}
                            onPickMedia={
                              readOnly
                                ? undefined
                                : (kind) => {
                                    pickerCardIdRef.current = card.id;
                                    if (kind === 'video') {
                                      cardVidPickerRef.current?.click();
                                    } else {
                                      cardImgPickerRef.current?.click();
                                    }
                                  }
                            }
                            morphPulse={
                              isMorphingLive && snapshot.motionSettings.animateMetrics && morphFrame
                                ? morphFrame.focusedSlotId === card.slotId
                                  ? 1
                                  : 0.65 + 0.35 * Math.sin(morphFrame.loopProgress * Math.PI * 2)
                                : 0
                            }
                          />
                        </>
                      )}
                    </div>
                  </foreignObject>
                </g>

                {/* Wave 4 (#11): Cursor-tracking Spotlight Specular Glow */}
                {isHoverActive && hoverMode === 'spotlight' && ptr && (
                  <g clipPath={`url(#studio-clip-${card.id})`} pointerEvents="none">
                    <radialGradient
                      id={`spotlight-${card.id}`}
                      cx={`${Math.round(ptr.nx * 100)}%`}
                      cy={`${Math.round(ptr.ny * 100)}%`}
                      r="55%"
                    >
                      <stop offset="0%" stopColor={snapshot.brandAccentHex} stopOpacity="0.22" />
                      <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.14" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </radialGradient>
                    <rect
                      x={card.rect.left}
                      y={card.rect.top}
                      width={card.rect.width}
                      height={card.rect.height}
                      fill={`url(#spotlight-${card.id})`}
                    />
                  </g>
                )}

                {/* Subtle Lock Indicator */}
                {card.locked && (
                  <g
                    transform={`translate(${card.rect.left + card.rect.width - 30}, ${card.rect.top + 12})`}
                    pointerEvents="none"
                  >
                    <rect width={20} height={20} rx={6} fill="rgba(15,23,42,0.72)" />
                    <foreignObject x={3} y={3} width={14} height={14}>
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                    </foreignObject>
                  </g>
                )}

                {/* Selection or Drop-to-Swap Highlight Ring */}
                {(isSelected || isDropTarget) && (
                  <>
                    {contourPath ? (
                      <path
                        d={contourPath}
                        transform={`translate(${card.rect.left} ${card.rect.top})`}
                        fill={isDropTarget ? 'rgba(37, 99, 235, 0.14)' : 'none'}
                        stroke={isDropTarget ? '#2563EB' : '#0EA5E9'}
                        strokeWidth={Math.max(2, 2.2 * uiScaleInv)}
                        strokeDasharray={isDropTarget ? '8 5' : undefined}
                        pointerEvents="none"
                      />
                    ) : (
                      <rect
                        x={card.rect.left}
                        y={card.rect.top}
                        width={card.rect.width}
                        height={card.rect.height}
                        rx={rx}
                        ry={rx}
                        fill={isDropTarget ? 'rgba(37, 99, 235, 0.14)' : 'none'}
                        stroke={isDropTarget ? '#2563EB' : '#0EA5E9'}
                        strokeWidth={Math.max(2, 2.2 * uiScaleInv)}
                        strokeDasharray={isDropTarget ? '8 5' : undefined}
                        pointerEvents="none"
                      />
                    )}
                  </>
                )}

                {/* Drag-to-Swap Handle Pill (visible cleanly on hover or selection) */}
                {!readOnly && (isHovered || isSelected) && !isEditing && (
                  <foreignObject
                    x={Math.max(8, card.rect.left + card.rect.width - 38 * uiScaleInv)}
                    y={Math.max(8, card.rect.top + 10)}
                    width={30 * uiScaleInv}
                    height={30 * uiScaleInv}
                  >
                    <div
                      draggable
                      title="Drag onto another card to swap contents"
                      data-testid={`card-drag-handle-${card.slotId}`}
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setDragSwapSourceId(card.id);
                        e.dataTransfer.setData('application/x-mosaika-card', card.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDragSwapSourceId(null);
                        setDragOverCardId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center justify-center rounded-md bg-zinc-950/75 text-white hover:bg-zinc-900 cursor-grab active:cursor-grabbing"
                      style={{
                        width: `${26 * uiScaleInv}px`,
                        height: `${26 * uiScaleInv}px`,
                      }}
                    >
                      <GripVertical
                        style={{ width: `${14 * uiScaleInv}px`, height: `${14 * uiScaleInv}px` }}
                      />
                    </div>
                  </foreignObject>
                )}
              </g>
            );
          })}

          {/* Pass 2: Living Canvas Diagonal Light Sweep (glides across glass/hero tiles during morph playback) */}
          {isMorphingLive && snapshot.motionSettings.lightSweep && morphFrame && (
            <g pointerEvents="none" data-testid="canvas-light-sweep">
              <defs>
                <linearGradient id="mosaika-live-sweep" x1="0" y1="0" x2="1" y2="0.4">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                  <stop offset="50%" stopColor="#FFFFFF" stopOpacity={isDarkTheme ? '0.11' : '0.26'} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <rect
                x={
                  -snapshot.canvasWidth * 0.4 +
                  morphFrame.sweepPhase * snapshot.canvasWidth * 1.8
                }
                y={0}
                width={snapshot.canvasWidth * 0.36}
                height={snapshot.canvasHeight}
                fill="url(#mosaika-live-sweep)"
                transform={`skewX(-18)`}
              />
            </g>
          )}

          {/* Subtle Film Grain Texture Overlay */}
          {snapshot.grainEnabled && (
            <rect
              x={0}
              y={0}
              width={snapshot.canvasWidth}
              height={snapshot.canvasHeight}
              filter="url(#studio-film-grain)"
              opacity={isDarkTheme ? 0.06 : 0.045}
              pointerEvents="none"
            />
          )}

          {/* Quiet Live Morph Beat Pill in top-left corner while playing in editor */}
          {isMorphingLive && !readOnly && morphFrame && (
            <foreignObject x={18} y={18} width={220 * uiScaleInv} height={42 * uiScaleInv} pointerEvents="none">
              <div
                data-testid="live-morph-beat-badge"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full shadow-md font-medium"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.76)',
                  color: '#FFFFFF',
                  backdropFilter: 'blur(10px)',
                  fontSize: `${Math.round(11 * uiScaleInv)}px`,
                }}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {choreographyBeats[morphFrame.beatIndex]?.label ?? `Beat ${morphFrame.beatIndex + 1}`} ·{' '}
                  {morphFrame.beatIndex + 1}/{choreographyBeats.length}
                </span>
              </div>
            </foreignObject>
          )}

          {/* Swiss Grid Lattice Overlay */}
          {showGridOverlay && bentoOverlays?.lattice && (
            <g pointerEvents="none" data-testid="studio-swiss-grid-overlay">
              {bentoOverlays.lattice.colBands.map((band) => (
                <g key={`sc-${band.index}`}>
                  <rect
                    x={band.start}
                    y={bentoOverlays.doc.anchorRect.top}
                    width={band.size}
                    height={bentoOverlays.doc.anchorRect.height}
                    fill={isDarkTheme ? 'rgba(244, 63, 94, 0.09)' : 'rgba(244, 63, 94, 0.055)'}
                    stroke={isDarkTheme ? 'rgba(244, 63, 94, 0.22)' : 'rgba(244, 63, 94, 0.16)'}
                    strokeWidth={1}
                  />
                  <text
                    x={band.start + band.size / 2}
                    y={Math.max(14, bentoOverlays.doc.anchorRect.top - 8)}
                    textAnchor="middle"
                    fontSize={badgeFontPx}
                    fontFamily="monospace"
                    fill={isDarkTheme ? 'rgba(251, 113, 133, 0.8)' : 'rgba(225, 29, 72, 0.7)'}
                  >
                    {band.index + 1}
                  </text>
                </g>
              ))}
              {bentoOverlays.lattice.rowBands.map((band) => (
                <rect
                  key={`sr-${band.index}`}
                  x={bentoOverlays.doc.anchorRect.left}
                  y={band.start}
                  width={bentoOverlays.doc.anchorRect.width}
                  height={band.size}
                  fill="none"
                  stroke={isDarkTheme ? 'rgba(56, 189, 248, 0.22)' : 'rgba(37, 99, 235, 0.18)'}
                  strokeWidth={1}
                  strokeDasharray="5 5"
                />
              ))}
            </g>
          )}

          {/* Direct On-Canvas Interactive Split-Gutter Handles */}
          {bentoOverlays &&
            bentoOverlays.handles.map((handle) => {
              const isDraggingThis = draggingGutter?.nodeId === handle.nodeId;
              const isHoveredThis = hoveredGutterId === handle.nodeId;
              const showVisual = isDraggingThis || isHoveredThis;
              const g = bentoOverlays.doc.params.gutterPt;

              if (handle.axis === 'vertical') {
                const centerX = handle.gutterRect.left + handle.gutterRect.width / 2;
                const hitW = Math.max(handle.gutterRect.width, 18 * uiScaleInv);
                const availW = Math.max(0, handle.parentRect.width - g);
                const w1 = Math.round(availW * handle.ratio);
                const w2 = Math.round(availW - w1);
                const midY = handle.gutterRect.top + handle.gutterRect.height / 2;

                return (
                  <g
                    key={`sg-${handle.nodeId}`}
                    className={handle.locked ? 'cursor-not-allowed' : 'cursor-col-resize'}
                    onMouseEnter={() => setHoveredGutterId(handle.nodeId)}
                    onMouseLeave={() => setHoveredGutterId(null)}
                    onPointerDown={(e) => handleGutterDown(e, handle, g)}
                    onPointerMove={handleGutterMove}
                    onPointerUp={handleGutterUp}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (!handle.locked) {
                        onResizeSplit(handle.nodeId, 0.5, true, true);
                      }
                    }}
                  >
                    <rect
                      x={centerX - hitW / 2}
                      y={handle.gutterRect.top}
                      width={hitW}
                      height={handle.gutterRect.height}
                      fill="transparent"
                    />
                    {showVisual && (
                      <g pointerEvents="none">
                        <line
                          x1={centerX}
                          y1={handle.gutterRect.top + 6}
                          x2={centerX}
                          y2={handle.gutterRect.top + handle.gutterRect.height - 6}
                          stroke={handle.locked ? '#D97706' : '#0EA5E9'}
                          strokeWidth={(isDraggingThis ? 3 : 2) * uiScaleInv}
                          strokeDasharray={handle.locked ? '6 4' : undefined}
                        />
                        <rect
                          x={centerX - 4.5 * uiScaleInv}
                          y={midY - 22 * uiScaleInv}
                          width={9 * uiScaleInv}
                          height={44 * uiScaleInv}
                          rx={4.5 * uiScaleInv}
                          fill={handle.locked ? '#D97706' : '#0EA5E9'}
                          stroke="#FFFFFF"
                          strokeWidth={1.5 * uiScaleInv}
                        />
                        {isDraggingThis && !handle.locked && (
                          <g>
                            <rect
                              x={centerX - 72 * uiScaleInv}
                              y={midY - 52 * uiScaleInv}
                              width={144 * uiScaleInv}
                              height={24 * uiScaleInv}
                              rx={6 * uiScaleInv}
                              fill="#09090B"
                            />
                            <text
                              x={centerX}
                              y={midY - 36 * uiScaleInv}
                              textAnchor="middle"
                              fontSize={badgeFontPx}
                              fontFamily="monospace"
                              fontWeight={600}
                              fill="#FFFFFF"
                            >
                              {w1} | {w2}px · {formatHarmonicBadge(handle.ratio)}
                            </text>
                          </g>
                        )}
                      </g>
                    )}
                  </g>
                );
              }

              const centerY = handle.gutterRect.top + handle.gutterRect.height / 2;
              const hitH = Math.max(handle.gutterRect.height, 18 * uiScaleInv);
              const availH = Math.max(0, handle.parentRect.height - g);
              const h1 = Math.round(availH * handle.ratio);
              const h2 = Math.round(availH - h1);
              const midX = handle.gutterRect.left + handle.gutterRect.width / 2;

              return (
                <g
                  key={`sg-${handle.nodeId}`}
                  className={handle.locked ? 'cursor-not-allowed' : 'cursor-row-resize'}
                  onMouseEnter={() => setHoveredGutterId(handle.nodeId)}
                  onMouseLeave={() => setHoveredGutterId(null)}
                  onPointerDown={(e) => handleGutterDown(e, handle, g)}
                  onPointerMove={handleGutterMove}
                  onPointerUp={handleGutterUp}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!handle.locked) {
                      onResizeSplit(handle.nodeId, 0.5, true, true);
                    }
                  }}
                >
                  <rect
                    x={handle.gutterRect.left}
                    y={centerY - hitH / 2}
                    width={handle.gutterRect.width}
                    height={hitH}
                    fill="transparent"
                  />
                  {showVisual && (
                    <g pointerEvents="none">
                      <line
                        x1={handle.gutterRect.left + 6}
                        y1={centerY}
                        x2={handle.gutterRect.left + handle.gutterRect.width - 6}
                        y2={centerY}
                        stroke={handle.locked ? '#D97706' : '#0EA5E9'}
                        strokeWidth={(isDraggingThis ? 3 : 2) * uiScaleInv}
                        strokeDasharray={handle.locked ? '6 4' : undefined}
                      />
                      <rect
                        x={midX - 22 * uiScaleInv}
                        y={centerY - 4.5 * uiScaleInv}
                        width={44 * uiScaleInv}
                        height={9 * uiScaleInv}
                        rx={4.5 * uiScaleInv}
                        fill={handle.locked ? '#D97706' : '#0EA5E9'}
                        stroke="#FFFFFF"
                        strokeWidth={1.5 * uiScaleInv}
                      />
                      {isDraggingThis && !handle.locked && (
                        <g>
                          <rect
                            x={midX - 72 * uiScaleInv}
                            y={centerY - 34 * uiScaleInv}
                            width={144 * uiScaleInv}
                            height={24 * uiScaleInv}
                            rx={6 * uiScaleInv}
                            fill="#09090B"
                          />
                          <text
                            x={midX}
                            y={centerY - 18 * uiScaleInv}
                            textAnchor="middle"
                            fontSize={badgeFontPx}
                            fontFamily="monospace"
                            fontWeight={600}
                            fill="#FFFFFF"
                          >
                            {h1} | {h2}px · {formatHarmonicBadge(handle.ratio)}
                          </text>
                        </g>
                      )}
                    </g>
                  )}
                </g>
              );
            })}
        </svg>

        {/* Welcoming Blank Artboard Start State (Spatial Canvas Phase A) */}
        {snapshot.cards.length === 0 && (
          <div
            data-testid="blank-artboard-state"
            className="absolute inset-0 flex flex-col items-center justify-center text-center p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-7 py-6 rounded-2xl max-w-sm shadow-lg flex flex-col items-center gap-4"
              style={{
                backgroundColor: isDarkTheme
                  ? 'rgba(20, 22, 27, 0.88)'
                  : 'rgba(255, 255, 255, 0.90)',
                backdropFilter: 'blur(20px)',
                border: `1px solid ${isDarkTheme ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.09)'}`,
                color: isDarkTheme ? '#F4F4F5' : '#18181B',
              }}
            >
              <div>
                <h2 className="font-semibold text-[16px] tracking-tight">
                  Start your Bento Artboard
                </h2>
                <p
                  className="text-[12px] mt-1 leading-relaxed"
                  style={{ color: isDarkTheme ? '#9CA3AF' : '#64748B' }}
                >
                  Build card by card with automatic Swiss alignment, or jump in with a template.
                </p>
              </div>

              <button
                type="button"
                data-testid="blank-btn-add-card"
                onClick={onAddCard}
                className="w-full h-10 px-5 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 shadow-sm"
                style={{
                  backgroundColor: isDarkTheme ? '#F4F4F5' : '#18181B',
                  color: isDarkTheme ? '#111216' : '#FFFFFF',
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Add a card</span>
              </button>

              <div className="w-full grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="blank-btn-templates"
                  onClick={() => onOpenTemplates('showcases')}
                  className="h-9 px-3 rounded-xl text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors hover:opacity-85"
                  style={{
                    backgroundColor: isDarkTheme
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(15,23,42,0.05)',
                    color: isDarkTheme ? '#F4F4F5' : '#18181B',
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: snapshot.brandAccentHex }} />
                  <span>Templates</span>
                </button>
                <button
                  type="button"
                  data-testid="blank-btn-notes"
                  onClick={() => onOpenTemplates('notes')}
                  className="h-9 px-3 rounded-xl text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors hover:opacity-85"
                  style={{
                    backgroundColor: isDarkTheme
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(15,23,42,0.05)',
                    color: isDarkTheme ? '#F4F4F5' : '#18181B',
                  }}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Paste Notes</span>
                </button>
              </div>
            </div>
          </div>
        )}
        <input
          ref={cardImgPickerRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handlePickedImageInput(e)}
        />
        <input
          ref={cardVidPickerRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={handlePickedVideoInput}
        />
      </div>
  );

  if (embeddedInWhiteboard) {
    return artboardFrame;
  }

  return (
    <div
      ref={stageRef}
      className="relative flex-1 min-w-0 h-full flex flex-col items-center justify-center overflow-hidden select-none pb-12"
      style={{
        backgroundColor: isDarkTheme ? '#090A0D' : '#EEF0F4',
      }}
      onClick={() => {
        setEditingCardId(null);
        onSelectCards([]);
      }}
    >
      {titleHeader}
      {artboardFrame}
      {/* Floating Bottom Dock Slot */}
      {children}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Maximize2, Minus, Monitor, Palette, Plus, Scissors, Smartphone } from 'lucide-react';
import type { RectPt } from '@bento/contract';
import {
  computeSmartSnapRect,
  evaluateCardAtTime,
  type StageSnapGuide,
} from '../stageTimeline.js';
import type { StudioSnapshot } from '../studioHost.js';
import {
  computeBackdropPalette,
  getFontPairing,
} from '../visualCraft.js';
import { CardIcon } from './CardIcon.js';
import { CardSlideshowMedia } from './CardSlideshowMedia.js';
import { CardWidgetContent } from './CardWidgetContent.js';

function hexToRgba(hex: string, transparency: number): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) || 0;
  const g = Number.parseInt(clean.slice(2, 4), 16) || 0;
  const b = Number.parseInt(clean.slice(4, 6), 16) || 0;
  const alpha = Math.max(0, Math.min(1, 1 - transparency));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
}

export interface MotionStageCanvasProps {
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  liveTimeSec: number;
  fitSignal?: number;
  onSelectCards: (cardIds: string[]) => void;
  onUpdateCardText: (cardId: string, text: string) => void;
  onAddCardImages: (cardId: string, imageDataUrls: string[]) => void;
  onSetCardVideo: (cardId: string, videoUrl: string, videoName?: string) => void;
  onTransformCard: (cardId: string, rect: RectPt, recordUndo: boolean) => void;
  onAddFreeCard: (placement: 'center' | 'left' | 'right' | 'top' | 'bottom') => void;
  onImportWorkspaceFile?: (rawJson: string, fileName: string) => void;
  onOpenExamples?: () => void;
  onOpenBrandKit?: () => void;
  onToggleClipPreview: () => void;
}

type ResizeHandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragSession {
  cardId: string;
  mode: 'move' | 'resize';
  handle?: ResizeHandleDir;
  startClientX: number;
  startClientY: number;
  origRect: RectPt;
  groupOrigRects?: Record<string, RectPt>;
  hasRecordedUndo: boolean;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read dropped image.'));
    reader.readAsDataURL(file);
  });
}

export function MotionStageCanvas({
  snapshot,
  isDarkTheme,
  liveTimeSec,
  fitSignal = 0,
  onSelectCards,
  onUpdateCardText,
  onAddCardImages,
  onSetCardVideo,
  onTransformCard,
  onAddFreeCard,
  onImportWorkspaceFile,
  onOpenExamples,
  onOpenBrandKit,
  onToggleClipPreview,
}: MotionStageCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imagePickerRef = useRef<HTMLInputElement | null>(null);
  const videoPickerRef = useRef<HTMLInputElement | null>(null);
  const pickerTargetCardIdRef = useRef<string | null>(null);
  const [zoom, setZoom] = useState(0.56);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [activeGuides, setActiveGuides] = useState<StageSnapGuide[]>([]);
  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const cardDragRef = useRef<DragSession | null>(null);

  const stageW = snapshot.canvasWidth;
  const stageH = snapshot.canvasHeight;
  const outerMargin = Math.max(0, snapshot.canvasPadding);
  const gutterPt = snapshot.activeDoc?.params.gutterPt ?? 16;
  const fontSpec = useMemo(() => getFontPairing(snapshot.fontPairing), [snapshot.fontPairing]);
  const backdropPalette = useMemo(
    () => computeBackdropPalette(snapshot.brandAccentHex, isDarkTheme),
    [snapshot.brandAccentHex, isDarkTheme]
  );

  // Fit Stage with generous pasteboard breathing room so off-stage cards around the Artboard are visible!
  const fitStageToView = useCallback(
    (includeOffStage = true) => {
      const el = viewportRef.current;
      if (!el) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw < 80 || vh < 80) return;

      // Include a comfortable pasteboard border around the Artboard so users immediately see off-stage space
      let minX = includeOffStage ? -Math.round(stageW * 0.24) : 0;
      let maxX = includeOffStage ? Math.round(stageW * 1.24) : stageW;
      let minY = includeOffStage ? -Math.round(stageH * 0.16) : 0;
      let maxY = includeOffStage ? Math.round(stageH * 1.16) : stageH;

      if (includeOffStage) {
        for (const c of snapshot.cards) {
          const p = evaluateCardAtTime(c, liveTimeSec, stageW, stageH);
          minX = Math.min(minX, p.x - 40);
          maxX = Math.max(maxX, p.x + p.width + 40);
          minY = Math.min(minY, p.y - 40);
          maxY = Math.max(maxY, p.y + p.height + 40);
        }
      }

      const contentW = Math.max(stageW, maxX - minX);
      const contentH = Math.max(stageH, maxY - minY);
      const nextZoom = Math.max(
        0.18,
        Math.min(0.95, Math.min((vw - 72) / contentW, (vh - 72) / contentH))
      );
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      setZoom(nextZoom);
      setPan({
        x: Math.round(vw / 2 - centerX * nextZoom),
        y: Math.round(vh / 2 - centerY * nextZoom),
      });
    },
    [liveTimeSec, snapshot.cards, stageH, stageW]
  );

  // Initial fit on mount & when Artboard dimensions or explicit fitSignal change
  const didInitialFitRef = useRef(false);
  useEffect(() => {
    const id = window.setTimeout(() => {
      fitStageToView(true);
      didInitialFitRef.current = true;
    }, 30);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageW, stageH, fitSignal]);

  // Track Spacebar for hand-panning (only when not editing text)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.code === 'KeyH') {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Evaluate every card's live pose at `liveTimeSec`
  const evaluatedCards = useMemo(() => {
    return [...snapshot.cards]
      .sort((a, b) => a.zOrderIndex - b.zOrderIndex)
      .map((card) => ({
        card,
        pose: evaluateCardAtTime(card, liveTimeSec, stageW, stageH),
      }));
  }, [liveTimeSec, snapshot.cards, stageH, stageW]);

  const selectedSet = useMemo(() => new Set(snapshot.selectedCardIds), [snapshot.selectedCardIds]);

  // Global pointer move/up for smooth card drag, 8-handle resize & canvas pan
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (panDragRef.current) {
        const dx = e.clientX - panDragRef.current.startClientX;
        const dy = e.clientY - panDragRef.current.startClientY;
        setPan({
          x: panDragRef.current.origPanX + dx,
          y: panDragRef.current.origPanY + dy,
        });
        return;
      }

      const sess = cardDragRef.current;
      if (!sess) return;

      const dx = (e.clientX - sess.startClientX) / zoom;
      const dy = (e.clientY - sess.startClientY) / zoom;
      const o = sess.origRect;

      let candidate: RectPt = { ...o };
      if (sess.mode === 'move') {
        candidate = {
          left: o.left + dx,
          top: o.top + dy,
          width: o.width,
          height: o.height,
        };
      } else if (sess.handle) {
        const h = sess.handle;
        let left = o.left;
        let top = o.top;
        let width = o.width;
        let height = o.height;
        if (h.includes('e')) width = Math.max(80, o.width + dx);
        if (h.includes('s')) height = Math.max(80, o.height + dy);
        if (h.includes('w')) {
          const nextW = Math.max(80, o.width - dx);
          left = o.left + (o.width - nextW);
          width = nextW;
        }
        if (h.includes('n')) {
          const nextH = Math.max(80, o.height - dy);
          top = o.top + (o.height - nextH);
          height = nextH;
        }
        candidate = { left, top, width, height };
      }

      const movedIds = sess.groupOrigRects ? new Set(Object.keys(sess.groupOrigRects)) : new Set([sess.cardId]);
      const otherRects: RectPt[] = evaluatedCards
        .filter((item) => !movedIds.has(item.card.id))
        .map((item) => ({
          left: item.pose.x,
          top: item.pose.y,
          width: item.pose.width,
          height: item.pose.height,
        }));

      const snapped = computeSmartSnapRect(
        candidate,
        otherRects,
        stageW,
        stageH,
        outerMargin,
        gutterPt,
        snapshot.snapToGrid,
        sess.mode,
        12
      );

      setActiveGuides(snapped.guides);
      const recordUndo = !sess.hasRecordedUndo;
      sess.hasRecordedUndo = true;
      const snapDx = snapped.rect.left - o.left;
      const snapDy = snapped.rect.top - o.top;
      if (sess.mode === 'move' && sess.groupOrigRects && Object.keys(sess.groupOrigRects).length > 1) {
        let first = true;
        for (const [id, orig] of Object.entries(sess.groupOrigRects)) {
          onTransformCard(
            id,
            { left: orig.left + snapDx, top: orig.top + snapDy, width: orig.width, height: orig.height },
            recordUndo && first
          );
          first = false;
        }
      } else {
        onTransformCard(sess.cardId, snapped.rect, recordUndo);
      }
    };

    const onPointerUp = () => {
      panDragRef.current = null;
      cardDragRef.current = null;
      setActiveGuides([]);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    evaluatedCards,
    gutterPt,
    onTransformCard,
    outerMargin,
    snapshot.snapToGrid,
    stageH,
    stageW,
    zoom,
  ]);

  const handleViewportWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      const nextZoom = Math.max(0.16, Math.min(1.8, zoom * factor));
      const worldX = (mx - pan.x) / zoom;
      const worldY = (my - pan.y) / zoom;
      setZoom(nextZoom);
      setPan({
        x: Math.round(mx - worldX * nextZoom),
        y: Math.round(my - worldY * nextZoom),
      });
    } else {
      setPan((prev) => ({
        x: prev.x - e.deltaX,
        y: prev.y - e.deltaY,
      }));
    }
  };

  const handleViewportPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || spacePressed || e.target === viewportRef.current) {
      if (e.button === 0 && !spacePressed) {
        setEditingCardId(null);
        onSelectCards([]);
      }
      panDragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
    }
  };

  const handleCardDrop = async (e: React.DragEvent, cardId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverCardId(null);
    const files = Array.from(e.dataTransfer.files);
    const videoFile = files.find((f) => f.type.startsWith('video/'));
    if (videoFile) {
      const objUrl = URL.createObjectURL(videoFile);
      onSetCardVideo(cardId, objUrl, videoFile.name);
      return;
    }
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      const urls = await Promise.all(imageFiles.map(readFileAsDataUrl));
      onAddCardImages(cardId, urls);
    }
  };

  const triggerCardMediaPicker = (cardId: string, kind: 'image' | 'video') => {
    pickerTargetCardIdRef.current = cardId;
    if (kind === 'video') {
      videoPickerRef.current?.click();
    } else {
      imagePickerRef.current?.click();
    }
  };

  const handlePickedImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const cardId = pickerTargetCardIdRef.current;
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!cardId || files.length === 0) return;
    const urls = await Promise.all(files.map(readFileAsDataUrl));
    onAddCardImages(cardId, urls);
  };

  const handlePickedVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cardId = pickerTargetCardIdRef.current;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!cardId || !file) return;
    const objUrl = URL.createObjectURL(file);
    onSetCardVideo(cardId, objUrl, file.name);
  };

  const artboardBgStyle: React.CSSProperties =
    snapshot.backdrop === 'aurora' || snapshot.backdrop === 'dusk'
      ? {
          backgroundColor: backdropPalette.baseBg,
          backgroundImage: `radial-gradient(circle at 18% 18%, ${backdropPalette.blobA}, transparent 55%), radial-gradient(circle at 84% 24%, ${backdropPalette.blobB}, transparent 52%), radial-gradient(circle at 52% 88%, ${backdropPalette.blobC}, transparent 58%)`,
        }
      : snapshot.backdrop === 'dots'
        ? {
            backgroundColor: backdropPalette.baseBg,
            backgroundImage: `radial-gradient(${backdropPalette.dotColor} 1.4px, transparent 1.4px)`,
            backgroundSize: '20px 20px',
          }
        : snapshot.backdrop === 'photo' && snapshot.backdropImageUrl
          ? {
              backgroundImage: `url(${snapshot.backdropImageUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : { backgroundColor: snapshot.canvasBgHex };

  const clipToStage = snapshot.stagePlaying || snapshot.stageClipPreview;
  const pasteboardBg = isDarkTheme ? '#08090C' : '#E8EBF1';
  const dotColor = isDarkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.11)';
  const pillBg = isDarkTheme ? 'rgba(20,22,29,0.92)' : 'rgba(255,255,255,0.94)';
  const pillBorder = isDarkTheme ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)';
  const pillFg = isDarkTheme ? '#E4E4E7' : '#18181B';
  const pillMuted = isDarkTheme ? '#9CA3AF' : '#64748B';

  const resizeHandles: Array<{ dir: ResizeHandleDir; style: React.CSSProperties; cursor: string }> =
    [
      { dir: 'nw', style: { top: -5, left: -5 }, cursor: 'nwse-resize' },
      { dir: 'n', style: { top: -5, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
      { dir: 'ne', style: { top: -5, right: -5 }, cursor: 'nesw-resize' },
      { dir: 'e', style: { top: '50%', right: -5, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
      { dir: 'se', style: { bottom: -5, right: -5 }, cursor: 'nwse-resize' },
      { dir: 's', style: { bottom: -5, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
      { dir: 'sw', style: { bottom: -5, left: -5 }, cursor: 'nesw-resize' },
      { dir: 'w', style: { top: '50%', left: -5, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
    ];

  return (
    <div
      ref={viewportRef}
      data-testid="motion-stage-canvas"
      onWheel={handleViewportWheel}
      onPointerDown={handleViewportPointerDown}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        const files = Array.from(e.dataTransfer.files);
        const wsFile = files.find((f) => f.name.endsWith('.mosaika') || f.type === 'application/json');
        if (wsFile && onImportWorkspaceFile) {
          e.preventDefault();
          e.stopPropagation();
          void wsFile.text().then((raw) => onImportWorkspaceFile(raw, wsFile.name));
        }
      }}
      className="relative flex-1 min-w-0 h-full overflow-hidden select-none"
      style={{
        backgroundColor: pasteboardBg,
        backgroundImage: `radial-gradient(${dotColor} 1.25px, transparent 1.25px)`,
        backgroundSize: `${Math.max(14, Math.round(28 * zoom))}px ${Math.max(14, Math.round(28 * zoom))}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
        cursor: spacePressed ? 'grab' : 'default',
      }}
    >
      <input
        ref={imagePickerRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => void handlePickedImage(e)}
      />
      <input
        ref={videoPickerRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handlePickedVideo}
      />

      {/* Optional 390px Mobile Responsive Preview Overlay */}
      {mobilePreview ? (
        <div
          data-testid="stage-mobile-preview"
          className="w-full h-full flex flex-col items-center justify-center p-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-2 px-1 text-[11px] font-mono w-[390px]" style={{ color: pillMuted }}>
            <span className="font-semibold" style={{ color: pillFg }}>Mobile Preview · 390px</span>
            <span>{snapshot.cards.length} cards</span>
          </div>
          <div
            className="w-[390px] max-h-[calc(100%-56px)] rounded-[38px] p-2.5 flex flex-col overflow-hidden shadow-2xl"
            style={{ backgroundColor: '#18181B' }}
          >
            <div className="w-24 h-3.5 rounded-full bg-black/80 mx-auto mb-2 shrink-0" />
            <div className="flex-1 overflow-y-auto rounded-[28px] p-3.5 space-y-3" style={artboardBgStyle}>
              {evaluatedCards.map(({ card }) => (
                <div
                  key={card.id}
                  onClick={() => onSelectCards([card.id])}
                  className="rounded-2xl p-4 overflow-hidden cursor-pointer shadow-sm"
                  style={{
                    backgroundColor: card.style.fillHex ?? '#FFFFFF',
                    color: card.style.textColorHex,
                    minHeight: card.role === 'hero' ? 160 : 120,
                  }}
                >
                  <CardWidgetContent
                    card={card}
                    brandAccentHex={snapshot.brandAccentHex}
                    fontSpec={fontSpec}
                    headlineSize={card.role === 'hero' ? 22 : 16}
                    align={card.textAlign ?? 'tl'}
                    onPickMedia={(kind) => triggerCardMediaPicker(card.id, kind)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
      /* Transformed World Space: Single Artboard + Infinite Pasteboard Cards */
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          width: stageW,
          height: stageH,
        }}
      >
        {/* Top Stage Badge Header */}
        <div
          className="absolute flex items-center justify-between pointer-events-none"
          style={{ left: 0, top: -38, width: stageW }}
        >
          <div className="flex items-center gap-2">
            <span
              className="px-2.5 py-1 rounded-full text-[13px] font-semibold tracking-tight"
              style={{
                backgroundColor: snapshot.brandAccentHex,
                color: '#FFFFFF',
              }}
            >
              STAGE
            </span>
            <span
              className="text-[14px] font-mono font-medium"
              style={{ color: isDarkTheme ? '#A1A1AA' : '#475569' }}
            >
              {stageW} × {stageH} px · Outer Margin {outerMargin}px
            </span>
          </div>
          <span
            className="text-[13px] font-mono"
            style={{ color: isDarkTheme ? '#71717A' : '#64748B' }}
          >
            {evaluatedCards.filter((c) => c.pose.isOnStage).length} on stage ·{' '}
            {evaluatedCards.filter((c) => !c.pose.isOnStage).length} off-stage
          </span>
        </div>

        {/* Single Artboard Surface (The Camera Frame) */}
        <div
          data-testid="stage-artboard-frame"
          onPointerDown={(e) => {
            e.stopPropagation();
            setEditingCardId(null);
            onSelectCards([]);
          }}
          className="absolute inset-0 rounded-[2px]"
          style={{
            ...artboardBgStyle,
            boxShadow: isDarkTheme
              ? '0 36px 100px rgba(0,0,0,0.72), 0 0 0 2px rgba(255,255,255,0.16)'
              : '0 28px 80px rgba(15,23,42,0.16), 0 0 0 2px rgba(15,23,42,0.12)',
          }}
        >
          {/* Consistent Outer Safe Margin Frame Guide (always respects user's outer margin!) */}
          {!clipToStage && outerMargin > 0 && (
            <div
              data-testid="stage-outer-margin-guide"
              className="absolute pointer-events-none"
              style={{
                left: outerMargin,
                top: outerMargin,
                right: outerMargin,
                bottom: outerMargin,
                border: `1.5px dashed ${
                  isDarkTheme ? 'rgba(255,255,255,0.16)' : 'rgba(37,99,235,0.22)'
                }`,
                borderRadius: 12,
              }}
            />
          )}

          {/* Friendly Empty Stage Quick-Start Card */}
          {snapshot.cards.length === 0 && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center p-12 text-center"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div
                className="max-w-[600px] rounded-3xl p-8 space-y-5 shadow-xl"
                style={{
                  backgroundColor: isDarkTheme ? 'rgba(20,22,29,0.88)' : 'rgba(255,255,255,0.92)',
                  border: `1px solid ${pillBorder}`,
                  backdropFilter: 'blur(16px)',
                }}
              >
                <div>
                  <h2
                    className="text-[26px] font-semibold tracking-tight"
                    style={{ color: pillFg }}
                  >
                    Start from an Example or Build from Scratch
                  </h2>
                  <p className="text-[15px] mt-2 leading-relaxed" style={{ color: pillMuted }}>
                    Explore 4 flagship showcase projects (launch reel, brand book, pitch deck, web grid),
                    add your own cards, or drop a <code>.mosaika</code> file anywhere here.
                  </p>
                </div>

                <div className="flex items-center justify-center gap-3 flex-wrap">
                  {onOpenExamples && (
                    <button
                      type="button"
                      data-testid="stage-empty-open-examples"
                      onClick={onOpenExamples}
                      className="h-11 px-5 rounded-xl text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: snapshot.brandAccentHex, color: '#FFFFFF' }}
                    >
                      <FolderOpen className="w-4 h-4" />
                      <span>Explore 4 Examples</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="stage-empty-add-card"
                    onClick={() => onAddFreeCard('center')}
                    className="h-11 px-5 rounded-xl text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    style={{
                      backgroundColor: isDarkTheme ? '#232631' : '#F1F5F9',
                      color: pillFg,
                      border: `1px solid ${pillBorder}`,
                    }}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add First Card</span>
                  </button>

                  {onOpenBrandKit && (
                    <button
                      type="button"
                      data-testid="stage-empty-brand-kit"
                      onClick={onOpenBrandKit}
                      className="h-11 px-5 rounded-xl text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                      style={{
                        backgroundColor: isDarkTheme ? '#232631' : '#F1F5F9',
                        color: pillFg,
                        border: `1px solid ${pillBorder}`,
                      }}
                    >
                      <Palette className="w-4 h-4" style={{ color: snapshot.brandAccentHex }} />
                      <span>Brand Kit</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Cards Layer — clipped to Artboard when Playing/ClipPreview, or visible across infinite pasteboard when editing! */}
        <div
          className="absolute inset-0"
          style={{
            overflow: clipToStage ? 'hidden' : 'visible',
            pointerEvents: 'none',
          }}
        >
          {evaluatedCards.map(({ card, pose }) => {
            const isSelected = selectedSet.has(card.id);
            const isEditing = editingCardId === card.id;
            const isDragOver = dragOverCardId === card.id;
            const isMockup = card.blockType === 'mockup' || card.blockType === 'logo';
            const radiusPx = Math.round(card.cornerAdjustment * Math.min(pose.width, pose.height));
            const isGlass =
              card.surfaceTreatment === 'glass' &&
              ((!card.imageDataUrl && !card.videoUrl) || isMockup);

            const baseBg: React.CSSProperties = isGlass
              ? {
                  backgroundColor: isDarkTheme
                    ? 'rgba(22,24,31,0.58)'
                    : 'rgba(255,255,255,0.74)',
                  backdropFilter: 'blur(22px) saturate(145%)',
                  WebkitBackdropFilter: 'blur(22px) saturate(145%)',
                  border: isDarkTheme
                    ? '1.5px solid rgba(255,255,255,0.16)'
                    : '1.5px solid rgba(255,255,255,0.9)',
                }
              : card.surfaceTreatment === 'mesh'
                ? {
                    backgroundColor: card.style.fillHex ?? snapshot.brandAccentHex,
                    backgroundImage: `radial-gradient(circle at 18% 20%, rgba(255,255,255,0.24), transparent 55%), radial-gradient(circle at 86% 84%, rgba(0,0,0,0.22), transparent 56%)`,
                    border:
                      card.style.borderColorHex && card.style.borderWeightPt > 0
                        ? `1px solid ${hexToRgba(card.style.borderColorHex, card.style.borderTransparency)}`
                        : 'none',
                  }
                : {
                    backgroundColor: card.style.fillHex ?? '#FFFFFF',
                    border:
                      card.style.borderColorHex && card.style.borderWeightPt > 0
                        ? `1px solid ${hexToRgba(card.style.borderColorHex, card.style.borderTransparency)}`
                        : 'none',
                  };

            const effectiveOpacity = pose.isOnStage
              ? pose.opacity
              : Math.max(0.28, pose.opacity * 0.62);

            const align = card.textAlign ?? 'tl';
            const alignClasses =
              align === 'center'
                ? 'items-center justify-center text-center'
                : align === 'bl'
                  ? 'items-start justify-end text-left'
                  : align === 'split'
                    ? 'items-start justify-between text-left'
                    : 'items-start justify-start text-left';

            const scaleMult =
              card.textScale === 'sm' ? 0.84 : card.textScale === 'lg' ? 1.18 : 1;
            const headlineSize = Math.round(
              (card.role === 'hero'
                ? Math.max(22, Math.min(44, Math.round(pose.width * 0.052)))
                : Math.max(15, Math.min(26, Math.round(pose.width * 0.048)))) * scaleMult
            );
            const padX = Math.max(18, Math.round(pose.width * 0.058));
            const padY = Math.max(18, Math.round(pose.height * 0.072));
            const textColor =
              (card.imageDataUrl || card.videoUrl) && !isMockup && card.hasScrim !== false
                ? '#FFFFFF'
                : card.style.textColorHex;

            return (
              <div
                key={card.id}
                data-testid={`stage-card-${card.slotId}`}
                style={{
                  position: 'absolute',
                  left: pose.x,
                  top: pose.y,
                  width: pose.width,
                  height: pose.height,
                  opacity: effectiveOpacity,
                  transform: `scale(${pose.scale}) rotate(${pose.rotation}deg)`,
                  transformOrigin: 'center center',
                  pointerEvents: 'auto',
                  zIndex: isSelected ? 40 : card.zOrderIndex + 1,
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || spacePressed || isEditing) return;
                  e.stopPropagation();
                  let nextSelection: string[];
                  if (e.shiftKey) {
                    nextSelection = selectedSet.has(card.id)
                      ? snapshot.selectedCardIds.filter((id) => id !== card.id)
                      : [...snapshot.selectedCardIds, card.id];
                    onSelectCards(nextSelection);
                  } else if (selectedSet.has(card.id) && snapshot.selectedCardIds.length > 1) {
                    nextSelection = snapshot.selectedCardIds;
                  } else {
                    nextSelection = [card.id];
                    onSelectCards(nextSelection);
                  }
                  const groupOrigRects: Record<string, RectPt> = {};
                  for (const item of evaluatedCards) {
                    if (nextSelection.includes(item.card.id)) {
                      groupOrigRects[item.card.id] = {
                        left: item.pose.x,
                        top: item.pose.y,
                        width: item.pose.width,
                        height: item.pose.height,
                      };
                    }
                  }
                  cardDragRef.current = {
                    cardId: card.id,
                    mode: 'move',
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origRect: {
                      left: pose.x,
                      top: pose.y,
                      width: pose.width,
                      height: pose.height,
                    },
                    groupOrigRects,
                    hasRecordedUndo: false,
                  };
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onSelectCards([card.id]);
                  setEditingCardId(card.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverCardId(card.id);
                }}
                onDragLeave={() => setDragOverCardId((prev) => (prev === card.id ? null : prev))}
                onDrop={(e) => void handleCardDrop(e, card.id)}
                className="group cursor-grab active:cursor-grabbing"
              >
                {/* Card Body */}
                <div
                  className="relative w-full h-full overflow-hidden"
                  style={{
                    ...baseBg,
                    borderRadius: radiusPx,
                    boxShadow: isSelected
                      ? `0 0 0 3px ${snapshot.brandAccentHex}, 0 18px 44px rgba(0,0,0,0.18)`
                      : isDragOver
                        ? '0 0 0 3px #10B981'
                        : '0 10px 28px rgba(15,23,42,0.10)',
                  }}
                >
                  {/* Live Video Clip */}
                  {!isMockup && card.videoUrl ? (
                    <div className="absolute inset-0 pointer-events-none">
                      <video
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
                          className="absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.22) 55%, rgba(0,0,0,0.70) 100%)',
                          }}
                        />
                      )}
                    </div>
                  ) : !isMockup && ((card.images && card.images.length > 0) || card.imageDataUrl) ? (
                    <div className="absolute inset-0 pointer-events-none">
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
                        showDots={false}
                        mediaFit={card.mediaFit ?? 'cover'}
                        focalX={card.mediaFocalX ?? 50}
                        focalY={card.mediaFocalY ?? 50}
                      />
                    </div>
                  ) : null}

                  {/* Typography & Rich Widgets */}
                  <div
                    className={`relative z-10 w-full h-full flex flex-col ${alignClasses}`}
                    style={{
                      padding: `${padY}px ${padX}px`,
                      color: textColor,
                      fontFamily: fontSpec.bodyFamily,
                    }}
                  >
                    {isEditing ? (
                      <textarea
                        autoFocus
                        value={card.text}
                        onChange={(e) => onUpdateCardText(card.id, e.target.value)}
                        onBlur={() => setEditingCardId(null)}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full h-full resize-none bg-transparent outline-none"
                        style={{
                          color: textColor,
                          fontFamily: fontSpec.headingFamily,
                          fontSize: `${headlineSize}px`,
                          fontWeight: fontSpec.headingWeight,
                          lineHeight: 1.25,
                        }}
                      />
                    ) : (
                      <>
                        {(card.kicker?.trim() || (card.icon && card.icon !== 'none')) && (
                          <div
                            className={`flex items-center gap-2 mb-2 opacity-80 ${
                              align === 'center' ? 'justify-center' : 'justify-start'
                            }`}
                          >
                            {card.icon && card.icon !== 'none' && (
                              <CardIcon icon={card.icon} size={Math.max(14, Math.round(headlineSize * 0.56))} />
                            )}
                            {card.kicker?.trim() && (
                              <span
                                className="uppercase font-semibold tracking-[0.12em]"
                                style={{ fontSize: `${Math.max(10, Math.round(headlineSize * 0.36))}px` }}
                              >
                                {card.kicker.trim()}
                              </span>
                            )}
                          </div>
                        )}
                        <CardWidgetContent
                          card={{ ...card, rect: { left: pose.x, top: pose.y, width: pose.width, height: pose.height } }}
                          brandAccentHex={snapshot.brandAccentHex}
                          fontSpec={fontSpec}
                          headlineSize={headlineSize}
                          align={align}
                          onPickMedia={(kind) => triggerCardMediaPicker(card.id, kind)}
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* Off-Stage Pill Badge when parked outside the Artboard */}
                {!clipToStage && !pose.isOnStage && (
                  <div
                    className="absolute -top-7 left-0 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tracking-wider pointer-events-none"
                    style={{
                      backgroundColor: isDarkTheme ? 'rgba(24,26,34,0.92)' : 'rgba(15,23,42,0.82)',
                      color: '#E2E8F0',
                    }}
                  >
                    OFF-STAGE · {card.keyframes?.length ?? 0} STEPS
                  </div>
                )}

                {/* 8 Free Resize Handles on Selected Card */}
                {isSelected && !clipToStage && !isEditing && (
                  <>
                    {resizeHandles.map((h) => (
                      <div
                        key={h.dir}
                        data-testid={`stage-resize-${h.dir}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          cardDragRef.current = {
                            cardId: card.id,
                            mode: 'resize',
                            handle: h.dir,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origRect: {
                              left: pose.x,
                              top: pose.y,
                              width: pose.width,
                              height: pose.height,
                            },
                            hasRecordedUndo: false,
                          };
                        }}
                        style={{
                          position: 'absolute',
                          width: 12,
                          height: 12,
                          borderRadius: 999,
                          backgroundColor: '#FFFFFF',
                          border: `2.5px solid ${snapshot.brandAccentHex}`,
                          boxShadow: '0 2px 6px rgba(0,0,0,0.24)',
                          cursor: h.cursor,
                          zIndex: 60,
                          ...h.style,
                        }}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Live Smart Snap Guides (Outer Margin / Stage Center / Card Edge) */}
        {activeGuides.map((g, idx) =>
          g.axis === 'x' ? (
            <div
              key={`gx-${idx}`}
              className="absolute pointer-events-none"
              style={{
                left: g.position,
                top: -240,
                height: stageH + 480,
                width: 2,
                backgroundColor: g.kind === 'margin' ? '#2563EB' : '#10B981',
                zIndex: 80,
              }}
            />
          ) : (
            <div
              key={`gy-${idx}`}
              className="absolute pointer-events-none"
              style={{
                top: g.position,
                left: -240,
                width: stageW + 480,
                height: 2,
                backgroundColor: g.kind === 'margin' ? '#2563EB' : '#10B981',
                zIndex: 80,
              }}
            />
          )
        )}

        {/* Quick Off-Stage "+ Add Card" Pasteboard Pills around Artboard edges */}
        {!clipToStage && (
          <>
            <button
              type="button"
              data-testid="stage-add-card-left"
              onClick={(e) => {
                e.stopPropagation();
                onAddFreeCard('left');
              }}
              className="absolute -translate-x-full -translate-y-1/2 px-3.5 py-2 rounded-xl text-[14px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:scale-105 transition-transform"
              style={{
                left: -34,
                top: stageH / 2,
                backgroundColor: pillBg,
                color: pillFg,
                border: `1.5px dashed ${pillBorder}`,
              }}
              title="Add an off-stage card to the left of the Artboard"
            >
              <Plus className="w-4 h-4" />
              <span>Add Left</span>
            </button>

            <button
              type="button"
              data-testid="stage-add-card-right"
              onClick={(e) => {
                e.stopPropagation();
                onAddFreeCard('right');
              }}
              className="absolute -translate-y-1/2 px-3.5 py-2 rounded-xl text-[14px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:scale-105 transition-transform"
              style={{
                left: stageW + 34,
                top: stageH / 2,
                backgroundColor: pillBg,
                color: pillFg,
                border: `1.5px dashed ${pillBorder}`,
              }}
              title="Add an off-stage card to the right of the Artboard"
            >
              <Plus className="w-4 h-4" />
              <span>Add Right</span>
            </button>

            <button
              type="button"
              data-testid="stage-add-card-bottom"
              onClick={(e) => {
                e.stopPropagation();
                onAddFreeCard('bottom');
              }}
              className="absolute -translate-x-1/2 px-3.5 py-2 rounded-xl text-[14px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:scale-105 transition-transform"
              style={{
                left: stageW / 2,
                top: stageH + 34,
                backgroundColor: pillBg,
                color: pillFg,
                border: `1.5px dashed ${pillBorder}`,
              }}
              title="Add an off-stage card below the Artboard"
            >
              <Plus className="w-4 h-4" />
              <span>Add Below</span>
            </button>
          </>
        )}
      </div>
      )}

      {/* Floating Bottom-Right Viewport Controls (Clip Preview + Zoom + Fit Stage) */}
      <div
        className="absolute bottom-3 right-3 z-30 flex items-center gap-1.5 px-2 py-1.5 rounded-xl shadow-lg"
        style={{
          backgroundColor: pillBg,
          border: `1px solid ${pillBorder}`,
          backdropFilter: 'blur(12px)',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-testid="stage-add-card-center"
          onClick={() => onAddFreeCard('center')}
          className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          style={{
            backgroundColor: snapshot.brandAccentHex,
            color: '#FFFFFF',
          }}
        >
          <Plus className="w-3 h-3" />
          <span>Card</span>
        </button>

        <button
          type="button"
          data-testid="stage-btn-mobile"
          onClick={() => setMobilePreview((v) => !v)}
          className="h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          style={{
            backgroundColor: mobilePreview ? snapshot.brandAccentHex : 'transparent',
            color: mobilePreview ? '#FFFFFF' : pillMuted,
          }}
          title="Preview responsive 390px mobile layout"
        >
          {mobilePreview ? <Monitor className="w-3 h-3" /> : <Smartphone className="w-3 h-3" />}
          <span>{mobilePreview ? 'Stage' : 'Mobile'}</span>
        </button>

        <button
          type="button"
          data-testid="stage-btn-clip"
          onClick={onToggleClipPreview}
          className="h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          style={{
            backgroundColor: snapshot.stageClipPreview ? snapshot.brandAccentHex : 'transparent',
            color: snapshot.stageClipPreview ? '#FFFFFF' : pillMuted,
          }}
          title="Toggle clipping off-stage cards to the Artboard camera boundary"
        >
          <Scissors className="w-3 h-3" />
          <span>Clip</span>
        </button>

        <div className="w-px h-4" style={{ backgroundColor: pillBorder }} />

        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.18, Math.round((z - 0.1) * 100) / 100))}
          className="w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
          style={{ color: pillFg }}
          aria-label="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] font-mono w-9 text-center" style={{ color: pillMuted }}>
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.1) * 100) / 100))}
          className="w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
          style={{ color: pillFg }}
          aria-label="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="stage-btn-fit"
          onClick={() => fitStageToView(true)}
          className="h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          style={{ color: pillFg }}
          title="Fit Stage & Off-Stage cards to viewport"
        >
          <Maximize2 className="w-3 h-3" />
          <span>Fit</span>
        </button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightCircle,
  Clapperboard,
  GripHorizontal,
  LayoutGrid,
  Maximize2,
  Minus,
  Plus,
  Rows3,
  Sparkles,
  X,
} from 'lucide-react';
import { exportToSvg } from '../exporters.js';
import type {
  BoardTagColorId,
  ConnectorTransitionId,
  NodePortSide,
  StickyColorId,
  StudioConnector,
  StudioSnapshot,
  StudioStickyNote,
  WebStudioHost,
} from '../studioHost.js';
import { StudioCanvas } from './StudioCanvas.js';

export interface SpatialWhiteboardProps {
  host: WebStudioHost;
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  showGridOverlay: boolean;
  previewMode: 'desktop' | 'mobile';
  focusSignal: number;
  fitAllSignal?: number;
  rightOffsetPx?: number;
  connectMode?: boolean;
  onExitConnectMode?: () => void;
  scrubElapsedSec?: number | null;
  onPlayheadTick?: (elapsedSec: number) => void;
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
  onExportArtboard: () => void;
  onToast: (message: string) => void;
  children?: React.ReactNode;
}

const ADAPT_PRESETS: ReadonlyArray<{ id: string; label: string; dims: string }> = [
  { id: 'ig-square', label: 'Instagram Square', dims: '1080×1080' },
  { id: 'og-social', label: 'Social / OG Banner', dims: '1200×630' },
  { id: 'ig-portrait', label: 'Instagram Portrait', dims: '1080×1350' },
  { id: 'web-hero', label: 'Web Hero', dims: '1440×900' },
  { id: 'poster-3x4', label: 'Editorial Poster', dims: '900×1200' },
];

const STICKY_STYLES: Record<
  StickyColorId,
  { bg: string; header: string; ink: string; dot: string; border: string }
> = {
  butter: {
    bg: '#FEF9C3',
    header: '#FEF08A',
    ink: '#422006',
    dot: '#EAB308',
    border: 'rgba(161,98,7,0.18)',
  },
  mint: {
    bg: '#DCFCE7',
    header: '#BBF7D0',
    ink: '#052E16',
    dot: '#10B981',
    border: 'rgba(5,150,105,0.18)',
  },
  sky: {
    bg: '#E0F2FE',
    header: '#BAE6FD',
    ink: '#0C4A6E',
    dot: '#0EA5E9',
    border: 'rgba(2,132,199,0.18)',
  },
  blush: {
    bg: '#FCE7F3',
    header: '#FBCFE8',
    ink: '#500724',
    dot: '#EC4899',
    border: 'rgba(219,39,119,0.18)',
  },
  lilac: {
    bg: '#EDE9FE',
    header: '#DDD6FE',
    ink: '#2E1065',
    dot: '#8B5CF6',
    border: 'rgba(124,58,237,0.18)',
  },
};

const STICKY_COLOR_ORDER: readonly StickyColorId[] = ['butter', 'mint', 'sky', 'blush', 'lilac'];
const BOARD_TAG_ORDER: readonly BoardTagColorId[] = [
  'none',
  'cobalt',
  'amber',
  'emerald',
  'rose',
  'violet',
];
const BOARD_TAG_HEX: Record<BoardTagColorId, string> = {
  none: 'transparent',
  cobalt: '#2563EB',
  amber: '#F59E0B',
  emerald: '#10B981',
  rose: '#F43F5E',
  violet: '#8B5CF6',
};
const PORT_SIDES: readonly NodePortSide[] = ['top', 'right', 'bottom', 'left'];

interface SpatialNodeBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function getPortPoint(box: SpatialNodeBox, port: NodePortSide): { x: number; y: number } {
  if (port === 'top') return { x: box.x + box.width / 2, y: box.y };
  if (port === 'right') return { x: box.x + box.width, y: box.y + box.height / 2 };
  if (port === 'bottom') return { x: box.x + box.width / 2, y: box.y + box.height };
  return { x: box.x, y: box.y + box.height / 2 };
}

function getPortTangent(port: NodePortSide): { dx: number; dy: number } {
  if (port === 'top') return { dx: 0, dy: -1 };
  if (port === 'right') return { dx: 1, dy: 0 };
  if (port === 'bottom') return { dx: 0, dy: 1 };
  return { dx: -1, dy: 0 };
}

function nearestPortForPoint(box: SpatialNodeBox, wx: number, wy: number): NodePortSide {
  let best: NodePortSide = 'left';
  let bestDist = Infinity;
  for (const side of PORT_SIDES) {
    const pt = getPortPoint(box, side);
    const d = Math.hypot(pt.x - wx, pt.y - wy);
    if (d < bestDist) {
      bestDist = d;
      best = side;
    }
  }
  return best;
}

function buildConnectorBezier(
  p1: { x: number; y: number },
  port1: NodePortSide,
  p2: { x: number; y: number },
  port2: NodePortSide
): { path: string; midX: number; midY: number } {
  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const offset = Math.max(80, Math.min(280, dist * 0.36));
  const t1 = getPortTangent(port1);
  const t2 = getPortTangent(port2);
  const c1 = { x: p1.x + t1.dx * offset, y: p1.y + t1.dy * offset };
  const c2 = { x: p2.x + t2.dx * offset, y: p2.y + t2.dy * offset };
  const midX = 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x;
  const midY = 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y;
  const path = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  return { path, midX, midY };
}

function clampZoom(z: number): number {
  return Math.max(0.15, Math.min(2.0, z));
}

function InactiveBoardPreview({
  boardSnapshot,
  isDarkTheme,
}: {
  boardSnapshot: StudioSnapshot;
  isDarkTheme: boolean;
}) {
  const svgMarkup = useMemo(() => {
    if (boardSnapshot.cards.length === 0) return null;
    return exportToSvg(boardSnapshot, { idPrefix: `b${boardSnapshot.activeSlideIndex ?? 0}-` });
  }, [boardSnapshot]);

  if (!svgMarkup) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center text-center p-10"
        style={{
          backgroundColor: boardSnapshot.canvasBgHex || '#FFFFFF',
          color: isDarkTheme ? '#71717A' : '#94A3B8',
        }}
      >
        <div
          className="px-6 py-4 rounded-2xl border border-dashed text-lg font-medium"
          style={{
            borderColor: isDarkTheme ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)',
          }}
        >
          Blank Artboard · Click to edit
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full h-full pointer-events-none select-none [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

/**
 * Spatial Canvas Phase B: Unlimited Pan & Zoom Whiteboard with:
 * - Multiple movable Bento Artboards side-by-side
 * - Freeform pastel Sticky Notes (drag onto any Artboard to auto-convert into a smart Bento card!)
 * - 1-Click "+ Adapt Size" Sibling Boards
 * - Auto-appearing Corner Minimap & 1-click "Tidy Boards"
 */
export function SpatialWhiteboard({
  host,
  snapshot,
  isDarkTheme,
  showGridOverlay,
  previewMode,
  focusSignal,
  fitAllSignal = 0,
  rightOffsetPx = 16,
  connectMode = false,
  onExitConnectMode,
  scrubElapsedSec = null,
  onPlayheadTick,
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
  onExportArtboard,
  onToast,
  children,
}: SpatialWhiteboardProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportBox, setViewportBox] = useState<{ w: number; h: number }>({ w: 960, h: 760 });
  const [camera, setCamera] = useState<{ panX: number; panY: number; zoom: number }>({
    panX: 60,
    panY: 70,
    zoom: 0.58,
  });
  const [smoothCamera, setSmoothCamera] = useState(false);

  const [panDrag, setPanDrag] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [boardDrag, setBoardDrag] = useState<{
    index: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [stickyDrag, setStickyDrag] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [dropTargetBoardIdx, setDropTargetBoardIdx] = useState<number | null>(null);

  const [renamingBoardIdx, setRenamingBoardIdx] = useState<number | null>(null);
  const [boardNameDraft, setBoardNameDraft] = useState('');
  const [adaptMenuBoardIdx, setAdaptMenuBoardIdx] = useState<number | null>(null);

  // Spatial Canvas Phase C: Live Node Connector drag & inline label editing
  const [connectingDraft, setConnectingDraft] = useState<{
    fromId: string;
    fromPort: NodePortSide;
    cursorWorldX: number;
    cursorWorldY: number;
    hoverTargetId: string | null;
  } | null>(null);
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [connectorLabelDraft, setConnectorLabelDraft] = useState('');

  const initializedRef = useRef(false);

  // Observe stage viewport size
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(320, Math.round(entry.contentRect.width));
      const h = Math.max(260, Math.round(entry.contentRect.height));
      setViewportBox({ w, h });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const focusBoard = useCallback(
    (boardIdx: number, animate = true) => {
      const target = snapshot.slides[boardIdx] ?? snapshot.slides[0];
      if (!target) return;
      const padX = 92;
      const padTop = 92;
      const padBottom = 112;
      const availW = Math.max(220, viewportBox.w - padX * 2);
      const availH = Math.max(180, viewportBox.h - padTop - padBottom);
      const zoom = clampZoom(Math.min(availW / target.canvasWidth, availH / target.canvasHeight, 1.0));
      const panX = Math.round((viewportBox.w - target.canvasWidth * zoom) / 2 - target.boardX * zoom);
      const panY = Math.round(
        padTop + (availH - target.canvasHeight * zoom) / 2 - target.boardY * zoom
      );
      setSmoothCamera(animate);
      setCamera({ panX, panY, zoom });
    },
    [snapshot.slides, viewportBox.h, viewportBox.w]
  );

  const fitAllBoards = useCallback(
    (animate = true) => {
      const boards = snapshot.slides;
      if (boards.length === 0) return;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (const b of boards) {
        minX = Math.min(minX, b.boardX);
        minY = Math.min(minY, b.boardY - 48);
        maxX = Math.max(maxX, b.boardX + b.canvasWidth);
        maxY = Math.max(maxY, b.boardY + b.canvasHeight);
      }
      for (const n of snapshot.stickyNotes) {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.width);
        maxY = Math.max(maxY, n.y + n.height);
      }

      const contentW = Math.max(320, maxX - minX);
      const contentH = Math.max(240, maxY - minY);
      const padX = 84;
      const padTop = 76;
      const padBottom = 108;
      const availW = Math.max(220, viewportBox.w - padX * 2);
      const availH = Math.max(180, viewportBox.h - padTop - padBottom);
      const zoom = clampZoom(Math.min(availW / contentW, availH / contentH, 0.92));
      const panX = Math.round((viewportBox.w - contentW * zoom) / 2 - minX * zoom);
      const panY = Math.round(padTop + (availH - contentH * zoom) / 2 - minY * zoom);

      setSmoothCamera(animate);
      setCamera({ panX, panY, zoom });
    },
    [snapshot.slides, snapshot.stickyNotes, viewportBox.h, viewportBox.w]
  );

  // Initial fit on mount
  useEffect(() => {
    if (initializedRef.current || viewportBox.w <= 320) return;
    initializedRef.current = true;
    focusBoard(snapshot.activeSlideIndex, false);
  }, [focusBoard, snapshot.activeSlideIndex, viewportBox.w]);

  // Programmatic re-focus when user clicks a board in Left Artboards Panel or adds/adapts one
  useEffect(() => {
    if (focusSignal === 0) return;
    focusBoard(snapshot.activeSlideIndex, true);
  }, [focusSignal, focusBoard, snapshot.activeSlideIndex]);

  // Programmatic fit-all when user drops a new Sticky Note beside the Artboard
  useEffect(() => {
    if (fitAllSignal === 0) return;
    fitAllBoards(true);
  }, [fitAllSignal, fitAllBoards]);

  // Live Multi-Scene Infinite Canvas Storyboard Playback (pans smoothly from Scene 01 -> 02 -> 03 -> Loop!)
  useEffect(() => {
    if (!snapshot.storyboardPlaying || snapshot.slides.length < 2) return;
    focusBoard(snapshot.activeSlideIndex, true);
    const loopMs = Math.max(3000, Math.round((snapshot.motionSettings.loopDurationSec || 6) * 1000));
    const timer = window.setTimeout(() => {
      const order = host.getFlowOrderedSlideIndices();
      if (order.length < 2) return;
      const curPos = order.indexOf(snapshot.activeSlideIndex);
      const nextIdx = order[(curPos + 1) % order.length] ?? 0;
      host.selectSlide(nextIdx);
    }, loopMs);
    return () => window.clearTimeout(timer);
  }, [
    snapshot.storyboardPlaying,
    snapshot.activeSlideIndex,
    snapshot.slides.length,
    snapshot.motionSettings.loopDurationSec,
    focusBoard,
    host,
  ]);

  // All slide snapshots for rendering inactive boards cleanly
  const allBoardSnapshots = useMemo(
    () => host.getAllSlideSnapshots(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [host, snapshot.version]
  );

  // Native non-passive Wheel + Trackpad Pinch + Two-Finger Touch Pinch (never zooms browser window!)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      setSmoothCamera(false);
      const rect = el.getBoundingClientRect();

      if (e.ctrlKey || e.metaKey) {
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const clampedDy = Math.max(-120, Math.min(120, e.deltaY));
        const factor = Math.exp(-clampedDy * 0.0085);
        setCamera((prev) => {
          const nextZoom = clampZoom(prev.zoom * factor);
          const worldX = (mx - prev.panX) / prev.zoom;
          const worldY = (my - prev.panY) / prev.zoom;
          return {
            zoom: nextZoom,
            panX: Math.round(mx - worldX * nextZoom),
            panY: Math.round(my - worldY * nextZoom),
          };
        });
      } else {
        setCamera((prev) => ({
          ...prev,
          panX: Math.round(prev.panX - e.deltaX),
          panY: Math.round(prev.panY - e.deltaY),
        }));
      }
    };

    let pinchState: { dist: number; midX: number; midY: number } | null = null;
    const getTouchPair = (touches: TouchList) => {
      if (touches.length < 2) return null;
      const t0 = touches[0]!;
      const t1 = touches[1]!;
      return {
        dist: Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)),
        midX: (t0.clientX + t1.clientX) / 2,
        midY: (t0.clientY + t1.clientY) / 2,
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        setSmoothCamera(false);
        pinchState = getTouchPair(e.touches);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchState) {
        e.preventDefault();
        const next = getTouchPair(e.touches);
        if (!next) return;
        const rect = el.getBoundingClientRect();
        const ratio = next.dist / pinchState.dist;
        const dMidX = next.midX - pinchState.midX;
        const dMidY = next.midY - pinchState.midY;
        const mx = next.midX - rect.left;
        const my = next.midY - rect.top;
        setCamera((prev) => {
          const nextZoom = clampZoom(prev.zoom * ratio);
          const worldX = (mx - (prev.panX + dMidX)) / prev.zoom;
          const worldY = (my - (prev.panY + dMidY)) / prev.zoom;
          return {
            zoom: nextZoom,
            panX: Math.round(mx - worldX * nextZoom),
            panY: Math.round(my - worldY * nextZoom),
          };
        });
        pinchState = next;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchState = null;
    };

    const preventGesture = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('gesturestart', preventGesture, { passive: false });
    el.addEventListener('gesturechange', preventGesture, { passive: false });

    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('gesturestart', preventGesture);
      el.removeEventListener('gesturechange', preventGesture);
    };
  }, [previewMode]);

  // Map every Artboard & Sticky Note to its world-space bounding box for Node Connectors
  const nodeBoxes = useMemo<Map<string, SpatialNodeBox>>(() => {
    const map = new Map<string, SpatialNodeBox>();
    for (const s of snapshot.slides) {
      map.set(s.id, {
        id: s.id,
        x: s.boardX,
        y: s.boardY,
        width: s.canvasWidth,
        height: s.canvasHeight,
      });
    }
    for (const n of snapshot.stickyNotes) {
      map.set(n.id, {
        id: n.id,
        x: n.x,
        y: n.y,
        width: n.width,
        height: n.height,
      });
    }
    return map;
  }, [snapshot.slides, snapshot.stickyNotes]);

  const clientToWorldPt = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - camera.panX) / camera.zoom,
        y: (clientY - rect.top - camera.panY) / camera.zoom,
      };
    },
    [camera.panX, camera.panY, camera.zoom]
  );

  // Global pointer tracking for smooth pan / artboard drag / sticky drag / node connector drag
  useEffect(() => {
    if (!panDrag && !boardDrag && !stickyDrag && !connectingDraft) return;

    const findHitBoardIndex = (worldX: number, worldY: number): number | null => {
      for (let i = 0; i < snapshot.slides.length; i++) {
        const b = snapshot.slides[i]!;
        if (
          worldX >= b.boardX &&
          worldX <= b.boardX + b.canvasWidth &&
          worldY >= b.boardY &&
          worldY <= b.boardY + b.canvasHeight
        ) {
          return i;
        }
      }
      return null;
    };

    const findHitNodeId = (worldX: number, worldY: number, excludeId: string): string | null => {
      // Check sticky notes first (usually smaller & on top)
      for (const n of snapshot.stickyNotes) {
        if (n.id === excludeId) continue;
        if (
          worldX >= n.x - 24 &&
          worldX <= n.x + n.width + 24 &&
          worldY >= n.y - 24 &&
          worldY <= n.y + n.height + 24
        ) {
          return n.id;
        }
      }
      for (const b of snapshot.slides) {
        if (b.id === excludeId) continue;
        if (
          worldX >= b.boardX - 28 &&
          worldX <= b.boardX + b.canvasWidth + 28 &&
          worldY >= b.boardY - 28 &&
          worldY <= b.boardY + b.canvasHeight + 28
        ) {
          return b.id;
        }
      }
      return null;
    };

    const onMove = (e: PointerEvent) => {
      if (panDrag) {
        const dx = e.clientX - panDrag.startClientX;
        const dy = e.clientY - panDrag.startClientY;
        setCamera((prev) => ({
          ...prev,
          panX: Math.round(panDrag.origPanX + dx),
          panY: Math.round(panDrag.origPanY + dy),
        }));
      } else if (boardDrag) {
        const rawDx = e.clientX - boardDrag.startClientX;
        const rawDy = e.clientY - boardDrag.startClientY;
        if (!boardDrag.moved && Math.hypot(rawDx, rawDy) < 5) return;
        if (!boardDrag.moved) {
          setBoardDrag((prev) => (prev ? { ...prev, moved: true } : null));
        }
        const dx = rawDx / camera.zoom;
        const dy = rawDy / camera.zoom;
        host.moveArtboard(boardDrag.index, boardDrag.origX + dx, boardDrag.origY + dy, false);
      } else if (stickyDrag) {
        const dx = (e.clientX - stickyDrag.startClientX) / camera.zoom;
        const dy = (e.clientY - stickyDrag.startClientY) / camera.zoom;
        const nextX = stickyDrag.origX + dx;
        const nextY = stickyDrag.origY + dy;
        host.updateStickyNote(stickyDrag.id, { x: nextX, y: nextY }, false);
        const note = snapshot.stickyNotes.find((n) => n.id === stickyDrag.id);
        const cx = nextX + (note?.width ?? 260) / 2;
        const cy = nextY + (note?.height ?? 220) / 2;
        setDropTargetBoardIdx(findHitBoardIndex(cx, cy));
      } else if (connectingDraft) {
        const worldPt = clientToWorldPt(e.clientX, e.clientY);
        const hitId = findHitNodeId(worldPt.x, worldPt.y, connectingDraft.fromId);
        setConnectingDraft((prev) =>
          prev
            ? {
                ...prev,
                cursorWorldX: worldPt.x,
                cursorWorldY: worldPt.y,
                hoverTargetId: hitId,
              }
            : null
        );
      }
    };

    const onUp = (e: PointerEvent) => {
      if (boardDrag) {
        const rawDx = e.clientX - boardDrag.startClientX;
        const rawDy = e.clientY - boardDrag.startClientY;
        if (boardDrag.moved || Math.hypot(rawDx, rawDy) >= 5) {
          const dx = rawDx / camera.zoom;
          const dy = rawDy / camera.zoom;
          host.moveArtboard(boardDrag.index, boardDrag.origX + dx, boardDrag.origY + dy, true);
        } else if (boardDrag.index !== snapshot.activeSlideIndex) {
          host.selectSlide(boardDrag.index);
        }
      } else if (stickyDrag) {
        const dx = (e.clientX - stickyDrag.startClientX) / camera.zoom;
        const dy = (e.clientY - stickyDrag.startClientY) / camera.zoom;
        const nextX = stickyDrag.origX + dx;
        const nextY = stickyDrag.origY + dy;
        const note = snapshot.stickyNotes.find((n) => n.id === stickyDrag.id);
        const cx = nextX + (note?.width ?? 260) / 2;
        const cy = nextY + (note?.height ?? 220) / 2;
        const targetIdx = findHitBoardIndex(cx, cy);
        if (targetIdx !== null) {
          const absorbed = host.absorbStickyNoteIntoArtboard(stickyDrag.id, targetIdx);
          if (absorbed) {
            onToast('Converted sticky note into a Bento card.');
          }
        } else {
          host.updateStickyNote(stickyDrag.id, { x: nextX, y: nextY }, true);
        }
      } else if (connectingDraft) {
        const worldPt = clientToWorldPt(e.clientX, e.clientY);
        const hitId = findHitNodeId(worldPt.x, worldPt.y, connectingDraft.fromId);
        if (hitId) {
          const targetBox = nodeBoxes.get(hitId);
          const toPort = targetBox ? nearestPortForPoint(targetBox, worldPt.x, worldPt.y) : 'left';
          const conn = host.addConnector(
            connectingDraft.fromId,
            connectingDraft.fromPort,
            hitId,
            toPort
          );
          if (conn) {
            setSelectedConnectorId(conn.id);
            setConnectorLabelDraft(conn.label ?? '');
            onToast('Connected nodes · Type a label or click outside to finish.');
          }
        }
      }
      setPanDrag(null);
      setBoardDrag(null);
      setStickyDrag(null);
      setConnectingDraft(null);
      setDropTargetBoardIdx(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [
    boardDrag,
    camera.zoom,
    clientToWorldPt,
    connectingDraft,
    host,
    nodeBoxes,
    onToast,
    panDrag,
    snapshot.slides,
    snapshot.stickyNotes,
    stickyDrag,
  ]);

  // Mobile Preview mode delegates cleanly to StudioCanvas's 390px phone frame
  if (previewMode === 'mobile') {
    return (
      <StudioCanvas
        snapshot={snapshot}
        isDarkTheme={isDarkTheme}
        showGridOverlay={showGridOverlay}
        previewMode="mobile"
        onSelectCards={onSelectCards}
        onUpdateCardText={onUpdateCardText}
        onSetCardImage={onSetCardImage}
        onSwapCardContents={onSwapCardContents}
        onDeleteCard={onDeleteCard}
        onResizeSplit={onResizeSplit}
        onAddCard={onAddCard}
        onOpenTemplates={onOpenTemplates}
        onRenameArtboard={(title) => host.renameSlide(snapshot.activeSlideIndex, title)}
        onDuplicateArtboard={() => {
          host.duplicateSlide(snapshot.activeSlideIndex);
          onToast('Duplicated artboard.');
        }}
        onExportArtboard={onExportArtboard}
      >
        {children}
      </StudioCanvas>
    );
  }

  const zoomStep = (delta: number) => {
    setSmoothCamera(true);
    setCamera((prev) => {
      const nextZoom = clampZoom(+(prev.zoom + delta).toFixed(2));
      const cx = viewportBox.w / 2;
      const cy = viewportBox.h / 2;
      const wx = (cx - prev.panX) / prev.zoom;
      const wy = (cy - prev.panY) / prev.zoom;
      return {
        zoom: nextZoom,
        panX: Math.round(cx - wx * nextZoom),
        panY: Math.round(cy - wy * nextZoom),
      };
    });
  };

  // Minimap geometry (auto-appears when >1 board or sticky notes exist!)
  const showMinimap = snapshot.slides.length > 1 || snapshot.stickyNotes.length > 0;
  const minimapBounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const b of snapshot.slides) {
      minX = Math.min(minX, b.boardX);
      minY = Math.min(minY, b.boardY);
      maxX = Math.max(maxX, b.boardX + b.canvasWidth);
      maxY = Math.max(maxY, b.boardY + b.canvasHeight);
    }
    for (const n of snapshot.stickyNotes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    }
    const pad = 260;
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
    return {
      minX,
      minY,
      width: Math.max(600, maxX - minX),
      height: Math.max(400, maxY - minY),
    };
  }, [snapshot.slides, snapshot.stickyNotes]);

  const dotStep = Math.max(14, Math.round(28 * camera.zoom));
  const dotColor = isDarkTheme ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.09)';
  const uiBorder = isDarkTheme ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)';
  const uiGlass = isDarkTheme ? 'rgba(20, 22, 27, 0.88)' : 'rgba(255, 255, 255, 0.90)';
  const uiFg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const uiMuted = isDarkTheme ? '#9CA3AF' : '#64748B';

  return (
    <div
      ref={viewportRef}
      data-testid="spatial-whiteboard-stage"
      onDoubleClick={(e) => {
        // Double-click empty whiteboard background to drop a new Artboard right there like a sticky note!
        const target = e.target as HTMLElement;
        const isBackground = target === e.currentTarget || target.dataset.whiteboardBg === '1';
        if (!isBackground) return;
        const worldPt = clientToWorldPt(e.clientX, e.clientY);
        host.addBlankArtboard(undefined, {
          x: worldPt.x - snapshot.canvasWidth / 2,
          y: worldPt.y - snapshot.canvasHeight / 2,
        });
        onToast('Placed new blank Artboard on whiteboard.');
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        const file = e.dataTransfer.files?.[0];
        if (file && (file.name.endsWith('.mosaika') || file.name.endsWith('.json'))) {
          e.preventDefault();
          void file.text().then((raw) => {
            if (host.importWorkspaceJson(raw)) {
              setTimeout(() => fitAllBoards(true), 60);
              onToast(`Opened "${file.name}".`);
            } else {
              onToast('Could not read .mosaika workspace file.');
            }
          });
        }
      }}
      onPointerDown={(e) => {
        // Dragging empty whiteboard background or middle-mouse pans effortlessly
        const target = e.target as HTMLElement;
        const isBackground = target === e.currentTarget || target.dataset.whiteboardBg === '1';
        if (isBackground || e.button === 1) {
          e.preventDefault();
          setSmoothCamera(false);
          setAdaptMenuBoardIdx(null);
          setSelectedConnectorId(null);
          if (e.button === 0) {
            onSelectCards([]);
          }
          setPanDrag({
            startClientX: e.clientX,
            startClientY: e.clientY,
            origPanX: camera.panX,
            origPanY: camera.panY,
          });
        }
      }}
      className={`relative flex-1 min-w-0 h-full overflow-hidden select-none ${
        panDrag ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{
        backgroundColor: isDarkTheme ? '#090A0D' : '#ECEFF4',
        backgroundImage: `radial-gradient(${dotColor} 1.3px, transparent 1.3px)`,
        backgroundSize: `${dotStep}px ${dotStep}px`,
        backgroundPosition: `${camera.panX % dotStep}px ${camera.panY % dotStep}px`,
        touchAction: 'none',
      }}
    >
      {/* Infinite World Layer */}
      <div
        data-whiteboard-bg="1"
        className="absolute left-0 top-0 origin-top-left"
        style={{
          transform: `translate3d(${camera.panX}px, ${camera.panY}px, 0) scale(${camera.zoom})`,
          transition: smoothCamera ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          willChange: 'transform',
        }}
      >
        {/* All Artboards on the Infinite Whiteboard */}
        {snapshot.slides.map((slide, idx) => {
          const isActive = idx === snapshot.activeSlideIndex;
          const isDropTarget = dropTargetBoardIdx === idx;
          const isRenaming = renamingBoardIdx === idx;
          const headerInvScale = Math.max(1, Math.min(2.1, 1 / Math.max(0.32, camera.zoom)));
          const boardSnap = allBoardSnapshots[idx];
          const tagHex = BOARD_TAG_HEX[slide.boardColor] ?? 'transparent';

          return (
            <div
              key={slide.id}
              data-testid={`whiteboard-artboard-${idx}`}
              className="group/node absolute cursor-default"
              style={{
                left: slide.boardX,
                top: slide.boardY,
                width: slide.canvasWidth,
                height: slide.canvasHeight,
                zIndex: isActive ? 10 : 5,
                outline:
                  connectingDraft?.hoverTargetId === slide.id
                    ? '4px solid #0EA5E9'
                    : slide.boardColor !== 'none'
                      ? `3px solid ${tagHex}`
                      : undefined,
                outlineOffset: '4px',
                borderRadius: '14px',
              }}
              onPointerDown={(e) => {
                // Sticky-style direct drag: drag ANY inactive Artboard directly from its body (or Alt+Drag active board!)
                if (e.button !== 0) return;
                if (!isActive || e.altKey) {
                  e.stopPropagation();
                  setSmoothCamera(false);
                  setBoardDrag({
                    index: idx,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: slide.boardX,
                    origY: slide.boardY,
                    moved: false,
                  });
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              {/* Draggable Figma-Style Floating Artboard Header (stacked cleanly above Artboard surface!) */}
              <div
                data-testid={isActive ? 'artboard-title-header' : `artboard-title-header-${idx}`}
                className="absolute left-0 flex items-center justify-between gap-3 origin-bottom-left"
                style={{
                  bottom: slide.canvasHeight + 10,
                  width: slide.canvasWidth / headerInvScale,
                  transform: `scale(${headerInvScale})`,
                  color: isDarkTheme ? '#9CA3AF' : '#64748B',
                  zIndex: isActive ? 50 : 20,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Left: Drag Handle + Sticky Color Tag Dot + Editable Title + Dimensions */}
                <div
                  className="flex items-center gap-2 min-w-0 cursor-move py-1 pr-2 rounded-lg"
                  title="Drag to place Artboard anywhere on whiteboard (or Alt+Drag)"
                  onPointerDown={(e) => {
                    if (
                      isRenaming ||
                      (e.target as HTMLElement).tagName === 'INPUT' ||
                      (e.target as HTMLElement).closest('button')
                    ) {
                      return;
                    }
                    e.stopPropagation();
                    setSmoothCamera(false);
                    if (!isActive) host.selectSlide(idx);
                    setBoardDrag({
                      index: idx,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: slide.boardX,
                      origY: slide.boardY,
                      moved: true,
                    });
                  }}
                >
                  <GripHorizontal className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  <span
                    className="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold tabular-nums shrink-0"
                    style={{
                      backgroundColor: isActive
                        ? snapshot.brandAccentHex
                        : isDarkTheme
                          ? 'rgba(255,255,255,0.10)'
                          : 'rgba(15,23,42,0.08)',
                      color: isActive ? '#FFFFFF' : uiMuted,
                    }}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    data-testid={`board-color-dot-${idx}`}
                    title="Cycle Artboard color tag"
                    onClick={(e) => {
                      e.stopPropagation();
                      const curIdx = BOARD_TAG_ORDER.indexOf(slide.boardColor);
                      const nextColor =
                        BOARD_TAG_ORDER[(curIdx + 1) % BOARD_TAG_ORDER.length]!;
                      host.setBoardColor(idx, nextColor);
                    }}
                    className="w-3 h-3 rounded-full shrink-0 cursor-pointer transition-transform hover:scale-125"
                    style={{
                      backgroundColor:
                        slide.boardColor === 'none'
                          ? isDarkTheme
                            ? 'rgba(255,255,255,0.22)'
                            : 'rgba(15,23,42,0.18)'
                          : tagHex,
                    }}
                  />
                  {isRenaming ? (
                    <input
                      autoFocus
                      type="text"
                      data-testid="artboard-title-input"
                      value={boardNameDraft}
                      onChange={(e) => setBoardNameDraft(e.target.value)}
                      onBlur={() => {
                        if (boardNameDraft.trim()) host.renameSlide(idx, boardNameDraft);
                        setRenamingBoardIdx(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (boardNameDraft.trim()) host.renameSlide(idx, boardNameDraft);
                          setRenamingBoardIdx(null);
                        }
                        if (e.key === 'Escape') setRenamingBoardIdx(null);
                      }}
                      className="h-6 px-2 rounded-md text-[12px] font-semibold outline-none"
                      style={{
                        backgroundColor: isDarkTheme ? '#181A20' : '#FFFFFF',
                        color: uiFg,
                        border: `1px solid ${uiBorder}`,
                      }}
                    />
                  ) : (
                    <span
                      data-testid={isActive ? 'artboard-title-label' : `artboard-title-label-${idx}`}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setBoardNameDraft(slide.title);
                        setRenamingBoardIdx(idx);
                      }}
                      className="text-[12.5px] font-semibold truncate"
                      style={{ color: isActive ? uiFg : uiMuted }}
                    >
                      {slide.title}
                    </span>
                  )}
                  <span className="font-mono text-[10.5px] opacity-75 shrink-0">
                    {slide.canvasWidth} × {slide.canvasHeight}
                  </span>
                  <span className="opacity-45">·</span>
                  <span className="font-mono text-[10.5px] opacity-75 shrink-0">
                    {slide.cardCount === 0
                      ? 'Blank'
                      : `${slide.cardCount} ${slide.cardCount === 1 ? 'card' : 'cards'}`}
                  </span>
                </div>

                {/* Right: Active Board Adaptive Clone (single focused action — Add Card lives in Dock, Export in Top Bar, Duplicate in Left Panel) */}
                {isActive && (
                  <div className="flex items-center gap-1.5 shrink-0 relative">
                    {/* Idea #2: 1-Click "+ Adapt Size" Sibling Board */}
                    <button
                      type="button"
                      data-testid="header-btn-adapt"
                      onClick={() =>
                        setAdaptMenuBoardIdx((prev) => (prev === idx ? null : idx))
                      }
                      title="Clone this board into a new size right beside it"
                      className="h-6 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: isDarkTheme
                          ? 'rgba(255,255,255,0.10)'
                          : 'rgba(15,23,42,0.07)',
                        color: uiFg,
                      }}
                    >
                      <Sparkles className="w-3 h-3" style={{ color: snapshot.brandAccentHex }} />
                      <span>Adapt size</span>
                    </button>

                    {adaptMenuBoardIdx === idx && (
                      <div
                        data-testid="adapt-size-menu"
                        className="absolute right-0 top-8 z-50 w-52 rounded-xl p-1.5 shadow-xl space-y-0.5"
                        style={{
                          backgroundColor: isDarkTheme ? '#181A20' : '#FFFFFF',
                          border: `1px solid ${uiBorder}`,
                          color: uiFg,
                        }}
                      >
                        <div
                          className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: uiMuted }}
                        >
                          Spawn Adapted Sibling
                        </div>
                        {ADAPT_PRESETS.filter((p) => p.id !== slide.presetId).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            data-testid={`adapt-preset-${p.id}`}
                            onClick={() => {
                              setAdaptMenuBoardIdx(null);
                              const ok = host.adaptArtboardToPreset(idx, p.id);
                              if (ok) {
                                onToast(`Adapted "${slide.title}" to ${p.label}.`);
                                setTimeout(() => fitAllBoards(true), 60);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left text-[11.5px] flex items-center justify-between cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <span className="font-medium">{p.label}</span>
                            <span className="text-[10px] font-mono" style={{ color: uiMuted }}>
                              {p.dims}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Artboard Frame: Active Interactive Canvas OR Crisp Vector Preview */}
              {isActive ? (
                <StudioCanvas
                  snapshot={snapshot}
                  isDarkTheme={isDarkTheme}
                  showGridOverlay={showGridOverlay}
                  previewMode="desktop"
                  embeddedInWhiteboard
                  externalZoom={camera.zoom}
                  scrubElapsedSec={scrubElapsedSec}
                  onPlayheadTick={onPlayheadTick}
                  onSelectCards={onSelectCards}
                  onUpdateCardText={onUpdateCardText}
                  onSetCardImage={onSetCardImage}
                  onAddCardImages={onAddCardImages}
                  onSetCardVideo={onSetCardVideo}
                  onSwapCardContents={onSwapCardContents}
                  onDeleteCard={onDeleteCard}
                  onResizeSplit={onResizeSplit}
                  onAddCard={onAddCard}
                  onOpenTemplates={onOpenTemplates}
                  onRenameArtboard={(title) => host.renameSlide(idx, title)}
                  onDuplicateArtboard={() => {
                    host.duplicateSlide(idx);
                    onToast('Duplicated artboard.');
                  }}
                  onExportArtboard={onExportArtboard}
                />
              ) : (
                <div
                  className="w-full h-full rounded-xl overflow-hidden cursor-pointer transition-shadow hover:ring-2 hover:ring-sky-400/70"
                  style={{
                    boxShadow: isDarkTheme
                      ? '0 22px 54px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.09)'
                      : '0 18px 46px rgba(15,23,42,0.10), 0 0 0 1px rgba(15,23,42,0.08)',
                  }}
                >
                  {boardSnap && (
                    <InactiveBoardPreview boardSnapshot={boardSnap} isDarkTheme={isDarkTheme} />
                  )}
                </div>
              )}

              {/* Idea #1: Luminous Drop Overlay when dragging a Sticky Note onto this Artboard */}
              {isDropTarget && (
                <div
                  data-testid={`artboard-sticky-drop-overlay-${idx}`}
                  className="absolute inset-0 rounded-xl pointer-events-none flex items-center justify-center z-40"
                  style={{
                    backgroundColor: 'rgba(14, 165, 233, 0.14)',
                    border: '4px dashed #0EA5E9',
                  }}
                >
                  <div
                    className="px-6 py-3 rounded-2xl text-lg font-semibold shadow-xl"
                    style={{
                      backgroundColor: '#0EA5E9',
                      color: '#FFFFFF',
                      transform: `scale(${Math.max(1, 1 / Math.max(0.35, camera.zoom))})`,
                    }}
                  >
                    Drop to convert into Bento card ✨
                  </div>
                </div>
              )}

              {/* Spatial Canvas Phase C: 4 Edge Node Port Handles (Drag to connect boards/stickies!) */}
              {PORT_SIDES.map((side) => {
                const portScale = Math.max(1, Math.min(2.4, 1 / Math.max(0.28, camera.zoom)));
                const posStyle: React.CSSProperties =
                  side === 'top'
                    ? { left: '50%', top: 0, transform: `translate(-50%, -50%) scale(${portScale})` }
                    : side === 'right'
                      ? { right: 0, top: '50%', transform: `translate(50%, -50%) scale(${portScale})` }
                      : side === 'bottom'
                        ? { left: '50%', bottom: 0, transform: `translate(-50%, 50%) scale(${portScale})` }
                        : { left: 0, top: '50%', transform: `translate(-50%, -50%) scale(${portScale})` };
                return (
                  <button
                    key={side}
                    type="button"
                    data-testid={`port-${slide.id}-${side}`}
                    title="Drag to connect to another Artboard or Sticky Note"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setSmoothCamera(false);
                      const worldPt = clientToWorldPt(e.clientX, e.clientY);
                      setConnectingDraft({
                        fromId: slide.id,
                        fromPort: side,
                        cursorWorldX: worldPt.x,
                        cursorWorldY: worldPt.y,
                        hoverTargetId: null,
                      });
                    }}
                    className={`absolute z-30 w-4 h-4 rounded-full bg-white border-2 border-sky-500 shadow-md cursor-crosshair transition-all hover:scale-125 ${
                      connectingDraft || connectMode
                        ? 'opacity-100 ring-4 ring-sky-400/35'
                        : 'opacity-0 group-hover/node:opacity-100'
                    }`}
                    style={posStyle}
                  />
                );
              })}
            </div>
          );
        })}

        {/* Inline "+ Add Scene" Storyboard Ghost Card on the Infinite Canvas */}
        {snapshot.slides.length > 0 && (() => {
          const lastSlide = snapshot.slides[snapshot.slides.length - 1]!;
          const ghostX = lastSlide.boardX + lastSlide.canvasWidth + 200;
          const ghostY = lastSlide.boardY;
          const ghostW = Math.min(380, Math.max(260, Math.round(lastSlide.canvasWidth * 0.28)));
          const ghostH = lastSlide.canvasHeight;
          const labelScale = Math.max(1, Math.min(2.2, 1 / Math.max(0.35, camera.zoom)));
          return (
            <button
              type="button"
              data-testid="whiteboard-btn-add-scene"
              onClick={(e) => {
                e.stopPropagation();
                host.addConnectedScene();
                setTimeout(() => focusBoard(snapshot.slides.length, true), 50);
                onToast(`Added Scene ${String(snapshot.slides.length + 1).padStart(2, '0')} linked to your storyboard.`);
              }}
              title="Add next storyboard scene with matching Brand Kit & Flow arrow"
              className="absolute rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition-all hover:opacity-100 opacity-75 group/addscene"
              style={{
                left: ghostX,
                top: ghostY,
                width: ghostW,
                height: ghostH,
                border: `2.5px dashed ${isDarkTheme ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.16)'}`,
                backgroundColor: isDarkTheme ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.45)',
                color: uiFg,
              }}
            >
              <div
                className="flex flex-col items-center gap-2 text-center px-4"
                style={{ transform: `scale(${labelScale})` }}
              >
                <span
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm transition-transform group-hover/addscene:scale-110"
                  style={{
                    backgroundColor: snapshot.brandAccentHex,
                    color: '#FFFFFF',
                  }}
                >
                  <Plus className="w-5 h-5" />
                </span>
                <span className="text-[13px] font-semibold">Add Scene</span>
                <span className="text-[10.5px] max-w-[170px] leading-snug" style={{ color: uiMuted }}>
                  Links Flow &amp; Brand Theme automatically
                </span>
              </div>
            </button>
          );
        })()}

        {/* Freeform Pastel Sticky Notes on the Infinite Whiteboard */}
        {snapshot.stickyNotes.map((note: StudioStickyNote) => {
          const st = STICKY_STYLES[note.color] ?? STICKY_STYLES.butter;
          const isDraggingThis = stickyDrag?.id === note.id;

          return (
            <div
              key={note.id}
              data-testid={`sticky-note-${note.id}`}
              className="absolute rounded-2xl flex flex-col overflow-hidden transition-shadow"
              style={{
                left: note.x,
                top: note.y,
                width: note.width,
                height: note.height,
                backgroundColor: st.bg,
                color: st.ink,
                border: `1.5px solid ${st.border}`,
                boxShadow: isDraggingThis
                  ? '0 28px 60px rgba(15,23,42,0.28)'
                  : '0 14px 32px rgba(15,23,42,0.14)',
                zIndex: isDraggingThis ? 60 : 25,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Draggable Sticky Header */}
              <div
                data-testid={`sticky-drag-handle-${note.id}`}
                className="px-3 py-2 flex items-center justify-between gap-2 cursor-move shrink-0"
                style={{ backgroundColor: st.header }}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  e.stopPropagation();
                  setSmoothCamera(false);
                  setStickyDrag({
                    id: note.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: note.x,
                    origY: note.y,
                  });
                }}
              >
                <div className="flex items-center gap-1.5">
                  {STICKY_COLOR_ORDER.map((c) => (
                    <button
                      key={c}
                      type="button"
                      title={`Color: ${c}`}
                      onClick={() => host.updateStickyNote(note.id, { color: c }, true)}
                      className="w-3 h-3 rounded-full cursor-pointer transition-transform hover:scale-125"
                      style={{
                        backgroundColor: STICKY_STYLES[c].dot,
                        outline: note.color === c ? `2px solid ${st.ink}` : 'none',
                        outlineOffset: '1px',
                      }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid={`sticky-to-card-${note.id}`}
                    title="Send this sticky note straight into the active Artboard as a Bento card"
                    onClick={() => {
                      const ok = host.absorbStickyNoteIntoArtboard(
                        note.id,
                        snapshot.activeSlideIndex
                      );
                      if (ok) {
                        onToast('Converted sticky note into a Bento card.');
                      }
                    }}
                    className="h-5 px-1.5 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-black/10"
                  >
                    <ArrowRightCircle className="w-3 h-3" />
                    <span>To Card</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete sticky note"
                    data-testid={`sticky-delete-${note.id}`}
                    onClick={() => host.deleteStickyNote(note.id)}
                    className="w-5 h-5 rounded-md inline-flex items-center justify-center cursor-pointer hover:bg-black/10"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Sticky Note Body */}
              <textarea
                aria-label="Sticky note text"
                data-testid={`sticky-textarea-${note.id}`}
                value={note.text}
                onChange={(e) => host.updateStickyNote(note.id, { text: e.target.value }, false)}
                onBlur={() => host.updateStickyNote(note.id, { text: note.text }, true)}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex-1 w-full p-3.5 bg-transparent resize-none outline-none text-[14px] leading-snug font-medium"
                style={{ color: st.ink }}
              />

              {/* Edge Node Port Handle on Sticky Note Right Edge */}
              <button
                type="button"
                data-testid={`port-${note.id}-right`}
                title="Drag to connect this Sticky Note to an Artboard"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setSmoothCamera(false);
                  const worldPt = clientToWorldPt(e.clientX, e.clientY);
                  setConnectingDraft({
                    fromId: note.id,
                    fromPort: 'right',
                    cursorWorldX: worldPt.x,
                    cursorWorldY: worldPt.y,
                    hoverTargetId: null,
                  });
                }}
                className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-sky-500 shadow cursor-crosshair opacity-75 hover:opacity-100 hover:scale-125"
              />
            </div>
          );
        })}

        {/* Spatial Canvas Phase C: Curved Bezier Node Connectors Layer (World Space) */}
        <svg
          data-testid="whiteboard-connectors-svg"
          className="absolute left-0 top-0 overflow-visible pointer-events-none"
          width={1}
          height={1}
          style={{ zIndex: 35 }}
        >
          <defs>
            <marker
              id="mosaika-arrow"
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 11 6 L 1 10.5 z" fill="#0EA5E9" />
            </marker>
            <marker
              id="mosaika-arrow-sync"
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 11 6 L 1 10.5 z" fill="#10B981" />
            </marker>
            <marker
              id="mosaika-arrow-muted"
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 1.5 L 11 6 L 1 10.5 z"
                fill={isDarkTheme ? '#94A3B8' : '#475569'}
              />
            </marker>
          </defs>

          {snapshot.connectors.map((conn: StudioConnector) => {
            const fromBox = nodeBoxes.get(conn.fromId);
            const toBox = nodeBoxes.get(conn.toId);
            if (!fromBox || !toBox) return null;
            const p1 = getPortPoint(fromBox, conn.fromPort);
            const p2 = getPortPoint(toBox, conn.toPort);
            const { path } = buildConnectorBezier(p1, conn.fromPort, p2, conn.toPort);
            const isSelected = selectedConnectorId === conn.id;
            const strokeW = Math.max(2.5, 2.8 / Math.max(0.3, camera.zoom));
            const color = isSelected
              ? '#0EA5E9'
              : conn.syncTheme
                ? '#10B981'
                : isDarkTheme
                  ? '#94A3B8'
                  : '#475569';

            return (
              <g key={conn.id} data-testid={`connector-${conn.id}`}>
                {/* Wide invisible hit path for effortless clicking */}
                <path
                  d={path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(22, 24 / Math.max(0.3, camera.zoom))}
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedConnectorId(conn.id);
                    setConnectorLabelDraft(conn.label ?? '');
                  }}
                />
                <path
                  d={path}
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeW}
                  strokeDasharray={conn.syncTheme ? '10 6' : undefined}
                  strokeLinecap="round"
                  markerEnd={
                    isSelected
                      ? 'url(#mosaika-arrow)'
                      : conn.syncTheme
                        ? 'url(#mosaika-arrow-sync)'
                        : 'url(#mosaika-arrow-muted)'
                  }
                />
              </g>
            );
          })}

          {/* Live dashed Bezier preview while dragging a new connection */}
          {connectingDraft && (() => {
            const fromBox = nodeBoxes.get(connectingDraft.fromId);
            if (!fromBox) return null;
            const p1 = getPortPoint(fromBox, connectingDraft.fromPort);
            const p2 = { x: connectingDraft.cursorWorldX, y: connectingDraft.cursorWorldY };
            const approxToPort: NodePortSide =
              p2.x >= p1.x ? 'left' : 'right';
            const { path } = buildConnectorBezier(p1, connectingDraft.fromPort, p2, approxToPort);
            return (
              <path
                d={path}
                fill="none"
                stroke="#0EA5E9"
                strokeWidth={Math.max(2.5, 3 / Math.max(0.3, camera.zoom))}
                strokeDasharray="10 8"
                strokeLinecap="round"
                markerEnd="url(#mosaika-arrow)"
              />
            );
          })()}
        </svg>

        {/* Connector Midpoint Label Pills & Inline Editor */}
        {snapshot.connectors.map((conn: StudioConnector) => {
          const fromBox = nodeBoxes.get(conn.fromId);
          const toBox = nodeBoxes.get(conn.toId);
          if (!fromBox || !toBox) return null;
          const p1 = getPortPoint(fromBox, conn.fromPort);
          const p2 = getPortPoint(toBox, conn.toPort);
          const { midX, midY } = buildConnectorBezier(p1, conn.fromPort, p2, conn.toPort);
          const isSelected = selectedConnectorId === conn.id;
          if (!isSelected && !conn.label && !conn.syncTheme) return null;
          const pillScale = Math.max(1, Math.min(2.2, 1 / Math.max(0.32, camera.zoom)));
          const isBoardToBoard =
            snapshot.slides.some((s) => s.id === conn.fromId) &&
            snapshot.slides.some((s) => s.id === conn.toId);

          return (
            <div
              key={`pill-${conn.id}`}
              data-testid={`connector-pill-${conn.id}`}
              className="absolute"
              style={{
                left: midX,
                top: midY,
                transform: `translate(-50%, -50%) scale(${pillScale})`,
                zIndex: isSelected ? 55 : 40,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {isSelected ? (
                <div
                  data-testid="connector-smart-popover"
                  className="flex flex-col gap-1.5 p-2 rounded-xl shadow-xl min-w-[186px]"
                  style={{
                    backgroundColor: isDarkTheme ? '#181A20' : '#FFFFFF',
                    border: '1.5px solid #0EA5E9',
                    color: uiFg,
                  }}
                >
                  <div className="flex items-center gap-1">
                    <input
                      autoFocus
                      type="text"
                      data-testid="connector-label-input"
                      value={connectorLabelDraft}
                      onChange={(e) => {
                        setConnectorLabelDraft(e.target.value);
                        host.updateConnectorLabel(conn.id, e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          setSelectedConnectorId(null);
                        }
                      }}
                      placeholder="Label arrow..."
                      className="flex-1 min-w-0 bg-transparent text-[11px] font-medium outline-none px-1"
                    />
                    <button
                      type="button"
                      data-testid={`connector-delete-${conn.id}`}
                      title="Delete connection"
                      onClick={() => {
                        host.deleteConnector(conn.id);
                        setSelectedConnectorId(null);
                        onToast('Removed connection.');
                      }}
                      className="w-5 h-5 rounded-full inline-flex items-center justify-center text-red-500 hover:bg-red-500/15 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  {isBoardToBoard && (
                    <div
                      className="flex items-center justify-between gap-1.5 pt-1.5"
                      style={{ borderTop: `1px solid ${uiBorder}` }}
                    >
                      <button
                        type="button"
                        data-testid={`connector-sync-toggle-${conn.id}`}
                        onClick={() => {
                          const next = !conn.syncTheme;
                          host.updateConnectorSettings(conn.id, { syncTheme: next });
                          onToast(
                            next
                              ? 'Theme Sync enabled · Accent, font & backdrop now cascade downstream.'
                              : 'Theme Sync turned off for this link.'
                          );
                        }}
                        className="h-6 px-2 rounded-md text-[10px] font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: conn.syncTheme
                            ? '#10B981'
                            : isDarkTheme
                              ? 'rgba(255,255,255,0.08)'
                              : 'rgba(15,23,42,0.06)',
                          color: conn.syncTheme ? '#FFFFFF' : uiFg,
                        }}
                      >
                        {conn.syncTheme ? 'Sync Theme: ON' : 'Sync Theme'}
                      </button>

                      <div className="inline-flex items-center rounded-md p-0.5 gap-0.5" style={{ backgroundColor: isDarkTheme ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.06)' }}>
                        {(['fade', 'slide', 'zoom'] as readonly ConnectorTransitionId[]).map((tr) => {
                          const active = (conn.transition ?? 'fade') === tr;
                          return (
                            <button
                              key={tr}
                              type="button"
                              data-testid={`connector-transition-${tr}`}
                              onClick={() => host.updateConnectorSettings(conn.id, { transition: tr })}
                              className="px-1.5 py-0.5 rounded text-[9.5px] font-medium capitalize cursor-pointer"
                              style={{
                                backgroundColor: active ? '#0EA5E9' : 'transparent',
                                color: active ? '#FFFFFF' : uiMuted,
                              }}
                            >
                              {tr}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedConnectorId(conn.id);
                    setConnectorLabelDraft(conn.label ?? '');
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold shadow-sm cursor-pointer inline-flex items-center gap-1.5 hover:ring-2 hover:ring-sky-400"
                  style={{
                    backgroundColor: isDarkTheme ? '#181A20' : '#FFFFFF',
                    border: `1px solid ${conn.syncTheme ? '#10B981' : uiBorder}`,
                    color: uiFg,
                  }}
                >
                  {conn.syncTheme && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Theme Sync active" />
                  )}
                  <span>{conn.label || 'Theme Sync'}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Auto-Appearing Corner Minimap (Bottom-Right — zero overlap with centered FloatingDock!) */}
      {showMinimap && (
        <div
          data-testid="whiteboard-minimap"
          className="absolute bottom-4 z-20 w-[152px] h-[92px] rounded-xl p-2 shadow-lg cursor-pointer overflow-hidden"
          style={{
            right: rightOffsetPx,
            transition: 'right 200ms ease',
            backgroundColor: uiGlass,
            backdropFilter: 'blur(16px)',
            border: `1px solid ${uiBorder}`,
          }}
          title="Click anywhere on minimap to pan camera"
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / rect.width;
            const ny = (e.clientY - rect.top) / rect.height;
            const targetWorldX = minimapBounds.minX + nx * minimapBounds.width;
            const targetWorldY = minimapBounds.minY + ny * minimapBounds.height;
            setSmoothCamera(true);
            setCamera((prev) => ({
              ...prev,
              panX: Math.round(viewportBox.w / 2 - targetWorldX * prev.zoom),
              panY: Math.round(viewportBox.h / 2 - targetWorldY * prev.zoom),
            }));
          }}
        >
          <svg
            viewBox={`${minimapBounds.minX} ${minimapBounds.minY} ${minimapBounds.width} ${minimapBounds.height}`}
            className="w-full h-full block"
          >
            {snapshot.slides.map((b, i) => {
              const col =
                b.boardColor !== 'none'
                  ? BOARD_TAG_HEX[b.boardColor]
                  : i === snapshot.activeSlideIndex
                    ? snapshot.brandAccentHex
                    : uiMuted;
              return (
                <rect
                  key={b.id}
                  x={b.boardX}
                  y={b.boardY}
                  width={b.canvasWidth}
                  height={b.canvasHeight}
                  rx={40}
                  fill={col}
                  fillOpacity={i === snapshot.activeSlideIndex ? 0.55 : 0.3}
                  stroke={col}
                  strokeWidth={28}
                />
              );
            })}
            {snapshot.stickyNotes.map((n) => (
              <rect
                key={n.id}
                x={n.x}
                y={n.y}
                width={n.width}
                height={n.height}
                rx={24}
                fill={STICKY_STYLES[n.color]?.dot ?? '#EAB308'}
                fillOpacity={0.85}
              />
            ))}
            {/* Current Camera Viewport Box */}
            <rect
              x={-camera.panX / camera.zoom}
              y={-camera.panY / camera.zoom}
              width={viewportBox.w / camera.zoom}
              height={viewportBox.h / camera.zoom}
              rx={30}
              fill="none"
              stroke="#0EA5E9"
              strokeWidth={36}
            />
          </svg>
        </div>
      )}

      {/* Calm Top-Right Zoom & Tidy Controls (completely clear of centered bottom FloatingDock) */}
      <div
        data-testid="whiteboard-zoom-bar"
        className="absolute top-3.5 z-20 flex items-center gap-0.5 px-1.5 py-1 rounded-full shadow-lg text-[11px]"
        style={{
          right: rightOffsetPx,
          transition: 'right 200ms ease',
          backgroundColor: uiGlass,
          backdropFilter: 'blur(16px)',
          border: `1px solid ${uiBorder}`,
          color: uiFg,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-testid="btn-zoom-out"
          onClick={() => zoomStep(-0.12)}
          title="Zoom out"
          className="w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="btn-zoom-reset"
          onClick={() => focusBoard(snapshot.activeSlideIndex, true)}
          title="Center active artboard"
          className="px-1.5 h-7 rounded-full font-mono text-[11px] font-medium tabular-nums cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
        >
          {Math.round(camera.zoom * 100)}%
        </button>
        <button
          type="button"
          data-testid="btn-zoom-in"
          onClick={() => zoomStep(0.12)}
          title="Zoom in"
          className="w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="h-3.5 w-px mx-0.5" style={{ backgroundColor: uiBorder }} />
        <button
          type="button"
          data-testid="btn-zoom-fit"
          onClick={() => fitAllBoards(true)}
          title="Fit all boards & sticky notes in view"
          className="h-7 px-2 rounded-full inline-flex items-center gap-1 font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Maximize2 className="w-3 h-3" />
          <span className="hidden xl:inline">Fit</span>
        </button>
        {snapshot.slides.length > 1 && (
          <>
            <button
              type="button"
              data-testid="btn-tidy-storyboard"
              onClick={() => {
                host.autoLinkStoryboard();
                setTimeout(() => fitAllBoards(true), 40);
                onToast(`Aligned & linked ${snapshot.slides.length} scenes into a Storyboard.`);
              }}
              title="Arrange all boards into a linked 01 → 02 → 03 Storyboard with Theme Sync"
              className="h-7 px-2 rounded-full inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: snapshot.brandAccentHex,
                color: '#FFFFFF',
              }}
            >
              <Clapperboard className="w-3 h-3" />
              <span className="hidden xl:inline">Storyboard</span>
            </button>
            <button
              type="button"
              data-testid="btn-tidy-boards"
              onClick={() => {
                host.tidyArtboards('row');
                setTimeout(() => fitAllBoards(true), 40);
                onToast('Tidied artboards into a horizontal row.');
              }}
              title="Align all artboards into a single row"
              className="h-7 px-2 rounded-full inline-flex items-center gap-1 font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Rows3 className="w-3 h-3" />
              <span className="hidden xl:inline">Row</span>
            </button>
            <button
              type="button"
              data-testid="btn-tidy-grid"
              onClick={() => {
                host.tidyArtboards('grid');
                setTimeout(() => fitAllBoards(true), 40);
                onToast('Tidied artboards into a 2D corkboard grid.');
              }}
              title="Arrange artboards into a 2D sticky-board grid"
              className="h-7 px-2 rounded-full inline-flex items-center gap-1 font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            >
              <LayoutGrid className="w-3 h-3" />
              <span className="hidden xl:inline">Grid</span>
            </button>
          </>
        )}
      </div>

      {/* Connect Mode Floating Hint Pill */}
      {connectMode && (
        <div
          data-testid="connect-mode-banner"
          className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 pl-3.5 pr-1.5 py-1.5 rounded-full shadow-lg text-[11.5px] font-medium"
          style={{
            backgroundColor: '#0EA5E9',
            color: '#FFFFFF',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          <span>Connect Mode · Drag from any glowing dot to link boards</span>
          <button
            type="button"
            data-testid="btn-exit-connect-mode"
            onClick={() => onExitConnectMode?.()}
            className="h-6 px-2.5 rounded-full text-[11px] font-semibold bg-white/20 hover:bg-white/30 cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* Floating Bottom Dock Slot */}
      {children}
    </div>
  );
}

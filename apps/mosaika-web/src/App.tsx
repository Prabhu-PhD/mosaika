import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { MosaikaLogo } from '@bento/ui';
import {
  Check,
  Clapperboard,
  Download,
  FolderOpen,
  GitBranch,
  LayoutGrid,
  Link2,
  Moon,
  Palette,
  PanelLeft,
  PanelRight,
  Play,
  Redo2,
  Sparkles,
  StickyNote,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { ArtboardsPanel } from './components/ArtboardsPanel.js';
import { BrandKitModal } from './components/BrandKitModal.js';
import { DirectorTimeline } from './components/DirectorTimeline.js';
import { ExportModal } from './components/ExportModal.js';
import { FloatingDock } from './components/FloatingDock.js';
import { MotionStageCanvas } from './components/MotionStageCanvas.js';
import { PresentOverlay } from './components/PresentOverlay.js';
import type { TemplatesModalTab } from './components/RemixModal.js';
import { SpatialWhiteboard } from './components/SpatialWhiteboard.js';
import { SplashScreen } from './components/SplashScreen.js';
import { StageKeyframeTimeline } from './components/StageKeyframeTimeline.js';
import { StudioInspector, type InspectorDockMode } from './components/StudioInspector.js';
import { decodeSharePayload, encodeSharePayload } from './exporters.js';
import { CANVAS_PRESETS } from './presets.js';
import { evaluateCardAtTime } from './stageTimeline.js';
import { WebStudioHost } from './studioHost.js';

const LazyRemixModal = lazy(() =>
  import('./components/RemixModal.js').then((m) => ({ default: m.RemixModal }))
);

const PRESET_GROUPS = ['Web', 'Social', 'Print'] as const;

export function App() {
  const host = useMemo(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const initialSharePayload = hash.startsWith('#mosaika=') ? decodeSharePayload(hash) : null;
    return new WebStudioHost({ initialSharePayload, startBlank: true });
  }, []);

  const snapshot = useSyncExternalStore(
    (cb) => host.subscribe(cb),
    () => host.getSnapshot()
  );

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [showGridOverlay, setShowGridOverlay] = useState(false);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [artboardsOpen, setArtboardsOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024
  );
  const [inspectorMode, setInspectorMode] = useState<InspectorDockMode>('docked');
  const [lastVisibleInspectorMode, setLastVisibleInspectorMode] = useState<'docked' | 'floating'>('docked');
  const [connectMode, setConnectMode] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [stageTimelineCollapsed, setStageTimelineCollapsed] = useState(false);
  const [liveStageTimeSec, setLiveStageTimeSec] = useState(snapshot.stageTimeSec);
  const stageTimeRef = useRef(snapshot.stageTimeSec);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [scrubElapsedSec, setScrubElapsedSec] = useState<number | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [fitAllSignal, setFitAllSignal] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [brandKitOpen, setBrandKitOpen] = useState(false);
  const [presentOpen, setPresentOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templatesTab, setTemplatesTab] = useState<TemplatesModalTab>('showcases');
  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('mosaika_welcome_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [shareCopied, setShareCopied] = useState(false);

  const dismissWelcome = useCallback(() => {
    setWelcomeDismissed(true);
    try {
      window.localStorage.setItem('mosaika_welcome_dismissed_v1', '1');
    } catch {
      // Ignore storage failures
    }
  }, []);

  const openTemplates = useCallback((initial: TemplatesModalTab) => {
    setTemplatesTab(initial);
    setTemplatesOpen(true);
  }, []);
  const [toast, setToast] = useState<string | null>(null);

  const [widthInput, setWidthInput] = useState(String(snapshot.canvasWidth));
  const [heightInput, setHeightInput] = useState(String(snapshot.canvasHeight));

  useEffect(() => {
    setWidthInput(String(snapshot.canvasWidth));
    setHeightInput(String(snapshot.canvasHeight));
  }, [snapshot.canvasWidth, snapshot.canvasHeight]);

  // Keep UI light/dark chrome synced whenever host imports a .mosaika project or switches templates
  useEffect(() => {
    setTheme(snapshot.isDarkTheme ? 'dark' : 'light');
  }, [snapshot.isDarkTheme]);

  // Keep live Stage playhead synced with host when scrubbing/jumping
  useEffect(() => {
    stageTimeRef.current = snapshot.stageTimeSec;
    setLiveStageTimeSec(snapshot.stageTimeSec);
  }, [snapshot.stageTimeSec]);

  // Smooth 60fps Stage playback clock
  useEffect(() => {
    if (snapshot.studioMode !== 'stage' || !snapshot.stagePlaying) return;
    let rafId = 0;
    let lastMs = performance.now();
    const duration = Math.max(2, snapshot.stageDurationSec);

    const tick = (nowMs: number) => {
      const dt = Math.min(0.1, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      let next = stageTimeRef.current + dt;
      if (next >= duration) {
        if (snapshot.stageLoop) {
          next = next % duration;
        } else {
          next = duration;
          stageTimeRef.current = next;
          setLiveStageTimeSec(next);
          host.setStageTime(next);
          host.setStagePlaying(false);
          return;
        }
      }
      stageTimeRef.current = next;
      setLiveStageTimeSec(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      host.setStageTime(stageTimeRef.current);
    };
  }, [host, snapshot.stageDurationSec, snapshot.stageLoop, snapshot.stagePlaying, snapshot.studioMode]);

  // Auto-open Bottom Director Timeline whenever Motion playback or Beat editing starts
  useEffect(() => {
    if (snapshot.motionPlaying || snapshot.editingBeatId) {
      setTimelineOpen(true);
    }
  }, [snapshot.motionPlaying, snapshot.editingBeatId]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  // Global Studio Keyboard Shortcuts (G = Grid, Space = Shuffle, Ctrl/Cmd+Z/Y = Undo/Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName.toLowerCase();
      const isEditingText = tag === 'textarea' || tag === 'input' || tag === 'select';

      if ((e.ctrlKey || e.metaKey) && !isEditingText) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          host.undo();
          return;
        }
        if ((key === 'z' && e.shiftKey) || key === 'y') {
          e.preventDefault();
          host.redo();
          return;
        }
        if (key === 'd' && snapshot.studioMode === 'stage') {
          const selId = host.getSnapshot().selectedCardIds[0];
          if (selId) {
            e.preventDefault();
            host.duplicateStageCard(selId);
            showToast('Duplicated card.');
          }
          return;
        }
      }

      if (isEditingText) return;
      if (e.key === 'Escape' && connectMode) {
        setConnectMode(false);
        return;
      }

      // Stage Mode direct keyboard ergonomics: Delete card + Arrow-key nudging (Shift = 10px)
      if (snapshot.studioMode === 'stage' && !exportOpen && !templatesOpen && !brandKitOpen) {
        const snap = host.getSnapshot();
        const selId = snap.selectedCardIds[0];
        if (selId && (e.key === 'Delete' || e.key === 'Backspace')) {
          e.preventDefault();
          host.deleteCardById(selId);
          showToast('Deleted card.');
          return;
        }
        if (
          selId &&
          (e.key === 'ArrowLeft' ||
            e.key === 'ArrowRight' ||
            e.key === 'ArrowUp' ||
            e.key === 'ArrowDown')
        ) {
          const card = snap.cards.find((c) => c.id === selId);
          if (card) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 2;
            const pose = evaluateCardAtTime(
              card,
              snap.stageTimeSec,
              snap.canvasWidth,
              snap.canvasHeight
            );
            const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
            const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
            host.updateCardFreeTransform(
              selId,
              { left: pose.x + dx, top: pose.y + dy, width: pose.width, height: pose.height },
              { recordUndo: false }
            );
            return;
          }
        }
      }

      if (e.key === 'g' || e.key === 'G') {
        setShowGridOverlay((prev) => !prev);
      } else if (e.code === 'Space' && !exportOpen && !templatesOpen && !presentOpen && !brandKitOpen) {
        e.preventDefault();
        if (snapshot.studioMode === 'stage') {
          host.setStagePlaying(!snapshot.stagePlaying);
        } else if (timelineOpen) {
          setScrubElapsedSec(null);
          host.toggleMotionPlaying();
        } else {
          host.randomizeSeed();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    brandKitOpen,
    connectMode,
    exportOpen,
    host,
    presentOpen,
    showToast,
    snapshot.stagePlaying,
    snapshot.studioMode,
    templatesOpen,
    timelineOpen,
  ]);

  // Global Ctrl+V Clipboard Image Paste into selected card (#17)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i]!;
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          const snap = host.getSnapshot();
          const targetId = snap.selectedCardIds[0] ?? snap.cards[0]?.id;
          if (!targetId) return;
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              host.addCardImages(targetId, [reader.result], true);
              showToast('Pasted image into card.');
            }
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [host, showToast]);

  const isDark = theme === 'dark';

  const commitDimensions = (nextWStr: string, nextHStr: string) => {
    const w = Number.parseInt(nextWStr, 10);
    const h = Number.parseInt(nextHStr, 10);
    if (!Number.isFinite(w) || !Number.isFinite(h)) return;
    host.setCanvasDimensions(w, h, snapshot.canvasPadding);
  };

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setTheme(nextDark ? 'dark' : 'light');
    host.setTheme(nextDark);
  };

  const handleCopyShareUrl = async () => {
    const payload = host.toSharePayload();
    if (!payload) return;
    const encoded = encodeSharePayload(payload);
    const url = `${window.location.origin}${window.location.pathname}#mosaika=${encoded}`;
    window.history.replaceState(null, '', `#mosaika=${encoded}`);
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      showToast('Copied zero-backend share link.');
      setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // Ignore clipboard permission denials
    }
  };

  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const well = isDark ? '#181A20' : '#F4F5F8';
  const fg = isDark ? '#F4F4F5' : '#18181B';
  const muted = isDark ? '#9CA3AF' : '#64748B';

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{
        backgroundColor: isDark ? '#090A0D' : '#EEF0F4',
        color: fg,
      }}
    >
      <SplashScreen isDarkTheme={isDark} />

      {/* Calm 52px Top Studio Bar — 3 quiet clusters */}
      <header
        className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-3"
        style={{
          backgroundColor: isDark ? '#111216' : '#FFFFFF',
          borderBottom: `1px solid ${border}`,
        }}
      >
        {/* Left: Brand + Primary Mode Switcher (Stage | Boards) + Contextual Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center"
              style={{
                backgroundColor: isDark ? '#F4F4F5' : '#18181B',
                color: isDark ? '#111216' : '#FFFFFF',
              }}
            >
              <MosaikaLogo className="h-4 w-4" />
            </span>
            <span className="text-[14px] font-semibold tracking-tight">Mosaika</span>
          </div>

          {/* Primary Studio Mode Switch: Motion Stage (1 Artboard + Keyframes) vs Multi-Artboard Boards */}
          <div
            data-testid="studio-mode-switcher"
            className="inline-flex items-center rounded-lg p-0.5 text-[11.5px] font-medium"
            style={{ backgroundColor: well, border: `1px solid ${border}` }}
          >
            <button
              type="button"
              data-testid="mode-btn-stage"
              onClick={() => host.setStudioMode('stage')}
              className="h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  snapshot.studioMode === 'stage'
                    ? isDark
                      ? '#272935'
                      : '#FFFFFF'
                    : 'transparent',
                color: snapshot.studioMode === 'stage' ? fg : muted,
                boxShadow:
                  snapshot.studioMode === 'stage' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
              title="Motion Stage: 1 Artboard + off-stage cards + multi-track keyframe timeline"
            >
              <Clapperboard className="w-3.5 h-3.5" />
              <span>Stage</span>
            </button>
            <button
              type="button"
              data-testid="mode-btn-boards"
              onClick={() => host.setStudioMode('boards')}
              className="h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  snapshot.studioMode === 'boards'
                    ? isDark
                      ? '#272935'
                      : '#FFFFFF'
                    : 'transparent',
                color: snapshot.studioMode === 'boards' ? fg : muted,
                boxShadow:
                  snapshot.studioMode === 'boards' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
              title="Multi-Artboard Whiteboard: connected boards, sticky notes & slide decks"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Boards</span>
              <span className="font-mono text-[10px] opacity-65">{snapshot.slides.length}</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="topbar-btn-examples"
            onClick={() => openTemplates('examples')}
            title="Browse and open 4 flagship .mosaika example projects"
            className="h-8 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{ backgroundColor: well, color: fg }}
          >
            <FolderOpen className="w-3.5 h-3.5" style={{ color: snapshot.brandAccentHex }} />
            <span>Examples</span>
          </button>

          <button
            type="button"
            data-testid="topbar-btn-templates"
            onClick={() =>
              openTemplates(snapshot.studioMode === 'stage' ? 'showreels' : 'showcases')
            }
            className="h-8 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{ backgroundColor: well, color: fg }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: snapshot.brandAccentHex }} />
            <span>Templates</span>
          </button>

          <button
            type="button"
            data-testid="topbar-btn-brand-kit"
            onClick={() => setBrandKitOpen(true)}
            title="Ingest brand guidelines document or logo assets to create a Brand System"
            className="h-8 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{ backgroundColor: well, color: fg }}
          >
            <Palette className="w-3.5 h-3.5" style={{ color: snapshot.brandKit.primaryHex }} />
            <span className="hidden sm:inline">Brand Kit</span>
          </button>

          {snapshot.studioMode === 'boards' && (
            <>
              <button
                type="button"
                data-testid="topbar-btn-artboards"
                onClick={() => setArtboardsOpen((v) => !v)}
                title={artboardsOpen ? 'Hide Artboards panel' : 'Show Artboards panel'}
                className="h-8 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: artboardsOpen
                    ? isDark
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(15,23,42,0.08)'
                    : well,
                  color: fg,
                }}
              >
                <PanelLeft className="w-3.5 h-3.5" style={{ color: muted }} />
                <span className="hidden lg:inline">Panel</span>
              </button>

              <button
                type="button"
                data-testid="topbar-btn-sticky"
                onClick={() => {
                  host.addStickyNote();
                  setFitAllSignal((s) => s + 1);
                  showToast('Added sticky note · Drag it onto any Artboard to turn it into a card.');
                }}
                title="Drop a freeform sticky note on the whiteboard"
                className="h-8 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{ backgroundColor: well, color: fg }}
              >
                <StickyNote className="w-3.5 h-3.5 text-amber-500" />
                <span className="hidden md:inline">Sticky</span>
              </button>

              <button
                type="button"
                data-testid="topbar-btn-connect"
                onClick={() => {
                  const next = !connectMode;
                  setConnectMode(next);
                  if (next) setFitAllSignal((s) => s + 1);
                }}
                title="Highlight board edge ports to drag and connect flows"
                className="h-8 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: connectMode ? '#0EA5E9' : well,
                  color: connectMode ? '#FFFFFF' : fg,
                }}
              >
                <GitBranch
                  className="w-3.5 h-3.5"
                  style={{ color: connectMode ? '#FFFFFF' : '#0EA5E9' }}
                />
                <span className="hidden md:inline">Connect</span>
              </button>
            </>
          )}
        </div>

        {/* Center: Format Preset Pill + Compact W × H */}
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Canvas Preset"
            data-testid="canvas-preset-select"
            value={snapshot.presetId}
            onChange={(e) => {
              if (e.target.value !== 'custom') {
                host.selectPreset(e.target.value);
              }
            }}
            className="h-8 px-3 rounded-lg text-[12px] font-medium outline-none cursor-pointer"
            style={{
              backgroundColor: well,
              color: fg,
              border: `1px solid ${border}`,
            }}
          >
            {PRESET_GROUPS.map((group) => (
              <optgroup key={group} label={group}>
                {CANVAS_PRESETS.filter((p) => p.group === group).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </optgroup>
            ))}
            {snapshot.presetId === 'custom' && <option value="custom">Custom Size</option>}
          </select>

          <div
            className="hidden lg:flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11.5px] font-mono"
            style={{ backgroundColor: well, border: `1px solid ${border}` }}
          >
            <input
              aria-label="Canvas Width"
              data-testid="canvas-width-input"
              type="number"
              min={320}
              max={3840}
              value={widthInput}
              onChange={(e) => setWidthInput(e.target.value)}
              onBlur={() => commitDimensions(widthInput, heightInput)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitDimensions(widthInput, heightInput);
              }}
              className="w-11 bg-transparent text-right outline-none"
            />
            <span style={{ color: muted }}>×</span>
            <input
              aria-label="Canvas Height"
              data-testid="canvas-height-input"
              type="number"
              min={240}
              max={3840}
              value={heightInput}
              onChange={(e) => setHeightInput(e.target.value)}
              onBlur={() => commitDimensions(widthInput, heightInput)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitDimensions(widthInput, heightInput);
              }}
              className="w-11 bg-transparent text-right outline-none"
            />
          </div>
        </div>

        {/* Right: Undo/Redo, Theme, Share, Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="inline-flex items-center rounded-lg p-0.5"
            style={{ backgroundColor: well }}
          >
            <button
              type="button"
              data-testid="btn-studio-undo"
              disabled={!snapshot.canUndo}
              onClick={() => host.undo()}
              title="Undo (Ctrl+Z)"
              className="w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="btn-studio-redo"
              disabled={!snapshot.canRedo}
              onClick={() => host.redo()}
              title="Redo (Ctrl+Shift+Z)"
              className="w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer disabled:opacity-30"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            data-testid="btn-toggle-theme"
            onClick={handleToggleTheme}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: well }}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            data-testid="topbar-btn-present"
            onClick={() => setPresentOpen(true)}
            title="Present connected artboards full-screen"
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer"
            style={{ backgroundColor: well, color: fg }}
          >
            <Play className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Present</span>
          </button>

          <button
            type="button"
            data-testid="btn-share-url"
            onClick={() => void handleCopyShareUrl()}
            className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer"
            style={{
              backgroundColor: shareCopied ? '#059669' : well,
              color: shareCopied ? '#FFFFFF' : fg,
            }}
          >
            {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>{shareCopied ? 'Copied' : 'Share'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-open-export"
            onClick={() => setExportOpen(true)}
            className="h-8 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: isDark ? '#F4F4F5' : '#18181B',
              color: isDark ? '#111216' : '#FFFFFF',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            data-testid="topbar-btn-inspector"
            onClick={() => {
              if (inspectorMode === 'hidden') {
                setInspectorMode(lastVisibleInspectorMode);
              } else {
                setLastVisibleInspectorMode(inspectorMode);
                setInspectorMode('hidden');
              }
            }}
            title={
              inspectorMode === 'hidden'
                ? 'Show right inspector panel'
                : 'Hide right inspector panel'
            }
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors"
            style={{
              backgroundColor:
                inspectorMode !== 'hidden'
                  ? isDark
                    ? 'rgba(255,255,255,0.12)'
                    : 'rgba(15,23,42,0.08)'
                  : well,
              color: fg,
            }}
          >
            <PanelRight className="w-3.5 h-3.5" style={{ color: inspectorMode !== 'hidden' ? fg : muted }} />
          </button>
        </div>
      </header>

      {/* Main Workbench: Stage Mode (Single Artboard + Pasteboard) OR Boards Mode (Multi-Artboard Whiteboard) */}
      <main className="relative flex-1 min-h-0 flex overflow-hidden">
        {snapshot.studioMode === 'stage' ? (
          <MotionStageCanvas
            snapshot={snapshot}
            isDarkTheme={isDark}
            liveTimeSec={liveStageTimeSec}
            fitSignal={fitAllSignal}
            onSelectCards={(ids) => host.selectCards(ids)}
            onUpdateCardText={(cardId, text) => host.updateCardText(cardId, text)}
            onAddCardImages={(cardId, urls) => {
              host.addCardImages(cardId, urls, true);
              showToast(
                urls.length > 1 ? `Added ${urls.length} photos as a live slideshow.` : 'Added photo to card.'
              );
            }}
            onSetCardVideo={(cardId, videoUrl, fileName) => {
              host.setCardVideo(cardId, videoUrl, fileName, true);
              showToast(`Added looping video clip "${fileName || 'clip'}" to card.`);
            }}
            onTransformCard={(cardId, rect, recordUndo) => {
              host.updateCardFreeTransform(cardId, rect, { recordUndo });
            }}
            onAddFreeCard={(placement) => {
              host.addFreeCard(placement);
              showToast(
                placement === 'center'
                  ? 'Added card onto stage.'
                  : `Added off-stage card (${placement}). Scrub timeline & drag onto stage to animate!`
              );
            }}
            onImportWorkspaceFile={(rawJson, fileName) => {
              const ok = host.importWorkspaceJson(rawJson);
              if (ok) {
                setFitAllSignal((s) => s + 1);
                showToast(`Opened project "${fileName.replace(/\.(mosaika|json)$/i, '')}".`);
              } else {
                showToast(`Could not open "${fileName}" — invalid .mosaika workspace file.`);
              }
            }}
            onOpenExamples={() => openTemplates('examples')}
            onOpenBrandKit={() => setBrandKitOpen(true)}
            onToggleClipPreview={() => host.setStageClipPreview(!snapshot.stageClipPreview)}
          />
        ) : (
          <>
            <ArtboardsPanel
              open={artboardsOpen}
              host={host}
              snapshot={snapshot}
              isDarkTheme={isDark}
              onFocusBoard={() => setFocusSignal((s) => s + 1)}
              onToast={showToast}
            />

            <SpatialWhiteboard
              host={host}
              snapshot={snapshot}
              isDarkTheme={isDark}
              showGridOverlay={showGridOverlay}
              previewMode={previewMode}
              focusSignal={focusSignal}
              fitAllSignal={fitAllSignal}
              rightOffsetPx={inspectorMode === 'floating' ? 320 : 16}
              connectMode={connectMode}
              onExitConnectMode={() => setConnectMode(false)}
              scrubElapsedSec={scrubElapsedSec}
              onPlayheadTick={(sec) => setPlayheadSec(sec)}
              onSelectCards={(ids) => host.selectCards(ids)}
              onUpdateCardText={(cardId, text) => host.updateCardText(cardId, text)}
              onSetCardImage={(cardId, dataUrl) => host.setCardImageDataUrl(cardId, dataUrl, true)}
              onAddCardImages={(cardId, urls) => {
                host.addCardImages(cardId, urls, true);
                showToast(urls.length > 1 ? `Added ${urls.length} photos as a live slideshow.` : 'Added photo to card.');
              }}
              onSetCardVideo={(cardId, videoUrl, fileName) => {
                host.setCardVideo(cardId, videoUrl, fileName, true);
                showToast(`Added looping video clip "${fileName || 'clip'}" to card.`);
              }}
              onSwapCardContents={(src, dst) => {
                host.swapCardContents(src, dst);
                showToast('Swapped tile contents.');
              }}
              onDeleteCard={(cardId) => host.deleteCardAndReflow(cardId)}
              onResizeSplit={(nodeId, ratio, snap, commit) =>
                host.resizeActiveSplit(nodeId, ratio, snap, commit)
              }
              onAddCard={() => {
                host.addCard();
              }}
              onOpenTemplates={(tab) => openTemplates(tab)}
              onExportArtboard={() => setExportOpen(true)}
              onToast={showToast}
            >
              <FloatingDock
                host={host}
                snapshot={snapshot}
                isDarkTheme={isDark}
                showGridOverlay={showGridOverlay}
                previewMode={previewMode}
                timelineOpen={timelineOpen}
                onToggleTimeline={() => setTimelineOpen((v) => !v)}
                onToggleGrid={() => setShowGridOverlay((v) => !v)}
                onSetPreviewMode={(mode) => setPreviewMode(mode)}
                onAddCard={() => {
                  host.addCard();
                }}
              />
            </SpatialWhiteboard>
          </>
        )}

        <StudioInspector
          host={host}
          snapshot={snapshot}
          isDarkTheme={isDark}
          dockMode={inspectorMode}
          onChangeDockMode={(next) => {
            if (next !== 'hidden') setLastVisibleInspectorMode(next);
            setInspectorMode(next);
          }}
          onOpenExportVideo={() => setExportOpen(true)}
          onToast={showToast}
        />

        {/* Gentle First-Time Onboarding Pill (only shown when artboard already has cards!) */}
        {!welcomeDismissed && !toast && snapshot.cards.length > 0 && (
          <div
            data-testid="welcome-guide-pill"
            className="fixed top-[62px] left-1/2 md:left-[calc(50%-148px)] -translate-x-1/2 z-30 flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-full text-[11.5px] shadow-md max-w-[92vw]"
            style={{
              backgroundColor: isDark ? 'rgba(20, 22, 27, 0.92)' : 'rgba(255, 255, 255, 0.94)',
              backdropFilter: 'blur(12px)',
              border: `1px solid ${border}`,
              color: fg,
            }}
          >
            <span style={{ color: muted }}>Click any card to edit, or start from</span>
            <button
              type="button"
              data-testid="welcome-btn-templates"
              onClick={() => {
                dismissWelcome();
                openTemplates('showcases');
              }}
              className="font-semibold underline underline-offset-2 cursor-pointer"
              style={{ color: fg }}
            >
              Templates
            </button>
            <span style={{ color: muted }}>or</span>
            <button
              type="button"
              data-testid="welcome-btn-notes"
              onClick={() => {
                dismissWelcome();
                openTemplates('notes');
              }}
              className="font-semibold underline underline-offset-2 cursor-pointer"
              style={{ color: fg }}
            >
              Paste Notes
            </button>
            <button
              type="button"
              aria-label="Dismiss tip"
              data-testid="welcome-btn-dismiss"
              onClick={dismissWelcome}
              className="w-5 h-5 rounded-full inline-flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Quiet Floating Toast */}
        {toast && (
          <div
            role="status"
            data-testid="studio-toast"
            className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-full text-[12px] font-medium shadow-lg"
            style={{
              backgroundColor: isDark ? '#F4F4F5' : '#18181B',
              color: isDark ? '#111216' : '#FFFFFF',
            }}
          >
            {toast}
          </div>
        )}
      </main>

      {snapshot.studioMode === 'stage' ? (
        <StageKeyframeTimeline
          snapshot={snapshot}
          isDarkTheme={isDark}
          liveTimeSec={liveStageTimeSec}
          collapsed={stageTimelineCollapsed}
          onToggleCollapsed={() => setStageTimelineCollapsed((v) => !v)}
          onSetPlaying={(playing) => host.setStagePlaying(playing)}
          onScrubTime={(t) => {
            stageTimeRef.current = t;
            setLiveStageTimeSec(t);
            host.setStageTime(t);
          }}
          onSetDuration={(sec) => host.setStageDuration(sec)}
          onSelectCard={(cardId) => host.selectCards([cardId])}
          onAddKeyframe={(cardId) => {
            host.upsertCardKeyframeAtCurrentTime(cardId);
            showToast(`Recorded keyframe at ${liveStageTimeSec.toFixed(2)}s.`);
          }}
          onMoveKeyframe={(cardId, kfId, t) => host.moveCardKeyframeTime(cardId, kfId, t)}
          onSetKeyframeEasing={(cardId, kfId, easing) =>
            host.setCardKeyframeEasing(cardId, kfId, easing)
          }
          onDeleteKeyframe={(cardId, kfId) => host.deleteCardKeyframe(cardId, kfId)}
          onSnapToBento={(shuffle) => {
            host.snapOnStageCardsToBento(shuffle);
            showToast('Snapped on-stage cards into a clean Bento layout.');
          }}
          onStaggerCards={() => {
            host.staggerStageCards(0.18);
            showToast('Staggered card entrances (+0.18s per card).');
          }}
          onMakeMarquee={() => {
            host.applyStageMarqueeRow();
            showToast('Applied full-bleed linear Marquee choreography.');
          }}
          onSetSnapOptions={(patch) => host.setSnapOptions(patch)}
          onOpenExport={() => setExportOpen(true)}
        />
      ) : (
        <DirectorTimeline
          open={timelineOpen && snapshot.cards.length > 0}
          host={host}
          snapshot={snapshot}
          isDarkTheme={isDark}
          playheadSec={scrubElapsedSec ?? playheadSec}
          onScrubSec={(sec) => {
            setScrubElapsedSec(sec);
            if (sec !== null) setPlayheadSec(sec);
          }}
          onClose={() => {
            setTimelineOpen(false);
            setScrubElapsedSec(null);
            if (snapshot.editingBeatId) host.selectMotionBeat(null);
          }}
          onOpenExportVideo={() => setExportOpen(true)}
          onToast={showToast}
        />
      )}

      {templatesOpen && (
        <Suspense fallback={null}>
          <LazyRemixModal
            open={templatesOpen}
            initialTab={templatesTab}
            host={host}
            snapshot={snapshot}
            isDarkTheme={isDark}
            onThemeSync={(nextDark) => setTheme(nextDark ? 'dark' : 'light')}
            onFitAll={() => setFitAllSignal((s) => s + 1)}
            onClose={() => setTemplatesOpen(false)}
            onToast={showToast}
          />
        </Suspense>
      )}

      <BrandKitModal
        open={brandKitOpen}
        host={host}
        currentKit={snapshot.brandKit}
        isDarkTheme={isDark}
        onThemeSync={(nextDark) => setTheme(nextDark ? 'dark' : 'light')}
        onFitAll={() => setFitAllSignal((s) => s + 1)}
        onClose={() => setBrandKitOpen(false)}
        onToast={showToast}
      />

      <ExportModal
        open={exportOpen}
        host={host}
        snapshot={snapshot}
        sharePayload={host.toSharePayload()}
        isDarkTheme={isDark}
        onClose={() => setExportOpen(false)}
      />

      <PresentOverlay
        open={presentOpen}
        host={host}
        snapshot={snapshot}
        isDarkTheme={isDark}
        onClose={() => setPresentOpen(false)}
      />
    </div>
  );
}

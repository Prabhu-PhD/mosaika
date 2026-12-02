import { useEffect, useRef, useState } from 'react';
import type {
  CellShapeKind,
  LayoutIntent,
  StylePresetId,
} from '@bento/contract';
import {
  CELL_SHAPE_KINDS,
  CELL_SHAPE_LABELS,
  LAYOUT_INTENTS,
  STYLE_PRESETS,
} from '@bento/core';
import {
  AlignCenter,
  AlignLeft,
  ArrowDownLeft,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Film,
  ImagePlus,
  Lock,
  PanelRight,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  Rows2,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { MORPH_CHOREOGRAPHY_OPTIONS } from '../bentoMorph.js';
import { evaluateCardAtTime } from '../stageTimeline.js';
import {
  CARD_BLOCK_OPTIONS,
  CARD_PATTERN_OPTIONS,
  type CardBlockType,
  type CardBorderStyle,
  type CardPatternKind,
  type CardShadowDepth,
  type CardSurfaceTreatment,
  type CardTextScale,
  type ChartVariant,
  type MockupDeviceKind,
  type SlideshowTransition,
} from '../cardBlocks.js';
import { BRAND_ACCENT_SWATCHES } from '../presets.js';
import type { StudioCard, StudioSnapshot, WebStudioHost } from '../studioHost.js';
import {
  AMBIENT_MOTION_OPTIONS,
  BACKDROP_OPTIONS,
  CARD_ICON_OPTIONS,
  extractBrandFromImageFile,
  FONT_PAIRINGS,
  HOVER_INTERACTION_OPTIONS,
  MOTION_ORDER_OPTIONS,
  MOTION_SPEED_OPTIONS,
  MOTION_STYLE_OPTIONS,
  type CardTextAlign,
} from '../visualCraft.js';
import { CardIcon } from './CardIcon.js';
import { StructuredWidgetEditor } from './StructuredWidgetEditor.js';

export type InspectorDockMode = 'docked' | 'floating' | 'hidden';
export type InspectorTab = 'canvas' | 'card' | 'motion';

export interface StudioInspectorProps {
  host: WebStudioHost;
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  dockMode: InspectorDockMode;
  onChangeDockMode: (mode: InspectorDockMode) => void;
  onOpenExportVideo: () => void;
  onToast: (message: string) => void;
}

function readImageDataUrl(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

const ALIGN_OPTIONS: ReadonlyArray<{ id: CardTextAlign; label: string; icon: typeof AlignLeft }> = [
  { id: 'tl', label: 'Top', icon: AlignLeft },
  { id: 'bl', label: 'Bottom', icon: ArrowDownLeft },
  { id: 'center', label: 'Center', icon: AlignCenter },
  { id: 'split', label: 'Split', icon: ArrowUpDown },
];

export function StudioInspector({
  host,
  snapshot,
  isDarkTheme,
  dockMode,
  onChangeDockMode,
  onOpenExportVideo,
  onToast,
}: StudioInspectorProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const cardPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const cardVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [extractingLogo, setExtractingLogo] = useState(false);
  const [activeTab, setActiveTab] = useState<InspectorTab>('canvas');

  const selectedCard: StudioCard | null =
    snapshot.selectedCardIds.length === 1
      ? snapshot.cards.find((c) => c.id === snapshot.selectedCardIds[0]) ?? null
      : null;

  const selectedCardId = selectedCard?.id ?? null;
  useEffect(() => {
    if (selectedCardId) {
      setActiveTab('card');
    } else {
      setActiveTab((prev) => (prev === 'card' ? 'canvas' : prev));
    }
  }, [selectedCardId]);

  const mode: InspectorTab =
    activeTab === 'card' && !selectedCard ? 'canvas' : activeTab;
  const doc = snapshot.activeDoc;

  const bg = isDarkTheme ? '#111216' : '#FFFFFF';
  const well = isDarkTheme ? '#181A20' : '#F6F7F9';
  const border = isDarkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const fg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';
  const activeBg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const activeFg = isDarkTheme ? '#111216' : '#FFFFFF';

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractingLogo(true);
    try {
      const extracted = await extractBrandFromImageFile(file);
      if (extracted) {
        host.setBrandAccent(extracted.accentHex);
        onToast(`Extracted brand accent ${extracted.accentHex} from logo.`);
      } else {
        onToast('Could not read image colors from that file.');
      }
    } finally {
      setExtractingLogo(false);
    }
  };

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await readImageDataUrl(file);
    if (dataUrl) {
      host.setBackdropImage(dataUrl);
      onToast('Applied custom photo backdrop with glass cards.');
    }
  };

  const handleCardPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0 || !selectedCard) return;
    const urls = (await Promise.all(files.map(readImageDataUrl))).filter(
      (u): u is string => Boolean(u)
    );
    if (urls.length === 0) return;
    host.addCardImages(selectedCard.id, urls, true);
    onToast(
      urls.length > 1
        ? `Added ${urls.length} photos as a live slideshow.`
        : (selectedCard.images?.length ?? 0) >= 1 || selectedCard.imageDataUrl
          ? 'Added photo to card slideshow.'
          : 'Added photo to card.'
    );
  };

  const handleCardVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedCard || !file.type.startsWith('video/')) return;
    const objectUrl = URL.createObjectURL(file);
    host.setCardVideo(selectedCard.id, objectUrl, file.name, true);
    onToast(`Added looping video clip "${file.name}" to card.`);
  };

  if (dockMode === 'hidden') return null;

  const isFloating = dockMode === 'floating';
  const floatingBg = isDarkTheme ? 'rgba(17,18,22,0.92)' : 'rgba(255,255,255,0.94)';

  return (
    <aside
      data-testid="studio-inspector"
      data-dock-mode={dockMode}
      className={
        isFloating
          ? 'absolute top-3 right-3 bottom-4 z-30 w-[296px] rounded-2xl shadow-2xl flex flex-col overflow-hidden select-none'
          : 'w-[296px] shrink-0 h-full flex flex-col overflow-hidden select-none'
      }
      style={{
        backgroundColor: isFloating ? floatingBg : bg,
        backdropFilter: isFloating ? 'blur(20px)' : undefined,
        color: fg,
        border: isFloating ? `1px solid ${border}` : undefined,
        borderLeft: isFloating ? undefined : `1px solid ${border}`,
      }}
    >
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleLogoUpload(e)}
      />
      <input
        ref={wallpaperInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleWallpaperUpload(e)}
      />
      <input
        ref={cardPhotoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => void handleCardPhotoUpload(e)}
      />
      <input
        ref={cardVideoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleCardVideoUpload}
      />

      {/* Calm 3-Tab Mode Switcher (Canvas | Card | Motion) + Float/Dock button */}
      <div
        className="px-3.5 pt-3 pb-2.5 shrink-0 flex items-center gap-1.5"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        <div
          className="flex-1 grid grid-cols-3 p-1 rounded-lg text-[11.5px] font-medium"
          style={{ backgroundColor: well }}
        >
          <button
            type="button"
            data-testid="inspector-tab-canvas"
            onClick={() => {
              setActiveTab('canvas');
              host.selectCards([]);
            }}
            className="py-1.5 rounded-md transition-all cursor-pointer"
            style={{
              backgroundColor: mode === 'canvas' ? bg : 'transparent',
              color: mode === 'canvas' ? fg : muted,
              boxShadow: mode === 'canvas' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
            }}
          >
            Canvas
          </button>
          <button
            type="button"
            data-testid="inspector-tab-card"
            disabled={!selectedCard && snapshot.cards.length === 0}
            onClick={() => {
              if (!selectedCard && snapshot.cards[0]) {
                host.selectCards([snapshot.cards[0].id]);
              }
              setActiveTab('card');
            }}
            className="py-1.5 rounded-md transition-all cursor-pointer disabled:opacity-40 truncate px-1"
            style={{
              backgroundColor: mode === 'card' ? bg : 'transparent',
              color: mode === 'card' ? fg : muted,
              boxShadow: mode === 'card' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
            }}
          >
            {selectedCard
              ? `Card #${String(
                  Math.max(1, snapshot.cards.findIndex((c) => c.id === selectedCard.id) + 1)
                ).padStart(2, '0')}`
              : 'Card'}
          </button>
          <button
            type="button"
            data-testid="inspector-tab-motion"
            onClick={() => setActiveTab('motion')}
            className="py-1.5 rounded-md transition-all cursor-pointer"
            style={{
              backgroundColor: mode === 'motion' ? bg : 'transparent',
              color: mode === 'motion' ? fg : muted,
              boxShadow: mode === 'motion' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
            }}
          >
            Motion
          </button>
        </div>

        <button
          type="button"
          data-testid="btn-toggle-inspector-float"
          onClick={() => onChangeDockMode(isFloating ? 'docked' : 'floating')}
          title={isFloating ? 'Dock inspector to right edge' : 'Float inspector over infinite canvas'}
          className="w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:opacity-90"
          style={{
            backgroundColor: isFloating ? snapshot.brandAccentHex : well,
            color: isFloating ? '#FFFFFF' : muted,
          }}
        >
          {isFloating ? (
            <PanelRight className="w-3.5 h-3.5" />
          ) : (
            <PictureInPicture2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Scrollable Calm Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-5">
        {mode === 'canvas' ? (
          <>
            {/* Section 1: Layout (single focused home — Templates live in Top Bar, +Card in Dock) */}
            <section className="space-y-3" aria-label="Layout settings">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                  Layout
                </h3>
                {snapshot.cards.length > 0 && (
                  <span className="text-[10.5px] font-mono" style={{ color: muted }}>
                    {snapshot.cards.length} {snapshot.cards.length === 1 ? 'card' : 'cards'}
                  </span>
                )}
              </div>

              {/* Consistent Outer Margin & Grid Snapping Checkboxes */}
              <div
                className="p-2.5 rounded-xl space-y-2.5"
                style={{ backgroundColor: well, border: `1px solid ${border}` }}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium" style={{ color: fg }}>
                      Outer Margin
                    </span>
                    <span className="font-mono tabular-nums" style={{ color: muted }}>
                      {Math.round(snapshot.canvasPadding)}px
                    </span>
                  </div>
                  <input
                    aria-label="Outer artboard margin"
                    data-testid="studio-outer-margin-slider"
                    type="range"
                    min={0}
                    max={80}
                    step={2}
                    value={Math.round(snapshot.canvasPadding)}
                    onChange={(e) =>
                      host.setCanvasDimensions(
                        snapshot.canvasWidth,
                        snapshot.canvasHeight,
                        Number(e.target.value)
                      )
                    }
                    className="studio-range w-full"
                    style={{ color: fg }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-1.5 text-[11.5px] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="inspector-chk-snap-grid"
                      checked={snapshot.snapToGrid}
                      onChange={(e) => host.setSnapOptions({ snapToGrid: e.target.checked })}
                      className="rounded accent-blue-600 cursor-pointer"
                    />
                    <span>Snap to Grid</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-[11.5px] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="inspector-chk-snap-bento"
                      checked={snapshot.snapToBento}
                      onChange={(e) => host.setSnapOptions({ snapToBento: e.target.checked })}
                      className="rounded accent-blue-600 cursor-pointer"
                    />
                    <span>Snap to Bento</span>
                  </label>
                </div>
              </div>

              {doc ? (
                <>
                  {/* Layout Style Picker */}
                  <div className="space-y-1">
                    <label htmlFor="studio-intent-select" className="text-[11.5px] font-medium" style={{ color: muted }}>
                      Layout Style
                    </label>
                    <select
                      id="studio-intent-select"
                      data-testid="studio-intent-select"
                      value={doc.params.intent}
                      onChange={(e) => host.setIntent(e.target.value as LayoutIntent)}
                      className="w-full h-8 px-2.5 rounded-lg text-[12px] font-medium outline-none cursor-pointer"
                      style={{
                        backgroundColor: well,
                        color: fg,
                        border: `1px solid ${border}`,
                      }}
                    >
                      {LAYOUT_INTENTS.map((def) => (
                        <option key={def.id} value={def.id}>
                          {def.label} — {def.shortCaption}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Hero Size Emphasis Slider (previously hidden!) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span style={{ color: muted }}>Hero Emphasis</span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {Math.round(doc.params.heroBias * 100)}%
                      </span>
                    </div>
                    <input
                      aria-label="Hero emphasis"
                      data-testid="studio-hero-bias-slider"
                      type="range"
                      min={25}
                      max={75}
                      step={5}
                      value={Math.round(doc.params.heroBias * 100)}
                      onChange={(e) => host.setHeroBias(Number(e.target.value) / 100, false)}
                      onPointerUp={(e) => host.setHeroBias(Number(e.currentTarget.value) / 100, true)}
                      className="studio-range w-full"
                      style={{ color: fg }}
                    />
                  </div>

                  {/* Compact Spacing & Corners Row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span style={{ color: muted }}>Spacing</span>
                        <span className="font-mono text-[11px] tabular-nums">{Math.round(doc.params.gutterPt)}px</span>
                      </div>
                      <input
                        aria-label="Card spacing"
                        type="range"
                        min={0}
                        max={36}
                        step={1}
                        value={Math.round(doc.params.gutterPt)}
                        onChange={(e) => host.setGutter(Number(e.target.value), false)}
                        onPointerUp={(e) => host.setGutter(Number(e.currentTarget.value), true)}
                        className="studio-range w-full"
                        style={{ color: fg }}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span style={{ color: muted }}>Roundness</span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {Math.round(doc.params.radiusPt)}px
                        </span>
                      </div>
                      <input
                        aria-label="Corner radius"
                        type="range"
                        min={0}
                        max={32}
                        step={1}
                        value={Math.round(doc.params.radiusPt)}
                        onChange={(e) => host.setRadius(Number(e.target.value), false)}
                        onPointerUp={(e) => host.setRadius(Number(e.currentTarget.value), true)}
                        className="studio-range w-full"
                        style={{ color: fg }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[11.5px] leading-relaxed" style={{ color: muted }}>
                  Click <strong style={{ color: fg }}>+ Add a card</strong> on the blank artboard or pick a starter from <strong style={{ color: fg }}>Templates</strong> above.
                </p>
              )}
            </section>

            <hr style={{ borderColor: border }} />

            {/* Section 2: Style & Color */}
            <section className="space-y-3.5" aria-label="Style and color">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                Style &amp; Color
              </h3>

              {/* Background */}
              <div className="space-y-1.5">
                <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                  Background
                </span>
                <div className="grid grid-cols-5 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                  {BACKDROP_OPTIONS.map((opt) => {
                    const active = snapshot.backdrop === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`backdrop-${opt.id}`}
                        onClick={() => {
                          if (opt.id === 'photo' && !snapshot.backdropImageUrl) {
                            wallpaperInputRef.current?.click();
                          } else {
                            host.setBackdrop(opt.id);
                          }
                        }}
                        className="py-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer"
                        style={{
                          backgroundColor: active ? bg : 'transparent',
                          color: active ? fg : muted,
                          boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {snapshot.backdrop === 'photo' && (
                  <button
                    type="button"
                    onClick={() => wallpaperInputRef.current?.click()}
                    className="w-full py-1.5 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: well, color: fg }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Change Backdrop Photo</span>
                  </button>
                )}
              </div>

              {/* Brand Accent + Logo Extractor */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium" style={{ color: muted }}>
                    Brand Accent
                  </span>
                  <button
                    type="button"
                    data-testid="btn-extract-logo"
                    disabled={extractingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md cursor-pointer transition-opacity hover:opacity-80"
                    style={{ backgroundColor: well, color: fg }}
                    title="Upload any PNG/SVG logo to auto-extract its dominant brand color"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{extractingLogo ? 'Reading...' : 'From Logo'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    {BRAND_ACCENT_SWATCHES.map((swatch) => {
                      const active =
                        snapshot.brandAccentHex.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          title={`${swatch.label} (${swatch.hex})`}
                          data-testid={`accent-swatch-${swatch.label.toLowerCase()}`}
                          onClick={() => host.setBrandAccent(swatch.hex)}
                          className="w-6 h-6 rounded-full cursor-pointer transition-transform hover:scale-110"
                          style={{
                            backgroundColor: swatch.hex,
                            boxShadow: active
                              ? `0 0 0 2px ${bg}, 0 0 0 4px ${fg}`
                              : 'inset 0 0 0 1px rgba(0,0,0,0.14)',
                          }}
                        />
                      );
                    })}
                  </div>
                  <input
                    aria-label="Custom Brand Accent"
                    type="color"
                    value={snapshot.brandAccentHex}
                    onChange={(e) => host.setBrandAccent(e.target.value)}
                    className="w-6 h-6 rounded-full cursor-pointer bg-transparent border-0 p-0"
                    title="Pick any custom hex color"
                  />
                </div>
              </div>

              {/* Typography Pairings */}
              <div className="space-y-1.5">
                <span className="text-[12px] font-medium" style={{ color: muted }}>
                  Typography
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {FONT_PAIRINGS.map((pair) => {
                    const active = snapshot.fontPairing === pair.id;
                    return (
                      <button
                        key={pair.id}
                        type="button"
                        data-testid={`font-pairing-${pair.id}`}
                        onClick={() => host.setFontPairing(pair.id)}
                        className="px-2.5 py-2 rounded-lg text-left transition-all cursor-pointer"
                        style={{
                          backgroundColor: active ? well : 'transparent',
                          border: `1px solid ${active ? fg : border}`,
                        }}
                      >
                        <div
                          className="text-[13px] leading-tight"
                          style={{
                            fontFamily: pair.headingFamily,
                            fontWeight: pair.headingWeight,
                          }}
                        >
                          {pair.label}
                        </div>
                        <div className="text-[10px] mt-0.5 truncate" style={{ color: muted }}>
                          {pair.caption}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Style */}
              {doc && (
                <div className="space-y-1.5">
                  <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                    Color Style
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {STYLE_PRESETS.map((preset) => {
                      const active = doc.params.stylePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`studio-preset-${preset.id}`}
                          onClick={() => host.setStylePreset(preset.id as StylePresetId)}
                          className="px-2 py-1.5 rounded-md text-[11px] font-medium truncate transition-all cursor-pointer"
                          style={{
                            backgroundColor: active ? activeBg : well,
                            color: active ? activeFg : fg,
                          }}
                        >
                          {preset.label.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* Smooth Corners & Subtle Grain Surface Toggles */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  data-testid="btn-toggle-squircle"
                  onClick={() =>
                    host.setCornerStyle(
                      snapshot.cornerStyle === 'squircle' ? 'rounded' : 'squircle'
                    )
                  }
                  className="flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer text-center"
                  style={{
                    backgroundColor:
                      snapshot.cornerStyle === 'squircle' ? activeBg : well,
                    color: snapshot.cornerStyle === 'squircle' ? activeFg : fg,
                  }}
                  title="Apple-style continuous curved corners"
                >
                  Smooth Corners
                </button>
                <label
                  className="flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: well, color: fg }}
                >
                  <input
                    type="checkbox"
                    data-testid="toggle-film-grain"
                    checked={snapshot.grainEnabled}
                    onChange={(e) => host.setGrainEnabled(e.target.checked)}
                    className="rounded accent-zinc-900 cursor-pointer"
                  />
                  <span>Subtle Grain</span>
                </label>
              </div>
            </section>
          </>
        ) : mode === 'motion' ? (
          <>
            {/* MOTION TAB — 3-Layer Bento Reel Choreography Studio */}
            {/* Layer 1: Between Cards — True Spatial Bento Layout Morphing */}
            <section className="space-y-3" aria-label="Bento morph choreography" data-testid="motion-studio-panel">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                  Layout Morph (Between Cards)
                </h3>
                <button
                  type="button"
                  data-testid="btn-morph-play-pause"
                  disabled={snapshot.cards.length < 2}
                  onClick={() => host.toggleMotionPlaying()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer disabled:opacity-35 transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: snapshot.motionPlaying ? '#059669' : activeBg,
                    color: snapshot.motionPlaying ? '#FFFFFF' : activeFg,
                  }}
                >
                  {snapshot.motionPlaying ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      <span>Play</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {MORPH_CHOREOGRAPHY_OPTIONS.map((opt) => {
                  const active = snapshot.motionSettings.choreography === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`morph-choreography-${opt.id}`}
                      disabled={opt.id !== 'off' && snapshot.cards.length < 2}
                      onClick={() => host.setMotionSettings({ choreography: opt.id }, false)}
                      className="px-2.5 py-2 rounded-lg text-left transition-all cursor-pointer disabled:opacity-40"
                      style={{
                        backgroundColor: active ? activeBg : well,
                        color: active ? activeFg : fg,
                      }}
                    >
                      <div className="text-[11.5px] font-semibold leading-tight">{opt.label}</div>
                      <div className="text-[9.5px] opacity-70 mt-0.5 truncate">{opt.caption}</div>
                    </button>
                  );
                })}
              </div>

              {/* Loop Duration */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: muted }}>Loop Duration</span>
                  <span className="font-mono tabular-nums" style={{ color: muted }}>
                    {snapshot.motionSettings.loopDurationSec}s
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                  {[4, 6, 8, 10].map((sec) => {
                    const active = snapshot.motionSettings.loopDurationSec === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        data-testid={`morph-duration-${sec}`}
                        onClick={() => host.setMotionSettings({ loopDurationSec: sec }, false)}
                        className="py-1 rounded-md text-[11px] font-mono font-medium cursor-pointer"
                        style={{
                          backgroundColor: active ? bg : 'transparent',
                          color: active ? fg : muted,
                          boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        {sec}s
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Keyframe Beats (Direct your own morph!) */}
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium" style={{ color: muted }}>
                    Custom Beats {snapshot.customBeats.length > 0 ? `(${snapshot.customBeats.length})` : ''}
                  </span>
                  {snapshot.customBeats.length > 0 && (
                    <button
                      type="button"
                      data-testid="btn-clear-beats"
                      onClick={() => host.clearMotionBeats()}
                      className="text-[10.5px] font-medium cursor-pointer hover:underline"
                      style={{ color: muted }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {snapshot.customBeats.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {snapshot.customBeats.map((b) => (
                      <span
                        key={b.id}
                        data-testid={`custom-beat-pill-${b.id}`}
                        className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full text-[10.5px] font-medium"
                        style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
                      >
                        <span>{b.label}</span>
                        <button
                          type="button"
                          onClick={() => host.deleteMotionBeat(b.id)}
                          className="w-4 h-4 rounded-full inline-flex items-center justify-center hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                          title="Remove beat"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="btn-capture-beat"
                  disabled={snapshot.cards.length < 2}
                  onClick={() => {
                    const beat = host.captureMotionBeat();
                    if (beat) {
                      onToast(
                        snapshot.customBeats.length + 1 >= 2
                          ? `Captured ${beat.label} · Hit Play to morph between your Beats!`
                          : `Captured ${beat.label} · Shuffle or drag splits, then capture Beat 2.`
                      );
                    }
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-35"
                  style={{ backgroundColor: well, color: fg, border: `1px dashed ${border}` }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Capture Current Layout as Beat</span>
                </button>
              </div>
            </section>

            <hr style={{ borderColor: border }} />

            {/* Layer 2: Inside Cards — Adaptive Media, Metrics & Entrance */}
            <section className="space-y-3" aria-label="Inside card motion">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                  Inside Cards &amp; Reveal
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="btn-motion-replay"
                    onClick={() => host.replayMotion()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer"
                    style={{ backgroundColor: well, color: fg }}
                  >
                    <Play className="w-2.5 h-2.5" />
                    <span>Replay</span>
                  </button>
                  {snapshot.motionSettings.style !== 'none' && (
                    <button
                      type="button"
                      data-testid="btn-motion-clear"
                      onClick={() =>
                        host.setMotionSettings({ style: 'none', ambient: 'none', choreography: 'off' }, false)
                      }
                      className="p-1 rounded-md cursor-pointer"
                      style={{ backgroundColor: well, color: muted }}
                      title="Reset all motion"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Adaptive Card & Canvas Toggles */}
              <div className="space-y-1.5">
                <label
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                  style={{ backgroundColor: well, color: fg }}
                >
                  <span>Sync Slideshows to Beats</span>
                  <input
                    type="checkbox"
                    data-testid="toggle-sync-slideshows"
                    checked={snapshot.motionSettings.syncSlideshows}
                    onChange={(e) => host.setMotionSettings({ syncSlideshows: e.target.checked }, false)}
                    className="rounded accent-zinc-900 cursor-pointer"
                  />
                </label>
                <label
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                  style={{ backgroundColor: well, color: fg }}
                >
                  <span>Animate Bars &amp; Metrics</span>
                  <input
                    type="checkbox"
                    data-testid="toggle-animate-metrics"
                    checked={snapshot.motionSettings.animateMetrics}
                    onChange={(e) => host.setMotionSettings({ animateMetrics: e.target.checked }, false)}
                    className="rounded accent-zinc-900 cursor-pointer"
                  />
                </label>
                <label
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                  style={{ backgroundColor: well, color: fg }}
                >
                  <span>Canvas Light Sweep</span>
                  <input
                    type="checkbox"
                    data-testid="toggle-light-sweep"
                    checked={snapshot.motionSettings.lightSweep}
                    onChange={(e) => host.setMotionSettings({ lightSweep: e.target.checked }, false)}
                    className="rounded accent-zinc-900 cursor-pointer"
                  />
                </label>
              </div>

              {/* Entrance Style */}
              <div className="grid grid-cols-3 gap-1">
                {MOTION_STYLE_OPTIONS.map((opt) => {
                  const active = snapshot.motionSettings.style === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`motion-style-${opt.id}`}
                      onClick={() => host.setMotionSettings({ style: opt.id }, true)}
                      className="py-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer"
                      style={{
                        backgroundColor: active ? activeBg : well,
                        color: active ? activeFg : fg,
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Tempo & Sequence Order */}
              {snapshot.motionSettings.style !== 'none' && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                    {MOTION_SPEED_OPTIONS.map((sp) => {
                      const active = snapshot.motionSettings.speed === sp.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          data-testid={`motion-speed-${sp.id}`}
                          onClick={() => host.setMotionSettings({ speed: sp.id }, true)}
                          className="py-1 rounded-md text-[10.5px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: active ? bg : 'transparent',
                            color: active ? fg : muted,
                            boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                          }}
                        >
                          {sp.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                    {MOTION_ORDER_OPTIONS.map((ord) => {
                      const active = snapshot.motionSettings.order === ord.id;
                      return (
                        <button
                          key={ord.id}
                          type="button"
                          data-testid={`motion-order-${ord.id}`}
                          onClick={() => host.setMotionSettings({ order: ord.id }, true)}
                          className="py-1 rounded-md text-[10.5px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: active ? bg : 'transparent',
                            color: active ? fg : muted,
                            boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                          }}
                        >
                          {ord.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            <hr style={{ borderColor: border }} />

            {/* Layer 3: Living Canvas, Hover & Social Reel Export */}
            <section className="space-y-3" aria-label="Ambient, hover and reel export">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                Canvas Atmosphere &amp; Reel
              </h3>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                {AMBIENT_MOTION_OPTIONS.map((amb) => {
                  const active = snapshot.motionSettings.ambient === amb.id;
                  return (
                    <button
                      key={amb.id}
                      type="button"
                      data-testid={`motion-ambient-${amb.id}`}
                      onClick={() => host.setMotionSettings({ ambient: amb.id }, false)}
                      className="py-1.5 rounded-md text-[10.5px] font-medium cursor-pointer truncate px-1"
                      style={{
                        backgroundColor: active ? bg : 'transparent',
                        color: active ? fg : muted,
                        boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                      }}
                    >
                      {amb.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: muted }}>
                  Hover Effect
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                  {HOVER_INTERACTION_OPTIONS.map((opt) => {
                    const active = snapshot.hoverMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`hover-mode-${opt.id}`}
                        onClick={() => host.setHoverMode(opt.id)}
                        className="py-1 rounded-md text-[10.5px] font-medium transition-all cursor-pointer"
                        style={{
                          backgroundColor: active ? bg : 'transparent',
                          color: active ? fg : muted,
                          boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1-Click Social Reel Aspect Ratios */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: muted }}>
                  Social Reel Size
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      ['og-social', 'LinkedIn 1200×630'],
                      ['ig-square', 'IG Square 1:1'],
                      ['ig-portrait', 'IG Post 4:5'],
                      ['ig-reel', 'Reel / Story 9:16'],
                    ] as const
                  ).map(([pid, label]) => {
                    const active = snapshot.presetId === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        data-testid={`reel-preset-${pid}`}
                        onClick={() => host.selectPreset(pid)}
                        className="py-1.5 px-2 rounded-lg text-[10.5px] font-medium truncate cursor-pointer"
                        style={{
                          backgroundColor: active ? activeBg : well,
                          color: active ? activeFg : fg,
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                data-testid="btn-motion-export-video"
                onClick={onOpenExportVideo}
                className="w-full py-2.5 px-3 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90"
                style={{ backgroundColor: activeBg, color: activeFg }}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Export Morph Reel (.webm)</span>
              </button>
            </section>
          </>
        ) : selectedCard ? (
          <>
            {/* Stage Mode Motion & Keyframe Presets for Selected Card */}
            {snapshot.studioMode === 'stage' && (() => {
              const pose = evaluateCardAtTime(
                selectedCard,
                snapshot.stageTimeSec,
                snapshot.canvasWidth,
                snapshot.canvasHeight
              );
              const currentRect = {
                left: pose.x,
                top: pose.y,
                width: pose.width,
                height: pose.height,
              };
              return (
                <section
                  data-testid="inspector-stage-card-motion"
                  className="p-3 rounded-xl space-y-3"
                  style={{ backgroundColor: well, border: `1px solid ${border}` }}
                >
                  <div className="flex items-center justify-between">
                    <h3
                      className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                      style={{ color: fg }}
                    >
                      Stage Motion
                    </h3>
                    <span className="text-[10px] font-mono" style={{ color: muted }}>
                      {selectedCard.keyframes?.length ?? 0} KF · {snapshot.stageTimeSec.toFixed(1)}s
                    </span>
                  </div>

                  {/* Enter From Off-Stage */}
                  <div className="space-y-1">
                    <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                      Enter From
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {(
                        [
                          ['enter-left', 'Left'],
                          ['enter-right', 'Right'],
                          ['enter-top', 'Top'],
                          ['enter-bottom', 'Bottom'],
                          ['enter-center', 'Center'],
                        ] as const
                      ).map(([preset, label]) => (
                        <button
                          key={preset}
                          type="button"
                          data-testid={`card-motion-${preset}`}
                          onClick={() => {
                            host.applyCardMotionPreset(selectedCard.id, preset);
                            onToast?.(`Added ${label} entrance keyframes.`);
                          }}
                          className="h-6 rounded-md text-[10px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: bg,
                            color: fg,
                            border: `1px solid ${border}`,
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Exit To Off-Stage */}
                  <div className="space-y-1">
                    <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                      Exit / Park Off-Stage
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          ['exit-left', 'Exit L'],
                          ['exit-right', 'Exit R'],
                          ['exit-fade', 'Fade Out'],
                          ['park-right', 'Park Out'],
                        ] as const
                      ).map(([preset, label]) => (
                        <button
                          key={preset}
                          type="button"
                          data-testid={`card-motion-${preset}`}
                          onClick={() => {
                            host.applyCardMotionPreset(selectedCard.id, preset);
                            onToast?.(`Applied "${label}" to card.`);
                          }}
                          className="h-6 rounded-md text-[10px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: bg,
                            color: fg,
                            border: `1px solid ${border}`,
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Align to Outer Margin & Duplicate */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                        Align to Outer Margin
                      </span>
                      <button
                        type="button"
                        data-testid="card-stage-duplicate"
                        onClick={() => {
                          host.duplicateStageCard(selectedCard.id);
                          onToast?.('Duplicated card.');
                        }}
                        className="text-[10px] font-semibold cursor-pointer"
                        style={{ color: snapshot.brandAccentHex }}
                      >
                        + Duplicate
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {(
                        [
                          ['left', 'L'],
                          ['center-x', 'CX'],
                          ['right', 'R'],
                          ['top', 'T'],
                          ['center-y', 'CY'],
                          ['bottom', 'B'],
                        ] as const
                      ).map(([edge, label]) => (
                        <button
                          key={edge}
                          type="button"
                          data-testid={`card-align-edge-${edge}`}
                          onClick={() => host.alignStageCard(selectedCard.id, edge)}
                          className="h-6 rounded-md text-[10px] font-mono font-semibold cursor-pointer"
                          style={{
                            backgroundColor: bg,
                            color: fg,
                            border: `1px solid ${border}`,
                          }}
                          title={`Align ${edge}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Opacity & Scale Keyframe Sliders */}
                  <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span style={{ color: muted }}>Opacity</span>
                        <span className="font-mono">{Math.round(pose.opacity * 100)}%</span>
                      </div>
                      <input
                        aria-label="Card opacity"
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(pose.opacity * 100)}
                        onChange={(e) =>
                          host.updateCardFreeTransform(selectedCard.id, currentRect, {
                            opacity: Number(e.target.value) / 100,
                            recordUndo: false,
                          })
                        }
                        className="studio-range w-full"
                        style={{ color: fg }}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span style={{ color: muted }}>Scale</span>
                        <span className="font-mono">{Math.round(pose.scale * 100)}%</span>
                      </div>
                      <input
                        aria-label="Card scale"
                        type="range"
                        min={50}
                        max={140}
                        step={5}
                        value={Math.round(pose.scale * 100)}
                        onChange={(e) =>
                          host.updateCardFreeTransform(selectedCard.id, currentRect, {
                            scale: Number(e.target.value) / 100,
                            recordUndo: false,
                          })
                        }
                        className="studio-range w-full"
                        style={{ color: fg }}
                      />
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* CARD MODE — Calm, plain-English single-card editor */}
            <section className="space-y-3.5" aria-label="Card content">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                Content
              </h3>

              {/* Card Type Selector */}
              <div className="space-y-1">
                <label htmlFor="card-block-select" className="text-[11.5px] font-medium" style={{ color: muted }}>
                  Card Type
                </label>
                <select
                  id="card-block-select"
                  data-testid="card-block-select"
                  value={selectedCard.blockType ?? 'text'}
                  onChange={(e) =>
                    host.setCardBlockType(selectedCard.id, e.target.value as CardBlockType)
                  }
                  className="w-full h-8 px-2.5 rounded-lg text-[12px] font-medium outline-none cursor-pointer"
                  style={{
                    backgroundColor: well,
                    color: fg,
                    border: `1px solid ${border}`,
                  }}
                >
                  {CARD_BLOCK_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Contextual Sub-Variant (ONLY appears for Chart or Device Mockup!) */}
              {selectedCard.blockType === 'chart' && (
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                  {(
                    [
                      ['sparkline', 'Sparkline'],
                      ['bars', 'Bars'],
                      ['ring', 'Ring'],
                    ] as ReadonlyArray<[ChartVariant, string]>
                  ).map(([v, label]) => {
                    const active = (selectedCard.widgetVariant ?? 'sparkline') === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        data-testid={`chart-variant-${v}`}
                        onClick={() => host.setCardWidgetVariant(selectedCard.id, v)}
                        className="py-1.5 rounded-md text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active ? bg : 'transparent',
                          color: active ? fg : muted,
                          boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedCard.blockType === 'mockup' && (
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                  {(
                    [
                      ['iphone', 'iPhone'],
                      ['browser', 'Browser'],
                      ['macbook', 'MacBook'],
                    ] as ReadonlyArray<[MockupDeviceKind, string]>
                  ).map(([v, label]) => {
                    const active = (selectedCard.widgetVariant ?? 'iphone') === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        data-testid={`mockup-device-${v}`}
                        onClick={() => host.setCardWidgetVariant(selectedCard.id, v)}
                        className="py-1.5 rounded-md text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active ? bg : 'transparent',
                          color: active ? fg : muted,
                          boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Structured Plain-English Inputs for the Active Card Type */}
              <StructuredWidgetEditor
                card={selectedCard}
                isDarkTheme={isDarkTheme}
                onChangeText={(nextText) => host.updateCardText(selectedCard.id, nextText)}
              />

              {/* Small Label (formerly Eyebrow Kicker) */}
              <div className="space-y-1">
                <label htmlFor="card-kicker-input" className="text-[11px] font-medium" style={{ color: muted }}>
                  Small Label (optional)
                </label>
                <input
                  id="card-kicker-input"
                  data-testid="card-kicker-input"
                  type="text"
                  value={selectedCard.kicker ?? ''}
                  onChange={(e) => host.setCardKicker(selectedCard.id, e.target.value)}
                  placeholder="e.g. LAUNCH 2.0"
                  className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
                  style={{
                    backgroundColor: well,
                    color: fg,
                    border: `1px solid ${border}`,
                  }}
                />
              </div>

              {/* Icon Picker */}
              <div className="space-y-1.5">
                <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                  Icon Badge
                </span>
                <div className="grid grid-cols-6 gap-1">
                  {CARD_ICON_OPTIONS.map((opt) => {
                    const active = (selectedCard.icon ?? 'none') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        data-testid={`card-icon-${opt.id}`}
                        onClick={() => host.setCardIcon(selectedCard.id, opt.id)}
                        className="h-8 rounded-md flex items-center justify-center transition-all cursor-pointer"
                        style={{
                          backgroundColor: active ? activeBg : well,
                          color: active ? activeFg : muted,
                        }}
                      >
                        {opt.id === 'none' ? (
                          <X className="w-3.5 h-3.5" />
                        ) : (
                          <CardIcon icon={opt.id} size={14} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Text Alignment */}
              <div className="space-y-1.5">
                <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                  Alignment
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                  {ALIGN_OPTIONS.map((opt) => {
                    const active = (selectedCard.textAlign ?? 'tl') === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`card-align-${opt.id}`}
                        onClick={() => host.setCardTextAlign(selectedCard.id, opt.id)}
                        className="py-1.5 rounded-md flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active ? bg : 'transparent',
                          color: active ? fg : muted,
                          boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <hr style={{ borderColor: border }} />

            {/* Card Appearance */}
            <section className="space-y-3.5" aria-label="Card appearance">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                Appearance
              </h3>

              {/* Surface Treatment — plain-English labels */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                {(
                  [
                    ['solid', 'Solid'],
                    ['sheen', 'Glow'],
                    ['mesh', 'Gradient'],
                    ['glass', 'Glass'],
                  ] as ReadonlyArray<[CardSurfaceTreatment, string]>
                ).map(([surf, label]) => {
                  const active = (selectedCard.surfaceTreatment ?? 'solid') === surf;
                  return (
                    <button
                      key={surf}
                      type="button"
                      data-testid={`card-surface-${surf}`}
                      onClick={() => host.setCardSurfaceTreatment(selectedCard.id, surf)}
                      className="py-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer"
                      style={{
                        backgroundColor: active ? bg : 'transparent',
                        color: active ? fg : muted,
                        boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Procedural Card Pattern (#9) */}
              <div className="space-y-1.5">
                <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                  Texture Pattern
                </span>
                <div className="grid grid-cols-5 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                  {CARD_PATTERN_OPTIONS.map((opt) => {
                    const active = (selectedCard.pattern ?? 'none') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`card-pattern-${opt.id}`}
                        onClick={() => host.setCardPattern(selectedCard.id, opt.id as CardPatternKind)}
                        className="py-1.5 rounded-md text-[10.5px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active ? bg : 'transparent',
                          color: active ? fg : muted,
                          boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Shape */}
              <div className="space-y-1.5">
                <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                  Shape
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {CELL_SHAPE_KINDS.map((kind) => {
                    const active = (selectedCard.shapeKind ?? 'rect') === kind;
                    return (
                      <button
                        key={kind}
                        type="button"
                        data-testid={`card-shape-${kind}`}
                        onClick={() => host.setCardShape(selectedCard.id, kind as CellShapeKind)}
                        className="py-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer"
                        style={{
                          backgroundColor: active ? activeBg : well,
                          color: active ? activeFg : fg,
                        }}
                      >
                        {CELL_SHAPE_LABELS[kind]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-Card Custom Fill Tint, Border, Shadow & Text Scale */}
              <div className="space-y-2.5 pt-1">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                      Card Tint
                    </span>
                    {selectedCard.customFillHex && (
                      <button
                        type="button"
                        data-testid="btn-reset-card-tint"
                        onClick={() => host.setCardCustomStyle(selectedCard.id, { customFillHex: null })}
                        className="text-[10.5px] font-medium cursor-pointer hover:underline"
                        style={{ color: muted }}
                      >
                        Reset Auto
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      {BRAND_ACCENT_SWATCHES.map((swatch) => {
                        const active =
                          selectedCard.customFillHex?.toUpperCase() === swatch.hex.toUpperCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            data-testid={`card-tint-${swatch.label.toLowerCase()}`}
                            onClick={() =>
                              host.setCardCustomStyle(selectedCard.id, { customFillHex: swatch.hex })
                            }
                            title={`Tint card ${swatch.label}`}
                            className="w-5 h-5 rounded-full cursor-pointer transition-transform hover:scale-110"
                            style={{
                              backgroundColor: swatch.hex,
                              boxShadow: active
                                ? `0 0 0 2px ${bg}, 0 0 0 3.5px ${fg}`
                                : 'inset 0 0 0 1px rgba(0,0,0,0.14)',
                            }}
                          />
                        );
                      })}
                    </div>
                    <input
                      aria-label="Custom Card Fill"
                      type="color"
                      value={selectedCard.customFillHex ?? selectedCard.style.fillHex ?? '#FFFFFF'}
                      onChange={(e) =>
                        host.setCardCustomStyle(selectedCard.id, { customFillHex: e.target.value })
                      }
                      className="w-5 h-5 rounded-full cursor-pointer bg-transparent border-0 p-0"
                    />
                  </div>
                </div>

                {/* Border Style */}
                <div className="space-y-1">
                  <span className="text-[11.5px] font-medium" style={{ color: muted }}>
                    Border Style
                  </span>
                  <div className="grid grid-cols-5 gap-1 p-1 rounded-lg" style={{ backgroundColor: well }}>
                    {(
                      [
                        ['default', 'Auto'],
                        ['none', 'None'],
                        ['hairline', 'Line'],
                        ['glow', 'Glow'],
                        ['dashed', 'Dash'],
                      ] as ReadonlyArray<[CardBorderStyle, string]>
                    ).map(([bStyle, label]) => {
                      const active = (selectedCard.borderStyle ?? 'default') === bStyle;
                      return (
                        <button
                          key={bStyle}
                          type="button"
                          data-testid={`card-border-${bStyle}`}
                          onClick={() =>
                            host.setCardCustomStyle(selectedCard.id, { borderStyle: bStyle })
                          }
                          className="py-1 rounded-md text-[10.5px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: active ? bg : 'transparent',
                            color: active ? fg : muted,
                            boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Shadow Depth + Text Scale */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium" style={{ color: muted }}>
                      Shadow
                    </span>
                    <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg" style={{ backgroundColor: well }}>
                      {(
                        [
                          ['flat', 'Flat'],
                          ['soft', 'Soft'],
                          ['floating', 'Deep'],
                        ] as ReadonlyArray<[CardShadowDepth, string]>
                      ).map(([sh, label]) => {
                        const active = (selectedCard.shadowDepth ?? 'soft') === sh;
                        return (
                          <button
                            key={sh}
                            type="button"
                            data-testid={`card-shadow-${sh}`}
                            onClick={() =>
                              host.setCardCustomStyle(selectedCard.id, { shadowDepth: sh })
                            }
                            className="py-1 rounded-md text-[10px] font-medium cursor-pointer"
                            style={{
                              backgroundColor: active ? bg : 'transparent',
                              color: active ? fg : muted,
                            }}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium" style={{ color: muted }}>
                      Text Size
                    </span>
                    <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg" style={{ backgroundColor: well }}>
                      {(
                        [
                          ['sm', 'S'],
                          ['md', 'M'],
                          ['lg', 'L'],
                        ] as ReadonlyArray<[CardTextScale, string]>
                      ).map(([sc, label]) => {
                        const active = (selectedCard.textScale ?? 'md') === sc;
                        return (
                          <button
                            key={sc}
                            type="button"
                            data-testid={`card-text-scale-${sc}`}
                            onClick={() =>
                              host.setCardCustomStyle(selectedCard.id, { textScale: sc })
                            }
                            className="py-1 rounded-md text-[10px] font-semibold cursor-pointer"
                            style={{
                              backgroundColor: active ? bg : 'transparent',
                              color: active ? fg : muted,
                            }}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-Image Gallery & Seamless Slideshow Controls */}
              {(() => {
                const cardImages =
                  selectedCard.images && selectedCard.images.length > 0
                    ? selectedCard.images
                    : selectedCard.imageDataUrl
                      ? [selectedCard.imageDataUrl]
                      : [];
                return (
                  <div className="space-y-2 pt-1" data-testid="card-media-gallery">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="btn-card-add-photos"
                        onClick={() => cardPhotoInputRef.current?.click()}
                        className="flex-1 py-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: well, color: fg }}
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>
                          {cardImages.length > 0 ? `Photos (${cardImages.length})` : 'Add Photos'}
                        </span>
                      </button>
                      <button
                        type="button"
                        data-testid="btn-card-add-video"
                        onClick={() => cardVideoInputRef.current?.click()}
                        title="Drop or upload a looping .mp4 / .webm clip into this card"
                        className="flex-1 py-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor: selectedCard.videoUrl ? activeBg : well,
                          color: selectedCard.videoUrl ? activeFg : fg,
                        }}
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>{selectedCard.videoUrl ? 'Replace Clip' : 'Add Video'}</span>
                      </button>
                      {(cardImages.length > 0 || selectedCard.videoUrl) && (
                        <button
                          type="button"
                          data-testid="btn-card-clear-photos"
                          onClick={() => {
                            if (selectedCard.videoUrl) host.clearCardVideo(selectedCard.id);
                            if (cardImages.length > 0) host.clearCardImage(selectedCard.id);
                          }}
                          className="p-2 rounded-lg cursor-pointer text-red-500"
                          style={{ backgroundColor: well }}
                          title="Clear card media"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Active Video Clip Pill */}
                    {selectedCard.videoUrl && (
                      <div
                        data-testid="card-video-badge"
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px]"
                        style={{ backgroundColor: well, border: `1px solid ${border}` }}
                      >
                        <span className="truncate font-medium">
                          {selectedCard.videoName || 'Looping video clip'}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0"
                          style={{ backgroundColor: bg, color: muted }}
                        >
                          Looping
                        </span>
                      </div>
                    )}

                    {/* Smart Media Framing (Fill | Fit + 3x3 Focal Point Pin) for Photos, Slideshows & Videos */}
                    {(cardImages.length > 0 || selectedCard.videoUrl) && (
                      <div
                        data-testid="card-media-framing"
                        className="p-2 rounded-lg space-y-2"
                        style={{ backgroundColor: well }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-semibold" style={{ color: muted }}>
                            Media Framing
                          </span>
                          <div className="inline-flex rounded-md p-0.5" style={{ backgroundColor: bg }}>
                            {(['cover', 'contain'] as const).map((fit) => {
                              const active = (selectedCard.mediaFit ?? 'cover') === fit;
                              return (
                                <button
                                  key={fit}
                                  type="button"
                                  data-testid={`media-fit-${fit}`}
                                  onClick={() =>
                                    host.setCardMediaFraming(selectedCard.id, { mediaFit: fit })
                                  }
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer"
                                  style={{
                                    backgroundColor: active ? activeBg : 'transparent',
                                    color: active ? activeFg : muted,
                                  }}
                                >
                                  {fit === 'cover' ? 'Fill' : 'Fit'}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px]" style={{ color: muted }}>
                            Focal Anchor ({selectedCard.mediaFocalX ?? 50}%, {selectedCard.mediaFocalY ?? 50}%)
                          </span>
                          <div className="grid grid-cols-3 gap-0.5 p-1 rounded-md" style={{ backgroundColor: bg }}>
                            {[0, 50, 100].map((fy) =>
                              [0, 50, 100].map((fx) => {
                                const isPin =
                                  (selectedCard.mediaFocalX ?? 50) === fx &&
                                  (selectedCard.mediaFocalY ?? 50) === fy;
                                return (
                                  <button
                                    key={`${fx}-${fy}`}
                                    type="button"
                                    data-testid={`media-focal-${fx}-${fy}`}
                                    title={`Pin focal point (${fx}%, ${fy}%)`}
                                    onClick={() =>
                                      host.setCardMediaFraming(selectedCard.id, {
                                        mediaFocalX: fx,
                                        mediaFocalY: fy,
                                      })
                                    }
                                    className="w-3.5 h-3.5 rounded-[3px] flex items-center justify-center cursor-pointer transition-colors"
                                    style={{
                                      backgroundColor: isPin ? activeBg : well,
                                    }}
                                  >
                                    <span
                                      className="w-1 h-1 rounded-full"
                                      style={{
                                        backgroundColor: isPin ? activeFg : muted,
                                      }}
                                    />
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Thumbnail Strip with Reorder & Remove */}
                    {cardImages.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {cardImages.map((src, idx) => (
                          <div
                            key={idx}
                            className="relative group w-12 h-12 rounded-lg overflow-hidden shrink-0"
                            style={{ border: `1px solid ${border}` }}
                          >
                            <img
                              src={src}
                              alt={`Slide ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-0.5">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  title="Move left"
                                  onClick={() => host.reorderCardImage(selectedCard.id, idx, idx - 1)}
                                  className="w-4 h-4 rounded bg-white/20 text-white inline-flex items-center justify-center cursor-pointer"
                                >
                                  <ChevronLeft className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Remove photo"
                                onClick={() => host.removeCardImage(selectedCard.id, idx)}
                                className="w-4 h-4 rounded bg-red-500/80 text-white inline-flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                              {idx < cardImages.length - 1 && (
                                <button
                                  type="button"
                                  title="Move right"
                                  onClick={() => host.reorderCardImage(selectedCard.id, idx, idx + 1)}
                                  className="w-4 h-4 rounded bg-white/20 text-white inline-flex items-center justify-center cursor-pointer"
                                >
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Seamless Slideshow Transition & Speed (visible when 2+ images loaded) */}
                    {cardImages.length >= 2 && (
                      <div className="space-y-1.5 p-2 rounded-lg" style={{ backgroundColor: well }}>
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-semibold" style={{ color: muted }}>
                            Slideshow Motion
                          </span>
                          <span className="text-[10px] font-mono" style={{ color: muted }}>
                            {(selectedCard.slideshowIntervalSec ?? 3.2).toFixed(1)}s
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              ['crossfade', 'Fade'],
                              ['kenburns', 'Ken Burns'],
                              ['slide', 'Slide'],
                            ] as ReadonlyArray<[SlideshowTransition, string]>
                          ).map(([tr, label]) => {
                            const active = (selectedCard.slideshowTransition ?? 'crossfade') === tr;
                            return (
                              <button
                                key={tr}
                                type="button"
                                data-testid={`slideshow-transition-${tr}`}
                                onClick={() =>
                                  host.setCardSlideshowSettings(selectedCard.id, { transition: tr })
                                }
                                className="py-1 rounded-md text-[10.5px] font-medium cursor-pointer"
                                style={{
                                  backgroundColor: active ? activeBg : bg,
                                  color: active ? activeFg : fg,
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {[2, 3.2, 5].map((sec) => {
                            const active =
                              Math.abs((selectedCard.slideshowIntervalSec ?? 3.2) - sec) < 0.25;
                            return (
                              <button
                                key={sec}
                                type="button"
                                data-testid={`slideshow-speed-${sec}`}
                                onClick={() =>
                                  host.setCardSlideshowSettings(selectedCard.id, { intervalSec: sec })
                                }
                                className="py-1 rounded-md text-[10px] font-mono cursor-pointer"
                                style={{
                                  backgroundColor: active ? activeBg : bg,
                                  color: active ? activeFg : muted,
                                }}
                              >
                                {sec}s
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            <hr style={{ borderColor: border }} />

            {/* Arrange */}
            <section className="space-y-2.5" aria-label="Card arrange">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
                Arrange
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="card-action-hero"
                  onClick={() => host.toggleCardHero(selectedCard.id)}
                  className="py-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: selectedCard.role === 'hero' ? activeBg : well,
                    color: selectedCard.role === 'hero' ? activeFg : fg,
                  }}
                >
                  <Star className="w-3.5 h-3.5" fill={selectedCard.role === 'hero' ? 'currentColor' : 'none'} />
                  <span>{selectedCard.role === 'hero' ? 'Hero Card' : 'Make Hero'}</span>
                </button>
                <button
                  type="button"
                  data-testid="card-action-lock"
                  onClick={() => host.toggleCardLock(selectedCard.id)}
                  className="py-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: selectedCard.locked ? '#FEF3C7' : well,
                    color: selectedCard.locked ? '#92400E' : fg,
                  }}
                >
                  {selectedCard.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>{selectedCard.locked ? 'Locked' : 'Lock Size'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => host.splitCard(selectedCard.id, 'vertical')}
                  className="py-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: well, color: fg }}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Split Left/Right</span>
                </button>
                <button
                  type="button"
                  onClick={() => host.splitCard(selectedCard.id, 'horizontal')}
                  className="py-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: well, color: fg }}
                >
                  <Rows2 className="w-3.5 h-3.5" />
                  <span>Split Top/Bottom</span>
                </button>
              </div>
              <button
                type="button"
                data-testid="card-action-delete"
                onClick={() => {
                  host.deleteCardAndReflow(selectedCard.id);
                  onToast('Card removed · Press Ctrl+Z to undo.');
                }}
                className="w-full py-2 rounded-lg text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer text-red-500"
                style={{ backgroundColor: well }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Card</span>
              </button>
              <p className="text-[11px] leading-relaxed" style={{ color: muted }}>
                Tip: Drag the move handle on any tile onto another card to swap their contents.
              </p>
            </section>
          </>
        ) : null}
      </div>
    </aside>
  );
}

import { useRef, useState } from 'react';
import type {
  BentoDocumentState,
  EntranceAnimationPreset,
  HierarchyMode,
  HostCapabilities,
  MultiSlideMode,
  StylePresetId,
} from '@bento/contract';
import { ENTRANCE_ANIMATION_PRESETS, STYLE_PRESETS } from '@bento/core';
import {
  ArrowUpDown,
  Bookmark,
  Layers,
  Pipette,
  Play,
  RotateCcw,
  Sparkles,
  Unlink,
} from 'lucide-react';
import {
  extractBrandFromLogoFile,
  pickTextOnBrandAccent,
  TASKPANE_BRAND_SWATCHES,
} from '../brandHelper.js';
import { CoreSliders } from './CoreSliders.js';

export type OfficeMorphChoreography = 'spotlight' | 'morph' | 'breathe';

export interface TaskPaneTabsProps {
  state: BentoDocumentState;
  capabilities: HostCapabilities;
  hasSingleSelectedCard: boolean;
  brandAccentHex: string | null;
  supportsBrandAccent: boolean;
  supportsMorphSequence: boolean;
  activeMotionPreset: EntranceAnimationPreset;
  isBusy: boolean;
  onChangeCount: (next: number) => void;
  onChangeGutter: (next: number) => void;
  onChangeRadius: (next: number) => void;
  onChangeHeroBias: (next: number) => void;
  onCommitSlider: () => void;
  onSelectPreset: (presetId: StylePresetId) => void;
  onSelectHierarchy: (mode: HierarchyMode) => void;
  onApplyBrandAccent: (accentHex: string, textOnAccentHex: string) => void;
  onSyncStyleFromSelected: () => void;
  onInsertMorphSequence: (choreography: OfficeMorphChoreography) => void;
  onApplyEntranceAnimation: (preset: EntranceAnimationPreset) => void;
  onSaveToLibrary: () => void;
  onGenerateMultiSlides: (
    mode: MultiSlideMode,
    slideCount: number,
    morphNamingEnabled: boolean
  ) => void;
  onReorderReadingOrder: () => void;
  onDetachBento: () => void;
}

type EditorTab = 'layout' | 'style' | 'morph';

const HIERARCHY_OPTIONS: ReadonlyArray<{ id: HierarchyMode; label: string }> = [
  { id: 'hero-accent', label: 'Hero Accent' },
  { id: 'uniform', label: 'Uniform' },
  { id: 'tonal-ramp', label: 'Tonal' },
];

const MORPH_PRESETS: ReadonlyArray<{
  id: OfficeMorphChoreography;
  label: string;
  caption: string;
}> = [
  { id: 'spotlight', label: 'Spotlight', caption: 'Each card expands in turn' },
  { id: 'morph', label: 'Bento Morph', caption: 'Fluid proportion shifts' },
  { id: 'breathe', label: 'Breathe', caption: 'Calm split-divider pulse' },
];

export function TaskPaneTabs({
  state,
  capabilities,
  hasSingleSelectedCard,
  brandAccentHex,
  supportsBrandAccent,
  supportsMorphSequence,
  activeMotionPreset,
  isBusy,
  onChangeCount,
  onChangeGutter,
  onChangeRadius,
  onChangeHeroBias,
  onCommitSlider,
  onSelectPreset,
  onSelectHierarchy,
  onApplyBrandAccent,
  onSyncStyleFromSelected,
  onInsertMorphSequence,
  onApplyEntranceAnimation,
  onSaveToLibrary,
  onGenerateMultiSlides,
  onReorderReadingOrder,
  onDetachBento,
}: TaskPaneTabsProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>('layout');
  const [choreography, setChoreography] = useState<OfficeMorphChoreography>('spotlight');
  const [multiCount, setMultiCount] = useState(3);
  const [extractingLogo, setExtractingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractingLogo(true);
    try {
      const res = await extractBrandFromLogoFile(file);
      if (res) {
        onApplyBrandAccent(res.accentHex, res.textOnAccentHex);
      }
    } finally {
      setExtractingLogo(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bento-bg)]">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleLogoFile(e)}
      />

      {/* Calm Pill-Well 3-Tab Switcher (Layout | Style | Morph) */}
      <div className="shrink-0 bg-[var(--bento-bg)] px-3.5 pt-2.5 pb-1.5">
        <div
          className="bento-segmented grid-cols-3"
          role="tablist"
          aria-label="Slide editor sections"
          data-testid="taskpane-editor-tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'layout'}
            data-testid="tab-editor-layout"
            onClick={() => setActiveTab('layout')}
            className={`bento-seg-btn text-[11.5px] ${activeTab === 'layout' ? 'is-active' : ''}`}
            data-active={activeTab === 'layout'}
          >
            Layout
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'style'}
            data-testid="tab-editor-style"
            onClick={() => setActiveTab('style')}
            className={`bento-seg-btn text-[11.5px] ${activeTab === 'style' ? 'is-active' : ''}`}
            data-active={activeTab === 'style'}
          >
            Style
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'morph'}
            data-testid="tab-editor-morph"
            onClick={() => setActiveTab('morph')}
            className={`bento-seg-btn text-[11.5px] ${activeTab === 'morph' ? 'is-active' : ''}`}
            data-active={activeTab === 'morph'}
          >
            Morph
          </button>
        </div>
      </div>

      {/* Scrollable Active Tab Body */}
      <div
        data-testid="bento-controls-scroll"
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      >
        {activeTab === 'layout' && (
          <div>
            <CoreSliders
              state={state}
              capabilities={capabilities}
              onChangeCount={onChangeCount}
              onChangeGutter={onChangeGutter}
              onChangeRadius={onChangeRadius}
              onChangeHeroBias={onChangeHeroBias}
              onCommitSlider={onCommitSlider}
            />

            {/* Compact Slide Utilities */}
            <div className="space-y-2 border-t border-[var(--bento-border)] px-3.5 py-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="btn-save-blueprint"
                  onClick={onSaveToLibrary}
                  className="flex h-[30px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-well)] px-2 text-[11px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-hover)]"
                >
                  <Bookmark className="h-3 w-3 text-[var(--bento-fg-muted)]" />
                  <span>Save Layout</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-reorder-reading"
                  onClick={onReorderReadingOrder}
                  className="flex h-[30px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-well)] px-2 text-[11px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-hover)]"
                >
                  <ArrowUpDown className="h-3 w-3 text-[var(--bento-fg-muted)]" />
                  <span>Reading Order</span>
                </button>
              </div>
              <button
                type="button"
                data-testid="btn-detach-bento"
                onClick={onDetachBento}
                className="flex h-[26px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[10.5px] font-medium text-[var(--bento-fg-muted)] transition-colors hover:bg-[var(--bento-danger-bg)] hover:text-[var(--bento-danger)]"
              >
                <Unlink className="h-3 w-3" />
                <span>Detach Grid (Keep Editable Shapes)</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'style' && (
          <div className="space-y-4 px-3.5 py-3">
            {/* Brand Accent + Logo Extractor */}
            {supportsBrandAccent && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--bento-fg)]">
                    Brand Accent
                  </span>
                  <button
                    type="button"
                    data-testid="btn-extract-logo-brand"
                    disabled={extractingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--bento-border)] bg-[var(--bento-well)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-hover)]"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{extractingLogo ? 'Reading...' : 'From Logo'}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-well-subtle)] px-2.5 py-2">
                  <div className="flex items-center gap-2">
                    {TASKPANE_BRAND_SWATCHES.map((sw) => {
                      const active = brandAccentHex?.toUpperCase() === sw.hex.toUpperCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          data-testid={`brand-swatch-${sw.label.toLowerCase()}`}
                          title={sw.label}
                          onClick={() =>
                            onApplyBrandAccent(sw.hex, pickTextOnBrandAccent(sw.hex))
                          }
                          className="h-6 w-6 cursor-pointer rounded-full transition-transform hover:scale-110"
                          style={{
                            backgroundColor: sw.hex,
                            boxShadow: active
                              ? '0 0 0 2px var(--bento-bg), 0 0 0 3.5px var(--bento-fg)'
                              : 'inset 0 0 0 1px rgba(0,0,0,0.14)',
                          }}
                        />
                      );
                    })}
                  </div>
                  <input
                    aria-label="Custom Brand Accent"
                    title="Pick custom brand color"
                    type="color"
                    value={brandAccentHex ?? '#2563EB'}
                    onChange={(e) =>
                      onApplyBrandAccent(e.target.value, pickTextOnBrandAccent(e.target.value))
                    }
                    className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                  />
                </div>
              </div>
            )}

            {/* 6 Curated Style Presets with Mini Visual Mood Dots */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-[var(--bento-fg)]">
                Surface Style
              </span>
              <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Style presets">
                {STYLE_PRESETS.map((preset) => {
                  const active = state.params.stylePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`preset-${preset.id}`}
                      title={preset.description}
                      onClick={() => onSelectPreset(preset.id)}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all ${
                        active
                          ? 'border-[var(--bento-fg)] bg-[var(--bento-bg)] ring-1 ring-[var(--bento-fg)] shadow-xs'
                          : 'border-[var(--bento-border)] bg-[var(--bento-well-subtle)] text-[var(--bento-fg)] hover:border-[var(--bento-border-strong)] hover:bg-[var(--bento-well)]'
                      }`}
                    >
                      <span className="flex shrink-0 items-center -space-x-1">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.swatchAccentHex }}
                        />
                        <span
                          className={`h-3.5 w-3.5 rounded-full border ${
                            preset.swatchDashed ? 'border-dashed' : ''
                          }`}
                          style={{
                            backgroundColor:
                              preset.swatchFillHex === 'transparent'
                                ? 'var(--bento-bg)'
                                : preset.swatchFillHex,
                            borderColor: preset.swatchBorderHex,
                          }}
                        />
                      </span>
                      <span className="truncate text-[11px] font-semibold leading-tight text-[var(--bento-fg)]">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hierarchy Mode */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-[var(--bento-fg)]">
                Color Hierarchy
              </span>
              <div className="bento-segmented grid-cols-3">
                {HIERARCHY_OPTIONS.map((h) => {
                  const active = state.params.hierarchyMode === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      data-testid={`hierarchy-${h.id}`}
                      onClick={() => onSelectHierarchy(h.id)}
                      className={`bento-seg-btn text-[11px] ${active ? 'is-active' : ''}`}
                      data-active={active}
                    >
                      {h.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sync Style From Selected Card */}
            <button
              type="button"
              data-testid="btn-sync-style-selected"
              disabled={!hasSingleSelectedCard}
              onClick={onSyncStyleFromSelected}
              className="flex h-[32px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-well)] px-3 text-[11px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Pipette className="h-3.5 w-3.5 text-[var(--bento-fg-muted)]" />
              <span>Copy Selected Card Style to All</span>
            </button>
          </div>
        )}

        {activeTab === 'morph' && (
          <div className="space-y-4 px-3.5 py-3">
            {/* Native PowerPoint 3-Slide Bento Morph Sequence */}
            {supportsMorphSequence && (
              <div className="space-y-2.5">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-semibold text-[var(--bento-fg)]">
                    Bento Morph Sequence
                  </span>
                  <p className="text-[10.5px] leading-snug text-[var(--bento-fg-muted)]">
                    Inserts 3 Morph-matched slides with <code className="font-mono">!!</code> shape IDs, shadows &amp; rounded corners.
                  </p>
                </div>

                <div className="space-y-1.5">
                  {MORPH_PRESETS.map((preset) => {
                    const active = choreography === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`office-morph-${preset.id}`}
                        onClick={() => setChoreography(preset.id)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                          active
                            ? 'border-[var(--bento-fg)] bg-[var(--bento-bg)] ring-1 ring-[var(--bento-fg)] shadow-xs'
                            : 'border-[var(--bento-border)] bg-[var(--bento-well-subtle)] text-[var(--bento-fg)] hover:border-[var(--bento-border-strong)] hover:bg-[var(--bento-well)]'
                        }`}
                      >
                        <div>
                          <div className="text-[11.5px] font-semibold leading-tight text-[var(--bento-fg)]">
                            {preset.label}
                          </div>
                          <div className="mt-0.5 text-[10px] text-[var(--bento-fg-muted)]">
                            {preset.caption}
                          </div>
                        </div>
                        <Sparkles
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? 'text-[var(--bento-fg)]' : 'text-[var(--bento-fg-muted)] opacity-60'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  data-testid="btn-insert-morph-sequence"
                  disabled={isBusy}
                  onClick={() => onInsertMorphSequence(choreography)}
                  className="flex h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--bento-fg)] px-3 text-[12px] font-semibold text-[var(--bento-accent-fg)] shadow-xs transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Insert 3-Slide Morph</span>
                </button>

                <p className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-well-subtle)] px-3 py-2 text-[10.5px] leading-relaxed text-[var(--bento-fg-muted)]">
                  Select the 3 inserted slides → <strong className="text-[var(--bento-fg)]">Transitions → Morph</strong> for smooth 60fps proportion morphing.
                </p>
              </div>
            )}

            {/* Standard Multi-Slide Layout Variations */}
            <div className="space-y-2 border-t border-[var(--bento-border)] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--bento-fg)]">
                  Layout Variations
                </span>
                <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-well)] p-0.5">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMultiCount(n)}
                      className={`h-5 w-6 cursor-pointer rounded-md text-[10.5px] font-semibold transition-colors ${
                        multiCount === n
                          ? 'bg-[var(--bento-pill-active)] text-[var(--bento-fg)] shadow-xs'
                          : 'text-[var(--bento-fg-muted)] hover:text-[var(--bento-fg)]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                data-testid="btn-generate-multislides"
                disabled={isBusy}
                onClick={() => onGenerateMultiSlides('exploration', multiCount, true)}
                className="flex h-[32px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-well)] px-3 text-[11px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-hover)] disabled:opacity-40"
              >
                <Layers className="h-3.5 w-3.5 text-[var(--bento-fg-muted)]" />
                <span>Generate {multiCount} Variations</span>
              </button>
            </div>

            {/* Entrance Animations (VSTO only) */}
            {capabilities.supportsEntranceAnimations && (
              <div className="space-y-2 border-t border-[var(--bento-border)] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--bento-fg)]">
                    Entrance Reveal
                  </span>
                  {activeMotionPreset !== 'none' && (
                    <button
                      type="button"
                      onClick={() => onApplyEntranceAnimation('none')}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] text-[var(--bento-fg-muted)] hover:text-[var(--bento-fg)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ENTRANCE_ANIMATION_PRESETS.map((preset) => {
                    const active = activeMotionPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`motion-${preset.id}`}
                        onClick={() => onApplyEntranceAnimation(preset.id)}
                        className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left text-[11px] font-medium transition-all ${
                          active
                            ? 'border-[var(--bento-fg)] bg-[var(--bento-bg)] font-semibold ring-1 ring-[var(--bento-fg)] shadow-xs'
                            : 'border-[var(--bento-border)] bg-[var(--bento-well-subtle)] text-[var(--bento-fg)] hover:bg-[var(--bento-well)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

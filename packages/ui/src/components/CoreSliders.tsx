import type { CSSProperties } from 'react';
import type { BentoDocumentState, HostCapabilities } from '@bento/contract';
import {
  computeMaxCount,
  computeSafeMaxGutter,
  DEFAULT_BENTO_PARAMS,
  MAX_GUTTER_PT,
  MAX_RADIUS_PT,
} from '@bento/core';
import { Info } from 'lucide-react';

export interface CoreSlidersProps {
  state: BentoDocumentState;
  capabilities: HostCapabilities;
  onChangeCount: (count: number) => void;
  onChangeGutter: (gutterPt: number) => void;
  onChangeRadius: (radiusPt: number) => void;
  onChangeHeroBias: (heroBias: number) => void;
  onCommitSlider: () => void;
}

function sliderPercentStyle(value: number, min: number, max: number): CSSProperties {
  const span = max - min;
  const pct = span > 0 ? Math.max(0, Math.min(100, ((value - min) / span) * 100)) : 0;
  return { '--slider-pct': `${pct.toFixed(1)}%` } as CSSProperties;
}

export function CoreSliders({
  state,
  capabilities,
  onChangeCount,
  onChangeGutter,
  onChangeRadius,
  onChangeHeroBias,
  onCommitSlider,
}: CoreSlidersProps) {
  const maxCount = Math.max(2, computeMaxCount(state.anchorRect, state.params.gutterPt));
  const safeMaxGutter = computeSafeMaxGutter(state.tree, state.anchorRect);
  const effectiveMaxGutter = Math.min(MAX_GUTTER_PT, safeMaxGutter);
  const radiusSupported = capabilities.supportsCornerRadius;

  const boxVal = Math.min(maxCount, Math.max(2, state.params.count));
  const gutterVal = Math.min(effectiveMaxGutter, Math.round(state.params.gutterPt));
  const radiusVal = Math.round(state.params.radiusPt);
  const heroPctVal = Math.round(state.params.heroBias * 100);

  const stepBoxes = (delta: number) => {
    const next = Math.max(2, Math.min(maxCount, boxVal + delta));
    if (next !== boxVal) {
      onChangeCount(next);
      onCommitSlider();
    }
  };

  return (
    <section
      className="space-y-3 bg-[var(--bento-bg)] px-3.5 py-3"
      aria-label="Core Layout Controls"
    >
      {/* Cards: Calm stepper + slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="bento-slider-boxes"
              className="text-[11.5px] font-medium text-[var(--bento-fg)]"
            >
              Cards
            </label>
            {state.params.count >= 3 && state.params.count <= 6 && (
              <span
                data-testid="boxes-density-cue"
                title="3–6 cards is the optimal density for rapid slide scanning"
                className="rounded-full bg-[var(--bento-well)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--bento-fg-muted)]"
              >
                Ideal
              </span>
            )}
            {state.params.count >= 9 && (
              <span
                data-testid="boxes-density-cue"
                title="9+ cards increases visual density; consider splitting across slides"
                className="rounded-full border border-[var(--bento-warn-border)] bg-[var(--bento-warn-bg)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--bento-warn-text)]"
              >
                Dense
              </span>
            )}
          </div>

          <div
            className="flex items-center rounded-lg border border-[var(--bento-border)] bg-[var(--bento-well)] p-0.5"
            role="group"
            aria-label="Cards stepper"
          >
            <button
              type="button"
              aria-label="Fewer cards"
              data-testid="stepper-boxes-minus"
              disabled={boxVal <= 2}
              onClick={() => stepBoxes(-1)}
              className="flex h-5 w-6 cursor-pointer items-center justify-center rounded-md text-[13px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-bg)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              −
            </button>
            <button
              type="button"
              tabIndex={-1}
              title="Double-click to reset to default (5)"
              onDoubleClick={() => {
                onChangeCount(Math.min(maxCount, DEFAULT_BENTO_PARAMS.count));
                onCommitSlider();
              }}
              data-testid="readout-boxes"
              className="flex h-5 min-w-[26px] items-center justify-center px-1 text-[11.5px] font-semibold tabular-nums text-[var(--bento-fg)]"
            >
              {state.params.count}
            </button>
            <button
              type="button"
              aria-label="More cards"
              data-testid="stepper-boxes-plus"
              disabled={boxVal >= maxCount}
              onClick={() => stepBoxes(1)}
              className="flex h-5 w-6 cursor-pointer items-center justify-center rounded-md text-[13px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-bg)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              +
            </button>
          </div>
        </div>
        <input
          id="bento-slider-boxes"
          data-testid="slider-boxes"
          type="range"
          min={2}
          max={maxCount}
          step={1}
          value={boxVal}
          style={sliderPercentStyle(boxVal, 2, maxCount)}
          onChange={(e) => onChangeCount(Number(e.target.value))}
          onPointerUp={onCommitSlider}
          onKeyUp={onCommitSlider}
          className="bento-slider w-full"
        />
      </div>

      {/* Compact 2-Column Row: Spacing & Roundness (matches Web Studio Inspector) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Spacing (Gutter) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="bento-slider-gutter"
              className="text-[11.5px] font-medium text-[var(--bento-fg)]"
            >
              Spacing
            </label>
            <button
              type="button"
              tabIndex={-1}
              title="Double-click to reset to default (10pt)"
              onDoubleClick={() => {
                onChangeGutter(Math.min(effectiveMaxGutter, DEFAULT_BENTO_PARAMS.gutterPt));
                onCommitSlider();
              }}
              data-testid="readout-gutter"
              className="rounded px-1 text-[11px] font-medium tabular-nums text-[var(--bento-fg-muted)] hover:bg-[var(--bento-well)] hover:text-[var(--bento-fg)]"
            >
              {Math.round(state.params.gutterPt)}pt
            </button>
          </div>
          <input
            id="bento-slider-gutter"
            data-testid="slider-gutter"
            type="range"
            min={0}
            max={Math.max(0, effectiveMaxGutter)}
            step={1}
            value={gutterVal}
            style={sliderPercentStyle(gutterVal, 0, Math.max(1, effectiveMaxGutter))}
            onChange={(e) => onChangeGutter(Number(e.target.value))}
            onPointerUp={onCommitSlider}
            onKeyUp={onCommitSlider}
            disabled={effectiveMaxGutter === 0}
            title={
              effectiveMaxGutter < MAX_GUTTER_PT
                ? `Clamped at ${effectiveMaxGutter}pt to preserve minimum cell size`
                : 'Gap between cards'
            }
            className="bento-slider w-full disabled:opacity-40"
          />
        </div>

        {/* Roundness (Corner Radius) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <label
                htmlFor="bento-slider-radius"
                className={`text-[11.5px] font-medium ${
                  radiusSupported ? 'text-[var(--bento-fg)]' : 'text-[var(--bento-fg-muted)]'
                }`}
              >
                Roundness
              </label>
              {!radiusSupported && (
                <span
                  data-testid="radius-unsupported-badge"
                  title="This PowerPoint version does not support programmatic corner radius (requires PowerPointApi 1.10+)."
                  className="inline-flex items-center text-[var(--bento-warn-text)]"
                >
                  <Info className="h-3 w-3" />
                </span>
              )}
            </div>
            <button
              type="button"
              tabIndex={-1}
              disabled={!radiusSupported}
              title={
                radiusSupported
                  ? 'Double-click to reset to default (12pt)'
                  : 'Corner radius unavailable in this PowerPoint version'
              }
              onDoubleClick={() => {
                if (!radiusSupported) return;
                onChangeRadius(DEFAULT_BENTO_PARAMS.radiusPt);
                onCommitSlider();
              }}
              data-testid="readout-radius"
              className={`rounded px-1 text-[11px] font-medium tabular-nums ${
                radiusSupported
                  ? 'text-[var(--bento-fg-muted)] hover:bg-[var(--bento-well)] hover:text-[var(--bento-fg)]'
                  : 'text-[var(--bento-fg-muted)] opacity-60'
              }`}
            >
              {radiusSupported ? `${radiusVal}pt` : '—'}
            </button>
          </div>
          <input
            id="bento-slider-radius"
            data-testid="slider-radius"
            type="range"
            min={0}
            max={MAX_RADIUS_PT}
            step={1}
            value={radiusVal}
            style={radiusSupported ? sliderPercentStyle(radiusVal, 0, MAX_RADIUS_PT) : undefined}
            disabled={!radiusSupported}
            title={
              radiusSupported
                ? 'Uniform corner roundness across all cards'
                : 'This PowerPoint version does not support Corner Radius.'
            }
            onChange={(e) => onChangeRadius(Number(e.target.value))}
            onPointerUp={onCommitSlider}
            onKeyUp={onCommitSlider}
            className="bento-slider w-full disabled:opacity-35"
          />
        </div>
      </div>

      {/* Hero Size (Hero Bias) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="bento-slider-hero-bias"
            className="text-[11.5px] font-medium text-[var(--bento-fg)]"
          >
            Hero Size
          </label>
          <button
            type="button"
            tabIndex={-1}
            title="Double-click to reset to default (50%)"
            onDoubleClick={() => {
              onChangeHeroBias(DEFAULT_BENTO_PARAMS.heroBias);
              onCommitSlider();
            }}
            data-testid="readout-hero-bias"
            className="rounded px-1 text-[11px] font-medium tabular-nums text-[var(--bento-fg-muted)] hover:bg-[var(--bento-well)] hover:text-[var(--bento-fg)]"
          >
            {heroPctVal}%
          </button>
        </div>
        <input
          id="bento-slider-hero-bias"
          data-testid="slider-hero-bias"
          type="range"
          min={0}
          max={100}
          step={5}
          value={heroPctVal}
          style={sliderPercentStyle(heroPctVal, 0, 100)}
          onChange={(e) => onChangeHeroBias(Number(e.target.value) / 100)}
          onPointerUp={onCommitSlider}
          onKeyUp={onCommitSlider}
          className="bento-slider w-full"
        />
      </div>
    </section>
  );
}

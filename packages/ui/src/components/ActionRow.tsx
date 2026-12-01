import { useEffect, useState } from 'react';
import { formatSeedCode, parseSeedCode } from '@bento/core';
import { ArrowLeft, ArrowRight, Check, Copy, Shuffle } from 'lucide-react';

export interface ActionRowProps {
  count: number;
  seed: number;
  canSeedBack: boolean;
  canSeedForward: boolean;
  missingCount: number;
  onRandomize: () => void;
  onSeedBack: () => void;
  onSeedForward: () => void;
  onApplySeedCode: (count: number, seed: number) => void;
  onInvalidSeedCode: () => void;
  onReflowGaps: () => void;
}

export function ActionRow({
  count,
  seed,
  canSeedBack,
  canSeedForward,
  missingCount,
  onRandomize,
  onSeedBack,
  onSeedForward,
  onApplySeedCode,
  onInvalidSeedCode,
  onReflowGaps,
}: ActionRowProps) {
  const formatted = formatSeedCode(count, seed);
  const [draftCode, setDraftCode] = useState(formatted);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDraftCode(formatted);
  }, [formatted]);

  const commitSeedCode = () => {
    const trimmed = draftCode.trim();
    if (trimmed.toUpperCase() === formatted.toUpperCase()) {
      setDraftCode(formatted);
      return;
    }
    const parsed = parseSeedCode(trimmed);
    if (!parsed) {
      setDraftCode(formatted);
      onInvalidSeedCode();
      return;
    }
    onApplySeedCode(parsed.count, parsed.seed);
  };

  const handleCopySeed = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(formatted).catch(() => undefined);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const hasMissing = missingCount > 0;

  // Warm alert takeover ONLY when slide cards were actually deleted
  if (hasMissing) {
    return (
      <footer
        role="alert"
        aria-label="Missing cards recovery"
        style={{
          background: 'var(--bento-warn-bg)',
          borderTop: '1px solid var(--bento-warn-border)',
          color: 'var(--bento-warn-text)',
        }}
        className="sticky bottom-0 z-10 flex shrink-0 flex-col gap-2 px-3.5 py-2.5"
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11.5px] font-semibold">
            {missingCount} {missingCount === 1 ? 'card' : 'cards'} removed from slide
          </span>
          <span className="font-mono text-[10px] opacity-75">{formatted}</span>
        </div>
        <button
          type="button"
          onClick={onReflowGaps}
          data-testid="btn-reflow-gaps"
          className="flex h-[34px] w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--bento-fg)] px-3 text-[12px] font-semibold text-[var(--bento-accent-fg)] shadow-xs transition-opacity hover:opacity-90"
        >
          Reflow Gaps ({missingCount} missing)
        </button>
      </footer>
    );
  }

  // Sleek single-row studio footer
  return (
    <footer
      aria-label="Shuffle and Seed Actions"
      className="sticky bottom-0 z-10 flex shrink-0 items-center gap-1.5 border-t border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5"
    >
      <button
        type="button"
        onClick={onRandomize}
        data-testid="btn-randomize"
        className="group flex h-[34px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--bento-fg)] px-3 text-[12px] font-semibold text-[var(--bento-accent-fg)] shadow-xs transition-opacity hover:opacity-90"
      >
        <Shuffle className="h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-active:rotate-45" />
        <span className="truncate">Shuffle</span>
      </button>

      <div className="flex shrink-0 items-center rounded-xl border border-[var(--bento-border)] bg-[var(--bento-well)] p-0.5">
        <button
          type="button"
          onClick={onSeedBack}
          disabled={!canSeedBack}
          title="Previous layout"
          aria-label="Previous layout"
          data-testid="btn-seed-back"
          className="flex h-[28px] w-[26px] cursor-pointer items-center justify-center rounded-lg text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-bg)] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onSeedForward}
          disabled={!canSeedForward}
          title="Next layout"
          aria-label="Next layout"
          data-testid="btn-seed-forward"
          className="flex h-[28px] w-[26px] cursor-pointer items-center justify-center rounded-lg text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-bg)] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="relative flex shrink-0 items-center">
        <input
          type="text"
          value={draftCode}
          onChange={(e) => setDraftCode(e.target.value)}
          onBlur={commitSeedCode}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            }
          }}
          aria-label="Layout Seed Code"
          title="Layout seed code (click to edit or copy)"
          data-testid="input-seed-code"
          className="h-[34px] w-[80px] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-well)] pl-2 pr-6 font-mono text-[10px] font-medium tabular-nums text-[var(--bento-fg-muted)] outline-none transition-colors focus:border-[var(--bento-border-strong)] focus:bg-[var(--bento-bg)] focus:text-[var(--bento-fg)]"
        />
        <button
          type="button"
          onClick={handleCopySeed}
          title={copied ? 'Copied!' : 'Copy layout code'}
          aria-label="Copy layout code"
          className="absolute right-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[var(--bento-fg-muted)] transition-colors hover:text-[var(--bento-fg)]"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        </button>
      </div>
    </footer>
  );
}

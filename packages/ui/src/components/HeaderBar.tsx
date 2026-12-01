import type { HostCapabilities } from '@bento/contract';
import { Plus, Redo2, RefreshCw, Undo2 } from 'lucide-react';
import { MosaikaLogo } from './MosaikaLogo.js';

export interface HeaderBarProps {
  capabilities: HostCapabilities;
  activeCardCount?: number;
  canUndo: boolean;
  canRedo: boolean;
  isSyncing: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSync: () => void;
  onNewLayout?: () => void;
}

export function HeaderBar({
  capabilities,
  activeCardCount,
  canUndo,
  canRedo,
  isSyncing,
  onUndo,
  onRedo,
  onSync,
  onNewLayout,
}: HeaderBarProps) {
  const showUndoRedo = !capabilities.supportsNativeUndoGrouping;
  const showSync = !capabilities.supportsSelectionEvents;

  return (
    <header
      className="flex h-[44px] shrink-0 items-center justify-between border-b border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5"
      aria-label="Mosaika Header"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bento-fg)] text-[var(--bento-accent-fg)] shadow-xs">
          <MosaikaLogo className="h-3.5 w-3.5" />
        </span>
        <span
          data-testid="mosaika-wordmark"
          className="truncate text-[13.5px] font-semibold tracking-[-0.02em] text-[var(--bento-fg)]"
        >
          Mosaika
        </span>
        {activeCardCount !== undefined && (
          <span className="shrink-0 rounded-full bg-[var(--bento-well)] px-2 py-0.5 text-[10px] font-medium tabular-nums text-[var(--bento-fg-muted)]">
            {activeCardCount}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {activeCardCount !== undefined && onNewLayout && (
          <button
            type="button"
            onClick={onNewLayout}
            title="Create a new Bento layout on this slide"
            aria-label="New layout"
            data-testid="btn-new-layout"
            className="flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-well)] px-2 text-[11px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        )}

        {showUndoRedo && (
          <div
            className="flex items-center rounded-lg border border-[var(--bento-border)] bg-[var(--bento-well)] p-0.5"
            role="group"
            aria-label="In-pane history"
          >
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              data-testid="btn-undo"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-bg)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              data-testid="btn-redo"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-bg)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {showSync && (
          <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            title="Sync selection from active PowerPoint slide"
            aria-label="Sync selection"
            data-testid="btn-sync"
            className="flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-well)] px-2 text-[11px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-hover)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        )}
      </div>
    </header>
  );
}

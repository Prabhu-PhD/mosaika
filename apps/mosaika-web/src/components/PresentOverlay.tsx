import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CornerDownRight, X } from 'lucide-react';
import type { ConnectorTransitionId, StudioSnapshot, WebStudioHost } from '../studioHost.js';
import { StudioCanvas } from './StudioCanvas.js';

export interface PresentOverlayProps {
  open: boolean;
  host: WebStudioHost;
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  onClose: () => void;
}

/**
 * Spatial Canvas Phase C (#5): Full-Screen Spatial Presentation Mode.
 * Walks Artboards in connected node-flow order (or board order if unconnected),
 * supports Left/Right/Space/Esc keyboard navigation, and shows clickable branch jump pills
 * for any outgoing labeled node connectors!
 */
export function PresentOverlay({
  open,
  host,
  snapshot,
  isDarkTheme,
  onClose,
}: PresentOverlayProps) {
  const orderedIndices = useMemo(
    () => (open ? host.getFlowOrderedSlideIndices() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, host, snapshot.version]
  );

  const allSnapshots = useMemo(
    () => (open ? host.getAllSlideSnapshots() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, host, snapshot.version]
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [transitionKind, setTransitionKind] = useState<ConnectorTransitionId>('fade');

  useEffect(() => {
    if (!open) return;
    // Start at the user's active slide within the flow order
    const pos = orderedIndices.indexOf(snapshot.activeSlideIndex);
    setStepIndex(pos >= 0 ? pos : 0);
    setTransitionKind('fade');
  }, [open, orderedIndices, snapshot.activeSlideIndex]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setTransitionKind('slide');
        setStepIndex((i) => Math.min(orderedIndices.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setTransitionKind('fade');
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, orderedIndices.length]);

  const activeBoardIndex = orderedIndices[stepIndex] ?? 0;
  const activeBoardSnap = allSnapshots[activeBoardIndex];
  const activeSlideSummary = snapshot.slides[activeBoardIndex];

  // Outgoing Artboard-to-Artboard connectors for interactive branching jumps
  const outgoingBranches = useMemo(() => {
    if (!open || !activeSlideSummary) return [];
    const idToFlowPos = new Map<string, number>();
    orderedIndices.forEach((slideIdx, pos) => {
      const s = snapshot.slides[slideIdx];
      if (s) idToFlowPos.set(s.id, pos);
    });

    return snapshot.connectors
      .filter((c) => c.fromId === activeSlideSummary.id && idToFlowPos.has(c.toId))
      .map((c) => {
        const targetFlowPos = idToFlowPos.get(c.toId)!;
        const targetSlide = snapshot.slides[orderedIndices[targetFlowPos]!];
        return {
          id: c.id,
          label: c.label || targetSlide?.title || `Board ${targetFlowPos + 1}`,
          targetFlowPos,
          transition: c.transition ?? 'fade',
        };
      });
  }, [open, activeSlideSummary, orderedIndices, snapshot.connectors, snapshot.slides]);

  if (!open || !activeBoardSnap) return null;

  const total = orderedIndices.length;
  const frameAnim =
    transitionKind === 'slide'
      ? 'present-slide-lateral 0.42s cubic-bezier(0.22, 1, 0.36, 1) both'
      : transitionKind === 'zoom'
        ? 'present-zoom-in 0.44s cubic-bezier(0.22, 1, 0.36, 1) both'
        : 'present-slide-in 0.36s cubic-bezier(0.22, 1, 0.36, 1) both';

  const noop = () => undefined;

  return (
    <div
      data-testid="present-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Mosaika Spatial Presentation"
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center p-6 sm:p-10 select-none"
      style={{
        backgroundColor: isDarkTheme ? '#07080B' : '#0F1117',
        color: '#F4F4F5',
      }}
    >
      <style>{`
        @keyframes present-slide-in {
          from { opacity: 0; transform: translateY(14px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes present-slide-lateral {
          from { opacity: 0; transform: translateX(48px) scale(0.98); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        @keyframes present-zoom-in {
          from { opacity: 0; transform: scale(0.86); filter: blur(6px); }
          to { opacity: 1; transform: scale(1); filter: blur(0px); }
        }
      `}</style>

      {/* Top-Right Quiet Exit Button */}
      <button
        type="button"
        data-testid="btn-exit-present"
        onClick={onClose}
        className="fixed top-5 right-5 h-9 px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-85"
        style={{
          backgroundColor: 'rgba(255,255,255,0.10)',
          border: '1px solid rgba(255,255,255,0.14)',
          color: '#F4F4F5',
          backdropFilter: 'blur(14px)',
        }}
      >
        <X className="w-3.5 h-3.5" />
        <span>Exit (Esc)</span>
      </button>

      {/* Live Animated Artboard Frame (plays slideshows, Motion Studio & Hover FX live!) */}
      <div
        key={`${activeSlideSummary?.id ?? activeBoardIndex}-${stepIndex}`}
        data-testid="present-slide-frame"
        data-transition={transitionKind}
        className="relative max-w-[92vw] max-h-[78vh] rounded-2xl overflow-hidden shadow-2xl flex items-center justify-center"
        style={{
          aspectRatio: `${activeBoardSnap.canvasWidth} / ${activeBoardSnap.canvasHeight}`,
          width:
            activeBoardSnap.canvasWidth >= activeBoardSnap.canvasHeight ? 'min(92vw, 1280px)' : 'auto',
          height:
            activeBoardSnap.canvasHeight > activeBoardSnap.canvasWidth ? 'min(78vh, 880px)' : 'auto',
          boxShadow: '0 32px 90px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.12)',
          animation: frameAnim,
        }}
      >
        <div className="w-full h-full [&>div]:w-full! [&>div]:h-full! [&>div]:rounded-none! [&>div]:shadow-none!">
          <StudioCanvas
            snapshot={activeBoardSnap}
            isDarkTheme={isDarkTheme}
            showGridOverlay={false}
            previewMode="desktop"
            embeddedInWhiteboard
            readOnly
            onSelectCards={noop}
            onUpdateCardText={noop}
            onSetCardImage={noop}
            onSwapCardContents={noop}
            onDeleteCard={noop}
            onResizeSplit={noop}
            onAddCard={noop}
            onOpenTemplates={noop}
            onRenameArtboard={noop}
            onDuplicateArtboard={noop}
            onExportArtboard={noop}
          />
        </div>
      </div>

      {/* Outgoing Connected Node Jump Pills (Interactive Prototype Flow!) */}
      {outgoingBranches.length > 0 && (
        <div
          data-testid="present-branch-pills"
          className="mt-4 flex items-center gap-2 flex-wrap justify-center"
        >
          {outgoingBranches.map((branch) => (
            <button
              key={branch.id}
              type="button"
              data-testid={`present-jump-${branch.id}`}
              onClick={() => {
                setTransitionKind(branch.transition);
                setStepIndex(branch.targetFlowPos);
              }}
              className="h-8 px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-transform hover:-translate-y-0.5"
              style={{
                backgroundColor: 'rgba(14, 165, 233, 0.18)',
                border: '1px solid rgba(14, 165, 233, 0.45)',
                color: '#E0F2FE',
              }}
            >
              <CornerDownRight className="w-3.5 h-3.5 text-sky-400" />
              <span>{branch.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Calm Floating Presenter Navigation Bar */}
      <div
        data-testid="present-nav-bar"
        className="fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-full shadow-2xl"
        style={{
          backgroundColor: 'rgba(20, 22, 29, 0.88)',
          border: '1px solid rgba(255,255,255,0.14)',
          backdropFilter: 'blur(16px)',
        }}
      >
        <button
          type="button"
          data-testid="present-btn-prev"
          disabled={stepIndex <= 0}
          onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
          className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer disabled:opacity-30 hover:bg-white/10"
          aria-label="Previous board"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="px-2 flex items-center gap-2 text-[12px]">
          <span className="font-mono font-semibold tabular-nums" data-testid="present-counter">
            {stepIndex + 1} / {total}
          </span>
          <span className="opacity-40">·</span>
          <span className="font-medium max-w-[200px] truncate opacity-90">
            {activeSlideSummary?.title ?? `Board ${stepIndex + 1}`}
          </span>
        </div>

        <button
          type="button"
          data-testid="present-btn-next"
          disabled={stepIndex >= total - 1}
          onClick={() => setStepIndex((i) => Math.min(total - 1, i + 1))}
          className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer disabled:opacity-30 hover:bg-white/10"
          aria-label="Next board"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

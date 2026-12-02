import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Diamond,
  Film,
  LayoutGrid,
  Pause,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  evaluateCardAtTime,
  STAGE_EASING_OPTIONS,
  type StageEasingId,
} from '../stageTimeline.js';
import type { StudioSnapshot } from '../studioHost.js';

export interface StageKeyframeTimelineProps {
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  liveTimeSec: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSetPlaying: (playing: boolean) => void;
  onScrubTime: (timeSec: number) => void;
  onSetDuration: (sec: number) => void;
  onSelectCard: (cardId: string) => void;
  onAddKeyframe: (cardId: string) => void;
  onMoveKeyframe: (cardId: string, keyframeId: string, timeSec: number) => void;
  onSetKeyframeEasing: (cardId: string, keyframeId: string, easing: StageEasingId) => void;
  onDeleteKeyframe: (cardId: string, keyframeId: string) => void;
  onSnapToBento: (shuffle?: boolean) => void;
  onStaggerCards: () => void;
  onMakeMarquee: () => void;
  onSetSnapOptions: (patch: { snapToGrid?: boolean; snapToBento?: boolean }) => void;
  onOpenExport: () => void;
}

export function StageKeyframeTimeline({
  snapshot,
  isDarkTheme,
  liveTimeSec,
  collapsed,
  onToggleCollapsed,
  onSetPlaying,
  onScrubTime,
  onSetDuration,
  onSelectCard,
  onAddKeyframe,
  onMoveKeyframe,
  onSetKeyframeEasing,
  onDeleteKeyframe,
  onSnapToBento,
  onStaggerCards,
  onMakeMarquee,
  onSetSnapOptions,
  onOpenExport,
}: StageKeyframeTimelineProps) {
  const trackAreaRef = useRef<HTMLDivElement | null>(null);
  const [selectedKf, setSelectedKf] = useState<{ cardId: string; keyframeId: string } | null>(null);
  const scrubbingRef = useRef(false);
  const draggingKfRef = useRef<{ cardId: string; keyframeId: string } | null>(null);

  const duration = Math.max(2, snapshot.stageDurationSec);
  const selectedCardId = snapshot.selectedCardIds[0] ?? snapshot.cards[0]?.id ?? null;

  const activeKfObj = useMemo(() => {
    if (!selectedKf) return null;
    const card = snapshot.cards.find((c) => c.id === selectedKf.cardId);
    const kf = card?.keyframes?.find((k) => k.id === selectedKf.keyframeId);
    return card && kf ? { card, kf } : null;
  }, [selectedKf, snapshot.cards]);

  const timeFromClientX = (clientX: number): number => {
    const el = trackAreaRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(ratio * duration * 20) / 20;
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (draggingKfRef.current) {
        const nextT = timeFromClientX(e.clientX);
        onMoveKeyframe(draggingKfRef.current.cardId, draggingKfRef.current.keyframeId, nextT);
        onScrubTime(nextT);
        return;
      }
      if (scrubbingRef.current) {
        onScrubTime(timeFromClientX(e.clientX));
      }
    };
    const onPointerUp = () => {
      scrubbingRef.current = false;
      draggingKfRef.current = null;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration, onMoveKeyframe, onScrubTime]);

  const surface = isDarkTheme ? '#121318' : '#FFFFFF';
  const well = isDarkTheme ? '#1B1D24' : '#F4F5F8';
  const border = isDarkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  const fg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';
  const primaryBg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const primaryFg = isDarkTheme ? '#111216' : '#FFFFFF';
  const accent = snapshot.brandAccentHex || '#2563EB';

  const rulerTicks = useMemo(() => {
    const ticks: number[] = [];
    const step = duration > 10 ? 2 : 1;
    for (let t = 0; t <= duration; t += step) {
      ticks.push(t);
    }
    return ticks;
  }, [duration]);

  const playheadPct = Math.max(0, Math.min(100, (liveTimeSec / duration) * 100));

  return (
    <div
      data-testid="stage-keyframe-timeline"
      className="shrink-0 w-full select-none flex flex-col z-20"
      style={{
        backgroundColor: surface,
        borderTop: `1px solid ${border}`,
        color: fg,
      }}
    >
      {/* Top Transport, Snap Checkboxes & Easing Controls Bar */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-1.5 flex-wrap"
        style={{ borderBottom: collapsed ? 'none' : `1px solid ${border}` }}
      >
        {/* Left: Transport + Timecode + Duration */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="stage-timeline-play"
            onClick={() => onSetPlaying(!snapshot.stagePlaying)}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: primaryBg, color: primaryFg }}
            title={snapshot.stagePlaying ? 'Pause (Space)' : 'Play Stage (Space)'}
          >
            {snapshot.stagePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          <button
            type="button"
            data-testid="stage-timeline-reset"
            onClick={() => {
              onSetPlaying(false);
              onScrubTime(0);
            }}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: well, color: muted }}
            title="Jump to 0.0s"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <span className="text-[11px] font-mono tabular-nums min-w-[82px]" style={{ color: muted }}>
            <strong style={{ color: fg }}>{liveTimeSec.toFixed(2)}s</strong> / {duration.toFixed(0)}s
          </span>

          <div
            className="inline-flex items-center rounded-lg p-0.5 text-[10px] font-mono"
            style={{ backgroundColor: well }}
          >
            {([4, 6, 8, 12] as const).map((sec) => {
              const active = duration === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onSetDuration(sec)}
                  className="px-1.5 py-0.5 rounded-md cursor-pointer"
                  style={{
                    backgroundColor: active ? surface : 'transparent',
                    color: active ? fg : muted,
                  }}
                >
                  {sec}s
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Keyframe Action + Easing Pills OR Snap Checkboxes */}
        <div className="flex items-center gap-2 flex-wrap">
          {selectedCardId && (
            <button
              type="button"
              data-testid="stage-btn-add-keyframe"
              onClick={() => onAddKeyframe(selectedCardId)}
              className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: well,
                color: fg,
                border: `1px solid ${border}`,
              }}
              title="Record a keyframe for the selected card at the current playhead time"
            >
              <Diamond className="w-3 h-3" style={{ color: accent }} />
              <span>Keyframe</span>
            </button>
          )}

          {activeKfObj ? (
            <div className="flex items-center gap-1.5">
              <div
                className="inline-flex items-center rounded-lg p-0.5 text-[10.5px] font-medium"
                style={{ backgroundColor: well, border: `1px solid ${border}` }}
              >
                {STAGE_EASING_OPTIONS.map((opt) => {
                  const active = activeKfObj.kf.easing === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`stage-easing-${opt.id}`}
                      onClick={() =>
                        onSetKeyframeEasing(activeKfObj.card.id, activeKfObj.kf.id, opt.id)
                      }
                      className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? accent : 'transparent',
                        color: active ? '#FFFFFF' : muted,
                      }}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                data-testid="stage-btn-delete-kf"
                onClick={() => {
                  onDeleteKeyframe(activeKfObj.card.id, activeKfObj.kf.id);
                  setSelectedKf(null);
                }}
                className="h-7 w-7 rounded-lg inline-flex items-center justify-center cursor-pointer text-red-500"
                style={{ backgroundColor: well }}
                title="Delete selected keyframe"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 px-2 py-1 rounded-lg" style={{ backgroundColor: well }}>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="chk-snap-to-grid"
                  checked={snapshot.snapToGrid}
                  onChange={(e) => onSetSnapOptions({ snapToGrid: e.target.checked })}
                  className="rounded accent-blue-600 cursor-pointer"
                />
                <span>Snap to Grid</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="chk-snap-to-bento"
                  checked={snapshot.snapToBento}
                  onChange={(e) => onSetSnapOptions({ snapToBento: e.target.checked })}
                  className="rounded accent-blue-600 cursor-pointer"
                />
                <span>Snap to Bento</span>
              </label>
            </div>
          )}

          <button
            type="button"
            data-testid="stage-timeline-snap-bento"
            onClick={() => onSnapToBento(true)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
            title="Arrange on-stage cards into a clean Bento layout inside the outer margin at this timestamp"
          >
            <LayoutGrid className="w-3 h-3" />
            <span>Snap Bento</span>
          </button>

          <button
            type="button"
            data-testid="stage-btn-stagger"
            onClick={onStaggerCards}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
            title="Stagger all card entrances cleanly in sequence (+0.18s per card)"
          >
            <span>Stagger</span>
          </button>

          <button
            type="button"
            data-testid="stage-btn-marquee"
            onClick={onMakeMarquee}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
            title="Convert cards into a full-bleed linear scrolling Marquee strip"
          >
            <span>Marquee</span>
          </button>
        </div>

        {/* Right: Export + Collapse */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="stage-timeline-export"
            onClick={onOpenExport}
            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: primaryBg, color: primaryFg }}
          >
            <Film className="w-3 h-3" />
            <span>Export Reel</span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapsed}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: well, color: muted }}
            aria-label={collapsed ? 'Expand keyframe tracks' : 'Collapse keyframe tracks'}
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Multi-Track Keyframe Lanes */}
      {!collapsed && (
        <div className="flex max-h-[212px] overflow-y-auto">
          {/* Left Layer Labels Column */}
          <div
            className="w-[164px] shrink-0 flex flex-col"
            style={{ borderRight: `1px solid ${border}` }}
          >
            <div
              className="h-6 px-3 flex items-center text-[10px] font-semibold uppercase tracking-wider shrink-0"
              style={{ color: muted, borderBottom: `1px solid ${border}` }}
            >
              Cards ({snapshot.cards.length})
            </div>
            {snapshot.cards.map((card, idx) => {
              const isSelected = snapshot.selectedCardIds.includes(card.id);
              const pose = evaluateCardAtTime(
                card,
                liveTimeSec,
                snapshot.canvasWidth,
                snapshot.canvasHeight
              );
              const label =
                card.text.trim().split('\n')[0]?.slice(0, 18) ||
                card.kicker ||
                `Card ${String(idx + 1).padStart(2, '0')}`;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`stage-track-label-${card.slotId}`}
                  onClick={() => onSelectCard(card.id)}
                  className="h-7 px-2.5 flex items-center gap-1.5 text-left text-[11px] truncate cursor-pointer transition-colors shrink-0"
                  style={{
                    backgroundColor: isSelected ? well : 'transparent',
                    color: isSelected ? fg : muted,
                    borderBottom: `1px solid ${border}`,
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: pose.isOnStage ? accent : 'transparent',
                      border: `1.5px solid ${pose.isOnStage ? accent : muted}`,
                    }}
                    title={pose.isOnStage ? 'On Stage' : 'Off-Stage'}
                  />
                  <span className="font-mono text-[9.5px] opacity-60">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate font-medium">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Right Time Ruler & Draggable Diamond Keyframes */}
          <div ref={trackAreaRef} className="relative flex-1 min-w-0 flex flex-col">
            {/* Scrubbable Time Ruler */}
            <div
              data-testid="stage-timeline-ruler"
              onPointerDown={(e) => {
                scrubbingRef.current = true;
                onSetPlaying(false);
                onScrubTime(timeFromClientX(e.clientX));
              }}
              className="relative h-6 shrink-0 cursor-ew-resize"
              style={{ backgroundColor: well, borderBottom: `1px solid ${border}` }}
            >
              {rulerTicks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 flex items-center pointer-events-none"
                  style={{ left: `${(t / duration) * 100}%` }}
                >
                  <div className="w-px h-2 self-end" style={{ backgroundColor: border }} />
                  <span
                    className="text-[9.5px] font-mono pl-1"
                    style={{ color: muted }}
                  >
                    {t}s
                  </span>
                </div>
              ))}
            </div>

            {/* Per-Card Keyframe Lanes */}
            {snapshot.cards.map((card) => {
              const isSelected = snapshot.selectedCardIds.includes(card.id);
              const kfs = card.keyframes ?? [];
              const firstT = kfs.length > 0 ? Math.min(...kfs.map((k) => k.timeSec)) : 0;
              const lastT = kfs.length > 0 ? Math.max(...kfs.map((k) => k.timeSec)) : 0;

              return (
                <div
                  key={card.id}
                  onPointerDown={(e) => {
                    onSelectCard(card.id);
                    scrubbingRef.current = true;
                    onSetPlaying(false);
                    onScrubTime(timeFromClientX(e.clientX));
                  }}
                  className="relative h-7 shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? isDarkTheme
                        ? 'rgba(37,99,235,0.08)'
                        : 'rgba(37,99,235,0.05)'
                      : 'transparent',
                    borderBottom: `1px solid ${border}`,
                  }}
                >
                  {/* Active Span Bar between first and last keyframe */}
                  {kfs.length >= 2 && (
                    <div
                      className="absolute top-1/2 -translate-y-1/2 h-2 rounded-full pointer-events-none"
                      style={{
                        left: `${(firstT / duration) * 100}%`,
                        width: `${Math.max(0.5, ((lastT - firstT) / duration) * 100)}%`,
                        backgroundColor: isSelected ? `${accent}55` : `${accent}2B`,
                      }}
                    />
                  )}

                  {/* Diamond Keyframes */}
                  {kfs.map((kf) => {
                    const isKfActive =
                      selectedKf?.cardId === card.id && selectedKf?.keyframeId === kf.id;
                    return (
                      <button
                        key={kf.id}
                        type="button"
                        data-testid={`stage-kf-${card.slotId}-${kf.timeSec}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectCard(card.id);
                          onSetPlaying(false);
                          setSelectedKf({ cardId: card.id, keyframeId: kf.id });
                          onScrubTime(kf.timeSec);
                          draggingKfRef.current = { cardId: card.id, keyframeId: kf.id };
                        }}
                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 flex items-center justify-center cursor-ew-resize group"
                        style={{ left: `${(kf.timeSec / duration) * 100}%` }}
                        title={`${kf.timeSec.toFixed(2)}s · ${kf.easing} (drag to retime)`}
                      >
                        <span
                          className="w-2.5 h-2.5 rotate-45 block transition-transform group-hover:scale-125"
                          style={{
                            backgroundColor: isKfActive ? '#F59E0B' : accent,
                            border: `1.5px solid ${surface}`,
                            boxShadow: isKfActive ? '0 0 0 2px rgba(245,158,11,0.35)' : undefined,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {/* Live Vertical Playhead Indicator */}
            <div
              className="absolute top-0 bottom-0 w-0.5 pointer-events-none z-20"
              style={{
                left: `${playheadPct}%`,
                backgroundColor: '#EF4444',
              }}
            >
              <div
                className="w-2.5 h-2.5 -ml-[4px] rounded-b-sm"
                style={{ backgroundColor: '#EF4444' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

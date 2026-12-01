import { useMemo, useRef } from 'react';
import {
  ChevronDown,
  Clapperboard,
  Film,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import {
  buildChoreographyBeats,
  CAMERA_MOTION_OPTIONS,
  MORPH_CHOREOGRAPHY_OPTIONS,
  MORPH_EASING_OPTIONS,
  type CameraMotionId,
  type MorphChoreographyId,
  type MorphEasingId,
} from '../bentoMorph.js';
import type { StudioSnapshot, WebStudioHost } from '../studioHost.js';

export interface DirectorTimelineProps {
  open: boolean;
  host: WebStudioHost;
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  /** Current live playhead time in seconds (0..loopDurationSec) */
  playheadSec: number;
  onScrubSec: (sec: number | null) => void;
  onClose: () => void;
  onOpenExportVideo: () => void;
  onToast: (message: string) => void;
}

const DURATION_OPTIONS = [4, 6, 8, 12] as const;

export function DirectorTimeline({
  open,
  host,
  snapshot,
  isDarkTheme,
  playheadSec,
  onScrubSec,
  onClose,
  onOpenExportVideo,
  onToast,
}: DirectorTimelineProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const beats = useMemo(
    () =>
      buildChoreographyBeats(
        snapshot.activeDoc,
        snapshot.motionSettings.choreography,
        snapshot.customBeats
      ),
    [snapshot.activeDoc, snapshot.motionSettings.choreography, snapshot.customBeats]
  );

  if (!open) return null;

  const loopSec = Math.max(3, snapshot.motionSettings.loopDurationSec || 6);
  const clampedSec = ((playheadSec % loopSec) + loopSec) % loopSec;
  const pct = Math.max(0, Math.min(100, (clampedSec / loopSec) * 100));
  const isCustomBeats = snapshot.customBeats.length >= 2;
  const editingBeat = snapshot.editingBeatId
    ? beats.find((b) => b.id === snapshot.editingBeatId) ?? null
    : null;

  const bg = isDarkTheme ? '#111216' : '#FFFFFF';
  const well = isDarkTheme ? '#181A20' : '#F4F5F8';
  const border = isDarkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  const fg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';
  const accent = snapshot.brandAccentHex || '#2563EB';

  const scrubFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    if (snapshot.motionPlaying) {
      host.setMotionPlaying(false);
    }
    if (snapshot.editingBeatId) {
      host.selectMotionBeat(null);
    }
    if (snapshot.motionSettings.choreography === 'off' && snapshot.customBeats.length < 2) {
      host.setMotionSettings({ choreography: 'spotlight' }, false);
      host.setMotionPlaying(false);
    }
    onScrubSec(ratio * loopSec);
  };

  return (
    <section
      data-testid="director-timeline"
      aria-label="Motion Director Timeline"
      className="shrink-0 z-30 select-none"
      style={{
        backgroundColor: bg,
        borderTop: `1px solid ${border}`,
        color: fg,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Row 1: Transport, Storyboard Mode, Choreography, Easing, Camera, Duration & Reel Export */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        {/* Left: Transport + Timecode + Scene Scope */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="timeline-btn-play"
            onClick={() => {
              onScrubSec(null);
              if (snapshot.motionPlaying) {
                host.setMotionPlaying(false);
              } else {
                host.setMotionPlaying(true);
              }
            }}
            title={snapshot.motionPlaying ? 'Pause motion preview' : 'Play looping Bento morph'}
            className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer shadow-xs transition-transform active:scale-95"
            style={{
              backgroundColor: snapshot.motionPlaying ? accent : fg,
              color: snapshot.motionPlaying ? '#FFFFFF' : isDarkTheme ? '#111216' : '#FFFFFF',
            }}
          >
            {snapshot.motionPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>

          <div
            className="px-2.5 h-7 rounded-lg inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums"
            style={{ backgroundColor: well, border: `1px solid ${border}` }}
          >
            <span className="font-semibold">{clampedSec.toFixed(1)}s</span>
            <span style={{ color: muted }}>/</span>
            <span style={{ color: muted }}>{loopSec.toFixed(0)}s</span>
            <Repeat className="w-3 h-3 ml-0.5 opacity-60" />
          </div>

          {snapshot.slides.length > 1 && (
            <button
              type="button"
              data-testid="timeline-btn-play-all"
              onClick={() => {
                onScrubSec(null);
                if (snapshot.storyboardPlaying) {
                  host.setStoryboardPlaying(false);
                } else {
                  host.setStoryboardPlaying(true);
                  onToast(`Playing Storyboard (${snapshot.slides.length} scenes in sequence).`);
                }
              }}
              title="Play all connected Artboards on the infinite canvas in sequence"
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: snapshot.storyboardPlaying ? accent : well,
                color: snapshot.storyboardPlaying ? '#FFFFFF' : fg,
                border: `1px solid ${snapshot.storyboardPlaying ? accent : border}`,
              }}
            >
              <Clapperboard className="w-3.5 h-3.5" />
              <span>
                {snapshot.storyboardPlaying
                  ? `Playing Scene ${snapshot.activeSlideIndex + 1}/${snapshot.slides.length}`
                  : `Play All (${snapshot.slides.length})`}
              </span>
            </button>
          )}

          {editingBeat && (
            <div
              data-testid="timeline-editing-badge"
              className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5"
              style={{
                backgroundColor: isDarkTheme ? 'rgba(99,102,241,0.18)' : 'rgba(79,70,229,0.1)',
                color: isDarkTheme ? '#A5B4FC' : '#4338CA',
              }}
            >
              <Sparkles className="w-3 h-3" />
              <span>Editing {editingBeat.label} · Drag gutters on canvas</span>
              <button
                type="button"
                onClick={() => host.selectMotionBeat(null)}
                className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: isDarkTheme ? '#4F46E5' : '#4338CA',
                  color: '#FFFFFF',
                }}
              >
                Done
              </button>
            </div>
          )}
        </div>

        {/* Center/Right: Choreography, Easing, Camera, Duration, Export, Collapse */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <select
            aria-label="Morph Style"
            data-testid="timeline-select-choreography"
            value={snapshot.motionSettings.choreography}
            onChange={(e) => {
              const next = e.target.value as MorphChoreographyId;
              host.clearMotionBeats();
              host.setMotionSettings({ choreography: next }, false);
              onScrubSec(null);
            }}
            className="h-7 px-2 rounded-lg text-[11px] font-medium outline-none cursor-pointer"
            style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
          >
            {MORPH_CHOREOGRAPHY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Easing Curve"
            data-testid="timeline-select-easing"
            value={snapshot.motionSettings.easing ?? 'expo'}
            onChange={(e) =>
              host.setMotionSettings({ easing: e.target.value as MorphEasingId }, false)
            }
            className="h-7 px-2 rounded-lg text-[11px] font-medium outline-none cursor-pointer"
            style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
            title="Morph easing curve"
          >
            {MORPH_EASING_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Ease: {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Camera Motion"
            data-testid="timeline-select-camera"
            value={snapshot.motionSettings.cameraMotion ?? 'none'}
            onChange={(e) =>
              host.setMotionSettings({ cameraMotion: e.target.value as CameraMotionId }, false)
            }
            className="h-7 px-2 rounded-lg text-[11px] font-medium outline-none cursor-pointer"
            style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
            title="Whole-canvas camera motion"
          >
            {CAMERA_MOTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Cam: {opt.label}
              </option>
            ))}
          </select>

          <div
            className="inline-flex items-center rounded-lg p-0.5"
            style={{ backgroundColor: well, border: `1px solid ${border}` }}
          >
            {DURATION_OPTIONS.map((sec) => {
              const active = Math.round(loopSec) === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  data-testid={`timeline-dur-${sec}`}
                  onClick={() => host.setMotionSettings({ loopDurationSec: sec }, false)}
                  className="h-6 px-1.5 rounded-md font-mono text-[10.5px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? bg : 'transparent',
                    color: active ? fg : muted,
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : undefined,
                  }}
                >
                  {sec}s
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="timeline-btn-export"
            onClick={onOpenExportVideo}
            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: fg,
              color: isDarkTheme ? '#111216' : '#FFFFFF',
            }}
          >
            <Video className="w-3 h-3" />
            <span>Export Reel</span>
          </button>

          <button
            type="button"
            data-testid="timeline-btn-close"
            onClick={onClose}
            title="Hide timeline"
            aria-label="Hide timeline"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{ backgroundColor: well, color: muted }}
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Visual Beat Keyframe Track + Live Scrubber */}
      <div className="flex items-center gap-3 px-4 py-2.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <Film className="w-3.5 h-3.5" style={{ color: muted }} />
          <span className="text-[11px] font-semibold" style={{ color: muted }}>
            Beats
          </span>
        </div>

        {/* Interactive Scrubber & Beat Keyframe Rail */}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {beats.map((beat, idx) => {
                const isEditing = snapshot.editingBeatId === beat.id;
                const activeBeatIdx = Math.floor((clampedSec / loopSec) * beats.length) % Math.max(1, beats.length);
                const isCurrent =
                  !snapshot.editingBeatId &&
                  (snapshot.motionPlaying || playheadSec > 0) &&
                  idx === activeBeatIdx;
                return (
                  <div key={beat.id} className="inline-flex items-center group relative">
                    <button
                      type="button"
                      data-testid={`timeline-beat-${idx}`}
                      onClick={() => {
                        onScrubSec(null);
                        host.selectMotionBeat(isEditing ? null : beat.id);
                        if (!isEditing) {
                          onToast(`Editing ${beat.label} — drag any card gutter on the canvas to pose it.`);
                        }
                      }}
                      className="h-6 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all"
                      style={{
                        backgroundColor: isEditing
                          ? '#4F46E5'
                          : isCurrent
                            ? accent
                            : well,
                        color: isEditing || isCurrent ? '#FFFFFF' : fg,
                        border: `1px solid ${isEditing ? '#4F46E5' : isCurrent ? accent : border}`,
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{
                          backgroundColor: isEditing || isCurrent ? '#FFFFFF' : accent,
                        }}
                      />
                      <span>{beat.label}</span>
                    </button>
                    {isCustomBeats && snapshot.customBeats.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Remove ${beat.label}`}
                        onClick={() => host.deleteMotionBeat(beat.id)}
                        className="-ml-1.5 w-4 h-4 rounded-full inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        style={{ backgroundColor: fg, color: bg }}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                data-testid="timeline-btn-add-beat"
                disabled={snapshot.cards.length < 2}
                onClick={() => {
                  onScrubSec(null);
                  const created = host.addKeyframedBeat();
                  if (created) {
                    onToast(`Added ${created.label} — drag card gutters to pose its proportions.`);
                  }
                }}
                title="Add a new keyframe Beat and pose it directly on canvas"
                className="h-6 px-2 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors hover:opacity-85 disabled:opacity-35"
                style={{
                  backgroundColor: well,
                  color: fg,
                  border: `1px dashed ${border}`,
                }}
              >
                <Plus className="w-3 h-3" />
                <span>Add Beat</span>
              </button>

              {isCustomBeats && (
                <button
                  type="button"
                  data-testid="timeline-btn-reset-beats"
                  onClick={() => {
                    host.clearMotionBeats();
                    onToast('Reset to preset choreography.');
                  }}
                  title="Reset custom beats back to preset choreography"
                  className="h-6 px-2 rounded-full text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer opacity-70 hover:opacity-100"
                  style={{ color: muted }}
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-medium" style={{ color: muted }}>
              <Repeat className="w-2.5 h-2.5" />
              <span>Seamless Loop</span>
            </span>
          </div>

          {/* Scrubbable Playhead Bar */}
          <div
            ref={trackRef}
            data-testid="timeline-scrubber"
            onPointerDown={(e) => {
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrubFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              scrubFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              draggingRef.current = false;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            className="relative h-4 flex items-center cursor-ew-resize"
          >
            <div
              className="w-full h-1.5 rounded-full overflow-hidden"
              style={{ backgroundColor: well }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${pct}%`,
                  backgroundColor: accent,
                }}
              />
            </div>

            {/* Keyframe Tick Diamonds along track */}
            {beats.map((b, i) => {
              const tickPct = (i / Math.max(1, beats.length)) * 100;
              return (
                <span
                  key={`tick-${b.id}`}
                  className="absolute w-2 h-2 rotate-45 pointer-events-none"
                  style={{
                    left: `calc(${tickPct}% - 4px)`,
                    backgroundColor:
                      snapshot.editingBeatId === b.id ? '#4F46E5' : bg,
                    border: `1.5px solid ${accent}`,
                  }}
                />
              );
            })}

            {/* Playhead Needle */}
            <span
              className="absolute w-3.5 h-3.5 rounded-full shadow-md pointer-events-none"
              style={{
                left: `calc(${pct}% - 7px)`,
                backgroundColor: fg,
                border: `2px solid ${bg}`,
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

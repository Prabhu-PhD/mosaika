import { useRef, useState } from 'react';
import { Copy, FolderOpen, Plus, Save, Trash2 } from 'lucide-react';
import { triggerFileDownload } from '../exporters.js';
import type { StudioSlideSummary, StudioSnapshot, WebStudioHost } from '../studioHost.js';

export interface ArtboardsPanelProps {
  open: boolean;
  host: WebStudioHost;
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  onFocusBoard?: () => void;
  onToast: (message: string) => void;
}

const QUICK_BOARD_PRESETS: ReadonlyArray<{ id: string; label: string; dims: string }> = [
  { id: 'web-hero', label: 'Web Hero', dims: '1440×900' },
  { id: 'og-social', label: 'Social Banner', dims: '1200×630' },
  { id: 'ig-square', label: 'Square Post', dims: '1080×1080' },
  { id: 'poster-3x4', label: 'Poster 3:4', dims: '900×1200' },
];

function MiniArtboardThumb({
  slide,
  isDarkTheme,
}: {
  slide: StudioSlideSummary;
  isDarkTheme: boolean;
}) {
  const aspect = slide.canvasWidth / Math.max(1, slide.canvasHeight);
  const viewW = 140;
  const viewH = Math.max(54, Math.min(104, Math.round(viewW / Math.max(0.65, Math.min(2.4, aspect)))));
  const isBoardDark = slide.bgHex.toLowerCase() === '#0d0f0f' || slide.bgHex.toLowerCase() === '#090a0d';
  const tileNeutral = isBoardDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.12)';

  return (
    <div
      className="w-full h-[76px] rounded-lg flex items-center justify-center p-2 overflow-hidden"
      style={{
        backgroundColor: isDarkTheme ? '#0E1015' : '#EEF0F4',
      }}
    >
      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        className="max-w-full max-h-full rounded-[4px] shadow-sm"
        style={{
          backgroundColor: slide.bgHex || '#FFFFFF',
          border: `1px solid ${isBoardDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}`,
        }}
        aria-hidden="true"
      >
        {slide.previewCells.length === 0 ? (
          <g>
            <rect
              x={8}
              y={8}
              width={viewW - 16}
              height={viewH - 16}
              rx={4}
              fill="none"
              stroke={isBoardDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.2)'}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <line
              x1={viewW / 2 - 5}
              y1={viewH / 2}
              x2={viewW / 2 + 5}
              y2={viewH / 2}
              stroke={isBoardDark ? 'rgba(255,255,255,0.4)' : 'rgba(15,23,42,0.35)'}
              strokeWidth={1.3}
              strokeLinecap="round"
            />
            <line
              x1={viewW / 2}
              y1={viewH / 2 - 5}
              x2={viewW / 2}
              y2={viewH / 2 + 5}
              stroke={isBoardDark ? 'rgba(255,255,255,0.4)' : 'rgba(15,23,42,0.35)'}
              strokeWidth={1.3}
              strokeLinecap="round"
            />
          </g>
        ) : (
          slide.previewCells.map((cell, i) => (
            <rect
              key={i}
              x={cell.left * viewW}
              y={cell.top * viewH}
              width={Math.max(3, cell.width * viewW)}
              height={Math.max(3, cell.height * viewH)}
              rx={3}
              fill={cell.isHero ? slide.accentHex : tileNeutral}
            />
          ))
        )}
      </svg>
    </div>
  );
}

/**
 * Spatial Canvas Phase A: Calm collapsible Left Artboards Panel showing live mini-previews
 * of all artboards in the workspace, inline rename, duplicate, delete, and "+ New Artboard".
 */
export function ArtboardsPanel({
  open,
  host,
  snapshot,
  isDarkTheme,
  onFocusBoard,
  onToast,
}: ArtboardsPanelProps) {
  const openFileRef = useRef<HTMLInputElement | null>(null);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [renamingIdx, setRenamingIdx] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  if (!open) return null;

  const bg = isDarkTheme ? '#111216' : '#FFFFFF';
  const well = isDarkTheme ? '#181A20' : '#F5F6F9';
  const border = isDarkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const fg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';
  const primaryBg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const primaryFg = isDarkTheme ? '#111216' : '#FFFFFF';

  const commitRename = (idx: number) => {
    if (renameDraft.trim()) {
      host.renameSlide(idx, renameDraft);
    }
    setRenamingIdx(null);
  };

  return (
    <aside
      data-testid="artboards-panel"
      aria-label="Artboards"
      className="w-[224px] shrink-0 h-full flex flex-col select-none"
      style={{
        backgroundColor: bg,
        borderRight: `1px solid ${border}`,
        color: fg,
      }}
    >
      {/* Header (single clean count badge — Top Bar "Boards" button toggles visibility) */}
      <div
        className="px-3.5 py-3 flex items-center justify-between shrink-0"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: muted }}>
            Artboards
          </span>
          <span
            className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold"
            style={{ backgroundColor: well, color: muted }}
          >
            {snapshot.slides.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <input
            ref={openFileRef}
            type="file"
            accept=".mosaika,.json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string' && host.importWorkspaceJson(reader.result)) {
                  onFocusBoard?.();
                  onToast(`Opened "${file.name}".`);
                } else {
                  onToast('Could not read that .mosaika workspace file.');
                }
              };
              reader.readAsText(file);
            }}
          />
          <button
            type="button"
            data-testid="btn-save-workspace"
            onClick={() => {
              const json = host.exportWorkspaceJson();
              triggerFileDownload(
                new Blob([json], { type: 'application/json;charset=utf-8' }),
                'mosaika-workspace.mosaika'
              );
              onToast('Saved mosaika-workspace.mosaika file.');
            }}
            title="Save entire workspace (.mosaika)"
            className="w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer hover:opacity-75"
            style={{ backgroundColor: well, color: fg }}
          >
            <Save className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="btn-open-workspace"
            onClick={() => openFileRef.current?.click()}
            title="Open a .mosaika workspace file"
            className="w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer hover:opacity-75"
            style={{ backgroundColor: well, color: fg }}
          >
            <FolderOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Artboard List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
        {snapshot.slides.map((slide, idx) => {
          const active = idx === snapshot.activeSlideIndex;
          const isRenaming = renamingIdx === idx;
          return (
            <div
              key={slide.id}
              data-testid={`artboard-item-${idx}`}
              onClick={() => {
                host.selectSlide(idx);
                onFocusBoard?.();
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (!isRenaming && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  host.selectSlide(idx);
                  onFocusBoard?.();
                }
              }}
              className="group rounded-xl p-2 cursor-pointer transition-all"
              style={{
                backgroundColor: active ? well : 'transparent',
                border: active ? `1.5px solid ${fg}` : `1px solid ${border}`,
              }}
            >
              <MiniArtboardThumb slide={slide} isDarkTheme={isDarkTheme} />

              <div className="mt-2 px-0.5 flex items-center justify-between gap-1">
                <div className="min-w-0 flex-1">
                  {isRenaming ? (
                    <input
                      autoFocus
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => commitRename(idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(idx);
                        if (e.key === 'Escape') setRenamingIdx(null);
                      }}
                      className="w-full h-5 px-1 rounded text-[11.5px] font-medium outline-none"
                      style={{ backgroundColor: bg, color: fg, border: `1px solid ${fg}` }}
                    />
                  ) : (
                    <div
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setRenamingIdx(idx);
                        setRenameDraft(slide.title);
                      }}
                      title="Double-click to rename"
                      className="text-[12px] font-medium truncate leading-tight"
                    >
                      {slide.title}
                    </div>
                  )}
                  <div className="text-[10px] font-mono mt-0.5" style={{ color: muted }}>
                    {slide.canvasWidth}×{slide.canvasHeight} ·{' '}
                    {slide.cardCount === 0
                      ? 'Blank'
                      : `${slide.cardCount} ${slide.cardCount === 1 ? 'card' : 'cards'}`}
                  </div>
                </div>

                {/* Hover Duplicate & Delete */}
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    title="Duplicate artboard"
                    data-testid={`artboard-duplicate-${idx}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      host.duplicateSlide(idx);
                      onToast(`Duplicated "${slide.title}".`);
                    }}
                    className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-black/10 cursor-pointer"
                    style={{ color: muted }}
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {snapshot.slides.length > 1 && (
                    <button
                      type="button"
                      title="Delete artboard"
                      data-testid={`artboard-delete-${idx}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        host.deleteSlide(idx);
                        onToast(`Removed "${slide.title}".`);
                      }}
                      className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                      style={{ color: muted }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom "+ New Artboard" Action + Quick Size Picker */}
      <div
        className="p-2.5 shrink-0 relative space-y-1.5"
        style={{ borderTop: `1px solid ${border}` }}
      >
        {presetMenuOpen && (
          <div
            data-testid="new-artboard-size-menu"
            className="mb-1.5 rounded-xl p-1.5 space-y-0.5 shadow-lg"
            style={{ backgroundColor: well, border: `1px solid ${border}` }}
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: muted }}>
              Pick Artboard Size
            </div>
            {QUICK_BOARD_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`new-artboard-preset-${p.id}`}
                onClick={() => {
                  host.addBlankArtboard(p.id);
                  setPresetMenuOpen(false);
                  onFocusBoard?.();
                  onToast(`Created blank ${p.label} artboard.`);
                }}
                className="w-full px-2 py-1.5 rounded-lg text-left text-[11.5px] flex items-center justify-between cursor-pointer hover:opacity-80"
                style={{ backgroundColor: bg, color: fg }}
              >
                <span className="font-medium">{p.label}</span>
                <span className="text-[10px] font-mono" style={{ color: muted }}>
                  {p.dims}
                </span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          data-testid="btn-new-artboard"
          onClick={() => setPresetMenuOpen((v) => !v)}
          className="w-full h-9 px-3 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
          style={{ backgroundColor: primaryBg, color: primaryFg }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Artboard</span>
        </button>
      </div>
    </aside>
  );
}

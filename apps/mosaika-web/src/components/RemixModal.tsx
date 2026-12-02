import { useEffect, useMemo, useState } from 'react';
import type { BentoTemplate, LayoutIntent, RectPt, SavedBentoBlueprint } from '@bento/contract';
import {
  buildCellRenderSpecs,
  getTemplatesByIntent,
  instantiateSavedBlueprint,
  LAYOUT_INTENTS,
  previewTemplateLayout,
} from '@bento/core';
import { Bookmark, Clapperboard, Download, FileText, FolderOpen, LayoutGrid, Play, Sparkles, Wand2, X } from 'lucide-react';
import {
  buildFeaturedProjectJson,
  FEATURED_PROJECTS,
  type ExampleProjectCategory,
  type FeaturedMosaikaProject,
} from '../exampleProjects.js';
import { triggerFileDownload } from '../exporters.js';
import {
  parseNotesToBentoPlan,
  SAMPLE_NOTE_PROMPTS,
} from '../notesToBento.js';
import {
  STUDIO_SHOWCASES,
  type ShowcaseCategory,
  type StudioShowcase,
} from '../showcases.js';
import { STUDIO_SHOWREELS, type StudioShowreel } from '../showreels.js';
import { STAGE_MOTION_TEMPLATES, type StageMotionTemplate } from '../stageTemplates.js';
import type { StudioSnapshot, WebStudioHost } from '../studioHost.js';

export type TemplatesModalTab = 'examples' | 'showreels' | 'showcases' | 'notes' | 'layouts';

const EXAMPLE_CATEGORIES: ReadonlyArray<'All' | ExampleProjectCategory> = [
  'All',
  'Motion Video',
  'Brand Guidelines',
  'Presentation',
  'Web Layout',
];

interface RemixModalProps {
  open: boolean;
  initialTab?: TemplatesModalTab;
  host: WebStudioHost;
  snapshot: StudioSnapshot;
  isDarkTheme: boolean;
  onThemeSync: (isDark: boolean) => void;
  onFitAll?: () => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

const CATEGORIES: ReadonlyArray<'All' | ShowcaseCategory> = [
  'All',
  'Product',
  'Executive',
  'Social',
  'Dev',
  'Print',
];

const PREVIEW_RECT: RectPt = { left: 0, top: 0, width: 864, height: 486 };

function formatIntentLabel(intent: string): string {
  return intent
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function BlueprintPreviewSvg({
  cells,
  anchorRect,
  isZeroGutter,
  isDarkTheme,
}: {
  cells: ReadonlyArray<{ slotId: string; rect: RectPt; role: string; svgPath?: string }>;
  anchorRect: RectPt;
  isZeroGutter: boolean;
  isDarkTheme: boolean;
}) {
  const viewW = 144;
  const viewH = 84;
  const pad = 6;
  const scale = Math.min(
    (viewW - pad * 2) / anchorRect.width,
    (viewH - pad * 2) / anchorRect.height
  );
  const drawW = anchorRect.width * scale;
  const drawH = anchorRect.height * scale;
  const ox = pad + (viewW - pad * 2 - drawW) / 2;
  const oy = pad + (viewH - pad * 2 - drawH) / 2;
  const fillCol = isDarkTheme ? '#E4E4E7' : '#18181B';
  const strokeCol = isDarkTheme ? 'rgba(255,255,255,0.22)' : 'rgba(24,24,27,0.22)';

  return (
    <svg viewBox={`0 0 ${viewW} ${viewH}`} className="w-full h-full block" aria-hidden="true">
      {cells.map((cell) => {
        const x = ox + (cell.rect.left - anchorRect.left) * scale;
        const y = oy + (cell.rect.top - anchorRect.top) * scale;
        const w = Math.max(3, cell.rect.width * scale);
        const h = Math.max(3, cell.rect.height * scale);
        const opacity = cell.role === 'hero' ? 0.24 : 0.1;

        if (cell.svgPath) {
          return (
            <path
              key={cell.slotId}
              d={cell.svgPath}
              transform={`translate(${x} ${y}) scale(${scale})`}
              fill={fillCol}
              fillOpacity={opacity}
              stroke={strokeCol}
              strokeWidth={0.8}
              vectorEffect="non-scaling-stroke"
            />
          );
        }

        return (
          <rect
            key={cell.slotId}
            x={x}
            y={y}
            width={w}
            height={h}
            rx={isZeroGutter ? 0 : 2.5}
            fill={fillCol}
            fillOpacity={opacity}
            stroke={strokeCol}
            strokeWidth={0.8}
          />
        );
      })}
    </svg>
  );
}

/**
 * Unified plain-English "Templates" hub combining:
 * 1. Starter Designs (12 pre-filled showcases)
 * 2. Paste Notes (Markdown/bullet notes -> auto-bento)
 * 3. Empty Layouts (144 curated Swiss blueprints + My Saved)
 */
export function RemixModal({
  open,
  initialTab = 'showcases',
  host,
  snapshot,
  isDarkTheme,
  onThemeSync,
  onFitAll,
  onClose,
  onToast,
}: RemixModalProps) {
  const [tab, setTab] = useState<TemplatesModalTab>(initialTab);
  const [exampleCategory, setExampleCategory] = useState<'All' | ExampleProjectCategory>('All');
  const [category, setCategory] = useState<'All' | ShowcaseCategory>('All');
  const [notesText, setNotesText] = useState<string>(SAMPLE_NOTE_PROMPTS[0]!.markdown);
  const [layoutIntentTab, setLayoutIntentTab] = useState<LayoutIntent | '__saved__'>(
    snapshot.activeDoc?.params.intent ?? 'executive-brief'
  );
  const [saveName, setSaveName] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredExamples = useMemo(() => {
    if (exampleCategory === 'All') return FEATURED_PROJECTS;
    return FEATURED_PROJECTS.filter((p) => p.category === exampleCategory);
  }, [exampleCategory]);

  const filteredShowcases = useMemo(() => {
    if (category === 'All') return STUDIO_SHOWCASES;
    return STUDIO_SHOWCASES.filter((s) => s.category === category);
  }, [category]);

  const liveNotesPlan = useMemo(() => parseNotesToBentoPlan(notesText), [notesText]);

  const emptyLayouts = useMemo(() => {
    if (!open || tab !== 'layouts' || layoutIntentTab === '__saved__') return [];
    return getTemplatesByIntent(layoutIntentTab);
  }, [open, tab, layoutIntentTab]);

  if (!open) return null;

  const surface = isDarkTheme ? '#131419' : '#FFFFFF';
  const well = isDarkTheme ? '#1B1D24' : '#F4F5F8';
  const border = isDarkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  const fg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';
  const accentBg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const accentFg = isDarkTheme ? '#111216' : '#FFFFFF';

  const handleOpenExample = (proj: FeaturedMosaikaProject) => {
    const json = buildFeaturedProjectJson(proj.id);
    if (!json || !host.importWorkspaceJson(json)) return;
    onThemeSync(proj.isDark);
    onClose();
    setTimeout(() => onFitAll?.(), 150);
    onToast(`Opened "${proj.name}" (${proj.mode === 'stage' ? 'Stage Mode' : `${proj.boardCount} Boards`}).`);
  };

  const handleDownloadExample = (proj: FeaturedMosaikaProject) => {
    const json = buildFeaturedProjectJson(proj.id);
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerFileDownload(blob, proj.filename);
    onToast(`Downloaded ${proj.filename}`);
  };

  const handleApplyStageTemplate = (template: StageMotionTemplate) => {
    const { isDark } = host.applyStageTemplate(template);
    onThemeSync(isDark);
    onClose();
    setTimeout(() => onFitAll?.(), 120);
    onToast(`Loaded "${template.name}" in Stage mode (${template.cards.length} keyframed cards).`);
  };

  const handleApplyShowreel = (reel: StudioShowreel) => {
    const { isDark } = host.applyShowreel(reel);
    onThemeSync(isDark);
    onClose();
    setTimeout(() => onFitAll?.(), 150);
    onToast(`Loaded "${reel.name}" (${reel.scenes.length} linked animated scenes).`);
  };

  const handleApplyShowcase = (showcase: StudioShowcase) => {
    const { isDark } = host.applyShowcase(showcase);
    onThemeSync(isDark);
    onClose();
    onToast(`Loaded "${showcase.name}" template.`);
  };

  const handleGenerateFromNotes = () => {
    if (liveNotesPlan.cards.length === 0) return;
    const applied = host.applyNotesPlan(liveNotesPlan);
    if (applied) {
      onClose();
      onToast(`Created ${liveNotesPlan.cards.length}-card layout from your notes.`);
    }
  };

  const handleSaveCurrent = () => {
    const saved = host.saveCurrentBlueprint(saveName);
    if (saved) {
      setSaveName('');
      setLayoutIntentTab('__saved__');
      onToast(`Saved "${saved.name}" to My Saved.`);
    }
  };

  const handlePickTemplate = (tpl: BentoTemplate) => {
    host.applyTemplate(tpl);
    onClose();
    onToast(`Applied "${tpl.name}" layout.`);
  };

  const handlePickSaved = (bp: SavedBentoBlueprint) => {
    host.applySavedBlueprint(bp);
    onClose();
    onToast(`Loaded "${bp.name}".`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(9,10,13,0.48)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Templates"
        data-testid="remix-modal"
        className="w-full max-w-[900px] max-h-[86vh] rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: surface,
          color: fg,
          border: `1px solid ${border}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Serene Unified Header */}
        <div
          className="px-5 py-4 flex items-center justify-between gap-4 flex-wrap shrink-0"
          style={{ borderBottom: `1px solid ${border}` }}
        >
          <div className="flex items-center gap-3">
            <span
              className="w-8 h-8 rounded-xl inline-flex items-center justify-center"
              style={{ backgroundColor: well }}
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight leading-tight">
                Templates &amp; Layouts
              </h2>
              <p className="text-[11.5px]" style={{ color: muted }}>
                Pick a finished starter, paste raw notes, or choose a blank grid layout.
              </p>
            </div>
          </div>

          {/* 5-Tab Segmented Switch */}
          <div className="flex items-center gap-2">
            <div
              className="inline-flex items-center rounded-xl p-1 flex-wrap"
              style={{ backgroundColor: well }}
            >
              <button
                type="button"
                data-testid="remix-tab-examples"
                onClick={() => setTab('examples')}
                className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: tab === 'examples' ? surface : 'transparent',
                  color: tab === 'examples' ? fg : muted,
                  boxShadow: tab === 'examples' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Examples ({FEATURED_PROJECTS.length})</span>
              </button>
              <button
                type="button"
                data-testid="remix-tab-showreels"
                onClick={() => setTab('showreels')}
                className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: tab === 'showreels' ? surface : 'transparent',
                  color: tab === 'showreels' ? fg : muted,
                  boxShadow: tab === 'showreels' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span>Reels ({STAGE_MOTION_TEMPLATES.length + STUDIO_SHOWREELS.length})</span>
              </button>
              <button
                type="button"
                data-testid="remix-tab-showcases"
                onClick={() => setTab('showcases')}
                className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: tab === 'showcases' ? surface : 'transparent',
                  color: tab === 'showcases' ? fg : muted,
                  boxShadow: tab === 'showcases' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Starters ({STUDIO_SHOWCASES.length})</span>
              </button>
              <button
                type="button"
                data-testid="remix-tab-notes"
                onClick={() => setTab('notes')}
                className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: tab === 'notes' ? surface : 'transparent',
                  color: tab === 'notes' ? fg : muted,
                  boxShadow: tab === 'notes' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Notes</span>
              </button>
              <button
                type="button"
                data-testid="remix-tab-layouts"
                onClick={() => setTab('layouts')}
                className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: tab === 'layouts' ? surface : 'transparent',
                  color: tab === 'layouts' ? fg : muted,
                  boxShadow: tab === 'layouts' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Layouts (144)</span>
              </button>
            </div>

            <button
              type="button"
              aria-label="Close Templates"
              data-testid="btn-close-remix"
              onClick={onClose}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer shrink-0"
              style={{ backgroundColor: well, color: muted }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab -1: 4 Flagship Art-Directed .mosaika Showcase Projects */}
        {tab === 'examples' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="px-5 pt-3.5 pb-2.5 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {EXAMPLE_CATEGORIES.map((cat) => {
                  const active = exampleCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      data-testid={`example-filter-${cat.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => setExampleCategory(cat)}
                      className="h-7 px-3 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? accentBg : well,
                        color: active ? accentFg : muted,
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] font-mono" style={{ color: muted }}>
                Flagship <code>.mosaika</code> showcases
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredExamples.map((proj) => (
                  <div
                    key={proj.id}
                    data-testid={`example-card-${proj.id}`}
                    className="group rounded-2xl p-4 flex flex-col justify-between gap-3 transition-shadow hover:shadow-md"
                    style={{
                      backgroundColor: well,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <div className="space-y-2.5">
                      {/* Full-bleed Photographic Showcase Cover */}
                      <div
                        className="h-44 rounded-xl relative overflow-hidden"
                        style={{
                          backgroundColor: proj.bgHex,
                          border: `1px solid ${border}`,
                        }}
                      >
                        <img
                          src={proj.previewImage}
                          alt={proj.name}
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(9,11,16,0.48) 0%, rgba(9,11,16,0.06) 46%, rgba(9,11,16,0.68) 100%)',
                          }}
                        />
                        <div className="relative z-10 h-full p-3 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase backdrop-blur-md"
                              style={{
                                backgroundColor: 'rgba(15, 23, 42, 0.58)',
                                color: '#F8FAFC',
                                border: '1px solid rgba(255,255,255,0.18)',
                              }}
                            >
                              {proj.brandName}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium backdrop-blur-md"
                              style={{
                                backgroundColor: 'rgba(15, 23, 42, 0.58)',
                                color: '#F8FAFC',
                                border: '1px solid rgba(255,255,255,0.18)',
                              }}
                            >
                              {proj.mode === 'stage'
                                ? `Stage · ${proj.cardCount} cards`
                                : `${proj.boardCount} Boards`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold shadow-sm"
                              style={{ backgroundColor: proj.accentHex, color: '#FFFFFF' }}
                            >
                              {proj.category}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-[13.5px] font-semibold" style={{ color: fg }}>
                          {proj.name}
                        </h3>
                        <p className="text-[11px] mt-1 leading-relaxed" style={{ color: muted }}>
                          {proj.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {proj.highlights.map((h) => (
                          <span
                            key={h}
                            className="px-2 py-0.5 rounded-md text-[10px] font-medium"
                            style={{ backgroundColor: surface, color: muted, border: `1px solid ${border}` }}
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        data-testid={`example-download-${proj.id}`}
                        onClick={() => handleDownloadExample(proj)}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-85"
                        style={{ backgroundColor: surface, color: fg, border: `1px solid ${border}` }}
                        title={`Download ${proj.filename}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>.mosaika</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`example-open-${proj.id}`}
                        onClick={() => handleOpenExample(proj)}
                        className="flex-1 h-8 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
                        style={{ backgroundColor: accentBg, color: accentFg }}
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Open Project</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 0: Single-Stage Keyframe Reels + Multi-Artboard Showreels */}
        {tab === 'showreels' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
            {/* Single-Stage Keyframe Reels (Primary Mode) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: muted }}>
                  Single-Stage Keyframe Reels ({STAGE_MOTION_TEMPLATES.length})
                </h3>
                <span className="text-[11px]" style={{ color: muted }}>
                  1 Artboard · Off-stage cards · Linear &amp; eased keyframes
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {STAGE_MOTION_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`stage-template-${tpl.id}`}
                    onClick={() => handleApplyStageTemplate(tpl)}
                    className="group text-left rounded-2xl p-3.5 flex flex-col justify-between gap-3 cursor-pointer transition-all hover:shadow-lg"
                    style={{
                      backgroundColor: well,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <div className="space-y-2">
                      <div
                        className="h-20 rounded-xl p-2.5 flex items-end justify-between relative overflow-hidden"
                        style={{
                          backgroundColor: tpl.canvasBgHex,
                          border: `1px solid ${border}`,
                        }}
                      >
                        <div
                          className="w-12 h-11 rounded-lg opacity-90"
                          style={{ backgroundColor: tpl.brandAccentHex }}
                        />
                        <div className="flex gap-1.5">
                          <div
                            className="w-7 h-11 rounded-lg opacity-45"
                            style={{ backgroundColor: tpl.isDark ? '#FFFFFF' : '#18181B' }}
                          />
                          <div
                            className="w-7 h-11 rounded-lg opacity-25"
                            style={{ backgroundColor: tpl.isDark ? '#FFFFFF' : '#18181B' }}
                          />
                        </div>
                        <span
                          className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-semibold"
                          style={{
                            backgroundColor: tpl.brandAccentHex,
                            color: '#FFFFFF',
                          }}
                        >
                          {tpl.badge}
                        </span>
                      </div>

                      <div>
                        <p className="text-[13px] font-semibold" style={{ color: fg }}>
                          {tpl.name}
                        </p>
                        <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: muted }}>
                          {tpl.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: tpl.brandAccentHex }}>
                      <span>{tpl.cards.length} keyframed cards</span>
                      <span className="inline-flex items-center gap-1">
                        <Play className="w-3 h-3" />
                        Open Stage
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-Artboard Storyboard Showreels */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: muted }}>
                  Multi-Artboard Showreels ({STUDIO_SHOWREELS.length})
                </h3>
                <span className="text-[11px]" style={{ color: muted }}>
                  3 Linked Artboards · Bento Morph · Boards Mode
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {STUDIO_SHOWREELS.map((reel) => (
                <button
                  key={reel.id}
                  type="button"
                  data-testid={`showreel-card-${reel.id}`}
                  onClick={() => handleApplyShowreel(reel)}
                  className="group text-left rounded-2xl p-4 flex flex-col gap-3 cursor-pointer transition-all hover:shadow-lg"
                  style={{
                    backgroundColor: well,
                    border: `1px solid ${border}`,
                  }}
                >
                  {/* 3-Scene Storyboard Strip Visual Preview */}
                  <div
                    className="w-full h-[116px] rounded-xl p-3 flex items-center justify-between gap-2 relative overflow-hidden"
                    style={{
                      backgroundColor: reel.isDark ? '#0D1017' : '#FFFFFF',
                      border: `1px solid ${border}`,
                    }}
                  >
                    {reel.scenes.map((sc, sIdx) => (
                      <div key={sc.title} className="flex-1 h-full flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <span
                            className="px-1 py-0.5 rounded font-mono text-[8.5px] font-bold"
                            style={{ backgroundColor: reel.brandAccentHex, color: '#FFFFFF' }}
                          >
                            0{sIdx + 1}
                          </span>
                          <span
                            className="text-[9.5px] font-semibold truncate"
                            style={{ color: reel.isDark ? '#E4E4E7' : '#334155' }}
                          >
                            {sc.title}
                          </span>
                        </div>
                        <div
                          className="flex-1 rounded-lg p-1.5 grid grid-cols-3 grid-rows-2 gap-1"
                          style={{
                            backgroundColor: reel.isDark
                              ? 'rgba(255,255,255,0.04)'
                              : 'rgba(15,23,42,0.03)',
                            border: `1px solid ${
                              reel.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)'
                            }`,
                          }}
                        >
                          <div
                            className="col-span-2 row-span-1 rounded"
                            style={{ backgroundColor: reel.brandAccentHex, opacity: 0.9 }}
                          />
                          <div
                            className="col-span-1 row-span-2 rounded"
                            style={{
                              backgroundColor: reel.isDark
                                ? 'rgba(255,255,255,0.12)'
                                : 'rgba(15,23,42,0.10)',
                            }}
                          />
                          <div
                            className="col-span-1 row-span-1 rounded"
                            style={{
                              backgroundColor: reel.isDark
                                ? 'rgba(255,255,255,0.10)'
                                : 'rgba(15,23,42,0.08)',
                            }}
                          />
                          <div
                            className="col-span-1 row-span-1 rounded"
                            style={{
                              backgroundColor: reel.isDark
                                ? 'rgba(255,255,255,0.10)'
                                : 'rgba(15,23,42,0.08)',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-semibold truncate">{reel.name}</span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                          style={{
                            backgroundColor: `${reel.brandAccentHex}18`,
                            color: reel.brandAccentHex,
                          }}
                        >
                          {reel.tag}
                        </span>
                      </div>
                      <p className="text-[11px] mt-1 leading-relaxed" style={{ color: muted }}>
                        {reel.caption}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-[10.5px]" style={{ color: muted }}>
                      {reel.aspectLabel} · {reel.scenes.length} Scenes · {reel.easing}
                    </span>
                    <span
                      className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-transform group-hover:translate-x-0.5"
                      style={{ backgroundColor: accentBg, color: accentFg }}
                    >
                      <Play className="w-3 h-3" />
                      <span>Load Showreel</span>
                    </span>
                  </div>
                </button>
              ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 1: Starter Designs */}
        {tab === 'showcases' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="px-5 pt-3.5 pb-2.5 flex items-center gap-1.5 flex-wrap shrink-0">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`showcase-filter-${cat.toLowerCase()}`}
                    onClick={() => setCategory(cat)}
                    className="h-7 px-3 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? accentBg : well,
                      color: active ? accentFg : muted,
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredShowcases.map((sc) => {
                  const previewBg = sc.isDark
                    ? `linear-gradient(135deg, #111318 0%, ${sc.brandAccentHex}40 100%)`
                    : `linear-gradient(135deg, ${sc.brandAccentHex}18 0%, ${sc.brandAccentHex}08 100%)`;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      data-testid={`showcase-${sc.id}`}
                      onClick={() => handleApplyShowcase(sc)}
                      className="group text-left rounded-xl overflow-hidden flex flex-col cursor-pointer transition-transform hover:-translate-y-0.5"
                      style={{
                        backgroundColor: well,
                        border: `1px solid ${border}`,
                      }}
                    >
                      <div
                        className="h-[74px] w-full p-2.5 flex flex-col justify-between relative overflow-hidden"
                        style={{ background: previewBg }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider"
                            style={{
                              backgroundColor: sc.isDark
                                ? 'rgba(255,255,255,0.12)'
                                : 'rgba(255,255,255,0.85)',
                              color: sc.isDark ? '#F4F4F5' : '#18181B',
                            }}
                          >
                            {sc.category}
                          </span>
                          <span className="flex items-center gap-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: sc.brandAccentHex }}
                            />
                            <span
                              className="text-[10px] font-mono"
                              style={{ color: sc.isDark ? 'rgba(255,255,255,0.72)' : '#475569' }}
                            >
                              {sc.count} cards
                            </span>
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-1 h-7">
                          <div
                            className="col-span-2 rounded-md"
                            style={{ backgroundColor: sc.brandAccentHex, opacity: 0.92 }}
                          />
                          <div
                            className="col-span-1 rounded-md"
                            style={{
                              backgroundColor: sc.isDark
                                ? 'rgba(255,255,255,0.16)'
                                : 'rgba(255,255,255,0.88)',
                            }}
                          />
                          <div
                            className="col-span-1 rounded-md"
                            style={{
                              backgroundColor: sc.isDark
                                ? 'rgba(255,255,255,0.10)'
                                : 'rgba(255,255,255,0.72)',
                            }}
                          />
                        </div>
                      </div>

                      <div className="p-3 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold tracking-tight truncate">
                            {sc.name}
                          </span>
                          <span
                            className="text-[10.5px] font-medium opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                            style={{ color: sc.brandAccentHex }}
                          >
                            Use →
                          </span>
                        </div>
                        <span
                          className="text-[11px] leading-snug line-clamp-2"
                          style={{ color: muted }}
                        >
                          {sc.caption}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Paste Notes -> Auto-Bento */}
        {tab === 'notes' && (
          <div className="flex-1 min-h-0 flex flex-col p-5 gap-3.5 overflow-y-auto">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="text-[12px]" style={{ color: muted }}>
                Try an example or paste your own bullet points, metrics, quotes, code, or website link:
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {SAMPLE_NOTE_PROMPTS.map((sample, idx) => (
                  <button
                    key={sample.label}
                    type="button"
                    data-testid={`sample-note-${idx}`}
                    onClick={() => setNotesText(sample.markdown)}
                    className="h-7 px-2.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: well,
                      color: fg,
                      border: `1px solid ${border}`,
                    }}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              aria-label="Paste raw notes or markdown"
              data-testid="notes-markdown-input"
              rows={10}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder={`# Product Launch\nShort summary here.\n\n## $4.8M (+164% YoY)\nAnnual Recurring Revenue\n\n## Growth\n18, 28, 42, 65, 88`}
              className="w-full rounded-xl p-3.5 text-[12.5px] font-mono leading-relaxed outline-none resize-none"
              style={{
                backgroundColor: well,
                color: fg,
                border: `1px solid ${border}`,
              }}
            />

            <div
              className="rounded-xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap"
              style={{ backgroundColor: well, border: `1px solid ${border}` }}
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span
                  data-testid="notes-plan-summary"
                  className="text-[12px] font-medium truncate"
                >
                  {liveNotesPlan.summary}
                </span>
                <span className="text-[11px]" style={{ color: muted }}>
                  Best-fit layout:{' '}
                  <strong style={{ color: fg }}>
                    {formatIntentLabel(liveNotesPlan.intent)}
                  </strong>{' '}
                  · Instant, runs locally in your browser
                </span>
              </div>

              <button
                type="button"
                data-testid="btn-generate-from-notes"
                disabled={liveNotesPlan.cards.length === 0}
                onClick={handleGenerateFromNotes}
                className="h-9 px-4 rounded-xl text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 hover:opacity-90 shrink-0"
                style={{ backgroundColor: accentBg, color: accentFg }}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Create Layout</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Empty Layouts (144 Blueprints + My Saved) */}
        {tab === 'layouts' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {snapshot.activeDoc && (
              <div
                className="px-5 py-3 flex items-center gap-2 shrink-0"
                style={{ backgroundColor: well, borderBottom: `1px solid ${border}` }}
              >
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCurrent();
                  }}
                  placeholder="Save your current grid layout to My Saved..."
                  data-testid="input-save-blueprint-name"
                  className="flex-1 h-8 px-3 rounded-lg text-[12px] outline-none"
                  style={{ backgroundColor: surface, color: fg, border: `1px solid ${border}` }}
                />
                <button
                  type="button"
                  data-testid="btn-save-blueprint"
                  onClick={handleSaveCurrent}
                  className="h-8 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: accentBg, color: accentFg }}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Save Layout</span>
                </button>
              </div>
            )}

            <div
              className="px-5 py-3 flex flex-wrap gap-1.5 shrink-0"
              style={{ borderBottom: `1px solid ${border}` }}
            >
              <button
                type="button"
                data-testid="library-pill-saved"
                onClick={() => setLayoutIntentTab('__saved__')}
                className="px-2.5 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  backgroundColor: layoutIntentTab === '__saved__' ? accentBg : well,
                  color: layoutIntentTab === '__saved__' ? accentFg : fg,
                }}
              >
                <Bookmark className="w-3 h-3" />
                <span>My Saved ({snapshot.savedBlueprints.length})</span>
              </button>

              {LAYOUT_INTENTS.map((def) => {
                const active = layoutIntentTab === def.id;
                return (
                  <button
                    key={def.id}
                    type="button"
                    data-testid={`library-pill-${def.id}`}
                    onClick={() => setLayoutIntentTab(def.id)}
                    className="px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? accentBg : well,
                      color: active ? accentFg : fg,
                    }}
                  >
                    {def.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5">
              {layoutIntentTab === '__saved__' ? (
                snapshot.savedBlueprints.length === 0 ? (
                  <div
                    className="h-44 flex flex-col items-center justify-center text-center"
                    style={{ color: muted }}
                  >
                    <Bookmark className="w-6 h-6 mb-2 opacity-40" />
                    <p className="text-xs font-medium">No saved layouts yet</p>
                    <p className="text-[11px] mt-1 opacity-75">
                      Name your current layout above and click Save Layout to reuse it anytime.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3" data-testid="library-saved-grid">
                    {snapshot.savedBlueprints.map((bp) => {
                      const inst = instantiateSavedBlueprint(bp, PREVIEW_RECT, null);
                      const cells = buildCellRenderSpecs(inst, { supportsCustomGeometry: true });
                      return (
                        <div key={bp.id} className="group relative flex flex-col gap-1.5">
                          <button
                            type="button"
                            data-testid={`library-saved-${bp.id}`}
                            onClick={() => handlePickSaved(bp)}
                            className="h-24 rounded-xl overflow-hidden transition-all cursor-pointer hover:scale-[1.02]"
                            style={{ backgroundColor: well, border: `1px solid ${border}` }}
                          >
                            <BlueprintPreviewSvg
                              cells={cells}
                              anchorRect={inst.anchorRect}
                              isZeroGutter={bp.docSnapshot.params.gutterPt === 0}
                              isDarkTheme={isDarkTheme}
                            />
                          </button>
                          <span className="text-[11px] font-medium truncate text-center">
                            {bp.name}
                          </span>
                          <button
                            type="button"
                            aria-label={`Delete ${bp.name}`}
                            onClick={() => host.deleteSavedBlueprint(bp.id)}
                            className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer bg-zinc-900/80 text-white hover:bg-red-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3" data-testid="library-template-grid">
                  {emptyLayouts.map((tpl) => {
                    const preview = previewTemplateLayout(tpl, PREVIEW_RECT);
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        data-testid={`library-template-${tpl.id}`}
                        onClick={() => handlePickTemplate(tpl)}
                        title={`${tpl.name} · ${tpl.params.count} cards`}
                        className="group flex flex-col gap-1.5 text-left cursor-pointer"
                      >
                        <div
                          className="h-24 w-full rounded-xl overflow-hidden transition-all group-hover:scale-[1.02]"
                          style={{ backgroundColor: well, border: `1px solid ${border}` }}
                        >
                          <BlueprintPreviewSvg
                            cells={preview.cells}
                            anchorRect={preview.anchorRect}
                            isZeroGutter={tpl.params.gutterPt === 0}
                            isDarkTheme={isDarkTheme}
                          />
                        </div>
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-medium truncate">{tpl.name}</span>
                          <span className="text-[10px] font-mono" style={{ color: muted }}>
                            {preview.cells.length}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

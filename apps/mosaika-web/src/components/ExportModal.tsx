import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Presentation,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import {
  encodeSharePayload,
  exportDeckToPrintHtml,
  exportToHtmlTailwind,
  exportToPngBlob,
  exportToReactFramerMotion,
  exportToSvg,
  triggerFileDownload,
} from '../exporters.js';
import type { ShareableStudioPayload, StudioSnapshot, WebStudioHost } from '../studioHost.js';
import {
  exportDeckToReel,
  resolveVideoResolution,
  type VideoExportFormat,
  type VideoExportResolution,
} from '../videoExporter.js';

export interface ExportModalProps {
  open: boolean;
  host: WebStudioHost;
  snapshot: StudioSnapshot;
  sharePayload: ShareableStudioPayload | null;
  isDarkTheme: boolean;
  onClose: () => void;
}

export function ExportModal({
  open,
  host,
  snapshot,
  sharePayload,
  isDarkTheme,
  onClose,
}: ExportModalProps) {
  const [activeTab, setActiveTab] = useState<'visual' | 'code'>('visual');
  const [codeFormat, setCodeFormat] = useState<'react' | 'html'>('react');
  const [pngScale, setPngScale] = useState<1 | 2 | 3>(2);
  const [exportingPng, setExportingPng] = useState(false);
  const [pngError, setPngError] = useState<string | null>(null);
  const [exportingPptx, setExportingPptx] = useState(false);
  const [pptxError, setPptxError] = useState<string | null>(null);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);
  const [videoFormat, setVideoFormat] = useState<VideoExportFormat>('mp4');
  const [videoResolution, setVideoResolution] = useState<VideoExportResolution>('1080p');
  const [videoFps, setVideoFps] = useState<30 | 60>(60);
  const [videoLoops, setVideoLoops] = useState<1 | 2>(1);
  const [videoScope, setVideoScope] = useState<'all' | 'active'>('all');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [workspaceMsg, setWorkspaceMsg] = useState<string | null>(null);
  const workspaceInputRef = useRef<HTMLInputElement | null>(null);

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

  const reactCode = useMemo(
    () => (open ? exportToReactFramerMotion(snapshot) : ''),
    [open, snapshot]
  );

  const htmlTailwindCode = useMemo(
    () => (open ? exportToHtmlTailwind(snapshot) : ''),
    [open, snapshot]
  );

  if (!open) return null;

  const slideCount = snapshot.slides.length;
  const baseFilename = `mosaika-${snapshot.canvasWidth}x${snapshot.canvasHeight}`;
  const activeCode = codeFormat === 'react' ? reactCode : htmlTailwindCode;

  const handleDownloadPptx = async () => {
    setExportingPptx(true);
    setPptxError(null);
    try {
      const { exportDeckToPptxBlob } = await import('../pptxExporter.js');
      const deckSnapshots = host.getFlowOrderedSlideSnapshots();
      const blob = await exportDeckToPptxBlob(deckSnapshots);
      triggerFileDownload(
        blob,
        deckSnapshots.length > 1 ? `${baseFilename}-${deckSnapshots.length}slides.pptx` : `${baseFilename}.pptx`
      );
    } catch (err) {
      setPptxError(err instanceof Error ? err.message : 'PPTX export failed.');
    } finally {
      setExportingPptx(false);
    }
  };

  const handleDownloadSvg = () => {
    const svg = exportToSvg(snapshot);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerFileDownload(blob, `${baseFilename}.svg`);
  };

  const handleDownloadPng = async () => {
    setExportingPng(true);
    setPngError(null);
    try {
      const blob = await exportToPngBlob(snapshot, pngScale);
      triggerFileDownload(blob, `${baseFilename}@${pngScale}x.png`);
    } catch (err) {
      setPngError(err instanceof Error ? err.message : 'PNG export failed.');
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadVideo = async () => {
    setExportingVideo(true);
    setVideoProgress(0);
    setVideoError(null);
    setVideoNotice(null);
    try {
      const targetSnapshots =
        snapshot.studioMode === 'boards' && slideCount > 1 && videoScope === 'all'
          ? host.getFlowOrderedSlideSnapshots()
          : [snapshot];
      const result = await exportDeckToReel(targetSnapshots, {
        fps: videoFps,
        resolution: videoResolution,
        format: videoFormat,
        loops: videoLoops,
        slideDurationSec: 3.2,
        onProgress: (r) => setVideoProgress(Math.round(r * 100)),
      });
      const scopeSlug = targetSnapshots.length > 1 ? `-${targetSnapshots.length}scenes` : '';
      const loopSlug = videoLoops > 1 ? `-${videoLoops}x` : '';
      triggerFileDownload(
        result.blob,
        `${baseFilename}${scopeSlug}-${videoResolution}-${videoFps}fps${loopSlug}.${result.extension}`
      );
      if (result.fellBackToWebm) {
        setVideoNotice('Native MP4 recording is not supported by this browser — saved as high-bitrate .webm instead.');
      } else {
        setVideoNotice(`Saved ${result.width}×${result.height} ${result.extension.toUpperCase()} reel.`);
      }
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      setExportingVideo(false);
    }
  };

  const handleDownloadPdfDeck = () => {
    const deckSnapshots = host.getFlowOrderedSlideSnapshots();
    const html = exportDeckToPrintHtml(deckSnapshots);
    const printWin = window.open('', '_blank', 'noopener,noreferrer');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      setTimeout(() => printWin.print(), 350);
    } else {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      triggerFileDownload(blob, `${baseFilename}-print-deck.html`);
    }
  };

  const handleSaveWorkspace = () => {
    const json = host.exportWorkspaceJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerFileDownload(blob, `mosaika-workspace-${slideCount}boards.mosaika`);
    setWorkspaceMsg('Saved .mosaika workspace file.');
    setTimeout(() => setWorkspaceMsg(null), 2200);
  };

  const handleOpenWorkspaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const raw = await file.text();
    if (host.importWorkspaceJson(raw)) {
      setWorkspaceMsg(`Loaded "${file.name}".`);
      setTimeout(() => onClose(), 450);
    } else {
      setWorkspaceMsg('Invalid .mosaika workspace file.');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleDownloadCode = () => {
    const ext = codeFormat === 'react' ? 'tsx' : 'html';
    const mime = codeFormat === 'react' ? 'text/plain;charset=utf-8' : 'text/html;charset=utf-8';
    const blob = new Blob([activeCode], { type: mime });
    triggerFileDownload(blob, codeFormat === 'react' ? 'MosaikaBento.tsx' : `${baseFilename}.${ext}`);
  };

  const handleCopyShareLink = async () => {
    if (!sharePayload) return;
    try {
      const encoded = encodeSharePayload(sharePayload);
      const shareUrl = `${window.location.origin}${window.location.pathname}#mosaika=${encoded}`;
      window.history.replaceState(null, '', `#mosaika=${encoded}`);
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const surface = isDarkTheme ? '#131419' : '#FFFFFF';
  const well = isDarkTheme ? '#1B1D24' : '#F4F5F8';
  const border = isDarkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  const fg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';
  const primaryBg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const primaryFg = isDarkTheme ? '#111216' : '#FFFFFF';

  return (
    <div
      data-testid="export-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(9,10,13,0.48)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Export Mosaika Layout"
        data-testid="export-modal"
        className="w-full max-w-[780px] rounded-2xl flex flex-col max-h-[88vh] overflow-hidden shadow-2xl"
        style={{
          backgroundColor: surface,
          color: fg,
          border: `1px solid ${border}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Serene Modal Header */}
        <div
          className="flex items-center justify-between gap-4 px-5 py-4 shrink-0"
          style={{ borderBottom: `1px solid ${border}` }}
        >
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight">Export Mosaika</h2>
            <p className="text-[11.5px] font-mono mt-0.5" style={{ color: muted }}>
              {snapshot.canvasWidth} × {snapshot.canvasHeight} px · {snapshot.cards.length} cards
              {slideCount > 1 ? ` · ${slideCount} slides` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* 2-Tab Switch: Visual | Code */}
            <div
              className="inline-flex items-center rounded-xl p-1"
              style={{ backgroundColor: well }}
            >
              <button
                type="button"
                data-testid="export-tab-visual"
                onClick={() => setActiveTab('visual')}
                className="h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: activeTab === 'visual' ? surface : 'transparent',
                  color: activeTab === 'visual' ? fg : muted,
                  boxShadow: activeTab === 'visual' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Visual &amp; Video</span>
              </button>
              <button
                type="button"
                data-testid="export-tab-code"
                onClick={() => setActiveTab('code')}
                className="h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: activeTab === 'code' ? surface : 'transparent',
                  color: activeTab === 'code' ? fg : muted,
                  boxShadow: activeTab === 'code' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>React &amp; HTML</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="export-modal-close"
              onClick={onClose}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: well, color: muted }}
              aria-label="Close export modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {activeTab === 'visual' ? (
            <>
              {/* Featured Pro Reel Exporter (Phase 3) */}
              {(() => {
                const resolvedDim = resolveVideoResolution(
                  snapshot.canvasWidth,
                  snapshot.canvasHeight,
                  videoResolution
                );
                const pillStyle = (active: boolean): React.CSSProperties => ({
                  backgroundColor: active ? primaryBg : 'transparent',
                  color: active ? primaryFg : muted,
                });
                const selectedSceneCount =
                  snapshot.studioMode === 'boards' && slideCount > 1 && videoScope === 'all'
                    ? slideCount
                    : 1;
                return (
                  <div
                    data-testid="export-pro-reel-card"
                    className="p-4 rounded-xl space-y-3"
                    style={{ backgroundColor: well, border: `1px solid ${border}` }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[13px] font-semibold flex-wrap">
                          <Film className="w-4 h-4 shrink-0" />
                          <span>Motion Showreel Export</span>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                            style={{ backgroundColor: surface, color: muted, border: `1px solid ${border}` }}
                          >
                            {resolvedDim.width}×{resolvedDim.height} · {videoFps}fps · {videoFormat.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-[11px] mt-1 leading-relaxed" style={{ color: muted }}>
                          {selectedSceneCount > 1
                            ? `Records all ${selectedSceneCount} linked storyboard scenes with smooth crossfade transitions, morph choreography, camera motion & live video clips.`
                            : 'Records Bento Morph keyframes, custom easing, camera motion, focal-point framing & live looping video clips directly in your browser.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid="btn-download-video"
                        disabled={exportingVideo}
                        onClick={() => void handleDownloadVideo()}
                        className="h-9 px-4 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer hover:opacity-90 disabled:opacity-60"
                        style={{ backgroundColor: primaryBg, color: primaryFg }}
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>
                          {exportingVideo
                            ? `Recording ${videoProgress}%...`
                            : `Export ${videoResolution === '4k' ? '4K' : videoResolution} .${videoFormat}`}
                        </span>
                      </button>
                    </div>

                    {/* Pro Reel Settings Strip */}
                    <div className="flex items-center gap-2.5 flex-wrap pt-1">
                      {/* Format */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                          Format
                        </span>
                        <div
                          className="inline-flex rounded-lg p-0.5 text-[10.5px] font-medium"
                          style={{ backgroundColor: surface, border: `1px solid ${border}` }}
                        >
                          {(['mp4', 'webm'] as const).map((fmt) => (
                            <button
                              key={fmt}
                              type="button"
                              data-testid={`export-video-format-${fmt}`}
                              onClick={() => setVideoFormat(fmt)}
                              className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                              style={pillStyle(videoFormat === fmt)}
                            >
                              {fmt === 'mp4' ? 'MP4' : 'WebM'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Resolution */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                          Quality
                        </span>
                        <div
                          className="inline-flex rounded-lg p-0.5 text-[10.5px] font-medium"
                          style={{ backgroundColor: surface, border: `1px solid ${border}` }}
                        >
                          {(['720p', '1080p', '4k'] as const).map((res) => (
                            <button
                              key={res}
                              type="button"
                              data-testid={`export-video-res-${res}`}
                              onClick={() => setVideoResolution(res)}
                              className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                              style={pillStyle(videoResolution === res)}
                            >
                              {res === '4k' ? '4K' : res}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* FPS */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                          FPS
                        </span>
                        <div
                          className="inline-flex rounded-lg p-0.5 text-[10.5px] font-medium"
                          style={{ backgroundColor: surface, border: `1px solid ${border}` }}
                        >
                          {([60, 30] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              data-testid={`export-video-fps-${f}`}
                              onClick={() => setVideoFps(f)}
                              className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                              style={pillStyle(videoFps === f)}
                            >
                              {f}fps
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Loops */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                          Loop
                        </span>
                        <div
                          className="inline-flex rounded-lg p-0.5 text-[10.5px] font-medium"
                          style={{ backgroundColor: surface, border: `1px solid ${border}` }}
                        >
                          {([1, 2] as const).map((l) => (
                            <button
                              key={l}
                              type="button"
                              data-testid={`export-video-loop-${l}`}
                              onClick={() => setVideoLoops(l)}
                              className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                              style={pillStyle(videoLoops === l)}
                            >
                              {l}×
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Multi-Scene Scope (Boards mode only) */}
                      {snapshot.studioMode === 'boards' && slideCount > 1 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10.5px] font-medium" style={{ color: muted }}>
                            Scope
                          </span>
                          <div
                            className="inline-flex rounded-lg p-0.5 text-[10.5px] font-medium"
                            style={{ backgroundColor: surface, border: `1px solid ${border}` }}
                          >
                            <button
                              type="button"
                              data-testid="export-video-scope-all"
                              onClick={() => setVideoScope('all')}
                              className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                              style={pillStyle(videoScope === 'all')}
                            >
                              All {slideCount} Scenes
                            </button>
                            <button
                              type="button"
                              data-testid="export-video-scope-active"
                              onClick={() => setVideoScope('active')}
                              className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                              style={pillStyle(videoScope === 'active')}
                            >
                              Active Scene
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Live recording progress bar */}
                    {exportingVideo && (
                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: surface }}
                      >
                        <div
                          className="h-full transition-all duration-150 rounded-full"
                          style={{
                            width: `${Math.max(4, videoProgress)}%`,
                            backgroundColor: snapshot.brandAccentHex || primaryBg,
                          }}
                        />
                      </div>
                    )}

                    {videoError && <p className="text-[11px] text-red-500">{videoError}</p>}
                    {videoNotice && !videoError && (
                      <p className="text-[11px]" style={{ color: muted }}>
                        {videoNotice}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Static, Presentation & Print Exports (Balanced 2×2 Grid) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* PowerPoint (.pptx) */}
                <div
                  className="p-3.5 rounded-xl flex flex-col justify-between"
                  style={{ backgroundColor: well, border: `1px solid ${border}` }}
                >
                  <div>
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                      <Presentation className="w-3.5 h-3.5" />
                      <span>PowerPoint .pptx</span>
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: muted }}>
                      {slideCount > 1
                        ? `Native editable ${slideCount}-slide PowerPoint deck with KPIs, charts & photos.`
                        : 'Editable native shapes, KPI metrics, checklists & embedded photos.'}
                    </p>
                    {pptxError && <p className="text-[11px] text-red-500 mt-1">{pptxError}</p>}
                  </div>
                  <button
                    type="button"
                    data-testid="btn-download-pptx"
                    disabled={exportingPptx}
                    onClick={() => void handleDownloadPptx()}
                    className="mt-3 w-full h-8 px-3 rounded-lg text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
                    style={{
                      backgroundColor: surface,
                      color: fg,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {exportingPptx
                        ? 'Building...'
                        : slideCount > 1
                          ? `Export ${slideCount} Slides`
                          : 'Download .pptx'}
                    </span>
                  </button>
                </div>

                {/* Retina PNG */}
                <div
                  className="p-3.5 rounded-xl flex flex-col justify-between"
                  style={{ backgroundColor: well, border: `1px solid ${border}` }}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Retina PNG</span>
                      </div>
                      <div
                        className="inline-flex rounded-md overflow-hidden text-[10px] font-mono"
                        style={{ border: `1px solid ${border}` }}
                      >
                        {([1, 2, 3] as const).map((s) => {
                          const active = pngScale === s;
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setPngScale(s)}
                              className="px-1.5 py-0.5 cursor-pointer"
                              style={{
                                backgroundColor: active ? primaryBg : 'transparent',
                                color: active ? primaryFg : muted,
                              }}
                            >
                              {s}×
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: muted }}>
                      Crisp raster at {snapshot.canvasWidth * pngScale} ×{' '}
                      {snapshot.canvasHeight * pngScale} px.
                    </p>
                    {pngError && <p className="text-[11px] text-red-500 mt-1">{pngError}</p>}
                  </div>
                  <button
                    type="button"
                    data-testid="btn-download-png"
                    disabled={exportingPng}
                    onClick={() => void handleDownloadPng()}
                    className="mt-3 w-full h-8 px-3 rounded-lg text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: surface,
                      color: fg,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exportingPng ? 'Rendering...' : `Download @${pngScale}x .png`}</span>
                  </button>
                </div>

                {/* Vector SVG */}
                <div
                  className="p-3.5 rounded-xl flex flex-col justify-between"
                  style={{ backgroundColor: well, border: `1px solid ${border}` }}
                >
                  <div>
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                      <FileCode className="w-3.5 h-3.5" />
                      <span>Vector SVG</span>
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: muted }}>
                      Pure vector primitives for Figma, Illustrator, or Framer.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="btn-download-svg"
                    onClick={handleDownloadSvg}
                    className="mt-3 w-full h-8 px-3 rounded-lg text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: surface,
                      color: fg,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .svg</span>
                  </button>
                </div>

                {/* Multi-Page Print / PDF Deck */}
                <div
                  className="p-3.5 rounded-xl flex flex-col justify-between"
                  style={{ backgroundColor: well, border: `1px solid ${border}` }}
                >
                  <div>
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                      <FileText className="w-3.5 h-3.5" />
                      <span>{slideCount > 1 ? `Multi-Slide PDF (${slideCount} Pages)` : 'Print-Ready Vector PDF'}</span>
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: muted }}>
                      Exact-sized vector print sheet ready for Save as PDF or LinkedIn document carousels.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="btn-download-pdf"
                    onClick={handleDownloadPdfDeck}
                    className="mt-3 w-full h-8 px-3 rounded-lg text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: surface,
                      color: fg,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Print / Save as PDF</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Code Tab: React + Framer Motion (.tsx) & Responsive HTML + Tailwind */
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div
                  className="inline-flex items-center rounded-xl p-1"
                  style={{ backgroundColor: well }}
                >
                  <button
                    type="button"
                    data-testid="code-format-react"
                    onClick={() => setCodeFormat('react')}
                    className="h-7 px-3 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: codeFormat === 'react' ? surface : 'transparent',
                      color: codeFormat === 'react' ? fg : muted,
                      boxShadow: codeFormat === 'react' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>React + Framer Motion (.tsx)</span>
                  </button>
                  <button
                    type="button"
                    data-testid="code-format-html"
                    onClick={() => setCodeFormat('html')}
                    className="h-7 px-3 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: codeFormat === 'html' ? surface : 'transparent',
                      color: codeFormat === 'html' ? fg : muted,
                      boxShadow: codeFormat === 'html' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    <Code2 className="w-3 h-3" />
                    <span>Responsive HTML + Tailwind</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="btn-download-code"
                    onClick={handleDownloadCode}
                    className="h-8 px-3 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{codeFormat === 'react' ? 'Download .tsx' : 'Download .html'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="btn-copy-code"
                    onClick={() => void handleCopyCode()}
                    className="h-8 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: copiedCode ? '#059669' : primaryBg,
                      color: copiedCode ? '#FFFFFF' : primaryFg,
                    }}
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
              </div>

              <pre
                data-testid="export-code-preview"
                className="p-3.5 rounded-xl text-[11px] font-mono leading-relaxed overflow-auto max-h-[340px]"
                style={{
                  backgroundColor: isDarkTheme ? '#0A0B0F' : '#F8FAFC',
                  color: isDarkTheme ? '#E2E8F0' : '#0F172A',
                  border: `1px solid ${border}`,
                }}
              >
                <code>{activeCode}</code>
              </pre>
            </div>
          )}

          {/* Portable Offline Workspace File (.mosaika) — Phase C #6 */}
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl flex-wrap"
            style={{ backgroundColor: well, border: `1px solid ${border}` }}
          >
            <input
              ref={workspaceInputRef}
              type="file"
              accept=".mosaika,.json"
              className="hidden"
              onChange={(e) => void handleOpenWorkspaceFile(e)}
            />
            <div className="min-w-0">
              <p className="text-[12px] font-semibold">Portable Workspace File (.mosaika)</p>
              <p className="text-[11px] truncate" style={{ color: muted }}>
                {workspaceMsg ||
                  `Saves all ${slideCount} artboards, ${snapshot.stickyNotes.length} sticky notes & ${snapshot.connectors.length} arrows offline (or drop onto canvas).`}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="btn-open-workspace"
                onClick={() => workspaceInputRef.current?.click()}
                className="h-8 px-3 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: surface,
                  color: fg,
                  border: `1px solid ${border}`,
                }}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Open</span>
              </button>
              <button
                type="button"
                data-testid="btn-save-workspace"
                onClick={handleSaveWorkspace}
                className="h-8 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: surface,
                  color: fg,
                  border: `1px solid ${border}`,
                }}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save .mosaika</span>
              </button>
            </div>
          </div>

          {/* Shareable Link Footer */}
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl"
            style={{ backgroundColor: well, border: `1px solid ${border}` }}
          >
            <div className="min-w-0">
              <p className="text-[12px] font-semibold">Zero-Backend Share Link</p>
              <p className="text-[11px] truncate" style={{ color: muted }}>
                Encodes your complete grid, widgets, backdrop &amp; Hover FX right in the URL hash.
              </p>
            </div>
            <button
              type="button"
              data-testid="btn-copy-share-link"
              onClick={() => void handleCopyShareLink()}
              className="h-8 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              style={{
                backgroundColor: copiedLink ? '#059669' : surface,
                color: copiedLink ? '#FFFFFF' : fg,
                border: `1px solid ${border}`,
              }}
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

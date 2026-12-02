import { useEffect, useRef, useState } from 'react';
import { FileUp, ImagePlus, LayoutGrid, Palette, Sparkles, Upload, X } from 'lucide-react';
import {
  extractBrandPaletteFromRgba,
  parseBrandDocument,
  SAMPLE_BRAND_DOCUMENTS,
  type BrandKit,
} from '../brandIngestion.js';
import type { WebStudioHost } from '../studioHost.js';
import { FONT_PAIRINGS, type FontPairingId } from '../visualCraft.js';

export interface BrandKitModalProps {
  open: boolean;
  host: WebStudioHost;
  currentKit: BrandKit;
  isDarkTheme: boolean;
  onThemeSync: (isDark: boolean) => void;
  onFitAll?: () => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

async function extractPaletteFromImageDataUrl(dataUrl: string): Promise<{
  primaryHex: string;
  secondaryHex: string;
  surfaceHex: string;
  inkHex: string;
  isDark: boolean;
} | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const w = 64;
        const h = Math.max(16, Math.round((img.height / Math.max(1, img.width)) * 64));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        resolve(extractBrandPaletteFromRgba(data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function BrandKitModal({
  open,
  host,
  currentKit,
  isDarkTheme,
  onThemeSync,
  onFitAll,
  onClose,
  onToast,
}: BrandKitModalProps) {
  const [rawDoc, setRawDoc] = useState<string>(SAMPLE_BRAND_DOCUMENTS[0]!.document);
  const [kit, setKit] = useState<BrandKit>(currentKit);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setKit(currentKit);
    }
  }, [currentKit, open]);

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

  if (!open) return null;

  const handleIngestText = (nextText: string) => {
    setRawDoc(nextText);
    const parsed = parseBrandDocument(nextText, { logoDataUrl: kit.logoDataUrl });
    setKit(parsed);
  };

  const handleUploadDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    handleIngestText(text);
    onToast(`Ingested brand guidelines from "${file.name}".`);
  };

  const handleUploadLogoAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    const extracted = await extractPaletteFromImageDataUrl(dataUrl);
    setKit((prev) => ({
      ...prev,
      logoDataUrl: dataUrl,
      ...(extracted
        ? {
            primaryHex: extracted.primaryHex,
            secondaryHex: extracted.secondaryHex,
          }
        : {}),
    }));
    onToast(`Ingested "${file.name}" & extracted brand swatches.`);
  };

  const handleApply = (generateGuidelinesBento: boolean) => {
    const { isDark } = host.applyBrandKit(kit, {
      generateGuidelinesBento,
      animateEntrance: true,
    });
    onThemeSync(isDark);
    onClose();
    if (generateGuidelinesBento) {
      setTimeout(() => onFitAll?.(), 140);
      onToast(`Generated ${kit.brandName} Bento Brand Guidelines.`);
    } else {
      onToast(`Applied "${kit.brandName}" Brand Kit to workspace.`);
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
      data-testid="brand-kit-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(9,10,13,0.48)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Brand Ingestion and Guidelines Kit"
        data-testid="brand-kit-modal"
        className="w-full max-w-[880px] max-h-[88vh] rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        style={{ backgroundColor: surface, color: fg, border: `1px solid ${border}` }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between gap-4 shrink-0"
          style={{ borderBottom: `1px solid ${border}` }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: `${kit.primaryHex}1A`, color: kit.primaryHex }}
            >
              <Palette className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight">
                Brand Kit &amp; Guidelines
              </h2>
              <p className="text-[11.5px]" style={{ color: muted }}>
                Upload your logo or paste brand notes to apply your colors &amp; fonts — or generate a complete Brand Guidelines layout.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="btn-close-brand-kit"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: well, color: muted }}
            aria-label="Close Brand Kit"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Brand Ingestion Inputs */}
          <div className="lg:col-span-7 space-y-4">
            <input
              ref={docInputRef}
              type="file"
              accept=".md,.txt,.css,.json"
              className="hidden"
              onChange={(e) => void handleUploadDocFile(e)}
            />
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleUploadLogoAsset(e)}
            />

            {/* Step 1: Drop Logo / Brand Asset */}
            <div
              className="p-3.5 rounded-xl flex items-center justify-between gap-3"
              style={{ backgroundColor: well, border: `1px solid ${border}` }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center overflow-hidden shrink-0"
                  style={{ backgroundColor: surface, border: `1px solid ${border}` }}
                >
                  {kit.logoDataUrl ? (
                    <img src={kit.logoDataUrl} alt="Brand logo" className="w-full h-full object-contain p-1" />
                  ) : (
                    <ImagePlus className="w-4 h-4" style={{ color: muted }} />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold truncate">
                    {kit.logoDataUrl ? 'Brand Logo Ready' : '1. Upload Logo or Inspiration Image'}
                  </p>
                  <p className="text-[11px] truncate" style={{ color: muted }}>
                    Automatically picks brand colors and places your logo into Brand Guidelines.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="btn-upload-brand-logo"
                onClick={() => logoInputRef.current?.click()}
                className="h-8 px-3 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                style={{ backgroundColor: surface, color: fg, border: `1px solid ${border}` }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{kit.logoDataUrl ? 'Replace' : 'Upload Asset'}</span>
              </button>
            </div>

            {/* Step 2: Paste or Upload Brand Document */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[12px] font-semibold">
                  2. Paste or Upload Brand Guide (Notes, CSS, or JSON)
                </span>
                <button
                  type="button"
                  data-testid="btn-upload-brand-doc"
                  onClick={() => docInputRef.current?.click()}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
                >
                  <FileUp className="w-3 h-3" />
                  <span>Load File</span>
                </button>
              </div>

              {/* Sample Brand Docs */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {SAMPLE_BRAND_DOCUMENTS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    data-testid={`brand-sample-${sample.id}`}
                    onClick={() => handleIngestText(sample.document)}
                    className="h-6 px-2.5 rounded-full text-[10.5px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: well,
                      color: muted,
                      border: `1px solid ${border}`,
                    }}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              <textarea
                data-testid="brand-doc-textarea"
                value={rawDoc}
                onChange={(e) => handleIngestText(e.target.value)}
                rows={11}
                placeholder="Paste brand guidelines, HEX palette, CSS :root variables, font names, and usage principles..."
                className="w-full rounded-xl p-3 text-[11.5px] font-mono leading-relaxed outline-none resize-none"
                style={{
                  backgroundColor: well,
                  color: fg,
                  border: `1px solid ${border}`,
                }}
              />
            </div>
          </div>

          {/* Right: Live Extracted Brand Kit Preview */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div
              className="p-4 rounded-xl space-y-4"
              style={{ backgroundColor: well, border: `1px solid ${border}` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: muted }}>
                  Your Brand Kit
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                  style={{ backgroundColor: surface, color: muted, border: `1px solid ${border}` }}
                >
                  {kit.isDark ? 'Dark Theme' : 'Light Theme'} · {kit.outerMargin}px Margin
                </span>
              </div>

              {/* Brand Name & Tagline */}
              <div className="space-y-2">
                <input
                  type="text"
                  data-testid="brand-kit-name-input"
                  value={kit.brandName}
                  onChange={(e) => setKit((prev) => ({ ...prev, brandName: e.target.value }))}
                  className="w-full h-8 px-2.5 rounded-lg text-[13px] font-semibold outline-none"
                  style={{ backgroundColor: surface, color: fg, border: `1px solid ${border}` }}
                />
                <input
                  type="text"
                  value={kit.tagline}
                  onChange={(e) => setKit((prev) => ({ ...prev, tagline: e.target.value }))}
                  className="w-full h-8 px-2.5 rounded-lg text-[11.5px] outline-none"
                  style={{ backgroundColor: surface, color: muted, border: `1px solid ${border}` }}
                />
              </div>

              {/* Extracted 4-Color Palette */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium" style={{ color: muted }}>
                  Color Tokens (click to refine)
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      ['primaryHex', 'Primary'],
                      ['secondaryHex', 'Secondary'],
                      ['surfaceHex', 'Surface'],
                      ['inkHex', 'Ink'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="flex flex-col gap-1 cursor-pointer">
                      <div
                        className="h-11 rounded-lg relative overflow-hidden shadow-inner"
                        style={{
                          backgroundColor: kit[field],
                          border: `1px solid ${border}`,
                        }}
                      >
                        <input
                          type="color"
                          value={kit[field]}
                          onChange={(e) =>
                            setKit((prev) => ({ ...prev, [field]: e.target.value.toUpperCase() }))
                          }
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        />
                      </div>
                      <span className="text-[10px] font-semibold">{label}</span>
                      <span className="text-[9.5px] font-mono opacity-65">{kit[field]}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Extracted Typography Pairing */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium" style={{ color: muted }}>
                  Typography System
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg" style={{ backgroundColor: surface }}>
                  {FONT_PAIRINGS.map((fp) => {
                    const active = kit.fontPairing === fp.id;
                    return (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() => setKit((prev) => ({ ...prev, fontPairing: fp.id as FontPairingId }))}
                        className="py-1 rounded-md text-[10.5px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active ? kit.primaryHex : 'transparent',
                          color: active ? '#FFFFFF' : muted,
                        }}
                      >
                        {fp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Extracted Guidelines Preview */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: muted }}>
                  Extracted Rules ({kit.guidelines.length})
                </span>
                <ul className="space-y-1 text-[10.5px]" style={{ color: muted }}>
                  {kit.guidelines.slice(0, 3).map((g, i) => (
                    <li key={i} className="truncate">
                      • {g}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Action CTAs */}
            <div className="space-y-2">
              <button
                type="button"
                data-testid="btn-generate-brand-bento"
                onClick={() => handleApply(true)}
                className="w-full h-10 px-4 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90"
                style={{ backgroundColor: primaryBg, color: primaryFg }}
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Create 1-Page Brand Sheet</span>
              </button>

              <button
                type="button"
                data-testid="btn-generate-brand-book"
                onClick={() => {
                  const { isDark } = host.applyBrandBook(kit);
                  onThemeSync(isDark);
                  onClose();
                  setTimeout(() => onFitAll?.(), 150);
                  onToast(`Created 3-Board Brand Book for ${kit.brandName}.`);
                }}
                className="w-full h-9 px-4 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: surface, color: fg, border: `1px solid ${border}` }}
              >
                <LayoutGrid className="w-3.5 h-3.5" style={{ color: kit.primaryHex }} />
                <span>Create 3-Board Brand Book</span>
              </button>

              <button
                type="button"
                data-testid="btn-apply-brand-kit"
                onClick={() => handleApply(false)}
                className="w-full h-9 px-4 rounded-xl text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: well, color: fg, border: `1px solid ${border}` }}
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: kit.primaryHex }} />
                <span>Apply Colors &amp; Fonts Only</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

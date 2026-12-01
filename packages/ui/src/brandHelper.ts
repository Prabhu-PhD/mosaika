import { getAutoContrastTextColor } from '@bento/core';

export interface BrandAccentOption {
  label: string;
  hex: string;
}

export const TASKPANE_BRAND_SWATCHES: readonly BrandAccentOption[] = [
  { label: 'Obsidian', hex: '#1B1D1E' },
  { label: 'Cobalt', hex: '#2563EB' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Crimson', hex: '#E11D48' },
  { label: 'Amber', hex: '#D97706' },
  { label: 'Violet', hex: '#7C3AED' },
] as const;

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Picks a crisp WCAG-checked foreground hex for any Brand Accent hex.
 */
export function pickTextOnBrandAccent(accentHex: string): string {
  const clean = accentHex.replace('#', '');
  if (clean.length !== 6) return getAutoContrastTextColor(accentHex, false);
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const perceived = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return perceived < 0.64 ? '#FFFFFF' : '#111827';
}

/**
 * Downsamples an uploaded logo image into an offscreen 48x48 canvas
 * and extracts its richest dominant brand accent hex automatically.
 */
export async function extractBrandFromLogoFile(
  file: File
): Promise<{ accentHex: string; textOnAccentHex: string } | null> {
  if (!file.type.startsWith('image/')) return null;

  const dataUrl = await new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
  if (!dataUrl) return null;

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = dataUrl;
  });
  if (!img) return null;

  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const buckets = new Map<string, { score: number; r: number; g: number; b: number; n: number }>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const a = data[i + 3]!;
    if (a < 140) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum > 0.94 || lum < 0.06) continue;
    const key = `${r >> 4}_${g >> 4}_${b >> 4}`;
    const weight = 0.25 + sat * sat * 4.5 + (1 - Math.abs(lum - 0.5)) * 0.8;
    const prev = buckets.get(key);
    if (prev) {
      prev.score += weight;
      prev.r += r;
      prev.g += g;
      prev.b += b;
      prev.n += 1;
    } else {
      buckets.set(key, { score: weight, r, g, b, n: 1 });
    }
  }

  let best: { score: number; r: number; g: number; b: number; n: number } | null = null;
  for (const b of buckets.values()) {
    if (!best || b.score > best.score) best = b;
  }

  const accentHex = best ? rgbToHex(best.r / best.n, best.g / best.n, best.b / best.n) : '#2563EB';
  return { accentHex, textOnAccentHex: pickTextOnBrandAccent(accentHex) };
}

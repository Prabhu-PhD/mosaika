import type { ShowcaseCardSeed } from './showcases.js';
import type { CornerStyle, FontPairingId } from './visualCraft.js';

export interface BrandKit {
  brandName: string;
  tagline: string;
  primaryHex: string;
  secondaryHex: string;
  surfaceHex: string;
  inkHex: string;
  isDark: boolean;
  fontPairing: FontPairingId;
  cornerStyle: CornerStyle;
  outerMargin: number;
  logoDataUrl?: string;
  guidelines: string[];
  voiceQuote: string;
}

export const DEFAULT_BRAND_KIT: BrandKit = {
  brandName: 'Mosaika Studio',
  tagline: 'Structured Bento Design & Motion System',
  primaryHex: '#2563EB',
  secondaryHex: '#0EA5E9',
  surfaceHex: '#F4F5F8',
  inkHex: '#111827',
  isDark: false,
  fontPairing: 'swiss',
  cornerStyle: 'squircle',
  outerMargin: 32,
  guidelines: [
    'Maintain consistent outer margin across every canvas',
    'Lead with one clear Hero anchor per frame',
    'Pair high-contrast ink with clean surface elevation',
    'Use restrained motion curves with clear reading hierarchy',
  ],
  voiceQuote: 'Clarity is architecture — every box earns its space.',
};

export interface SampleBrandDoc {
  id: string;
  label: string;
  document: string;
}

export const SAMPLE_BRAND_DOCUMENTS: readonly SampleBrandDoc[] = [
  {
    id: 'atelier-nord',
    label: 'Atelier Nord (Editorial)',
    document: `# Atelier Nord
Architectural Digital Identity & Modular Publishing System

Colors:
Primary Emerald: #059669
Secondary Slate: #1E293B
Paper Surface: #F7F7F5
Editorial Ink: #111827

Typography: Editorial Serif + Swiss Sans
Style: Soft squircle corners, generous 36px outer margin

Guidelines:
- Keep outer artboard margins sacred at 36px across web and print
- Reserve Primary Emerald exclusively for Hero anchors and primary actions
- Never crowd more than 6 structured modules into a single frame
- Let negative space and crisp typography carry the hierarchy

"Precision is quiet — structure does the speaking."`,
  },
  {
    id: 'kinetix-ai',
    label: 'Kinetix AI (Dark Tech)',
    document: `:root {
  --brand-name: "Kinetix AI";
  --brand-primary: #6366F1;
  --brand-secondary: #10B981;
  --brand-surface: #0B0D12;
  --brand-ink: #F4F4F5;
  --font-family: "JetBrains Mono", "Inter", monospace;
}

Tagline: Autonomous Infrastructure at 60fps
Theme: Dark mode technical minimalism

Rules:
- High-contrast dark surfaces (#0B0D12) with luminous indigo accents
- Pair live telemetry sparklines with concise single-line KPIs
- Use crisp 1px hairline borders and subtle glass elevation
- Animate entrances left-to-right following reading order

"Engineered for velocity, designed for immediate clarity."`,
  },
  {
    id: 'solaris-studio',
    label: 'Solaris Hardware (Warm Display)',
    document: `# Solaris Audio
Tactile Acoustic Objects & Industrial Design Language

Palette:
- Signal Orange #EA580C
- Warm Charcoal #1C1917
- Stone Canvas #F5F5F4
- Deep Ink #0C0A09

Typography: Bold Display Geometric headings with clean body copy

Standards:
- Pair macro product photography with bold numeric specs
- Keep corner geometry consistent across packaging, web & reels
- Use full-bleed motion strips for hardware feature reveals
- Always maintain clear space around the Solaris mark

"Sound you can see, craft you can hold."`,
  },
];

function expandHex(raw: string): string | null {
  const clean = raw.replace('#', '').trim();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[0]!;
    const g = clean[1]!;
    const b = clean[2]!;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean}`.toUpperCase();
  }
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    Number.parseInt(c.slice(0, 2), 16) || 0,
    Number.parseInt(c.slice(2, 4), 16) || 0,
    Number.parseInt(c.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function colorLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function colorSaturation(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/**
 * Extracts a structured BrandKit (name, tagline, palette, typography, dark/light theme,
 * outer margin, corner style, guidelines & voice quote) from any pasted or dropped brand
 * document (Markdown, plain text, CSS variables, or JSON tokens).
 */
export function parseBrandDocument(
  rawText: string,
  existing?: Partial<BrandKit>
): BrandKit {
  const base: BrandKit = {
    ...DEFAULT_BRAND_KIT,
    ...existing,
  };
  const trimmed = rawText.trim();
  if (!trimmed) return base;

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Extract all unique HEX color tokens in order of appearance
  const hexMatches = trimmed.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) ?? [];
  const uniqueHexes: string[] = [];
  for (const m of hexMatches) {
    const exp = expandHex(m);
    if (exp && !uniqueHexes.includes(exp)) {
      uniqueHexes.push(exp);
    }
  }

  let primaryHex = base.primaryHex;
  let secondaryHex = base.secondaryHex;
  let surfaceHex = base.surfaceHex;
  let inkHex = base.inkHex;
  let isDark = /\b(dark mode|dark theme|noir|obsidian|midnight)\b/i.test(trimmed);

  if (uniqueHexes.length > 0) {
    // Prefer explicit labeled primary / secondary lines if present, else fall back to highest-chroma order
    const primaryLine = lines.find((l) => /\b(primary|accent|brand-color)\b/i.test(l));
    const explicitPrimary = primaryLine?.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/)?.[0];
    const secondaryLine = lines.find((l) => /\b(secondary|support)\b/i.test(l));
    const explicitSecondary = secondaryLine?.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/)?.[0];

    // Score chromatic candidates for primary/secondary accent
    const chromatic = uniqueHexes
      .filter((h) => colorSaturation(h) >= 0.22 && colorLuminance(h) > 0.08 && colorLuminance(h) < 0.92)
      .sort((a, b) => colorSaturation(b) - colorSaturation(a));

    primaryHex = (explicitPrimary ? expandHex(explicitPrimary) : null) ?? chromatic[0] ?? uniqueHexes[0]!;
    secondaryHex =
      (explicitSecondary ? expandHex(explicitSecondary) : null) ??
      chromatic.find((h) => h !== primaryHex && colorDistance(h, primaryHex) > 45) ??
      uniqueHexes.find((h) => h !== primaryHex && colorDistance(h, primaryHex) > 45) ??
      base.secondaryHex;

    // Detect explicit surface / dark background candidates
    const surfaceLine = lines.find((l) => /\b(surface|canvas|background|paper|bg)\b/i.test(l));
    const surfaceLineHex = surfaceLine?.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/)?.[0];
    if (surfaceLineHex) {
      const parsedSurface = expandHex(surfaceLineHex);
      if (parsedSurface) {
        surfaceHex = parsedSurface;
        if (colorLuminance(parsedSurface) < 0.25) isDark = true;
      }
    } else {
      const lightCand = uniqueHexes.find((h) => colorLuminance(h) >= 0.88);
      const darkCand = uniqueHexes.find((h) => colorLuminance(h) <= 0.16);
      if (isDark && darkCand) {
        surfaceHex = darkCand;
      } else if (lightCand) {
        surfaceHex = lightCand;
      } else if (darkCand && uniqueHexes.length >= 3) {
        surfaceHex = isDark ? darkCand : '#F7F7F5';
      }
    }

    const inkLine = lines.find((l) => /\b(ink|text|foreground)\b/i.test(l));
    const inkLineHex = inkLine?.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/)?.[0];
    if (inkLineHex) {
      inkHex = expandHex(inkLineHex) ?? inkHex;
    } else {
      inkHex = isDark ? '#F4F4F5' : '#111827';
    }
  }

  // 2. Detect Brand Name
  let brandName = base.brandName;
  const headingLine = lines.find((l) => /^#+\s+/.test(l));
  const kvBrandLine = lines.find((l) =>
    /^(?:--brand-name|brand(?:\s*name)?|company|studio)\s*[:=]/i.test(l)
  );
  if (headingLine) {
    brandName = headingLine.replace(/^#+\s+/, '').trim().slice(0, 42);
  } else if (kvBrandLine) {
    brandName = kvBrandLine
      .replace(/^(?:--brand-name|brand(?:\s*name)?|company|studio)\s*[:=]\s*/i, '')
      .replace(/[;"']/g, '')
      .trim()
      .slice(0, 42);
  } else {
    const firstPlain = lines.find(
      (l) => !l.startsWith(':') && !l.startsWith('{') && !l.startsWith('-') && !l.startsWith('--') && l.length <= 44
    );
    if (firstPlain) brandName = firstPlain.slice(0, 42);
  }

  // 3. Detect Tagline
  let tagline = base.tagline;
  const taglineKv = lines.find((l) => /^(?:tagline|mission|subtitle|positioning)\s*[:=]/i.test(l));
  if (taglineKv) {
    tagline = taglineKv
      .replace(/^(?:tagline|mission|subtitle|positioning)\s*[:=]\s*/i, '')
      .replace(/[;"']/g, '')
      .trim()
      .slice(0, 96);
  } else if (headingLine) {
    const idx = lines.indexOf(headingLine);
    const next = lines[idx + 1];
    if (next && !next.startsWith('-') && !next.startsWith('#') && !/^colors?\s*:/i.test(next)) {
      tagline = next.slice(0, 96);
    }
  }

  // 4. Detect Font Pairing
  let fontPairing: FontPairingId = base.fontPairing;
  if (/\b(editorial|serif|playfair|georgia|newsreader|instrument serif|magazine)\b/i.test(trimmed)) {
    fontPairing = 'editorial';
  } else if (/\b(mono|jetbrains|code|developer|terminal|technical|space grotesk)\b/i.test(trimmed)) {
    fontPairing = 'tech';
  } else if (/\b(display|syne|clash|geometric|bold display|hardware)\b/i.test(trimmed)) {
    fontPairing = 'display';
  } else if (/\b(swiss|inter|helvetica|clean sans)\b/i.test(trimmed)) {
    fontPairing = 'swiss';
  }

  // 5. Detect Corner Style & Outer Margin
  let cornerStyle: CornerStyle = base.cornerStyle;
  if (/\b(sharp|brutalist|square corners|0px)\b/i.test(trimmed)) {
    cornerStyle = 'rounded';
  } else if (/\b(squircle|soft|apple|organic)\b/i.test(trimmed)) {
    cornerStyle = 'squircle';
  }
  const marginMatch = trimmed.match(/(\d{1,2})\s*px\s*(?:outer\s*)?margin/i) ??
    trimmed.match(/margin\s*(?:of\s*|[:=]\s*)?(\d{1,2})\s*px/i);
  const outerMargin = marginMatch
    ? Math.max(8, Math.min(72, Number.parseInt(marginMatch[1]!, 10)))
    : base.outerMargin;

  // 6. Extract Bullet Guidelines (ignoring color-only bullets)
  const bulletLines = lines
    .filter((l) => /^[-*•]\s+/.test(l))
    .map((l) => l.replace(/^[-*•]\s+/, '').trim())
    .filter((l) => l.length >= 12 && !/^[\w\s]+#[0-9a-fA-F]{3,6}$/i.test(l));
  const guidelines = bulletLines.length > 0 ? bulletLines.slice(0, 4) : base.guidelines;

  // 7. Extract Brand Voice Quote
  const quoteMatch = trimmed.match(/[“"]([^”"\n]{14,120})[”"]/);
  const voiceQuote = quoteMatch ? quoteMatch[1]!.trim() : base.voiceQuote;

  return {
    ...base,
    brandName,
    tagline,
    primaryHex,
    secondaryHex,
    surfaceHex,
    inkHex,
    isDark,
    fontPairing,
    cornerStyle,
    outerMargin,
    guidelines,
    voiceQuote,
  };
}

/**
 * Extracts a multi-color brand palette (Primary, Secondary, Surface, Ink) from raw RGBA pixels
 * of a dropped Logo or Brand Moodboard image.
 */
export function extractBrandPaletteFromRgba(
  rgba: Uint8ClampedArray | number[]
): { primaryHex: string; secondaryHex: string; surfaceHex: string; inkHex: string; isDark: boolean } {
  const buckets = new Map<string, { score: number; rSum: number; gSum: number; bSum: number; count: number }>();
  let darkPx = 0;
  let lightPx = 0;

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    const a = rgba[i + 3]!;
    if (a < 140) continue;

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.22) darkPx++;
    else if (lum > 0.8) lightPx++;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    if (lum > 0.94 || lum < 0.05) continue;

    const key = `${r >> 4}_${g >> 4}_${b >> 4}`;
    const entry = buckets.get(key) ?? { score: 0, rSum: 0, gSum: 0, bSum: 0, count: 0 };
    entry.rSum += r;
    entry.gSum += g;
    entry.bSum += b;
    entry.count += 1;
    entry.score += 0.25 + sat * sat * 3.5;
    buckets.set(key, entry);
  }

  const ranked = [...buckets.values()]
    .sort((a, b) => b.score - a.score)
    .map((e) => rgbToHex(e.rSum / e.count, e.gSum / e.count, e.bSum / e.count));

  const primaryHex = ranked[0] ?? '#2563EB';
  const secondaryHex =
    ranked.find((h) => colorDistance(h, primaryHex) > 65) ?? '#0EA5E9';
  const isDark = darkPx > lightPx * 1.4;
  const surfaceHex = isDark ? '#0D0F14' : '#F6F7FA';
  const inkHex = isDark ? '#F4F4F5' : '#111827';

  return { primaryHex, secondaryHex, surfaceHex, inkHex, isDark };
}

/**
 * Generates a structured 6-card Bento Brand Guidelines architecture directly from an ingested BrandKit!
 */
export function buildBrandGuidelineBentoCards(kit: BrandKit): ShowcaseCardSeed[] {
  const fontLabels: Record<FontPairingId, string> = {
    swiss: 'Swiss Sans · Inter',
    editorial: 'Editorial · Instrument Serif + Inter',
    tech: 'Technical · Space Grotesk + Mono',
    display: 'Display · Plus Jakarta + Sans',
  };

  return [
    {
      text: `${kit.brandName}\n${kit.tagline}`,
      kicker: 'BRAND GUIDELINES · SYSTEM 01',
      icon: 'command',
      textAlign: 'bl',
      blockType: 'text',
      surfaceTreatment: 'mesh',
      pattern: 'rings',
    },
    {
      text: `Color System\nPrimary|${kit.primaryHex}\nSecondary|${kit.secondaryHex}\nSurface|${kit.surfaceHex}\nInk|${kit.inkHex}`,
      kicker: '02 · PALETTE',
      icon: 'sparkles',
      blockType: 'palette',
      surfaceTreatment: 'solid',
    },
    {
      text: `Typography\n${fontLabels[kit.fontPairing]}\nAa Bb Cc\nDisplay 48 · Headline 24 · Body 15`,
      kicker: '03 · TYPE HIERARCHY',
      blockType: 'typography',
      surfaceTreatment: 'solid',
    },
    {
      text: `${kit.brandName}\nClear-Space 1× Margin Grid\nPrimary Mark & Proportion Lockup`,
      kicker: '04 · LOGO LOCKUP',
      icon: 'layers',
      blockType: 'logo',
      surfaceTreatment: 'solid',
    },
    {
      text: `Usage Standards\n${kit.guidelines.join('\n')}`,
      kicker: '05 · PRINCIPLES',
      icon: 'check',
      blockType: 'checklist',
      surfaceTreatment: 'solid',
    },
    {
      text: `${kit.voiceQuote}\n${kit.brandName} · Brand Voice`,
      kicker: '06 · VOICE',
      blockType: 'quote',
      surfaceTreatment: 'solid',
    },
  ];
}

export interface BrandBookBoardSpec {
  title: string;
  count: number;
  seed: number;
  cards: ShowcaseCardSeed[];
}

/**
 * Builds a complete 3-Board Brand Book with clickable Image, Mockup & Video placeholders
 * so designers can establish structure first and drop in their own brand assets seamlessly.
 */
export function buildBrandBookBoards(kit: BrandKit): BrandBookBoardSpec[] {
  const fontLabels: Record<FontPairingId, string> = {
    swiss: 'Clean Sans · Inter',
    editorial: 'Classic Serif + Inter',
    tech: 'Modern Geometric + Mono',
    display: 'Bold Display + Sans',
  };

  return [
    {
      title: '01 · Identity & Logo',
      count: 4,
      seed: 22109,
      cards: [
        {
          text: `${kit.brandName}\n${kit.tagline}`,
          kicker: '01 · BRAND IDENTITY',
          icon: 'command',
          textAlign: 'bl',
          blockType: 'text',
          surfaceTreatment: 'mesh',
          pattern: 'rings',
        },
        {
          text: `${kit.brandName}\nClear-Space 1× Margin Grid\nClick to add your logo PNG or SVG`,
          kicker: 'PRIMARY MARK',
          blockType: 'logo',
          surfaceTreatment: 'solid',
        },
        {
          text: 'Brand Photography\nClick to add a hero brand photo or visual.',
          kicker: 'VISUAL DIRECTION',
          blockType: 'image',
          surfaceTreatment: 'solid',
        },
        {
          text: `${kit.voiceQuote}\n${kit.brandName} · Brand Voice`,
          kicker: 'VOICE',
          blockType: 'quote',
          surfaceTreatment: 'solid',
        },
      ],
    },
    {
      title: '02 · Color & Typography',
      count: 4,
      seed: 44102,
      cards: [
        {
          text: `Color System\nPrimary|${kit.primaryHex}\nSecondary|${kit.secondaryHex}\nSurface|${kit.surfaceHex}\nInk|${kit.inkHex}`,
          kicker: '02 · PALETTE',
          icon: 'sparkles',
          blockType: 'palette',
          surfaceTreatment: 'solid',
        },
        {
          text: `Typography\n${fontLabels[kit.fontPairing]}\nAa Bb Cc\nDisplay 48 · Headline 24 · Body 15`,
          kicker: 'TYPE HIERARCHY',
          blockType: 'typography',
          surfaceTreatment: 'solid',
        },
        {
          text: `${kit.outerMargin}px\nOuter Margin\nConsistent frame across web, slides & video`,
          kicker: 'GRID RHYTHM',
          blockType: 'kpi',
          surfaceTreatment: 'solid',
        },
        {
          text: `Usage Principles\n${kit.guidelines.join('\n')}`,
          kicker: 'STANDARDS',
          icon: 'check',
          blockType: 'checklist',
          surfaceTreatment: 'solid',
        },
      ],
    },
    {
      title: '03 · Brand Applications',
      count: 4,
      seed: 61803,
      cards: [
        {
          text: 'Hero Mockup\nClick to add your own 3D render, packaging, or UI mockup.',
          kicker: '03 · APPLICATIONS',
          blockType: 'mockup',
          surfaceTreatment: 'solid',
        },
        {
          text: 'Motion Showcase\nClick to add a looping product or brand motion clip.',
          kicker: 'MOTION IN USE',
          blockType: 'video',
          surfaceTreatment: 'solid',
        },
        {
          text: 'Campaign Visual\nClick to add poster, social, or editorial artwork.',
          kicker: 'CAMPAIGN',
          blockType: 'image',
          surfaceTreatment: 'solid',
        },
        {
          text: `Brand Pillars\n${kit.brandName}, ${kit.fontPairing.toUpperCase()} Type, ${kit.outerMargin}px Margin, ${kit.isDark ? 'Dark Theme' : 'Light Theme'}, Modular Grid`,
          kicker: 'SUMMARY',
          blockType: 'tags',
          surfaceTreatment: 'solid',
        },
      ],
    },
  ];
}

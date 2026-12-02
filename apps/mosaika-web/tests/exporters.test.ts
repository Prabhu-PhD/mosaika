import { describe, expect, it, vi } from 'vitest';
import {
  buildChoreographyBeats,
  evaluateCameraTransform,
  evaluateMorphFrame,
} from '../src/bentoMorph.js';
import {
  buildCellRenderSpecs,
  buildEntranceAnimationSpec,
  createIntentBentoDocument,
} from '@bento/core';
import {
  computeResponsiveGridSpans,
  decodeSharePayload,
  encodeSharePayload,
  exportDeckToPrintHtml,
  exportToHtmlTailwind,
  exportToReactFramerMotion,
  exportToSvg,
} from '../src/exporters.js';
import { exportDeckToPptxBytes, exportToPptxBytes } from '../src/pptxExporter.js';
import { parseNotesToBentoPlan, SAMPLE_NOTE_PROMPTS } from '../src/notesToBento.js';
import { computeArtboardContentRect } from '../src/presets.js';
import {
  extractBrandPaletteFromRgba,
  parseBrandDocument,
  SAMPLE_BRAND_DOCUMENTS,
} from '../src/brandIngestion.js';
import { STUDIO_SHOWCASES } from '../src/showcases.js';
import { STUDIO_SHOWREELS } from '../src/showreels.js';
import { FEATURED_PROJECTS, buildFeaturedProjectJson } from '../src/exampleProjects.js';
import { STAGE_MOTION_TEMPLATES } from '../src/stageTemplates.js';
import {
  computeSmartSnapRect,
  evaluateCardAtTime,
  evaluateStageEasing,
} from '../src/stageTimeline.js';
import { WebStudioHost } from '../src/studioHost.js';
import {
  computeCardMotionState,
  computeMediaFrameRect,
  resolveVideoMimeAndExt,
  resolveVideoResolution,
} from '../src/videoExporter.js';
import {
  buildSquirclePath,
  extractDominantBrandColorFromRgba,
} from '../src/visualCraft.js';
import {
  buildQrMatrix,
  computeSparklineGeometry,
  parseChartBlock,
} from '../src/widgets.js';

describe('Mosaika Web Studio — exporters & live reflow', () => {
  it('exports valid pure-vector SVG with wrapped <tspan>, XML escaping, and zero <foreignObject>', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const firstCard = host.getSnapshot().cards[0]!;
    host.updateCardText(firstCard.id, 'Q4 Growth & Metrics <2026>\nRevenue > "Target" & $10M ARR');

    const svg = exportToSvg(host.getSnapshot());

    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).not.toContain('<foreignObject');
    expect(svg).toContain('width="1440" height="900" viewBox="0 0 1440 900"');
    expect(svg).toContain('<tspan');
    expect(svg).toContain('Q4 Growth &amp; Metrics &lt;2026&gt;');
    expect(svg).toContain('Revenue &gt; &quot;Target&quot; &amp; $10M ARR');
  });

  it('exports custom <path> geometry for sculpted/puzzle L-wrap and circular layouts', () => {
    const host = new WebStudioHost({ skipDefaultSeed: true });
    const rect = computeArtboardContentRect(1080, 1080, 44);
    const puzzleDoc = createIntentBentoDocument(rect, 'puzzle', {
      count: 5,
      gutterPt: 14,
      radiusPt: 16,
      seed: 101,
    });
    expect(puzzleDoc.ok).toBe(true);
    if (!puzzleDoc.ok) return;

    host.hydrateFromSharePayload({
      w: 1080,
      h: 1080,
      pad: 44,
      bg: '#FFFFFF',
      accent: '#2563EB',
      state: puzzleDoc.value,
      texts: { slot_01: 'Interlocking Puzzle' },
    });

    const specs = buildCellRenderSpecs(puzzleDoc.value, { supportsCustomGeometry: true });
    expect(specs.some((s) => Boolean(s.svgPath))).toBe(true);

    const svg = exportToSvg(host.getSnapshot());
    expect(svg).toContain('<path d="');
    expect(svg).toContain('Interlocking Puzzle');
  });

  it('exports responsive HTML + Tailwind markup with aspect-ratio and percentage positioning', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const card = host.getSnapshot().cards[0]!;
    host.updateCardText(card.id, 'Launch <Hero> & Copy\nSecond line "ready"');

    const html = exportToHtmlTailwind(host.getSnapshot());

    expect(html).toContain('aspect-ratio: 1440 / 900;');
    expect(html).toContain('max-width: 1440px;');
    expect(html).toContain('left:');
    expect(html).toContain('width:');
    expect(html).toContain('Launch &lt;Hero&gt; &amp; Copy');
    expect(html).toContain('Second line &quot;ready&quot;');
  });

  it('round-trips ShareableStudioPayload via UTF-8 safe base64url encoding', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const card = host.getSnapshot().cards[0]!;
    host.updateCardText(card.id, 'Mosaika — Zürich Grid ✨ 100%');
    host.setBrandAccent('#2563EB');

    const payload = host.toSharePayload();
    expect(payload).not.toBeNull();
    if (!payload) return;

    const encoded = encodeSharePayload(payload);
    expect(encoded).not.toMatch(/[+/=]/);

    const decoded = decodeSharePayload(`#mosaika=${encoded}`);
    expect(decoded).not.toBeNull();
    expect(decoded?.w).toBe(1440);
    expect(decoded?.h).toBe(900);
    expect(decoded?.accent).toBe('#2563EB');
    expect(decoded?.texts[card.slotId]).toBe('Mosaika — Zürich Grid ✨ 100%');
    expect(decoded?.state.bentoId).toBe(payload.state.bentoId);

    expect(decodeSharePayload('not-valid-base64!!!')).toBeNull();
  });

  it('caches getSnapshot() referentially for React useSyncExternalStore stability', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const s1 = host.getSnapshot();
    const s2 = host.getSnapshot();
    expect(s1).toBe(s2);

    host.setBrandAccent('#2563EB');
    const s3 = host.getSnapshot();
    expect(s3).not.toBe(s1);
    expect(host.getSnapshot()).toBe(s3);
  });

  it('reflows live across canvas sizes while preserving card copy and Brand Accent WCAG contrast', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const hero = host.getSnapshot().cards.find((c) => c.role === 'hero')!;
    host.updateCardText(hero.id, 'Persistent Hero Headline');

    // Switch to bright amber accent -> dark ink or crisp contrast
    host.setBrandAccent('#2563EB');
    const cobaltHero = host.getSnapshot().cards.find((c) => c.role === 'hero')!;
    expect(cobaltHero.style.fillHex).toBe('#2563EB');
    expect(cobaltHero.style.textColorHex).toBe('#FFFFFF');

    // Reflow 1440x900 -> Instagram Square 1080x1080
    host.selectPreset('ig-square');
    const sq = host.getSnapshot();
    expect(sq.canvasWidth).toBe(1080);
    expect(sq.canvasHeight).toBe(1080);
    expect(sq.cards.find((c) => c.slotId === hero.slotId)?.text).toBe('Persistent Hero Headline');
    for (const c of sq.cards) {
      expect(c.rect.left).toBeGreaterThanOrEqual(43.9);
      expect(c.rect.left + c.rect.width).toBeLessThanOrEqual(1080 - 43.9);
      expect(c.rect.top + c.rect.height).toBeLessThanOrEqual(1080 - 43.9);
    }

    // Reflow -> A4 Portrait 794x1123
    host.selectPreset('a4-portrait');
    const a4 = host.getSnapshot();
    expect(a4.canvasWidth).toBe(794);
    expect(a4.canvasHeight).toBe(1123);
    expect(a4.cards.find((c) => c.slotId === hero.slotId)?.text).toBe('Persistent Hero Headline');
    for (const c of a4.cards) {
      expect(c.rect.left + c.rect.width).toBeLessThanOrEqual(794 - 43.9);
      expect(c.rect.top + c.rect.height).toBeLessThanOrEqual(1123 - 43.9);
    }
  });

  it('applies staggered entrance animations and emits CSS @keyframes in HTML+Tailwind export', async () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const doc = host.getSnapshot().activeDoc!;
    const spec = buildEntranceAnimationSpec(doc, 'rise-stagger');

    await host.applyEntranceAnimations(doc.bentoId, spec);
    const snap = host.getSnapshot();
    expect(snap.activeAnimation?.preset).toBe('rise-stagger');
    expect(snap.animationRunId).toBe(1);

    const html = exportToHtmlTailwind(snap);
    expect(html).toContain('@keyframes mosaika-enter');
    expect(html).toContain('translateY(24px)');
    expect(html).toContain('animation: mosaika-enter 0.5s');
  });

  it('exports valid native PowerPoint (.pptx) ZIP archives across landscape and square presets', async () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const bytes = await exportToPptxBytes(host.getSnapshot());

    // OOXML .pptx is a ZIP archive starting with PK\x03\x04
    expect(bytes.byteLength).toBeGreaterThan(8_000);
    expect(bytes[0]).toBe(0x50); // 'P'
    expect(bytes[1]).toBe(0x4b); // 'K'
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // Check archive central directory / entry names include PowerPoint slide1.xml
    const ascii = new TextDecoder('latin1').decode(bytes);
    expect(ascii).toContain('ppt/slides/slide1.xml');
    expect(ascii).toContain('[Content_Types].xml');

    // Also verify square Instagram 1080x1080 preset exports cleanly
    host.selectPreset('ig-square');
    const sqBytes = await exportToPptxBytes(host.getSnapshot());
    expect(sqBytes.byteLength).toBeGreaterThan(8_000);
    expect(sqBytes[0]).toBe(0x50);
    expect(sqBytes[1]).toBe(0x4b);
  });

  it('renders KPI blocks, Checklists, and Mesh/Sheen gradients in SVG, HTML, and share payloads', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const cards = host.getSnapshot().cards;
    host.setCardSurfaceTreatment(cards[0]!.id, 'mesh');
    host.setCardBlockType(cards[1]!.id, 'kpi');
    host.setCardBlockType(cards[2]!.id, 'checklist');

    const snap = host.getSnapshot();
    const svg = exportToSvg(snap);
    expect(svg).toContain('<linearGradient id="grad-');
    expect(svg).toContain('<radialGradient id="mesh-');
    expect(svg).toContain('✓  ');

    const html = exportToHtmlTailwind(snap);
    expect(html).toContain('radial-gradient(');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('<ul class="mt-2');

    const encoded = encodeSharePayload(host.toSharePayload()!);
    const decoded = decodeSharePayload(encoded);
    expect(decoded?.blocks?.[cards[1]!.slotId]).toBe('kpi');
    expect(decoded?.blocks?.[cards[2]!.slotId]).toBe('checklist');
    expect(decoded?.surfaces?.[cards[0]!.slotId]).toBe('mesh');
  });

  it('builds continuous Apple squircle Bezier paths and extracts dominant brand color from RGBA', () => {
    const sq = buildSquirclePath(300, 200, 24);
    expect(sq.startsWith('M ')).toBe(true);
    expect(sq).toContain(' C ');
    expect(sq.endsWith('Z')).toBe(true);

    const sharp = buildSquirclePath(300, 200, 0);
    expect(sharp).not.toContain(' C ');

    // 4 pixels: transparent, near-white background, and two vivid emerald pixels (#10B981)
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 0,
      252, 252, 252, 255,
      16, 185, 129, 255,
      16, 185, 129, 255,
    ]);
    const extracted = extractDominantBrandColorFromRgba(rgba);
    expect(extracted.accentHex).toBe('#10B981');
  });

  it('supports drag-to-swap card contents, full Undo/Redo, and Wave 1 glass/aurora/font exports', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const [c1, c2] = host.getSnapshot().cards;
    const origC1Text = c1!.text;
    const origC2Text = c2!.text;

    host.swapCardContents(c1!.id, c2!.id);
    expect(host.getSnapshot().cards[0]!.text).toBe(origC2Text);
    expect(host.getSnapshot().cards[1]!.text).toBe(origC1Text);
    expect(host.getSnapshot().canUndo).toBe(true);

    host.undo();
    expect(host.getSnapshot().cards[0]!.text).toBe(origC1Text);
    expect(host.getSnapshot().cards[1]!.text).toBe(origC2Text);
    expect(host.getSnapshot().canRedo).toBe(true);

    host.redo();
    expect(host.getSnapshot().cards[0]!.text).toBe(origC2Text);

    host.setBackdrop('aurora');
    host.setFontPairing('editorial');
    host.setGrainEnabled(true);
    host.setCornerStyle('squircle');
    host.setCardSurfaceTreatment(host.getSnapshot().cards[1]!.id, 'glass');

    const snap = host.getSnapshot();
    const svg = exportToSvg(snap);
    expect(svg).toContain('bg-aurora-a');
    expect(svg).toContain('mosaika-grain');
    expect(svg).toContain('Instrument Serif');

    const html = exportToHtmlTailwind(snap);
    expect(html).toContain('backdrop-filter: blur(22px)');
    expect(html).toContain('Instrument Serif');
  });

  it('renders Wave 2 widgets (Chart, Code, QR, Quote, Proof, Mockup) and patterns across SVG, HTML, and .pptx', async () => {
    const matrix = buildQrMatrix('https://prabhu-phd.github.io/mosaika');
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.length).toBe(matrix[0]!.length);

    const parsedChart = parseChartBlock('Revenue\n+42%\n10, 25, 40, 85');
    expect(parsedChart.values).toEqual([10, 25, 40, 85]);
    const geom = computeSparklineGeometry(parsedChart.values, 200, 80);
    expect(geom.points).toHaveLength(4);
    expect(geom.linePath.startsWith('M ')).toBe(true);

    const host = new WebStudioHost({ skipDefaultSeed: false });
    const cards = host.getSnapshot().cards;
    host.setCardPattern(cards[0]!.id, 'rings');
    host.setCardBlockType(cards[1]!.id, 'chart');
    host.setCardWidgetVariant(cards[1]!.id, 'bars');
    host.setCardBlockType(cards[2]!.id, 'qr');
    host.setCardBlockType(cards[3]!.id, 'code');
    host.setCardBlockType(cards[4]!.id, 'mockup');
    host.setCardWidgetVariant(cards[4]!.id, 'browser');

    const snap = host.getSnapshot();
    const svg = exportToSvg(snap);
    expect(svg).toContain('<pattern id="pat-');
    expect(svg).toContain('#0D0F14'); // Code terminal background
    expect(svg).toContain('Scan to open link');
    expect(svg).not.toContain('<foreignObject');

    const html = exportToHtmlTailwind(snap);
    expect(html).toContain('<svg viewBox="0 0 240 72"');
    expect(html).toContain('<pre class="mt-2 rounded-xl bg-zinc-950');

    const pptxBytes = await exportToPptxBytes(snap);
    expect(pptxBytes.byteLength).toBeGreaterThan(8_000);
    expect(pptxBytes[0]).toBe(0x50);
    expect(pptxBytes[1]).toBe(0x4b);

    const encoded = encodeSharePayload(host.toSharePayload()!);
    const decoded = decodeSharePayload(encoded);
    expect(decoded?.patterns?.[cards[0]!.slotId]).toBe('rings');
    expect(decoded?.variants?.[cards[1]!.slotId]).toBe('bars');
    expect(decoded?.blocks?.[cards[2]!.slotId]).toBe('qr');
  });

  it('applies all 12 Wave 3 Starter Showcases cleanly onto hero-first slots and supports Undo', () => {
    expect(STUDIO_SHOWCASES).toHaveLength(12);
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const initialHeroText = host.getSnapshot().cards.find((c) => c.role === 'hero')?.text;

    for (const sc of STUDIO_SHOWCASES) {
      const result = host.applyShowcase(sc);
      expect(result.isDark).toBe(Boolean(sc.isDark));

      const snap = host.getSnapshot();
      expect(snap.cards.length).toBeGreaterThanOrEqual(2);
      expect(snap.presetId).toBe(sc.presetId);
      expect(snap.brandAccentHex).toBe(sc.brandAccentHex);
      expect(snap.backdrop).toBe(sc.backdrop);
      expect(snap.fontPairing).toBe(sc.fontPairing);
      expect(snap.selectedCardIds).toEqual([]);

      const heroCard = snap.cards.find((c) => c.role === 'hero') ?? snap.cards[0]!;
      expect(heroCard.text).toBe(sc.cards[0]!.text);
    }

    // Undo should step cleanly back through showcase history
    expect(host.getSnapshot().canUndo).toBe(true);
    for (let i = 0; i < STUDIO_SHOWCASES.length; i++) {
      host.undo();
    }
    const restoredHero = host.getSnapshot().cards.find((c) => c.role === 'hero');
    expect(restoredHero?.text).toBe(initialHeroText);
  });

  it('parses raw Markdown/notes into smart Bento widgets and applies plan to Studio artboard', () => {
    const saasPlan = parseNotesToBentoPlan(SAMPLE_NOTE_PROMPTS[0]!.markdown);
    expect(saasPlan.cards.length).toBeGreaterThanOrEqual(5);
    const saasTypes = new Set(saasPlan.cards.map((c) => c.blockType ?? 'text'));
    expect(saasTypes.has('kpi')).toBe(true);
    expect(saasTypes.has('chart')).toBe(true);
    expect(saasTypes.has('code')).toBe(true);
    expect(saasTypes.has('checklist')).toBe(true);
    expect(saasTypes.has('qr')).toBe(true);
    expect(saasPlan.summary).toContain('cards');

    const boardPlan = parseNotesToBentoPlan(SAMPLE_NOTE_PROMPTS[1]!.markdown);
    expect(boardPlan.intent).toBe('kpi-dashboard');
    const boardTypes = new Set(boardPlan.cards.map((c) => c.blockType ?? 'text'));
    expect(boardTypes.has('kpi')).toBe(true);
    expect(boardTypes.has('quote')).toBe(true);

    const changelogPlan = parseNotesToBentoPlan(SAMPLE_NOTE_PROMPTS[2]!.markdown);
    const changelogTypes = new Set(changelogPlan.cards.map((c) => c.blockType ?? 'text'));
    expect(changelogTypes.has('checklist')).toBe(true);
    expect(changelogTypes.has('code')).toBe(true);
    expect(changelogTypes.has('proof')).toBe(true);

    const host = new WebStudioHost({ skipDefaultSeed: false });
    const applied = host.applyNotesPlan(saasPlan);
    expect(applied).toBe(true);

    const snap = host.getSnapshot();
    expect(snap.cards.length).toBe(saasPlan.cards.length);
    const heroCard = snap.cards.find((c) => c.role === 'hero') ?? snap.cards[0]!;
    expect(heroCard.text).toContain('Mosaika Studio 2.0');

    // Verify full SVG export works on auto-generated notes layout
    const svg = exportToSvg(snap);
    expect(svg).toContain('Mosaika Studio 2.0');
    expect(svg).not.toContain('<foreignObject');
  });

  it('supports Wave 4 Hover FX modes, responsive 12-col CSS Grid spans, and React + Framer Motion (.tsx) export', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    host.setHoverMode('spotlight');
    expect(host.getSnapshot().hoverMode).toBe('spotlight');

    const encoded = encodeSharePayload(host.toSharePayload()!);
    const decoded = decodeSharePayload(encoded);
    expect(decoded?.hover).toBe('spotlight');

    const snap = host.getSnapshot();
    const spans = computeResponsiveGridSpans(snap);
    expect(spans).toHaveLength(snap.cards.length);
    for (const sp of spans) {
      expect(sp.colStart).toBeGreaterThanOrEqual(1);
      expect(sp.colSpan).toBeGreaterThanOrEqual(1);
      expect(sp.colStart + sp.colSpan - 1).toBeLessThanOrEqual(12);
    }

    const html = exportToHtmlTailwind(snap);
    expect(html).toContain('@media (max-width: 767px)');
    expect(html).toContain('hover:shadow-xl');

    const tsx = exportToReactFramerMotion(snap);
    expect(tsx).toContain("import { motion } from 'framer-motion';");
    expect(tsx).toContain('export function MosaikaBento()');
    expect(tsx).toContain('grid-cols-1 md:grid-cols-12');
    expect(tsx).toContain('whileHover={{');
    expect(tsx).toContain('Mosaika Studio');
  });

  it('supports Wave 4 Multi-Slide Carousels and exports multi-slide .pptx + print PDF decks', async () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    expect(host.getSnapshot().slides).toHaveLength(1);

    host.addSlide(false);
    expect(host.getSnapshot().slides).toHaveLength(2);
    expect(host.getSnapshot().activeSlideIndex).toBe(1);

    host.duplicateSlide(1);
    expect(host.getSnapshot().slides).toHaveLength(3);
    expect(host.getSnapshot().activeSlideIndex).toBe(2);

    host.deleteSlide(2);
    expect(host.getSnapshot().slides).toHaveLength(2);

    host.selectSlide(0);
    expect(host.getSnapshot().activeSlideIndex).toBe(0);

    const deckSnapshots = host.getAllSlideSnapshots();
    expect(deckSnapshots).toHaveLength(2);

    const pptxBytes = await exportDeckToPptxBytes(deckSnapshots);
    expect(pptxBytes.byteLength).toBeGreaterThan(10_000);
    const ascii = new TextDecoder('latin1').decode(pptxBytes);
    expect(ascii).toContain('ppt/slides/slide1.xml');
    expect(ascii).toContain('ppt/slides/slide2.xml');

    const printHtml = exportDeckToPrintHtml(deckSnapshots);
    expect(printHtml).toContain('aria-label="Slide 1"');
    expect(printHtml).toContain('aria-label="Slide 2"');
  });

  it('computes deterministic Wave 4 60fps video motion curves cleanly across entrance, hold, and loop tail', () => {
    const startFrame = computeCardMotionState(2, 0.0, 3.2);
    expect(startFrame.opacity).toBe(0);
    expect(startFrame.offsetY).toBeCloseTo(28, 1);

    const holdFrame = computeCardMotionState(0, 1.5, 3.2);
    expect(holdFrame.opacity).toBeCloseTo(1, 2);
    expect(holdFrame.scale).toBeCloseTo(1, 2);
    expect(holdFrame.offsetY).toBeCloseTo(0, 2);

    const tailFrame = computeCardMotionState(0, 3.15, 3.2);
    expect(tailFrame.opacity).toBeLessThan(holdFrame.opacity);
  });

  it('maintains full SVG/HTML/React widget parity (Bars, Ring, inline QR, Proof, Browser/MacBook mockups) and persists multi-slide decks', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const cards = host.getSnapshot().cards;

    // Bars chart, Ring chart, QR, Proof, Browser mockup
    host.setCardBlockType(cards[0]!.id, 'chart');
    host.setCardWidgetVariant(cards[0]!.id, 'ring');
    host.setCardBlockType(cards[1]!.id, 'chart');
    host.setCardWidgetVariant(cards[1]!.id, 'bars');
    host.setCardBlockType(cards[2]!.id, 'qr');
    host.setCardBlockType(cards[3]!.id, 'proof');
    host.setCardBlockType(cards[4]!.id, 'mockup');
    host.setCardWidgetVariant(cards[4]!.id, 'browser');

    const snap = host.getSnapshot();
    const svg = exportToSvg(snap);
    expect(svg).toContain('#FB7185'); // Browser traffic-light dot in SVG mockup

    const html = exportToHtmlTailwind(snap);
    expect(html).toContain('stroke-dasharray='); // Ring chart in HTML
    expect(html).toContain('data-device="browser"'); // Browser mockup in HTML
    expect(html).toContain('rounded-lg bg-white p-1.5'); // Inline vector QR in HTML

    const tsx = exportToReactFramerMotion(snap);
    expect(tsx).toContain('strokeDasharray='); // Ring chart in React TSX
    expect(tsx).toContain('fillOpacity={'); // Bars chart in React TSX
    expect(tsx).toContain('★★★★★'); // Social Proof in React TSX
    expect(tsx).toContain('data-device="browser"'); // Mockup in React TSX
    expect(tsx).toContain('M0 0h1v1h-1z'); // Inline scannable QR path in React TSX

    // Multi-slide localStorage persistence across fresh host boot
    const store = new Map<string, string>();
    const prevLS = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });
    try {
      const deckHost = new WebStudioHost({ skipDefaultSeed: false });
      deckHost.addSlide(false);
      expect(deckHost.getSnapshot().slides).toHaveLength(2);
      expect(deckHost.getSnapshot().activeSlideIndex).toBe(1);

      const restoredHost = new WebStudioHost({ skipDefaultSeed: false });
      expect(restoredHost.getSnapshot().slides).toHaveLength(2);
      expect(restoredHost.getSnapshot().activeSlideIndex).toBe(1);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevLS,
      });
    }
  });

  it('supports Spatial Canvas Phase A: startBlank, progressive addCard (0->1->2->3), multi-size blank artboards, and inline rename', () => {
    const host = new WebStudioHost({ startBlank: true });
    expect(host.getSnapshot().cards).toHaveLength(0);
    expect(host.getSnapshot().slides).toHaveLength(1);
    expect(host.getSnapshot().slides[0]!.cardCount).toBe(0);

    // 0 -> 1 card
    const c1 = host.addCard();
    expect(c1).not.toBeNull();
    expect(host.getSnapshot().cards).toHaveLength(1);
    host.updateCardText(c1!.id, 'My Custom Hero\nBuilt from scratch');

    // 1 -> 2 cards preserves Card 1 content verbatim on Hero slot
    const c2 = host.addCard();
    expect(c2).not.toBeNull();
    expect(host.getSnapshot().cards).toHaveLength(2);
    const heroAfter2 = host.getSnapshot().cards.find((c) => c.role === 'hero');
    expect(heroAfter2?.text).toBe('My Custom Hero\nBuilt from scratch');

    // 2 -> 3 cards
    host.addCard();
    expect(host.getSnapshot().cards).toHaveLength(3);

    // Rename Artboard 1 and create a blank Square 1080x1080 Artboard 2
    host.renameSlide(0, 'Hero Concept');
    expect(host.getSnapshot().slides[0]!.title).toBe('Hero Concept');

    host.addBlankArtboard('ig-square');
    const snap = host.getSnapshot();
    expect(snap.slides).toHaveLength(2);
    expect(snap.activeSlideIndex).toBe(1);
    expect(snap.cards).toHaveLength(0);
    expect(snap.canvasWidth).toBe(1080);
    expect(snap.canvasHeight).toBe(1080);

    // Switching back to Artboard 1 restores its 1440x900 dimensions and 3 cards
    host.selectSlide(0);
    const back = host.getSnapshot();
    expect(back.canvasWidth).toBe(1440);
    expect(back.canvasHeight).toBe(900);
    expect(back.cards).toHaveLength(3);
  });

  it('supports Spatial Canvas Phase B: movable artboards, Tidy Boards, +Adapt Size sibling, and Sticky Note -> Smart Bento Card conversion', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const origCount = host.getSnapshot().cards.length;

    // 1. 1-Click +Adapt Size spawns a 1080x1080 Square sibling right beside Web Hero
    const adapted = host.adaptArtboardToPreset(0, 'ig-square');
    expect(adapted).toBe(true);
    const afterAdapt = host.getSnapshot();
    expect(afterAdapt.slides).toHaveLength(2);
    expect(afterAdapt.activeSlideIndex).toBe(1);
    expect(afterAdapt.slides[0]!.canvasWidth).toBe(1440);
    expect(afterAdapt.slides[0]!.canvasHeight).toBe(900);
    expect(afterAdapt.canvasWidth).toBe(1080);
    expect(afterAdapt.canvasHeight).toBe(1080);
    expect(afterAdapt.cards).toHaveLength(origCount);
    expect(afterAdapt.slides[1]!.boardX).toBeGreaterThan(afterAdapt.slides[0]!.boardX);

    // 2. Move Artboard freely on infinite whiteboard, then Tidy Boards back into an aligned row
    host.moveArtboard(1, 3200, -450, true);
    expect(host.getSnapshot().slides[1]!.boardX).toBe(3200);
    expect(host.getSnapshot().slides[1]!.boardY).toBe(-450);

    host.tidyArtboards();
    const tidied = host.getSnapshot().slides;
    expect(tidied[0]!.boardX).toBe(0);
    expect(tidied[1]!.boardX).toBe(1440 + 180);

    // 3. Add a KPI Sticky Note and absorb it into Artboard 0 -> auto-detected as KPI card!
    const note = host.addStickyNote(-300, 120, 'mint', '## $9.2M (+210% YoY)\nNet Revenue');
    expect(host.getSnapshot().stickyNotes).toHaveLength(1);
    expect(note.color).toBe('mint');

    const absorbed = host.absorbStickyNoteIntoArtboard(note.id, 0);
    expect(absorbed).toBe(true);
    const finalSnap = host.getSnapshot();
    expect(finalSnap.stickyNotes).toHaveLength(0);
    expect(finalSnap.activeSlideIndex).toBe(0);
    expect(finalSnap.cards).toHaveLength(origCount + 1);
    const kpiCard = finalSnap.cards.find((c) => c.text.includes('$9.2M'));
    expect(kpiCard?.blockType).toBe('kpi');
  });

  it('supports Spatial Canvas Phase C: node connectors, flow-ordered deck export, and portable .mosaika workspace round-trip', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    host.addBlankArtboard('ig-square'); // index 1
    host.addBlankArtboard('og-social'); // index 2
    host.renameSlide(0, 'Step B');
    host.renameSlide(1, 'Step C');
    host.renameSlide(2, 'Step A');

    const slides = host.getSnapshot().slides;
    expect(slides).toHaveLength(3);

    // Connect non-sequential custom flow: Board 2 (Step A) -> Board 0 (Step B) -> Board 1 (Step C)
    const c1 = host.addConnector(slides[2]!.id, 'right', slides[0]!.id, 'left', 'Start');
    const c2 = host.addConnector(slides[0]!.id, 'right', slides[1]!.id, 'left', 'Next');
    expect(c1).not.toBeNull();
    expect(c2).not.toBeNull();
    expect(host.getSnapshot().connectors).toHaveLength(2);

    host.updateConnectorLabel(c1!.id, 'Clicks CTA');
    expect(host.getSnapshot().connectors[0]!.label).toBe('Clicks CTA');

    // Flow ordering must follow Board 2 -> Board 0 -> Board 1!
    expect(host.getFlowOrderedSlideIndices()).toEqual([2, 0, 1]);
    const orderedSnaps = host.getFlowOrderedSlideSnapshots();
    expect(orderedSnaps).toHaveLength(3);
    expect(orderedSnaps[0]!.canvasWidth).toBe(1200); // Board 2 (og-social)
    expect(orderedSnaps[1]!.canvasWidth).toBe(1440); // Board 0 (web-hero)
    expect(orderedSnaps[2]!.canvasWidth).toBe(1080); // Board 1 (ig-square)

    // Add a Sticky Note and verify full portable .mosaika workspace JSON round-trip
    host.addStickyNote(-240, 40, 'sky', 'Architecture note');
    const workspaceJson = host.exportWorkspaceJson();
    expect(workspaceJson).toContain('mosaika-workspace/1.0');

    const freshHost = new WebStudioHost({ startBlank: true });
    expect(freshHost.importWorkspaceJson(workspaceJson)).toBe(true);
    const restored = freshHost.getSnapshot();
    expect(restored.slides).toHaveLength(3);
    expect(restored.stickyNotes).toHaveLength(1);
    expect(restored.connectors).toHaveLength(2);
    expect(restored.connectors[0]!.label).toBe('Clicks CTA');
    expect(freshHost.getFlowOrderedSlideIndices()).toEqual([2, 0, 1]);

    // Deleting a connected board prunes its orphaned connectors automatically
    freshHost.deleteSlide(0);
    expect(freshHost.getSnapshot().connectors).toHaveLength(0);
  });

  it('supports Sprint 1 canvas ergonomics: 2D freeform board drop, board color tags, and 2D Tidy Grid', () => {
    const host = new WebStudioHost({ startBlank: true });
    host.addBlankArtboard('ig-square', { x: 2400, y: 1200 });
    host.addBlankArtboard('og-social', { x: -800, y: 1500 });
    host.addBlankArtboard('web-hero', { x: 400, y: -600 });

    let snap = host.getSnapshot();
    expect(snap.slides).toHaveLength(4);
    expect(snap.slides[1]!.boardX).toBe(2400);
    expect(snap.slides[1]!.boardY).toBe(1200);
    expect(snap.slides[2]!.boardX).toBe(-800);
    expect(snap.slides[2]!.boardY).toBe(1500);

    // Color-tag pin dots persist cleanly through workspace save/restore
    host.setBoardColor(0, 'emerald');
    host.setBoardColor(1, 'rose');
    expect(host.getSnapshot().slides[0]!.boardColor).toBe('emerald');
    expect(host.getSnapshot().slides[1]!.boardColor).toBe('rose');

    // Tidy Grid arranges 4 boards into a clean 2x2 corkboard grid (2 rows, 2 columns)
    host.tidyArtboards('grid');
    snap = host.getSnapshot();
    expect(snap.slides[0]!.boardY).toBe(0);
    expect(snap.slides[1]!.boardY).toBe(0);
    expect(snap.slides[1]!.boardX).toBeGreaterThan(snap.slides[0]!.boardX);
    expect(snap.slides[2]!.boardY).toBeGreaterThan(0);
    expect(snap.slides[3]!.boardY).toBe(snap.slides[2]!.boardY);
    expect(snap.slides[3]!.boardX).toBeGreaterThan(snap.slides[2]!.boardX);
  });

  it('supports Sprint 2: multi-image card slideshows, Motion Studio, compare/tags cards, per-card styling, and Smart Node Theme Sync', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const cards = host.getSnapshot().cards;
    expect(cards.length).toBeGreaterThanOrEqual(4);

    // 1. Multi-image seamless slideshow inside a single card
    const slideCard = cards[0]!;
    host.addCardImages(slideCard.id, [
      'data:image/png;base64,AAA1',
      'data:image/png;base64,BBB2',
      'data:image/png;base64,CCC3',
    ]);
    host.setCardSlideshowSettings(slideCard.id, { transition: 'kenburns', intervalSec: 2.5 });
    host.reorderCardImage(slideCard.id, 0, 2);
    let updated = host.getSnapshot().cards.find((c) => c.id === slideCard.id)!;
    expect(updated.images).toEqual([
      'data:image/png;base64,BBB2',
      'data:image/png;base64,CCC3',
      'data:image/png;base64,AAA1',
    ]);
    expect(updated.imageDataUrl).toBe('data:image/png;base64,BBB2');
    expect(updated.slideshowTransition).toBe('kenburns');
    expect(updated.slideshowIntervalSec).toBe(2.5);
    host.removeCardImage(slideCard.id, 1);
    updated = host.getSnapshot().cards.find((c) => c.id === slideCard.id)!;
    expect(updated.images).toHaveLength(2);

    // 2. New card types (Comparison Bars & Feature Pills) + per-card styling overrides
    const cmpCard = cards[1]!;
    const tagCard = cards[2]!;
    host.setCardBlockType(cmpCard.id, 'compare');
    host.setCardBlockType(tagCard.id, 'tags');
    host.setCardCustomStyle(cmpCard.id, {
      customFillHex: '#10B981',
      borderStyle: 'glow',
      shadowDepth: 'floating',
      textScale: 'lg',
    });

    // 3. Motion Studio settings
    host.setMotionSettings({
      style: 'spring',
      speed: 'cinematic',
      order: 'center-out',
      ambient: 'aurora',
    });
    const snap = host.getSnapshot();
    expect(snap.motionSettings.style).toBe('spring');
    expect(snap.motionSettings.speed).toBe('cinematic');
    expect(snap.motionSettings.order).toBe('center-out');
    expect(snap.motionSettings.ambient).toBe('aurora');

    // Export parity: SVG, HTML (with embedded slideshow crossfade script), and React TSX
    const svg = exportToSvg(snap);
    expect(svg).toContain('Performance Comparison');
    expect(svg).toContain('Highlights');
    const html = exportToHtmlTailwind(snap);
    expect(html).toContain('mosaika-slideshow');
    expect(html).toContain('Performance Comparison');
    expect(html).toContain('Motion Stage');
    const tsx = exportToReactFramerMotion(snap);
    expect(tsx).toContain('Performance Comparison');
    expect(tsx).toContain('Highlights');

    // 4. Smart Functional Node: Sync Theme cascades Brand Accent & Font Pairing downstream!
    host.addBlankArtboard('ig-square'); // index 1
    host.selectSlide(0);
    const slideIds = host.getSnapshot().slides.map((s) => s.id);
    const conn = host.addConnector(slideIds[0]!, 'right', slideIds[1]!, 'left', 'Synced');
    expect(conn).not.toBeNull();
    host.updateConnectorSettings(conn!.id, { syncTheme: true, transition: 'zoom' });
    host.setBrandAccent('#E11D48');
    host.setFontPairing('editorial');

    const allSnaps = host.getAllSlideSnapshots();
    expect(allSnaps[0]!.brandAccentHex).toBe('#E11D48');
    expect(allSnaps[1]!.brandAccentHex).toBe('#E11D48');
    expect(allSnaps[1]!.fontPairing).toBe('editorial');
    expect(host.getSnapshot().connectors[0]!.transition).toBe('zoom');
  });

  it('supports Pass 2 Bento Morph choreography: Spotlight, Morph, Breathe Beats, smooth 60fps interpolation, and custom captured Beats', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const doc = host.getSnapshot().activeDoc!;
    expect(doc).not.toBeNull();

    // 1. Spotlight Cycle generates multiple Beats where different cards expand into Hero proportion
    const spotBeats = buildChoreographyBeats(doc, 'spotlight');
    expect(spotBeats.length).toBeGreaterThanOrEqual(2);
    expect(spotBeats[0]!.heroSlotId).not.toBe(spotBeats[1]!.heroSlotId);

    // 2. Bento Morph generates distinct bounded Swiss compositions with identical slot IDs
    const morphBeats = buildChoreographyBeats(doc, 'morph');
    expect(morphBeats.length).toBeGreaterThanOrEqual(2);
    const slotIds = Object.keys(morphBeats[0]!.rectsBySlot);
    expect(Object.keys(morphBeats[1]!.rectsBySlot).sort()).toEqual(slotIds.sort());

    // 3. Breathe keeps topology and gently oscillates split proportions
    const breatheBeats = buildChoreographyBeats(doc, 'breathe');
    expect(breatheBeats.length).toBeGreaterThanOrEqual(2);

    // 4. 60fps frame interpolation smoothly transitions between Beat 0 and Beat 1 with ZERO overlap at every frame!
    const holdFrame = evaluateMorphFrame(morphBeats, 0.2, 6, doc);
    expect(holdFrame.beatIndex).toBe(0);
    expect(holdFrame.morphFactor).toBe(0);

    const midMorphFrame = evaluateMorphFrame(morphBeats, (6 / morphBeats.length) * 0.76, 6, doc);
    expect(midMorphFrame.morphFactor).toBeGreaterThan(0.1);
    expect(midMorphFrame.morphFactor).toBeLessThan(0.95);
    for (const sid of slotIds) {
      const r = midMorphFrame.rectsBySlot[sid]!;
      expect(r.width).toBeGreaterThan(20);
      expect(r.height).toBeGreaterThan(20);
    }

    // Verify mathematical zero-overlap invariant across 12 frames of BOTH Spotlight & Bento Morph!
    for (const beats of [spotBeats, morphBeats, breatheBeats]) {
      for (let step = 0; step < 12; step++) {
        const frame = evaluateMorphFrame(beats, (step / 12) * 6, 6, doc);
        const rects = Object.values(frame.rectsBySlot);
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!;
            const b = rects[j]!;
            const ox = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
            const oy = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
            expect(ox > 0.5 && oy > 0.5).toBe(false);
          }
        }
      }
    }

    // 5. Custom Beats captured on host auto-activate playback cleanly
    host.captureMotionBeat('Intro');
    host.randomizeSeed();
    host.captureMotionBeat('Reveal');
    expect(host.getSnapshot().customBeats).toHaveLength(2);
    expect(host.getSnapshot().motionSettings.choreography).toBe('morph');

    host.setMotionPlaying(true);
    expect(host.getSnapshot().motionPlaying).toBe(true);
    host.deleteMotionBeat(host.getSnapshot().customBeats[0]!.id);
    expect(host.getSnapshot().customBeats).toHaveLength(1);
    host.clearMotionBeats();
    expect(host.getSnapshot().customBeats).toHaveLength(0);
  });

  it('supports Director Timeline easing curves, seamless looping camera motion, on-canvas beat keyframing, and linked Storyboard scenes', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const doc = host.getSnapshot().activeDoc!;
    const beats = buildChoreographyBeats(doc, 'spotlight');

    // 1. All 4 easing curves maintain mathematically zero card overlap across 12 frames (even spring/elastic!)
    for (const easing of ['smooth', 'expo', 'spring', 'elastic'] as const) {
      for (let step = 0; step < 12; step++) {
        const frame = evaluateMorphFrame(beats, (step / 12) * 6, 6, doc, easing, 'drift');
        const rects = Object.values(frame.rectsBySlot);
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!;
            const b = rects[j]!;
            const ox = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
            const oy = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
            expect(ox > 0.5 && oy > 0.5).toBe(false);
          }
        }
      }
    }

    // 2. Seamless loop camera motion: t=0 and t=1 match cleanly
    for (const cam of ['none', 'zoom-in', 'zoom-out', 'drift'] as const) {
      const start = evaluateCameraTransform(cam, 0);
      const end = evaluateCameraTransform(cam, 1);
      expect(Math.abs(start.scale - end.scale)).toBeLessThan(0.001);
      expect(Math.abs(start.tx - end.tx)).toBeLessThan(0.001);
      expect(Math.abs(start.ty - end.ty)).toBeLessThan(0.001);
    }

    // 3. Direct on-canvas Beat keyframing: addKeyframedBeat + selectMotionBeat + live split edit
    const addedBeat = host.addKeyframedBeat();
    expect(addedBeat).not.toBeNull();
    expect(host.getSnapshot().customBeats.length).toBe(2);
    expect(host.getSnapshot().editingBeatId).toBe(addedBeat!.id);
    expect(addedBeat!.splitRatios).toBeDefined();

    const firstSplitId = Object.keys(addedBeat!.splitRatios!)[0]!;
    host.resizeActiveSplit(firstSplitId, 0.35, false, true);
    const updatedBeat = host.getSnapshot().customBeats.find((b) => b.id === addedBeat!.id)!;
    expect(updatedBeat.splitRatios![firstSplitId]).toBeCloseTo(0.35, 2);

    // 4. Infinite Canvas Storyboard: addConnectedScene + autoLinkStoryboard + Play All Scenes
    const firstBoardTitleBefore = host.getSnapshot().slides[0]!.title;
    host.addConnectedScene();
    host.addConnectedScene();
    expect(host.getSnapshot().slides.length).toBe(3);
    expect(host.getSnapshot().slides[0]!.title).toBe(firstBoardTitleBefore);
    expect(host.getSnapshot().connectors.length).toBeGreaterThanOrEqual(2);

    host.autoLinkStoryboard();
    const afterLink = host.getSnapshot();
    expect(afterLink.connectors.length).toBe(2);
    expect(afterLink.connectors[0]!.syncTheme).toBe(true);
    expect(afterLink.slides[1]!.boardX).toBeGreaterThan(afterLink.slides[0]!.boardX);
    expect(afterLink.slides[2]!.boardX).toBeGreaterThan(afterLink.slides[1]!.boardX);

    host.setStoryboardPlaying(true);
    expect(host.getSnapshot().storyboardPlaying).toBe(true);
    expect(host.getSnapshot().motionPlaying).toBe(true);
    host.setStoryboardPlaying(false);
    expect(host.getSnapshot().storyboardPlaying).toBe(false);
  });

  it('supports Phase 2 live video clips, smart media framing (Fill/Fit + focal anchor), and 4 curated multi-scene Showreels', () => {
    const host = new WebStudioHost({ skipDefaultSeed: false });
    const card = host.getSnapshot().cards[0]!;

    // 1. Live looping video clip + smart media framing with clamping & layout-edit persistence
    host.setCardVideo(card.id, 'blob:https://mosaika.test/demo-clip', 'hero-loop.mp4', true);
    host.setCardMediaFraming(card.id, { mediaFit: 'contain', mediaFocalX: 120, mediaFocalY: -10 });

    let updated = host.getSnapshot().cards.find((c) => c.id === card.id)!;
    expect(updated.videoUrl).toBe('blob:https://mosaika.test/demo-clip');
    expect(updated.videoName).toBe('hero-loop.mp4');
    expect(updated.hasScrim).toBe(true);
    expect(updated.style.textColorHex).toBe('#FFFFFF');
    expect(updated.mediaFit).toBe('contain');
    expect(updated.mediaFocalX).toBe(100);
    expect(updated.mediaFocalY).toBe(0);

    // Changing gutter / radius triggers applyDocumentDirectly — video & framing MUST survive!
    host.setGutter(22, false);
    updated = host.getSnapshot().cards.find((c) => c.id === card.id)!;
    expect(updated.videoUrl).toBe('blob:https://mosaika.test/demo-clip');
    expect(updated.mediaFit).toBe('contain');
    expect(updated.mediaFocalX).toBe(100);
    expect(updated.style.textColorHex).toBe('#FFFFFF');

    // Clearing video resets scrim when no image remains
    host.clearCardVideo(card.id);
    updated = host.getSnapshot().cards.find((c) => c.id === card.id)!;
    expect(updated.videoUrl).toBeUndefined();
    expect(updated.hasScrim).toBe(false);

    // 2. All 4 Curated Multi-Scene Showreels build 3 linked scenes cleanly with zero overlap
    expect(STUDIO_SHOWREELS).toHaveLength(4);
    for (const reel of STUDIO_SHOWREELS) {
      const reelHost = new WebStudioHost({ startBlank: true });
      const applied = reelHost.applyShowreel(reel);
      expect(applied.isDark).toBe(reel.isDark);

      const snap = reelHost.getSnapshot();
      expect(snap.slides).toHaveLength(3);
      expect(snap.activeSlideIndex).toBe(0);
      expect(snap.connectors).toHaveLength(2);
      expect(snap.connectors[0]!.syncTheme).toBe(true);
      expect(snap.connectors[1]!.syncTheme).toBe(true);
      expect(snap.motionPlaying).toBe(true);
      expect(snap.slides[1]!.boardX).toBeGreaterThan(snap.slides[0]!.boardX);
      expect(snap.slides[2]!.boardX).toBeGreaterThan(snap.slides[1]!.boardX);

      // Every scene has valid non-empty cards with zero overlap
      for (const slideSnap of reelHost.getAllSlideSnapshots()) {
        expect(slideSnap.cards.length).toBeGreaterThanOrEqual(3);
        for (let i = 0; i < slideSnap.cards.length; i++) {
          for (let j = i + 1; j < slideSnap.cards.length; j++) {
            const a = slideSnap.cards[i]!.rect;
            const b = slideSnap.cards[j]!.rect;
            const ox = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
            const oy = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
            expect(ox > 0.5 && oy > 0.5).toBe(false);
          }
        }
      }
    }
  });

  it('supports Phase 3 Pro Reel resolution scaling, MP4/WebM codec fallback, and focal-point media rect framing', () => {
    // 1. Even-pixel aspect-preserving resolution scaling (720p, 1080p, 4K)
    const r720 = resolveVideoResolution(1440, 900, '720p');
    expect(r720).toEqual({ width: 1280, height: 800, videoBitsPerSecond: 6_000_000 });

    const r1080 = resolveVideoResolution(1440, 900, '1080p');
    expect(r1080).toEqual({ width: 1920, height: 1200, videoBitsPerSecond: 12_000_000 });

    const r4k = resolveVideoResolution(1080, 1350, '4k');
    expect(r4k.height).toBe(3840);
    expect(r4k.width % 2).toBe(0);
    expect(r4k.videoBitsPerSecond).toBe(24_000_000);

    // 2. Native MP4 preferred when supported; clean fallback to VP9 WebM otherwise
    const mp4Native = resolveVideoMimeAndExt('mp4', (m) => m.startsWith('video/mp4'));
    expect(mp4Native.extension).toBe('mp4');
    expect(mp4Native.fellBackToWebm).toBe(false);

    const mp4Fallback = resolveVideoMimeAndExt('mp4', (m) => m === 'video/webm;codecs=vp9');
    expect(mp4Fallback.extension).toBe('webm');
    expect(mp4Fallback.mimeType).toBe('video/webm;codecs=vp9');
    expect(mp4Fallback.fellBackToWebm).toBe(true);

    const explicitWebm = resolveVideoMimeAndExt('webm', (m) => m === 'video/webm;codecs=vp9');
    expect(explicitWebm.extension).toBe('webm');
    expect(explicitWebm.fellBackToWebm).toBe(false);

    // 3. Cover vs Contain + focal anchor framing math
    const coverTopLeft = computeMediaFrameRect(1600, 800, 0, 0, 400, 400, 'cover', 0, 50);
    expect(coverTopLeft.dw).toBe(800);
    expect(coverTopLeft.dh).toBe(400);
    expect(coverTopLeft.dx).toBe(0);

    const coverRight = computeMediaFrameRect(1600, 800, 0, 0, 400, 400, 'cover', 100, 50);
    expect(coverRight.dx).toBe(-400);

    const containBottom = computeMediaFrameRect(1600, 800, 0, 0, 400, 400, 'contain', 50, 100);
    expect(containBottom.dw).toBe(400);
    expect(containBottom.dh).toBe(200);
    expect(containBottom.dy).toBe(200);
  });

  it('supports Single-Stage Motion Mode: off-stage cards, linear/eased property keyframes, outer-margin smart snapping, Snap to Bento, and Stage Templates', () => {
    // 1. Easing curves start cleanly at 0 and end at 1
    for (const easing of ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'spring'] as const) {
      expect(evaluateStageEasing(easing, 0)).toBe(0);
      expect(evaluateStageEasing(easing, 1)).toBe(1);
    }
    expect(evaluateStageEasing('linear', 0.5)).toBeCloseTo(0.5, 4);
    expect(evaluateStageEasing('ease-in', 0.5)).toBeLessThan(0.5);
    expect(evaluateStageEasing('ease-out', 0.5)).toBeGreaterThan(0.5);

    // 2. Smart outer-margin snapping maintains outer border cleanly while leaving inner space free
    const snappedToOuterMargin = computeSmartSnapRect(
      { left: 38, top: 26, width: 400, height: 300 },
      [],
      1440,
      900,
      32,
      16,
      true,
      'move',
      12
    );
    expect(snappedToOuterMargin.rect.left).toBe(32);
    expect(snappedToOuterMargin.rect.top).toBe(32);
    expect(snappedToOuterMargin.guides.some((g) => g.kind === 'margin')).toBe(true);

    // When Snap to Grid is unchecked, exact free coordinates are preserved
    const unsnapped = computeSmartSnapRect(
      { left: 38, top: 26, width: 400, height: 300 },
      [],
      1440,
      900,
      32,
      16,
      false,
      'move',
      12
    );
    expect(unsnapped.rect.left).toBe(38);
    expect(unsnapped.rect.top).toBe(26);
    expect(unsnapped.guides).toHaveLength(0);

    // 3. Host Stage Mode: add off-stage card, animate onto stage via keyframe, preserve across theme toggle
    const host = new WebStudioHost({ startBlank: true });
    expect(host.getSnapshot().studioMode).toBe('stage');
    expect(host.getSnapshot().snapToGrid).toBe(true);
    expect(host.getSnapshot().snapToBento).toBe(false);

    const offCard = host.addFreeCard('left');
    expect(offCard.rect.left).toBeLessThan(0);
    const pose0 = evaluateCardAtTime(offCard, 0, 1440, 900);
    expect(pose0.isOnStage).toBe(false);

    // Move playhead to 1.2s and drag card onto stage -> auto-keyframes smoothly
    host.setStageTime(1.2);
    host.updateCardFreeTransform(
      offCard.id,
      { left: 32, top: 32, width: 520, height: 400 },
      { easing: 'ease-out', recordUndo: true }
    );
    const updatedCard = host.getSnapshot().cards.find((c) => c.id === offCard.id)!;
    expect(updatedCard.keyframes?.length).toBe(2);

    const midPose = evaluateCardAtTime(updatedCard, 0.6, 1440, 900);
    expect(midPose.x).toBeGreaterThan(pose0.x);
    expect(midPose.x).toBeLessThan(32);

    const landPose = evaluateCardAtTime(updatedCard, 1.2, 1440, 900);
    expect(landPose.isOnStage).toBe(true);
    expect(landPose.x).toBe(32);

    // 4. All 3 Single-Stage Motion Templates (including Full-Bleed Marquee) load cleanly onto 1 Artboard
    expect(STAGE_MOTION_TEMPLATES).toHaveLength(3);
    for (const tpl of STAGE_MOTION_TEMPLATES) {
      const res = host.applyStageTemplate(tpl);
      expect(res.isDark).toBe(tpl.isDark);
      const snap = host.getSnapshot();
      expect(snap.studioMode).toBe('stage');
      expect(snap.slides).toHaveLength(1);
      expect(snap.cards.length).toBe(tpl.cards.length);
      expect(snap.cards.every((c) => (c.keyframes?.length ?? 0) >= 2)).toBe(true);
    }

    // 5. Switching to Boards mode preserves multi-artboard capability cleanly
    host.setStudioMode('boards');
    expect(host.getSnapshot().studioMode).toBe('boards');
  });

  it('supports Stage Polish (Stagger, Marquee, Outer-Margin Align, Duplicate, Live Roundness) and Brand Ingestion -> Bento Brand Guidelines', () => {
    // 1. Brand Ingestion parses Markdown / CSS brand briefs accurately
    const editorialKit = parseBrandDocument(SAMPLE_BRAND_DOCUMENTS[0]!.document);
    expect(editorialKit.brandName).toBe('Atelier Nord');
    expect(editorialKit.primaryHex).toBe('#059669');
    expect(editorialKit.fontPairing).toBe('editorial');
    expect(editorialKit.outerMargin).toBe(36);
    expect(editorialKit.isDark).toBe(false);
    expect(editorialKit.guidelines.length).toBeGreaterThanOrEqual(3);

    const darkTechKit = parseBrandDocument(SAMPLE_BRAND_DOCUMENTS[1]!.document);
    expect(darkTechKit.brandName).toBe('Kinetix AI');
    expect(darkTechKit.primaryHex).toBe('#6366F1');
    expect(darkTechKit.isDark).toBe(true);
    expect(darkTechKit.fontPairing).toBe('tech');

    // 2. Multi-swatch palette extraction from RGBA image pixels
    const sampleRgba = [
      // Cobalt pixels
      37, 99, 235, 255, 37, 99, 235, 255, 37, 99, 235, 255,
      // Emerald secondary pixels
      16, 185, 129, 255, 16, 185, 129, 255,
      // Light background pixels
      245, 246, 250, 255, 245, 246, 250, 255,
    ];
    const extracted = extractBrandPaletteFromRgba(sampleRgba);
    expect(extracted.primaryHex).toMatch(/^#[0-9A-F]{6}$/);
    expect(extracted.secondaryHex).toMatch(/^#[0-9A-F]{6}$/);
    expect(extracted.primaryHex).not.toBe(extracted.secondaryHex);

    // 3. Generate complete 6-card Bento Brand Guidelines from ingested BrandKit
    const host = new WebStudioHost({ startBlank: true });
    const applied = host.applyBrandKit(
      { ...editorialKit, logoDataUrl: 'data:image/png;base64,LOGO123' },
      { generateGuidelinesBento: true, animateEntrance: true }
    );
    expect(applied.isDark).toBe(false);
    const snap = host.getSnapshot();
    expect(snap.cards).toHaveLength(6);
    expect(snap.canvasPadding).toBe(36);
    expect(snap.brandAccentHex).toBe('#059669');
    expect(snap.cards.some((c) => c.blockType === 'palette')).toBe(true);
    expect(snap.cards.some((c) => c.blockType === 'typography')).toBe(true);
    const logoCard = snap.cards.find((c) => c.blockType === 'logo');
    expect(logoCard?.imageDataUrl).toBe('data:image/png;base64,LOGO123');

    // 4. Stage Polish: Stagger, Marquee, Outer-Margin Align, Duplicate & live Roundness
    host.staggerStageCards(0.2);
    const afterStagger = host.getSnapshot();
    expect(afterStagger.stagePlaying).toBe(true);
    expect(afterStagger.cards[1]!.keyframes![0]!.timeSec).toBeGreaterThanOrEqual(
      afterStagger.cards[0]!.keyframes![0]!.timeSec
    );

    const firstCardId = afterStagger.cards[0]!.id;
    host.alignStageCard(firstCardId, 'left');
    const alignedCard = host.getSnapshot().cards.find((c) => c.id === firstCardId)!;
    expect(alignedCard.keyframes![0]!.x).toBe(36); // aligned to Outer Margin!

    const dup = host.duplicateStageCard(firstCardId);
    expect(dup).not.toBeNull();
    expect(host.getSnapshot().cards).toHaveLength(7);

    // Live Roundness slider updates free duplicated Stage cards too!
    host.setRadius(24, true);
    const dupAfterRadius = host.getSnapshot().cards.find((c) => c.id === dup!.id)!;
    expect(dupAfterRadius.cornerAdjustment).toBeGreaterThan(0);

    // 1-Click Marquee converts cards into linear scrolling strip
    host.applyStageMarqueeRow();
    const afterMarquee = host.getSnapshot();
    const lastCard = afterMarquee.cards[afterMarquee.cards.length - 1]!;
    expect(lastCard.keyframes).toHaveLength(2);
    expect(lastCard.keyframes![1]!.easing).toBe('linear');
    expect(lastCard.keyframes![1]!.x).toBeLessThan(lastCard.keyframes![0]!.x);

    // 5. Stage keyframe animations export into React + Framer Motion (.tsx)
    const stageTsx = exportToReactFramerMotion(afterMarquee);
    expect(stageTsx).toContain('initial={{');
    expect(stageTsx).toContain('transition={{');
  });

  it('supports Placeholder cards (image, video, frameless mockup), 3-Board Brand Book, and Brand card SVG/HTML/React/PPTX export parity', async () => {
    const kit = parseBrandDocument(SAMPLE_BRAND_DOCUMENTS[0]!.document);
    const host = new WebStudioHost({ startBlank: true });

    // 1. 3-Board Brand Book creates 3 linked boards with clickable Image, Mockup & Video placeholders
    const bookRes = host.applyBrandBook(kit);
    expect(bookRes.isDark).toBe(false);
    const bookSnap = host.getSnapshot();
    expect(bookSnap.studioMode).toBe('boards');
    expect(bookSnap.slides).toHaveLength(3);
    expect(bookSnap.connectors).toHaveLength(2);
    expect(bookSnap.connectors[0]!.syncTheme).toBe(true);

    const allBookSnaps = host.getAllSlideSnapshots();
    const allBlockTypes = new Set(allBookSnaps.flatMap((s) => s.cards.map((c) => c.blockType)));
    expect(allBlockTypes.has('palette')).toBe(true);
    expect(allBlockTypes.has('typography')).toBe(true);
    expect(allBlockTypes.has('logo')).toBe(true);
    expect(allBlockTypes.has('image')).toBe(true);
    expect(allBlockTypes.has('mockup')).toBe(true);
    expect(allBlockTypes.has('video')).toBe(true);

    // 2. Brand cards (Board 2: Palette + Typography; Board 1: Logo) export cleanly to SVG, HTML, React & PPTX
    const board2Snap = allBookSnaps[1]!;
    const svg = exportToSvg(board2Snap);
    expect(svg).toContain('#059669');
    expect(svg).toContain('Aa Bb Cc');

    const html = exportToHtmlTailwind(board2Snap);
    expect(html).toContain('#059669');
    expect(html).toContain('Aa Bb Cc');

    const tsx = exportToReactFramerMotion(board2Snap);
    expect(tsx).toContain('#059669');
    expect(tsx).toContain('Aa Bb Cc');

    const pptxBytes = await exportDeckToPptxBytes(allBookSnaps);
    expect(pptxBytes.length).toBeGreaterThan(2000);
  });

  it('builds and imports all 4 Flagship Real-Asset .mosaika Showcase Projects with zero card overlaps', () => {
    expect(FEATURED_PROJECTS).toHaveLength(4);

    for (const proj of FEATURED_PROJECTS) {
      expect(proj.previewImage.startsWith('data:image/'), `${proj.id} previewImage`).toBe(true);
      const raw = buildFeaturedProjectJson(proj.id);
      expect(raw, `${proj.id} should serialize to .mosaika JSON`).not.toBeNull();
      const parsed = JSON.parse(raw!);
      expect(parsed.schema).toBe('mosaika-workspace/1.0');

      const host = new WebStudioHost({ startBlank: true, disablePersistence: true });
      expect(host.importWorkspaceJson(raw!), `${proj.id} should import cleanly`).toBe(true);

      const snap = host.getSnapshot();
      expect(snap.studioMode, `${proj.id} studioMode`).toBe(proj.mode);
      expect(snap.isDarkTheme, `${proj.id} isDarkTheme`).toBe(proj.isDark);
      expect(snap.slides, `${proj.id} slide count`).toHaveLength(proj.boardCount);

      const allSlideSnaps = host.getAllSlideSnapshots();
      const totalCards = allSlideSnaps.reduce((acc, s) => acc + s.cards.length, 0);
      expect(totalCards, `${proj.id} total cards`).toBe(proj.cardCount);

      const cardsWithImages = allSlideSnaps
        .flatMap((s) => s.cards)
        .filter((c) => Boolean(c.imageDataUrl) || (c.images?.length ?? 0) > 0);
      expect(cardsWithImages.length, `${proj.id} real embedded media cards`).toBeGreaterThanOrEqual(3);

      for (const slideSnap of allSlideSnaps) {
        const boardTitle = slideSnap.slides[slideSnap.activeSlideIndex]?.title ?? slideSnap.presetId;
        expect(slideSnap.cards.length, `${proj.id} (${boardTitle}) cards`).toBeGreaterThan(0);

        const boxes = slideSnap.cards.map((c) => {
          if (proj.mode === 'stage' && c.keyframes && c.keyframes.length > 0) {
            const pose = evaluateCardAtTime(
              c,
              2.0,
              slideSnap.canvasWidth,
              slideSnap.canvasHeight
            );
            return {
              id: c.id,
              left: pose.x,
              top: pose.y,
              width: pose.width,
              height: pose.height,
            };
          }
          return {
            id: c.id,
            left: c.rect.left,
            top: c.rect.top,
            width: c.rect.width,
            height: c.rect.height,
          };
        });

        for (let i = 0; i < boxes.length; i++) {
          const a = boxes[i]!;
          for (let j = i + 1; j < boxes.length; j++) {
            const b = boxes[j]!;
            const overlapX = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
            const overlapY = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
            expect(
              overlapX > 1 && overlapY > 1,
              `${proj.id} card overlap between ${a.id} and ${b.id} (${overlapX.toFixed(1)}x${overlapY.toFixed(1)})`
            ).toBe(false);
          }
        }
      }
    }
  });

  it('preserves full .mosaika round-trip fidelity & image/PPTX/React export across SORA, KORO, VELORA, and AETHER', async () => {
    // 1. SORA Acoustic launch reel: keyframes, custom durations, snap options, embedded photos & iPhone mockup
    const soraRaw = buildFeaturedProjectJson('sora-s1-launch-reel')!;
    const soraHost = new WebStudioHost({ startBlank: true, disablePersistence: true });
    expect(soraHost.importWorkspaceJson(soraRaw)).toBe(true);
    soraHost.setSnapOptions({ snapToGrid: false, snapToBento: true });
    const soraBefore = soraHost.getSnapshot();
    expect(soraBefore.stageDurationSec).toBe(7);
    expect(soraBefore.cards.reduce((n, c) => n + (c.keyframes?.length ?? 0), 0)).toBeGreaterThanOrEqual(10);

    const soraRtHost = new WebStudioHost({ startBlank: true, disablePersistence: true });
    expect(soraRtHost.importWorkspaceJson(soraHost.exportWorkspaceJson())).toBe(true);
    const soraAfter = soraRtHost.getSnapshot();
    expect(soraAfter.studioMode).toBe('stage');
    expect(soraAfter.isDarkTheme).toBe(true);
    expect(soraAfter.stageDurationSec).toBe(7);
    expect(soraAfter.snapToGrid).toBe(false);
    expect(soraAfter.snapToBento).toBe(true);
    expect(soraAfter.brandKit.brandName).toBe('SORA Acoustic');
    expect(soraAfter.cards.find((c) => c.blockType === 'mockup')?.widgetVariant).toBe('iphone');
    expect(soraAfter.cards.find((c) => c.blockType === 'mockup')?.imageDataUrl).toContain('data:image/jpeg;base64,');

    // 2. KORO Botanical Brand Book: 3 boards, custom PNG emblem, photography slideshow, SVG/HTML/PPTX export
    const koroRaw = buildFeaturedProjectJson('koro-botanical-brand-book')!;
    const koroHost = new WebStudioHost({ startBlank: true, disablePersistence: true });
    expect(koroHost.importWorkspaceJson(koroRaw)).toBe(true);
    const koroRtHost = new WebStudioHost({ startBlank: true, disablePersistence: true });
    expect(koroRtHost.importWorkspaceJson(koroHost.exportWorkspaceJson())).toBe(true);
    const koroSnap = koroRtHost.getSnapshot();
    expect(koroSnap.studioMode).toBe('boards');
    expect(koroSnap.isDarkTheme).toBe(false);
    expect(koroSnap.slides).toHaveLength(3);
    expect(koroSnap.connectors).toHaveLength(2);
    expect(koroSnap.brandKit.brandName).toBe('KŌRO Botanical');
    expect(koroSnap.brandKit.logoDataUrl).toContain('data:image/png;base64,');
    const koroLogoCard = koroSnap.cards.find((c) => c.blockType === 'logo');
    expect(koroLogoCard?.imageDataUrl).toContain('data:image/png;base64,');

    const koroAllSnaps = koroRtHost.getAllSlideSnapshots();
    const koroBoard1Svg = exportToSvg(koroAllSnaps[0]!);
    expect(koroBoard1Svg).toContain('data:image/jpeg;base64,');
    // Logo card image renders only inside its 1× clear-space frame, never duplicated as full-bleed bg
    expect(koroBoard1Svg.match(/data:image\/png;base64,/g)?.length ?? 0).toBe(1);
    expect(exportToHtmlTailwind(koroAllSnaps[1]!)).toContain('#1F2A24');
    const koroPptx = await exportDeckToPptxBytes(koroAllSnaps);
    expect(koroPptx.length).toBeGreaterThan(20000);

    // 3. VELORA Mobility Series B Deck: 3 slides, 2 sticky notes, 2 connectors, browser mockup, PPTX export
    const veloraRaw = buildFeaturedProjectJson('velora-series-b-deck')!;
    const veloraHost = new WebStudioHost({ startBlank: true, disablePersistence: true });
    expect(veloraHost.importWorkspaceJson(veloraRaw)).toBe(true);
    const veloraRtHost = new WebStudioHost({ startBlank: true, disablePersistence: true });
    expect(veloraRtHost.importWorkspaceJson(veloraHost.exportWorkspaceJson())).toBe(true);
    const veloraSnap = veloraRtHost.getSnapshot();
    expect(veloraSnap.studioMode).toBe('boards');
    expect(veloraSnap.slides).toHaveLength(3);
    expect(new Set(veloraSnap.slides.map((s) => s.id)).size).toBe(3);
    expect(veloraSnap.stickyNotes).toHaveLength(2);
    expect(veloraSnap.connectors).toHaveLength(2);
    expect(veloraSnap.brandKit.brandName).toBe('VELORA Mobility');
    const veloraAllSnaps = veloraRtHost.getAllSlideSnapshots();
    const veloraSvgs = veloraAllSnaps.map((snap, idx) => exportToSvg(snap, { idPrefix: `b${idx}-` }));
    const veloraIdLists = veloraSvgs.map((svg) =>
      Array.from(svg.matchAll(/\bid="([^"]+)"/g)).map((m) => m[1]!)
    );
    const combinedIds = veloraIdLists.flat();
    expect(combinedIds.length).toBeGreaterThan(15);
    expect(new Set(combinedIds).size).toBe(combinedIds.length);
    const veloraPptx = await exportDeckToPptxBytes(veloraAllSnaps);
    expect(veloraPptx.length).toBeGreaterThan(20000);

    // Ensure buildFeaturedProjectJson stays isolated even when localStorage has another multi-slide deck!
    const storageMap = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() {
        return storageMap.size;
      },
      clear: () => storageMap.clear(),
      getItem: (k: string) => storageMap.get(k) ?? null,
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
      removeItem: (k: string) => {
        storageMap.delete(k);
      },
      setItem: (k: string, v: string) => {
        storageMap.set(k, v);
      },
    });
    try {
      const koroActiveHost = new WebStudioHost({ startBlank: true });
      expect(koroActiveHost.importWorkspaceJson(koroRaw)).toBe(true);
      const isolatedVelora = JSON.parse(buildFeaturedProjectJson('velora-series-b-deck')!);
      expect(isolatedVelora.slides).toHaveLength(3);
      expect(new Set(isolatedVelora.slides.map((s: { id: string }) => s.id)).size).toBe(3);
    } finally {
      vi.unstubAllGlobals();
    }

    // 4. AETHER Studio Web Feature Bento: dark neo-glass stage, browser mockup, SDK code & React export
    const aetherRaw = buildFeaturedProjectJson('aether-3d-web-bento')!;
    const aetherHost = new WebStudioHost({ startBlank: true, disablePersistence: true });
    expect(aetherHost.importWorkspaceJson(aetherRaw)).toBe(true);
    const aetherSnap = aetherHost.getSnapshot();
    expect(aetherSnap.studioMode).toBe('stage');
    expect(aetherSnap.isDarkTheme).toBe(true);
    expect(aetherSnap.cards).toHaveLength(6);
    expect(aetherSnap.cards.find((c) => c.blockType === 'mockup')?.widgetVariant).toBe('browser');
    expect(exportToReactFramerMotion(aetherSnap)).toContain('@aether-3d/react');
  });
});

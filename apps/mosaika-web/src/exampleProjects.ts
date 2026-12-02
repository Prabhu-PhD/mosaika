import type { BrandKit } from './brandIngestion.js';
import { EXAMPLE_ASSETS } from './exampleAssets.js';
import type { StageMotionTemplate } from './stageTemplates.js';
import type { CardKeyframe, StageEasingId } from './stageTimeline.js';
import { WebStudioHost } from './studioHost.js';

export type ExampleProjectCategory =
  | 'Motion Video'
  | 'Brand Guidelines'
  | 'Presentation'
  | 'Web Layout';

export interface FeaturedMosaikaProject {
  id: string;
  filename: string;
  brandName: string;
  name: string;
  category: ExampleProjectCategory;
  mode: 'stage' | 'boards';
  description: string;
  highlights: readonly string[];
  accentHex: string;
  bgHex: string;
  isDark: boolean;
  boardCount: number;
  cardCount: number;
  previewImage: string;
  build: (host: WebStudioHost) => void;
}

function kf(
  timeSec: number,
  x: number,
  y: number,
  width: number,
  height: number,
  easing: StageEasingId = 'ease-out',
  opacity = 1,
  scale = 1,
  rotation = 0
): Omit<CardKeyframe, 'id'> {
  return { timeSec, x, y, width, height, opacity, scale, rotation, easing };
}

const SORA_STAGE_TEMPLATE: StageMotionTemplate = {
  id: 'launch-reveal',
  name: 'SORA Acoustic · S1 Launch',
  subtitle: 'Obsidian studio launch reel with keyframed photography & acoustic specs',
  badge: 'Motion Stage · 7s',
  durationSec: 7,
  canvasPresetId: 'web-hero',
  canvasWidth: 1440,
  canvasHeight: 900,
  outerMargin: 32,
  isDark: true,
  brandAccentHex: '#F97316',
  canvasBgHex: '#0A0B0E',
  backdrop: 'dusk',
  fontPairing: 'swiss',
  cards: [
    {
      slotId: 'slot_01',
      role: 'hero',
      kicker: 'FLAGSHIP AUDIO',
      text: 'Pure Acoustics.\nZero Noise.\nCustom 50mm beryllium drivers inside CNC-anodized titanium.',
      textAlign: 'bl',
      blockType: 'image',
      surfaceTreatment: 'solid',
      customFillHex: '#0A0B0E',
      keyframes: [
        kf(0, 32, 32, 560, 552, 'ease-out', 1, 1.05),
        kf(0.85, 32, 32, 560, 552, 'ease-out', 1, 1),
      ],
    },
    {
      slotId: 'slot_02',
      role: 'standard',
      kicker: 'ENGINEERING',
      text: '50mm Beryllium\nSub-0.08% harmonic distortion',
      textAlign: 'bl',
      blockType: 'image',
      surfaceTreatment: 'solid',
      customFillHex: '#12141C',
      keyframes: [
        kf(0.1, 608, -360, 400, 392, 'ease-out', 0, 0.94),
        kf(1.0, 608, 32, 400, 392, 'ease-out', 1, 1),
      ],
    },
    {
      slotId: 'slot_03',
      role: 'standard',
      kicker: 'ENDURANCE',
      text: '62 hrs\n+40% vs Gen 1\nLossless USB-C & Adaptive ANC',
      textAlign: 'tl',
      blockType: 'kpi',
      surfaceTreatment: 'mesh',
      customFillHex: '#EA580C',
      keyframes: [
        kf(0.2, 1520, 32, 384, 256, 'ease-out', 0, 0.94),
        kf(1.1, 1024, 32, 384, 256, 'ease-out', 1, 1),
      ],
    },
    {
      slotId: 'slot_04',
      role: 'standard',
      kicker: 'SORA STUDIO APP',
      text: 'Parametric EQ',
      textAlign: 'tl',
      blockType: 'mockup',
      widgetVariant: 'iphone',
      surfaceTreatment: 'solid',
      customFillHex: '#151821',
      keyframes: [
        kf(0.35, 1024, 960, 384, 564, 'ease-out', 0, 0.94),
        kf(1.25, 1024, 304, 384, 564, 'ease-out', 1, 1),
      ],
    },
    {
      slotId: 'slot_05',
      role: 'standard',
      kicker: 'ACOUSTIC LAB · ISO-11904',
      text: 'Active Noise Cancellation\nSORA S1 Reference | 48 dB\nStudio Pro Max | 39 dB\nAir Reference MK4 | 34 dB',
      textAlign: 'tl',
      blockType: 'compare',
      surfaceTreatment: 'solid',
      customFillHex: '#141720',
      keyframes: [
        kf(0.5, 608, 980, 400, 428, 'ease-out', 0, 0.94),
        kf(1.4, 608, 440, 400, 428, 'ease-out', 1, 1),
        kf(4.2, 608, 440, 400, 428, 'spring', 1, 1.03),
        kf(5.0, 608, 440, 400, 428, 'ease-out', 1, 1),
      ],
    },
    {
      slotId: 'slot_06',
      role: 'standard',
      kicker: 'INCL. TRAVEL CASE',
      text: 'Machined Aluminum Flight Case',
      textAlign: 'bl',
      blockType: 'image',
      surfaceTreatment: 'solid',
      customFillHex: '#14161D',
      keyframes: [
        kf(0.45, -620, 600, 560, 268, 'ease-out', 0, 0.94),
        kf(1.35, 32, 600, 560, 268, 'ease-out', 1, 1),
      ],
    },
  ],
};

const AETHER_WEB_STAGE_TEMPLATE: StageMotionTemplate = {
  id: 'modular-reflow',
  name: 'AETHER Studio · Web Feature Bento',
  subtitle: 'Responsive dark WebGPU glass bento with 3D renders, SDK code & telemetry',
  badge: 'Web Layout · 6 cards',
  durationSec: 6,
  canvasPresetId: 'web-hero',
  canvasWidth: 1440,
  canvasHeight: 900,
  outerMargin: 32,
  isDark: true,
  brandAccentHex: '#6366F1',
  canvasBgHex: '#090B10',
  backdrop: 'dusk',
  fontPairing: 'tech',
  cards: [
    {
      slotId: 'slot_01',
      role: 'hero',
      kicker: 'WEBGPU 3D ENGINE',
      text: 'Spatial Shaders.\nInstant Render.\nReal-time refractive glass, dispersion & caustics in every browser.',
      textAlign: 'bl',
      blockType: 'image',
      surfaceTreatment: 'solid',
      customFillHex: '#0A0D16',
      keyframes: [kf(0, 32, 32, 560, 520, 'ease-out', 1, 1)],
    },
    {
      slotId: 'slot_02',
      role: 'standard',
      kicker: 'LIVE NODE VIEWPORT',
      text: 'Aether Cloud Studio',
      textAlign: 'tl',
      blockType: 'mockup',
      widgetVariant: 'browser',
      surfaceTreatment: 'glass',
      customFillHex: '#131622',
      keyframes: [kf(0, 608, 32, 800, 420, 'ease-out', 1, 1)],
    },
    {
      slotId: 'slot_03',
      role: 'standard',
      kicker: 'PBR SHADER PRESETS',
      text: '140+ Physically Based Materials\nChrome, Opal Glass, Obsidian & Volumetrics',
      textAlign: 'bl',
      blockType: 'image',
      surfaceTreatment: 'solid',
      customFillHex: '#0E1019',
      keyframes: [kf(0, 32, 568, 560, 300, 'ease-out', 1, 1)],
    },
    {
      slotId: 'slot_04',
      role: 'standard',
      kicker: 'DROP-IN REACT SDK',
      text: 'Install in 10 Seconds\npnpm add @aether-3d/react\n<AetherStage ior={1.48} caustics />\n// 18 kB gzipped · WebGPU + WebGL2',
      textAlign: 'tl',
      blockType: 'code',
      surfaceTreatment: 'glass',
      customFillHex: '#111420',
      keyframes: [kf(0, 608, 468, 432, 400, 'ease-out', 1, 1)],
    },
    {
      slotId: 'slot_05',
      role: 'standard',
      kicker: 'FRAME BUDGET',
      text: '0.8ms\n120 fps\nZero-latency interactive raytracing',
      textAlign: 'tl',
      blockType: 'kpi',
      surfaceTreatment: 'mesh',
      customFillHex: '#4F46E5',
      keyframes: [kf(0, 1056, 468, 352, 192, 'ease-out', 1, 1)],
    },
    {
      slotId: 'slot_06',
      role: 'standard',
      kicker: 'DESIGN ENGINEERS',
      text: '68,000+ Creators\n4.95 / 5\nPowering SaaS launches worldwide',
      textAlign: 'tl',
      blockType: 'proof',
      surfaceTreatment: 'glass',
      customFillHex: '#131622',
      keyframes: [kf(0, 1056, 676, 352, 192, 'ease-out', 1, 1)],
    },
  ],
};

/**
 * 4 Flagship Art-Directed `.mosaika` Showcase Projects:
 * Each showcases a distinct brand, photographic imagery, realistic specs/copy, and a core Mosaika workflow.
 */
export const FEATURED_PROJECTS: readonly FeaturedMosaikaProject[] = [
  {
    id: 'sora-s1-launch-reel',
    filename: 'sora-s1-launch-reel.mosaika',
    brandName: 'SORA Acoustic',
    name: 'SORA Acoustic · S1 Headphones Launch',
    category: 'Motion Video',
    mode: 'stage',
    description:
      'Dark obsidian launch choreography featuring bespoke product & driver macro photography, custom iPhone EQ app screen, 62 hr amber KPI & ANC acoustic benchmarks.',
    highlights: ['6s–7s Stage reel', '4 product visuals', 'iPhone mockup + 4K MP4'],
    accentHex: '#F97316',
    bgHex: '#0A0B0E',
    isDark: true,
    boardCount: 1,
    cardCount: 6,
    previewImage: EXAMPLE_ASSETS.soraHeroHeadphones,
    build: (host) => {
      const soraKit: BrandKit = {
        brandName: 'SORA Acoustic',
        tagline: 'Reference Beryllium Audio Architecture',
        primaryHex: '#F97316',
        secondaryHex: '#EA580C',
        surfaceHex: '#0A0B0E',
        inkHex: '#F4F4F5',
        isDark: true,
        fontPairing: 'swiss',
        cornerStyle: 'squircle',
        outerMargin: 32,
        guidelines: [
          'Pair warm tungsten-amber highlights with matte volcanic slate',
          'Lead every launch canvas with 50mm acoustic engineering detail',
          'Balance crisp numeric endurance KPIs against negative space',
        ],
        voiceQuote: 'Silence is the canvas — every harmonic nuance earns its space.',
      };
      host.applyBrandKit(soraKit);
      host.applyStageTemplate(SORA_STAGE_TEMPLATE);

      const cards = host.getSnapshot().cards;
      const bySlot = new Map(cards.map((c) => [c.slotId, c.id]));
      const c1 = bySlot.get('slot_01');
      const c2 = bySlot.get('slot_02');
      const c4 = bySlot.get('slot_04');
      const c6 = bySlot.get('slot_06');
      if (c1) host.setCardImageDataUrl(c1, EXAMPLE_ASSETS.soraHeroHeadphones, true);
      if (c2) host.setCardImageDataUrl(c2, EXAMPLE_ASSETS.soraDriverMacro, true);
      if (c4) host.setCardImageDataUrl(c4, EXAMPLE_ASSETS.soraAppEq, false);
      if (c6) host.setCardImageDataUrl(c6, EXAMPLE_ASSETS.soraCaseLifestyle, true);

      host.renameSlide(0, 'SORA S1 · Launch Reel');
      host.selectCards([]);
    },
  },
  {
    id: 'koro-botanical-brand-book',
    filename: 'koro-botanical-brand-book.mosaika',
    brandName: 'KŌRO Botanical',
    name: 'KŌRO Botanical · Brand Guidelines Book',
    category: 'Brand Guidelines',
    mode: 'boards',
    description:
      'Kyoto × Copenhagen skincare brand book across 3 linked travertine boards — custom KŌRO vector emblem, botanical & flagship photography, color swatches, Instrument Serif type & scannable brand QR portal.',
    highlights: ['3 linked boards', 'Custom PNG emblem', 'Tactile photo & print specs'],
    accentHex: '#1F2A24',
    bgHex: '#F6F3EE',
    isDark: false,
    boardCount: 3,
    cardCount: 12,
    previewImage: EXAMPLE_ASSETS.koroBottleHero,
    build: (host) => {
      const koroKit: BrandKit = {
        brandName: 'KŌRO Botanical',
        tagline: 'Architectural Formulations from Kyoto & Copenhagen',
        primaryHex: '#1F2A24',
        secondaryHex: '#B4693E',
        surfaceHex: '#F6F3EE',
        inkHex: '#1C1917',
        isDark: false,
        fontPairing: 'editorial',
        cornerStyle: 'squircle',
        outerMargin: 36,
        logoDataUrl: EXAMPLE_ASSETS.koroLogo,
        guidelines: [
          'Frame raw botanical ingredients against porous travertine & oak',
          'Maintain 1× vessel clear-space margin around every KŌRO lockup',
          'Refillable frosted amber UV glass & unbleached stone paper only',
          'Never use glossy gradients — rely on matte linen, stone & daylight',
        ],
        voiceQuote:
          'Formulation is architecture in liquid form — slow-distilled, tactile, and unhurried.',
      };

      host.applyBrandBook(koroKit);

      // Board 1: 01 · Identity & Space
      host.selectSlide(0);
      host.renameSlide(0, '01 · Identity & Space');
      const b1 = host.getSnapshot().cards;
      if (b1[0]) {
        host.setCardBlockType(b1[0].id, 'image');
        host.setCardTextAlign(b1[0].id, 'bl');
        host.setCardKicker(b1[0].id, '01 · BRAND IDENTITY');
        host.updateCardText(
          b1[0].id,
          'KŌRO Botanical\nArchitectural formulations from Kyoto & Copenhagen.'
        );
        host.setCardImageDataUrl(b1[0].id, EXAMPLE_ASSETS.koroBottleHero, true);
      }
      if (b1[1]) {
        host.setCardKicker(b1[1].id, 'PRIMARY MARK · 1× GRID');
        host.updateCardText(
          b1[1].id,
          'KŌRO\nClear-Space 1× Margin Grid\nForest Pine #1F2A24 & Terracotta #B4693E'
        );
      }
      if (b1[2]) {
        host.setCardBlockType(b1[2].id, 'image');
        host.setCardTextAlign(b1[2].id, 'bl');
        host.setCardKicker(b1[2].id, 'FLAGSHIP ARCHITECTURE');
        host.updateCardText(
          b1[2].id,
          'Aoyama & Nordhavn\nRaw carved limestone & white oak shelves.'
        );
        host.setCardImageDataUrl(b1[2].id, EXAMPLE_ASSETS.koroStoreInterior, true);
      }
      if (b1[3]) {
        host.setCardBlockType(b1[3].id, 'quote');
        host.setCardKicker(b1[3].id, 'BRAND VOICE');
        host.setCardCustomStyle(b1[3].id, { customFillHex: '#B4693E' });
        host.updateCardText(
          b1[3].id,
          'Formulation is architecture in liquid form — slow-distilled, tactile, and unhurried.\nKenji Sato & Maja Lind · Founders'
        );
      }

      // Board 2: 02 · Color & Typography
      host.selectSlide(1);
      host.renameSlide(1, '02 · Color & Typography');
      const b2 = host.getSnapshot().cards;
      if (b2[0]) {
        host.setCardBlockType(b2[0].id, 'palette');
        host.setCardKicker(b2[0].id, '02 · MATERIAL PALETTE');
        host.updateCardText(
          b2[0].id,
          'Color System\nForest Pine|#1F2A24\nTerracotta|#B4693E\nWarm Linen|#F6F3EE\nTravertine|#DDD5C9\nDeep Ink|#1C1917'
        );
      }
      if (b2[1]) {
        host.setCardBlockType(b2[1].id, 'typography');
        host.setCardKicker(b2[1].id, 'TYPE HIERARCHY');
        host.updateCardText(
          b2[1].id,
          'Typography Specimen\nInstrument Serif + Inter\nAa Bb Cc\nDisplay 52pt · Headline 24pt · Body 15pt'
        );
      }
      if (b2[2]) {
        host.setCardBlockType(b2[2].id, 'image');
        host.setCardTextAlign(b2[2].id, 'bl');
        host.setCardKicker(b2[2].id, 'RAW BOTANICALS');
        host.updateCardText(
          b2[2].id,
          'Cold-Pressed Hinoki\nSteam-distilled Japanese cedar & camellia oil.'
        );
        host.setCardImageDataUrl(b2[2].id, EXAMPLE_ASSETS.koroTextureBotanical, true);
      }
      if (b2[3]) {
        host.setCardBlockType(b2[3].id, 'checklist');
        host.setCardKicker(b2[3].id, 'ART DIRECTION RULES');
        host.updateCardText(
          b2[3].id,
          'Brand Usage Rules\nRaw travertine & stone textures only\nMaintain 1× vessel logo clear space\nRefillable frosted amber UV glass\nUnbleached FSC stone paper labels'
        );
      }

      // Board 3: 03 · Packaging & Retail
      host.selectSlide(2);
      host.renameSlide(2, '03 · Packaging & Retail');
      const b3 = host.getSnapshot().cards;
      if (b3[0]) {
        host.setCardBlockType(b3[0].id, 'slideshow');
        host.setCardTextAlign(b3[0].id, 'bl');
        host.setCardKicker(b3[0].id, '03 · PACKAGING SYSTEM');
        host.updateCardText(
          b3[0].id,
          'Refillable Stone Paper\nBlind-debossed fluted cartons & frosted UV amber glass.'
        );
        host.addCardImages(
          b3[0].id,
          [EXAMPLE_ASSETS.koroPackagingFlatlay, EXAMPLE_ASSETS.koroBottleHero],
          true
        );
      }
      if (b3[1]) {
        host.setCardBlockType(b3[1].id, 'kpi');
        host.setCardKicker(b3[1].id, 'SUSTAINABILITY SPEC');
        host.setCardSurfaceTreatment(b3[1].id, 'mesh');
        host.setCardCustomStyle(b3[1].id, { customFillHex: '#1F2A24' });
        host.updateCardText(
          b3[1].id,
          '98.4%\nPlastic-Free\nRecycled Amber Glass & FSC Stone Paper'
        );
      }
      if (b3[2]) {
        host.setCardBlockType(b3[2].id, 'tags');
        host.setCardKicker(b3[2].id, 'DELIVERABLE SUITE');
        host.updateCardText(
          b3[2].id,
          'Brand Touchpoints\nSerum Dropper 30ml, Refill Pouch, Kyoto Flagship, Tactile Lookbook, Packaging Dielines, Press Kit'
        );
      }
      if (b3[3]) {
        host.setCardBlockType(b3[3].id, 'qr');
        host.setCardKicker(b3[3].id, 'DIGITAL ASSET PORTAL');
        host.updateCardText(
          b3[3].id,
          'https://koro-botanical.example/brand\nScan for vector logos & packaging dielines'
        );
      }

      host.selectSlide(0);
      host.selectCards([]);
    },
  },
  {
    id: 'velora-series-b-deck',
    filename: 'velora-series-b-deck.mosaika',
    brandName: 'VELORA Mobility',
    name: 'VELORA Mobility · Series B Investor Deck',
    category: 'Presentation',
    mode: 'boards',
    description:
      'Executive 3-slide electric mobility pitch deck featuring studio e-bike photography, live Fleet OS telemetry dashboard, ARR bar chart, EV range comparison & Presenter Sticky Notes.',
    highlights: ['3 linked slides', 'Live Fleet OS mockup', 'PPTX & Presenter notes'],
    accentHex: '#1D4ED8',
    bgHex: '#F8FAFC',
    isDark: false,
    boardCount: 3,
    cardCount: 12,
    previewImage: EXAMPLE_ASSETS.veloraEbikeHero,
    build: (host) => {
      const veloraKit: BrandKit = {
        brandName: 'VELORA Mobility',
        tagline: 'Connected Lightweight Electric Commuters for Europe',
        primaryHex: '#1D4ED8',
        secondaryHex: '#059669',
        surfaceHex: '#F8FAFC',
        inkHex: '#0F172A',
        isDark: false,
        fontPairing: 'swiss',
        cornerStyle: 'squircle',
        outerMargin: 36,
        guidelines: [
          'Lead investor slides with crisp studio hardware on architectural concrete',
          'Pair cobalt #1D4ED8 metric cards with clean white comparative charts',
          'Use Presenter Sticky Notes outside artboards for narrative cues',
        ],
        voiceQuote: 'Moving European cities at half the weight and double the range.',
      };

      host.resetToStarter();
      host.applyBrandKit(veloraKit);
      host.setStudioMode('boards');
      host.setTheme(false);
      host.setBackdrop('paper');
      host.setCanvasBg('#F8FAFC');
      host.setBrandAccent('#1D4ED8');
      host.setFontPairing('swiss');
      host.setCanvasDimensions(1440, 900, 36);
      host.setBoxCount(4, false);
      host.setGutter(16, false);
      host.setRadius(20, false);

      // Slide 1: 01 · Velora One
      host.renameSlide(0, '01 · Velora One');
      const s1 = host.getSnapshot().cards;
      if (s1[0]) {
        host.setCardBlockType(s1[0].id, 'image');
        host.setCardTextAlign(s1[0].id, 'bl');
        host.setCardKicker(s1[0].id, 'SERIES B INVESTOR DECK · 2026');
        host.updateCardText(
          s1[0].id,
          'Velora Mobility\n14.2 kg connected urban e-bikes engineered for European cities.'
        );
        host.setCardImageDataUrl(s1[0].id, EXAMPLE_ASSETS.veloraEbikeHero, true);
      }
      if (s1[1]) {
        host.setCardBlockType(s1[1].id, 'kpi');
        host.setCardSurfaceTreatment(s1[1].id, 'mesh');
        host.setCardCustomStyle(s1[1].id, { customFillHex: '#1D4ED8' });
        host.setCardKicker(s1[1].id, 'ANNUAL RECURRING REVENUE');
        host.updateCardText(
          s1[1].id,
          '$18.4M\n+212% YoY\nHardware + Connected Fleet OS Subscriptions'
        );
      }
      if (s1[2]) {
        host.setCardBlockType(s1[2].id, 'kpi');
        host.setCardCustomStyle(s1[2].id, { customFillHex: '#0F172A' });
        host.setCardKicker(s1[2].id, 'ACTIVE RIDERS');
        host.updateCardText(
          s1[2].id,
          '42,800\n14 EU Cities\nAvg 18.4 km daily commute distance'
        );
      }
      if (s1[3]) {
        host.setCardBlockType(s1[3].id, 'proof');
        host.setCardKicker(s1[3].id, 'RIDER SATISFACTION');
        host.updateCardText(
          s1[3].id,
          '4,200+ Verified Owners\n4.9 / 5\nTop-rated urban e-bike across Amsterdam, Berlin & Copenhagen'
        );
      }

      // Slide 2: 02 · Velocity & Fleet OS
      host.addConnectedScene();
      host.selectSlide(1);
      host.renameSlide(1, '02 · Velocity & Fleet OS');
      host.setBoxCount(4, false);
      const s2 = host.getSnapshot().cards;
      if (s2[0]) {
        host.setCardBlockType(s2[0].id, 'mockup');
        host.setCardWidgetVariant(s2[0].id, 'browser');
        host.setCardCustomStyle(s2[0].id, { customFillHex: '#0F172A' });
        host.setCardKicker(s2[0].id, 'CONNECTED TELEMETRY');
        host.updateCardText(
          s2[0].id,
          'Velora Fleet OS\nReal-time route optimization, battery diagnostics & OTA firmware.'
        );
        host.setCardImageDataUrl(s2[0].id, EXAMPLE_ASSETS.veloraDashboardUi, false);
      }
      if (s2[1]) {
        host.setCardBlockType(s2[1].id, 'chart');
        host.setCardWidgetVariant(s2[1].id, 'bars');
        host.setCardKicker(s2[1].id, 'QUARTERLY REVENUE ($M)');
        host.updateCardText(s2[1].id, 'Recurring Traction\n+3.1x in 6Q\n2.1, 3.8, 6.2, 9.4, 13.8, 18.4');
      }
      if (s2[2]) {
        host.setCardBlockType(s2[2].id, 'compare');
        host.setCardKicker(s2[2].id, 'INDEPENDENT LAB TEST');
        host.updateCardText(
          s2[2].id,
          'City Range Benchmark\nVelora One (14.2 kg) | 145 km\nUrban E-Pro | 95 km\nCity Glide S | 78 km'
        );
      }
      if (s2[3]) {
        host.setCardBlockType(s2[3].id, 'kpi');
        host.setCardSurfaceTreatment(s2[3].id, 'mesh');
        host.setCardCustomStyle(s2[3].id, { customFillHex: '#059669' });
        host.setCardKicker(s2[3].id, 'UNIT ECONOMICS');
        host.updateCardText(
          s2[3].id,
          '54.2%\n+9.4 pts YoY\nBlended Gross Margin Across Direct & Fleet'
        );
      }

      // Slide 3: 03 · $35M Series B Ask
      host.addConnectedScene();
      host.selectSlide(2);
      host.renameSlide(2, '03 · $35M Series B');
      host.setBoxCount(4, false);
      const s3 = host.getSnapshot().cards;
      if (s3[0]) {
        host.setCardBlockType(s3[0].id, 'image');
        host.setCardTextAlign(s3[0].id, 'bl');
        host.setCardKicker(s3[0].id, 'URBAN ADOPTION');
        host.updateCardText(
          s3[0].id,
          'Built for Every City Block\nFlagship showrooms opening in Paris, London, Munich & Zurich.'
        );
        host.setCardImageDataUrl(s3[0].id, EXAMPLE_ASSETS.veloraRiderCity, true);
      }
      if (s3[1]) {
        host.setCardBlockType(s3[1].id, 'kpi');
        host.setCardSurfaceTreatment(s3[1].id, 'mesh');
        host.setCardCustomStyle(s3[1].id, { customFillHex: '#1D4ED8' });
        host.setCardKicker(s3[1].id, 'SERIES B ROUND');
        host.updateCardText(
          s3[1].id,
          '$35.0M\nLead Committed\n24-Month Runway to Full EBITDA+'
        );
      }
      if (s3[2]) {
        host.setCardBlockType(s3[2].id, 'checklist');
        host.setCardKicker(s3[2].id, 'CAPITAL ALLOCATION');
        host.updateCardText(
          s3[2].id,
          'Use of Funds\nScale automated Lisbon assembly hub\nExpand Velora Fleet OS B2B leasing\nOpen 8 flagship European retail spaces\nZero-cobalt LFP battery Gen 2 R&D'
        );
      }
      if (s3[3]) {
        host.setCardBlockType(s3[3].id, 'tags');
        host.setCardKicker(s3[3].id, '2026 EXPANSION');
        host.updateCardText(
          s3[3].id,
          'Priority Markets\nAmsterdam, Copenhagen, Berlin, Paris, London, Zurich, Stockholm, Oslo'
        );
      }

      host.autoLinkStoryboard();
      host.selectSlide(0);
      host.addStickyNote(
        40,
        -245,
        'butter',
        'Presenter Cue:\nClick Present to step smoothly across all 3 boards, or Export to PowerPoint for an editable .pptx deck.'
      );
      host.addStickyNote(
        1680,
        -245,
        'mint',
        '## $18.4M ARR (+212% YoY)\nFleet OS net dollar retention reached 134% across B2B logistics partners.'
      );
      host.setMotionPlaying(false);
      host.selectCards([]);
    },
  },
  {
    id: 'aether-3d-web-bento',
    filename: 'aether-3d-web-bento.mosaika',
    brandName: 'AETHER Studio',
    name: 'AETHER Studio · Interactive Web Feature Bento',
    category: 'Web Layout',
    mode: 'stage',
    description:
      'Dark neo-glass SaaS feature grid combining a 3D refractive sculpture, live WebGPU browser editor screenshot, PBR material spheres, React SDK code snippet & 390px mobile preview support.',
    highlights: ['React + Tailwind export', '390px mobile ready', 'Live Browser viewport'],
    accentHex: '#6366F1',
    bgHex: '#090B10',
    isDark: true,
    boardCount: 1,
    cardCount: 6,
    previewImage: EXAMPLE_ASSETS.aether3dSculpture,
    build: (host) => {
      const aetherKit: BrandKit = {
        brandName: 'AETHER Studio',
        tagline: 'Real-Time WebGPU Refractive 3D Engine',
        primaryHex: '#6366F1',
        secondaryHex: '#38BDF8',
        surfaceHex: '#090B10',
        inkHex: '#F4F4F5',
        isDark: true,
        fontPairing: 'tech',
        cornerStyle: 'squircle',
        outerMargin: 32,
        guidelines: [
          'Showcase refractive glass & specular PBR geometry against deep obsidian',
          'Combine live viewport browser mockups with copy-pasteable React SDK blocks',
          'Test responsive vertical stacking at 390px Mobile Preview before React export',
        ],
        voiceQuote: 'Cinema-grade optics running natively at 120 frames per second in any tab.',
      };
      host.applyBrandKit(aetherKit);
      host.applyStageTemplate(AETHER_WEB_STAGE_TEMPLATE);

      const cards = host.getSnapshot().cards;
      const bySlot = new Map(cards.map((c) => [c.slotId, c.id]));
      const c1 = bySlot.get('slot_01');
      const c2 = bySlot.get('slot_02');
      const c3 = bySlot.get('slot_03');
      if (c1) host.setCardImageDataUrl(c1, EXAMPLE_ASSETS.aether3dSculpture, true);
      if (c2) host.setCardImageDataUrl(c2, EXAMPLE_ASSETS.aetherViewportUi, false);
      if (c3) host.setCardImageDataUrl(c3, EXAMPLE_ASSETS.aetherMaterialsGrid, true);

      host.setHoverMode('lift');
      host.setStagePlaying(false);
      host.renameSlide(0, 'AETHER · Web Hero Bento');
      host.selectCards([]);
    },
  },
];

/**
 * Generates a self-contained portable `.mosaika` project JSON string for any Featured Example Project
 * without mutating the active browser's localStorage.
 */
export function buildFeaturedProjectJson(projectId: string): string | null {
  const project = FEATURED_PROJECTS.find((p) => p.id === projectId);
  if (!project) return null;

  const tempHost = new WebStudioHost({
    startBlank: true,
    disablePersistence: true,
  });
  project.build(tempHost);
  return tempHost.exportWorkspaceJson();
}

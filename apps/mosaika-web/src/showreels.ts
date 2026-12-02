import type { LayoutIntent, StylePresetId } from '@bento/contract';
import type { CameraMotionId, MorphChoreographyId, MorphEasingId } from './bentoMorph.js';
import type { ShowcaseCardSeed } from './showcases.js';
import type { ArtboardBackdropId, CornerStyle, FontPairingId } from './visualCraft.js';

export interface ShowreelSceneSeed {
  title: string;
  intent: LayoutIntent;
  count: number;
  seed: number;
  choreography: MorphChoreographyId;
  cards: readonly ShowcaseCardSeed[];
}

export interface StudioShowreel {
  id: string;
  name: string;
  tag: string;
  caption: string;
  presetId: string;
  aspectLabel: string;
  gutterPt: number;
  radiusPt: number;
  stylePreset: StylePresetId;
  isDark: boolean;
  brandAccentHex: string;
  backdrop: ArtboardBackdropId;
  grainEnabled: boolean;
  cornerStyle: CornerStyle;
  fontPairing: FontPairingId;
  easing: MorphEasingId;
  cameraMotion: CameraMotionId;
  sceneDurationSec: number;
  scenes: readonly ShowreelSceneSeed[];
}

export const STUDIO_SHOWREELS: readonly StudioShowreel[] = [
  {
    id: 'saas-launch-reel',
    name: 'SaaS Launch Showreel',
    tag: 'Product Launch',
    caption: '3 linked scenes · Aurora glass, live metrics, iPhone preview & spring morphs',
    presetId: 'web-hero',
    aspectLabel: '16:9 · 1440×900',
    gutterPt: 16,
    radiusPt: 22,
    stylePreset: 'soft-modern',
    isDark: false,
    brandAccentHex: '#2563EB',
    backdrop: 'aurora',
    grainEnabled: true,
    cornerStyle: 'squircle',
    fontPairing: 'swiss',
    easing: 'spring',
    cameraMotion: 'zoom-in',
    sceneDurationSec: 6,
    scenes: [
      {
        title: 'Hero Reveal',
        intent: 'executive-brief',
        count: 4,
        seed: 48219,
        choreography: 'spotlight',
        cards: [
          {
            text: 'Meet Mosaika 3.0\nDesign & animate modular Bento reels directly in your browser.',
            kicker: 'LAUNCH REEL',
            icon: 'sparkles',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
            pattern: 'rings',
          },
          {
            text: 'Mobile & Web Ready\nFluid responsive layouts on every screen.',
            blockType: 'mockup',
            widgetVariant: 'iphone',
            surfaceTreatment: 'glass',
          },
          {
            text: '60fps\nZero After Effects\nBrowser-native MP4 & WebM export',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Instant Flow\nDrag gutters to pose keyframes live.',
            icon: 'zap',
            surfaceTreatment: 'glass',
          },
        ],
      },
      {
        title: 'Live Metrics & UI',
        intent: 'kpi-dashboard',
        count: 5,
        seed: 61403,
        choreography: 'morph',
        cards: [
          {
            text: 'Growth Velocity\n+142% QoQ\n22, 34, 41, 58, 69, 86, 100',
            blockType: 'chart',
            widgetVariant: 'sparkline',
            surfaceTreatment: 'mesh',
          },
          {
            text: '3.2×\nFaster Ship\nFrom raw notes to motion reel',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: '0px\nZero Overlap\nBounded Swiss BSP math',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: '144\nGrid Blueprints\nExecutive to Sculpted',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: 'One-Click Export\nMP4 / WebM 4K\nNative PowerPoint .pptx\nReact + Framer Motion',
            blockType: 'checklist',
            surfaceTreatment: 'glass',
          },
        ],
      },
      {
        title: 'Proof & CTA',
        intent: 'editorial-story',
        count: 4,
        seed: 90411,
        choreography: 'breathe',
        cards: [
          {
            text: 'Start Building Free\nShip your next launch reel in five minutes flat.',
            kicker: 'TRY IT NOW',
            icon: 'rocket',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
            pattern: 'dots',
          },
          {
            text: '4.9 / 5\n2,800+ Teams\nLoved by founders & design studios',
            blockType: 'proof',
            surfaceTreatment: 'glass',
          },
          {
            text: '"Replaced 6 hours of After Effects keyframing with 2 minutes of gutter drags." — Studio Lead',
            blockType: 'quote',
            surfaceTreatment: 'glass',
          },
          {
            text: 'mosaika.app\nScan or visit live studio',
            blockType: 'qr',
            surfaceTreatment: 'glass',
          },
        ],
      },
    ],
  },
  {
    id: 'brand-identity-system',
    name: 'Brand Identity System',
    tag: 'Brand Book',
    caption: '3 linked scenes · Swiss editorial modular grid system, type scale & brand wall',
    presetId: 'web-hero',
    aspectLabel: '16:9 · 1440×900',
    gutterPt: 14,
    radiusPt: 16,
    stylePreset: 'swiss-editorial',
    isDark: false,
    brandAccentHex: '#059669',
    backdrop: 'paper',
    grainEnabled: false,
    cornerStyle: 'rounded',
    fontPairing: 'editorial',
    easing: 'expo',
    cameraMotion: 'drift',
    sceneDurationSec: 6,
    scenes: [
      {
        title: 'Identity & Mark',
        intent: 'editorial-story',
        count: 4,
        seed: 22109,
        choreography: 'morph',
        cards: [
          {
            text: 'Atelier Nord\nVisual Identity & Modular Design System 2026',
            kicker: '01 · IDENTITY',
            icon: 'command',
            textAlign: 'bl',
            surfaceTreatment: 'solid',
            pattern: 'hatch',
          },
          {
            text: '36-Field Swiss Grid\nEvery layout locks to proportional harmonic columns.',
            textAlign: 'tl',
            surfaceTreatment: 'solid',
          },
          {
            text: 'Primary Emerald\n#059669 · High-contrast editorial anchor',
            icon: 'sparkles',
            surfaceTreatment: 'solid',
          },
          {
            text: 'Edition 04\nDigital · Print · Motion',
            blockType: 'tags',
            surfaceTreatment: 'solid',
          },
        ],
      },
      {
        title: 'Type & Hierarchy',
        intent: 'comparison',
        count: 4,
        seed: 33917,
        choreography: 'spotlight',
        cards: [
          {
            text: 'Instrument Serif\nAa Bb Cc · Expressive editorial display voice for headlines.',
            kicker: 'DISPLAY FACE',
            textAlign: 'bl',
            surfaceTreatment: 'solid',
          },
          {
            text: 'Inter Neo-Grotesk\nOptical clarity for metrics, UI chrome & long-form captions.',
            kicker: 'BODY & UI',
            textAlign: 'bl',
            surfaceTreatment: 'solid',
          },
          {
            text: '1.25×\nModular Scale\nOptical leading across 16:9 & 4:5',
            blockType: 'kpi',
            surfaceTreatment: 'solid',
          },
          {
            text: 'Motion Language\nSnappy Expo easing · Zero bounce · Architectural poise.',
            surfaceTreatment: 'solid',
          },
        ],
      },
      {
        title: 'Applications Wall',
        intent: 'product-showcase',
        count: 5,
        seed: 77421,
        choreography: 'breathe',
        cards: [
          {
            text: 'Digital Flagship\nCohesive across web, pitch decks & social reels.',
            kicker: '03 · IN USE',
            icon: 'globe',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
          },
          {
            text: 'Web Experience\nAdaptive bento sections',
            blockType: 'mockup',
            widgetVariant: 'browser',
            surfaceTreatment: 'solid',
          },
          {
            text: 'Mobile System\nThumb-first grid flow',
            blockType: 'mockup',
            widgetVariant: 'iphone',
            surfaceTreatment: 'solid',
          },
          {
            text: '100%\nBrand Consistency\nSynced across all boards',
            blockType: 'kpi',
            surfaceTreatment: 'solid',
          },
          {
            text: 'Ready to Export\nEditable .pptx + 4K Reel',
            icon: 'check',
            surfaceTreatment: 'solid',
          },
        ],
      },
    ],
  },
  {
    id: 'agency-modular-showreel',
    name: 'Agency Modular Showreel',
    tag: 'Dark Showreel',
    caption: '3 linked scenes · Dark dusk studio aesthetic, spotlight morphs & camera zoom-out',
    presetId: 'web-hero',
    aspectLabel: '16:9 · 1440×900',
    gutterPt: 16,
    radiusPt: 22,
    stylePreset: 'dark-surface',
    isDark: true,
    brandAccentHex: '#6366F1',
    backdrop: 'dusk',
    grainEnabled: true,
    cornerStyle: 'squircle',
    fontPairing: 'tech',
    easing: 'spring',
    cameraMotion: 'zoom-out',
    sceneDurationSec: 6,
    scenes: [
      {
        title: 'Studio Reel',
        intent: 'executive-brief',
        count: 5,
        seed: 51823,
        choreography: 'spotlight',
        cards: [
          {
            text: 'KINETIC STUDIO\nWe craft motion-first identities & digital flagships.',
            kicker: 'SHOWREEL 2026',
            icon: 'sparkles',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
            pattern: 'rings',
          },
          {
            text: '48+\nLaunches\nFintech, AI & Consumer',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Awwwards · FWA\nSite of the Month × 6',
            blockType: 'proof',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Interactive Systems\nReal-time motion specs',
            blockType: 'mockup',
            widgetVariant: 'browser',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Tokyo · London · NYC\nGlobal creative direction',
            icon: 'globe',
            surfaceTreatment: 'glass',
          },
        ],
      },
      {
        title: 'Case Study Grid',
        intent: 'product-showcase',
        count: 4,
        seed: 19381,
        choreography: 'morph',
        cards: [
          {
            text: 'Project Nova\nReimagining spatial banking with kinetic typography.',
            kicker: 'CASE 01',
            icon: 'layers',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
          },
          {
            text: '+218%\nConversion Lift\n30, 44, 52, 71, 88, 96',
            blockType: 'chart',
            widgetVariant: 'sparkline',
            surfaceTreatment: 'glass',
          },
          {
            text: 'iOS Flagship\n60fps gesture language',
            blockType: 'mockup',
            widgetVariant: 'iphone',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Brand · Motion · Web\nDelivered in 6 weeks',
            blockType: 'tags',
            surfaceTreatment: 'glass',
          },
        ],
      },
      {
        title: 'Client Impact',
        intent: 'kpi-dashboard',
        count: 4,
        seed: 84209,
        choreography: 'breathe',
        cards: [
          {
            text: 'Let’s Build Something Iconic.\nBooking Q3 & Q4 partner sprints.',
            kicker: 'GET IN TOUCH',
            icon: 'rocket',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
          },
          {
            text: '$1.4B\nClient Valuation\nAcross Series A–C launches',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: '"Unmatched visual craft and motion polish." — VP Design',
            blockType: 'quote',
            surfaceTreatment: 'glass',
          },
          {
            text: 'hello@kinetic.studio\nBook intro call',
            blockType: 'qr',
            surfaceTreatment: 'glass',
          },
        ],
      },
    ],
  },
  {
    id: 'social-launch-drop',
    name: 'Social Launch Reel (4:5)',
    tag: 'LinkedIn & IG',
    caption: '3 linked portrait scenes · Built to stop the scroll on LinkedIn & Instagram',
    presetId: 'ig-portrait',
    aspectLabel: '4:5 · 1080×1350',
    gutterPt: 16,
    radiusPt: 24,
    stylePreset: 'soft-modern',
    isDark: false,
    brandAccentHex: '#E11D48',
    backdrop: 'aurora',
    grainEnabled: true,
    cornerStyle: 'squircle',
    fontPairing: 'display',
    easing: 'spring',
    cameraMotion: 'zoom-in',
    sceneDurationSec: 5,
    scenes: [
      {
        title: 'The Hook',
        intent: 'editorial-story',
        count: 4,
        seed: 44102,
        choreography: 'morph',
        cards: [
          {
            text: 'Stop Posting Static Screenshots.\nTurn your product into a living Bento reel.',
            kicker: 'NEW DROP',
            icon: 'zap',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
            pattern: 'rings',
          },
          {
            text: '3.8×\nHigher Engagement\nOn LinkedIn & Instagram feeds',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Mobile Preview\nDrop any screenshot or clip',
            blockType: 'mockup',
            widgetVariant: 'iphone',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Swipe / Watch →\nSeamless 60fps loop',
            icon: 'sparkles',
            surfaceTreatment: 'glass',
          },
        ],
      },
      {
        title: 'How It Works',
        intent: 'executive-brief',
        count: 4,
        seed: 73109,
        choreography: 'spotlight',
        cards: [
          {
            text: 'Three Steps. Zero Keyframe Pain.\nPose beats by dragging gutters directly on canvas.',
            kicker: 'WORKFLOW',
            icon: 'layers',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
          },
          {
            text: '1. Drop Media\nImages, slideshows or MP4 clips\n2. Pose Beats\nDrag dividers on canvas\n3. Export 4K Reel\nMP4 / WebM in 1 click',
            blockType: 'checklist',
            surfaceTreatment: 'glass',
          },
          {
            text: '0px\nOverlap Ever\nGuaranteed BSP geometry',
            blockType: 'kpi',
            surfaceTreatment: 'glass',
          },
          {
            text: 'Spring · Expo · Elastic\nMotion curves built-in',
            blockType: 'tags',
            surfaceTreatment: 'glass',
          },
        ],
      },
      {
        title: 'Launch Offer',
        intent: 'comparison',
        count: 4,
        seed: 55211,
        choreography: 'breathe',
        cards: [
          {
            text: 'Try Mosaika Studio Today.\nWeb Studio + PowerPoint Add-in included.',
            kicker: 'FREE TO START',
            icon: 'rocket',
            textAlign: 'bl',
            surfaceTreatment: 'mesh',
          },
          {
            text: '4.9 ★\nProduct Launch\nBuilt for makers & teams',
            blockType: 'proof',
            surfaceTreatment: 'glass',
          },
          {
            text: '16:9 · 4:5 · 1:1 · 9:16\nOne board, every social size',
            icon: 'globe',
            surfaceTreatment: 'glass',
          },
          {
            text: 'mosaika.app\nLaunch in browser',
            blockType: 'qr',
            surfaceTreatment: 'glass',
          },
        ],
      },
    ],
  },
];

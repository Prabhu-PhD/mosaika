import type {
  CardBlockType,
  CardPatternKind,
  CardSurfaceTreatment,
  CardWidgetVariant,
} from './cardBlocks.js';
import type { CardKeyframe, StageEasingId } from './stageTimeline.js';
import type { ArtboardBackdropId, CardIconId, CardTextAlign, FontPairingId } from './visualCraft.js';

export type StageTemplateId = 'launch-reveal' | 'full-bleed-marquee' | 'modular-reflow';

export interface StageTemplateCardSpec {
  slotId: string;
  role: 'hero' | 'standard';
  text: string;
  kicker?: string;
  icon?: CardIconId;
  textAlign?: CardTextAlign;
  blockType?: CardBlockType;
  widgetVariant?: CardWidgetVariant;
  surfaceTreatment?: CardSurfaceTreatment;
  pattern?: CardPatternKind;
  customFillHex?: string;
  keyframes: Array<Omit<CardKeyframe, 'id'>>;
}

export interface StageMotionTemplate {
  id: StageTemplateId;
  name: string;
  subtitle: string;
  badge: string;
  durationSec: number;
  canvasPresetId: string;
  canvasWidth: number;
  canvasHeight: number;
  outerMargin: number;
  isDark: boolean;
  brandAccentHex: string;
  canvasBgHex: string;
  backdrop: ArtboardBackdropId;
  fontPairing: FontPairingId;
  cards: StageTemplateCardSpec[];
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

/**
 * Curated Single-Stage Motion Templates:
 * One Artboard (camera frame) + multiple cards staged inside & around the pasteboard,
 * choreographed via real property keyframes (position, size, opacity, scale) and easing curves.
 */
export const STAGE_MOTION_TEMPLATES: readonly StageMotionTemplate[] = [
  {
    id: 'launch-reveal',
    name: 'Off-Stage Launch Reveal',
    subtitle: 'Cards glide in from left, right & bottom into a Swiss Bento frame, then re-compose for a final CTA card.',
    badge: '6s · Off-Stage Glide',
    durationSec: 6,
    canvasPresetId: 'web-hero',
    canvasWidth: 1440,
    canvasHeight: 900,
    outerMargin: 32,
    isDark: false,
    brandAccentHex: '#2563EB',
    canvasBgHex: '#F4F5F8',
    backdrop: 'aurora',
    fontPairing: 'swiss',
    cards: [
      {
        slotId: 'slot_01',
        role: 'hero',
        text: 'Design in Motion.\nOne stage. Free cards around the frame. Real keyframe choreography.',
        kicker: 'MOSAIKA STAGE',
        icon: 'sparkles',
        textAlign: 'bl',
        surfaceTreatment: 'mesh',
        pattern: 'rings',
        keyframes: [
          kf(0.0, -760, 32, 760, 836, 'linear', 0.9, 1),
          kf(0.9, 32, 32, 760, 836, 'ease-out', 1, 1),
          kf(3.0, 32, 32, 760, 836, 'ease-in-out', 1, 1),
          kf(4.0, 32, 32, 540, 836, 'ease-in-out', 1, 1),
        ],
      },
      {
        slotId: 'slot_02',
        role: 'standard',
        text: '60 fps\n+100% Native\nBrowser MP4 & WebM',
        kicker: 'PERFORMANCE',
        icon: 'zap',
        blockType: 'kpi',
        surfaceTreatment: 'glass',
        keyframes: [
          kf(0.2, 1520, 32, 600, 408, 'linear', 0.9, 1),
          kf(1.15, 808, 32, 600, 408, 'ease-out', 1, 1),
          kf(3.0, 808, 32, 600, 408, 'ease-in-out', 1, 1),
          kf(4.0, 588, 32, 400, 408, 'ease-in-out', 1, 1),
        ],
      },
      {
        slotId: 'slot_03',
        role: 'standard',
        text: 'Weekly Velocity\n+42% MoM\n18, 28, 24, 46, 58, 74, 94',
        kicker: 'TRACTION',
        icon: 'trending',
        blockType: 'chart',
        widgetVariant: 'sparkline',
        surfaceTreatment: 'glass',
        keyframes: [
          kf(0.4, 808, 980, 600, 412, 'linear', 0.9, 1),
          kf(1.4, 808, 456, 600, 412, 'ease-out', 1, 1),
          kf(3.0, 808, 456, 600, 412, 'ease-in-out', 1, 1),
          kf(4.0, 588, 456, 820, 412, 'ease-in-out', 1, 1),
        ],
      },
      {
        slotId: 'slot_04',
        role: 'standard',
        text: 'Ready to Ship\nExport 4K MP4\nDrag any card off-stage\nSnap outer margin',
        kicker: 'ACT II · ARRIVES AT 3s',
        icon: 'check',
        blockType: 'checklist',
        surfaceTreatment: 'solid',
        customFillHex: '#111827',
        keyframes: [
          kf(0.0, 1520, 456, 404, 408, 'linear', 0.9, 1),
          kf(3.0, 1520, 456, 404, 408, 'linear', 0.9, 1),
          kf(4.0, 1004, 32, 404, 408, 'spring', 1, 1),
        ],
      },
    ],
  },
  {
    id: 'full-bleed-marquee',
    name: 'Full-Bleed Marquee Reel',
    subtitle: 'A crisp linear full-bleed showcase strip gliding smoothly across the stage beneath a pinned Hero header.',
    badge: '8s · Linear Marquee',
    durationSec: 8,
    canvasPresetId: 'web-hero',
    canvasWidth: 1440,
    canvasHeight: 900,
    outerMargin: 28,
    isDark: true,
    brandAccentHex: '#6366F1',
    canvasBgHex: '#0B0D12',
    backdrop: 'dusk',
    fontPairing: 'display',
    cards: [
      {
        slotId: 'slot_01',
        role: 'hero',
        text: 'Continuous Modular Showcase\nFull-bleed linear marquee strip paired with an anchored editorial masthead.',
        kicker: 'MARQUEE SYSTEM',
        icon: 'layers',
        textAlign: 'bl',
        surfaceTreatment: 'mesh',
        pattern: 'dots',
        keyframes: [
          kf(0.0, 28, 28, 1384, 380, 'ease-out', 0, 0.96),
          kf(0.8, 28, 28, 1384, 380, 'ease-out', 1, 1),
          kf(8.0, 28, 28, 1384, 380, 'linear', 1, 1),
        ],
      },
      {
        slotId: 'slot_02',
        role: 'standard',
        text: '01 · Precision Grids\nOuter margin locked, inner tiles 100% free.',
        kicker: 'MODULE A',
        icon: 'command',
        surfaceTreatment: 'glass',
        keyframes: [
          kf(0.0, 28, 428, 460, 444, 'linear', 1, 1),
          kf(8.0, -1420, 428, 460, 444, 'linear', 1, 1),
        ],
      },
      {
        slotId: 'slot_03',
        role: 'standard',
        text: '99.9%\nUptime SLA\nZero-latency playback',
        kicker: 'MODULE B',
        icon: 'zap',
        blockType: 'kpi',
        surfaceTreatment: 'glass',
        keyframes: [
          kf(0.0, 508, 428, 460, 444, 'linear', 1, 1),
          kf(8.0, -940, 428, 460, 444, 'linear', 1, 1),
        ],
      },
      {
        slotId: 'slot_04',
        role: 'standard',
        text: 'Growth Curve\n+184% QoQ\n20, 34, 48, 60, 72, 86, 98',
        kicker: 'MODULE C',
        icon: 'trending',
        blockType: 'chart',
        widgetVariant: 'bars',
        surfaceTreatment: 'glass',
        keyframes: [
          kf(0.0, 988, 428, 460, 444, 'linear', 1, 1),
          kf(8.0, -460, 428, 460, 444, 'linear', 1, 1),
        ],
      },
      {
        slotId: 'slot_05',
        role: 'standard',
        text: '04 · Live Video Clips\nDrop MP4 or WebM into any tile.',
        kicker: 'MODULE D',
        icon: 'globe',
        surfaceTreatment: 'solid',
        customFillHex: '#4F46E5',
        keyframes: [
          kf(0.0, 1468, 428, 460, 444, 'linear', 1, 1),
          kf(8.0, 20, 428, 460, 444, 'linear', 1, 1),
        ],
      },
      {
        slotId: 'slot_06',
        role: 'standard',
        text: '05 · Export 4K MP4\nDirect browser capture with zero AE.',
        kicker: 'MODULE E',
        icon: 'sparkles',
        surfaceTreatment: 'glass',
        keyframes: [
          kf(0.0, 1948, 428, 460, 444, 'linear', 1, 1),
          kf(8.0, 500, 428, 460, 444, 'linear', 1, 1),
        ],
      },
      {
        slotId: 'slot_07',
        role: 'standard',
        text: '06 · Seamless Loop\nRepeats endlessly across the stage.',
        kicker: 'MODULE F',
        icon: 'shield',
        surfaceTreatment: 'glass',
        keyframes: [
          kf(0.0, 2428, 428, 460, 444, 'linear', 1, 1),
          kf(8.0, 980, 428, 460, 444, 'linear', 1, 1),
        ],
      },
    ],
  },
  {
    id: 'modular-reflow',
    name: 'Two-Act Stage Swap',
    subtitle: 'Act I editorial cards glide out left while Act II product metrics slide in smoothly from the right.',
    badge: '6s · Stage Swap',
    durationSec: 6,
    canvasPresetId: 'web-hero',
    canvasWidth: 1440,
    canvasHeight: 900,
    outerMargin: 32,
    isDark: false,
    brandAccentHex: '#059669',
    canvasBgHex: '#F7F7F5',
    backdrop: 'paper',
    fontPairing: 'editorial',
    cards: [
      {
        slotId: 'slot_01',
        role: 'hero',
        text: 'Atelier Nord\nModular Brand System 2026',
        kicker: 'ACT I · BRAND',
        icon: 'command',
        textAlign: 'bl',
        surfaceTreatment: 'solid',
        pattern: 'hatch',
        keyframes: [
          kf(0.0, 32, 32, 820, 836, 'ease-out', 0, 0.94),
          kf(0.7, 32, 32, 820, 836, 'ease-out', 1, 1),
          kf(2.6, 32, 32, 820, 836, 'ease-in-out', 1, 1),
          kf(3.6, -920, 32, 820, 836, 'ease-in-out', 0.8, 1),
        ],
      },
      {
        slotId: 'slot_02',
        role: 'standard',
        text: 'Swiss Precision\nConsistent outer margin across every animated frame.',
        kicker: 'PRINCIPLE',
        surfaceTreatment: 'solid',
        keyframes: [
          kf(0.15, 1520, 32, 540, 836, 'linear', 0.9, 1),
          kf(0.95, 868, 32, 540, 836, 'ease-out', 1, 1),
          kf(2.6, 868, 32, 540, 836, 'ease-in-out', 1, 1),
          kf(3.6, 32, 32, 440, 836, 'ease-in-out', 1, 1),
        ],
      },
      {
        slotId: 'slot_03',
        role: 'standard',
        text: '4.8×\nFaster Production\nZero After Effects',
        kicker: 'ACT II · IMPACT',
        icon: 'zap',
        blockType: 'kpi',
        surfaceTreatment: 'solid',
        customFillHex: '#059669',
        keyframes: [
          kf(0.0, 1520, 32, 920, 408, 'linear', 0.9, 1),
          kf(2.7, 1520, 32, 920, 408, 'linear', 0.9, 1),
          kf(3.75, 488, 32, 920, 408, 'ease-out', 1, 1),
        ],
      },
      {
        slotId: 'slot_04',
        role: 'standard',
        text: 'Adoption Curve\n+128% YoY\n14, 22, 35, 52, 68, 84, 96',
        kicker: 'MOMENTUM',
        icon: 'trending',
        blockType: 'chart',
        widgetVariant: 'sparkline',
        surfaceTreatment: 'solid',
        keyframes: [
          kf(0.0, 488, 980, 920, 412, 'linear', 0.9, 1),
          kf(2.85, 488, 980, 920, 412, 'linear', 0.9, 1),
          kf(3.95, 488, 456, 920, 412, 'ease-out', 1, 1),
        ],
      },
    ],
  },
];

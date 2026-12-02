import { parseBrandDocument, SAMPLE_BRAND_DOCUMENTS } from './brandIngestion.js';
import { STUDIO_SHOWCASES } from './showcases.js';
import { STUDIO_SHOWREELS } from './showreels.js';
import { STAGE_MOTION_TEMPLATES } from './stageTemplates.js';
import { WebStudioHost } from './studioHost.js';

export type ExampleProjectCategory =
  | 'Motion Video'
  | 'Brand Guidelines'
  | 'Presentation'
  | 'Web Layout'
  | 'Social'
  | 'Wireframe';

export interface FeaturedMosaikaProject {
  id: string;
  filename: string;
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
  build: (host: WebStudioHost) => void;
}

/**
 * 8 Complete, Ready-to-Use `.mosaika` Example Projects demonstrating all four pillars of Mosaika:
 * Motion Video Reels, Brand Books & Brand Sheets, Presentations, Web Layouts, Social Campaigns, and Placeholder Wireframes.
 */
export const FEATURED_PROJECTS: readonly FeaturedMosaikaProject[] = [
  {
    id: 'saas-launch-reel',
    filename: 'saas-launch-reel.mosaika',
    name: 'SaaS Product Launch Reel',
    category: 'Motion Video',
    mode: 'stage',
    description:
      '4 keyframed cards enter from left, right & bottom into a balanced grid, then smoothly reflow as an Act II checklist card springs in at 3.0s.',
    highlights: ['6s timeline', 'Off-stage glide', '4K MP4 ready'],
    accentHex: '#2563EB',
    bgHex: '#F4F5F8',
    isDark: false,
    boardCount: 1,
    cardCount: 4,
    build: (host) => {
      host.applyStageTemplate(STAGE_MOTION_TEMPLATES[0]!);
      host.setBrandAccent('#2563EB');
      host.selectCards([]);
    },
  },
  {
    id: 'solaris-marquee-reel',
    filename: 'solaris-marquee-reel.mosaika',
    name: 'Full-Bleed Linear Marquee Reel',
    category: 'Motion Video',
    mode: 'stage',
    description:
      'Dark-mode product showcase featuring a pinned Hero headline above a continuous 6-card linear marquee scrolling smoothly across the stage.',
    highlights: ['8s marquee strip', 'Dark glass cards', 'Linear easing'],
    accentHex: '#6366F1',
    bgHex: '#0B0D12',
    isDark: true,
    boardCount: 1,
    cardCount: 7,
    build: (host) => {
      host.applyStageTemplate(STAGE_MOTION_TEMPLATES[1]!);
      host.selectCards([]);
    },
  },
  {
    id: 'atelier-nord-brand-book',
    filename: 'atelier-nord-brand-book.mosaika',
    name: 'Atelier Nord Brand Book (3 Boards)',
    category: 'Brand Guidelines',
    mode: 'boards',
    description:
      'Complete 3-board brand guidelines system with Color System swatches, Typography specimen, Logo 1× clear-space grid & clickable asset placeholders.',
    highlights: ['3 linked boards', 'Brand cards', 'Clickable placeholders'],
    accentHex: '#059669',
    bgHex: '#F7F7F5',
    isDark: false,
    boardCount: 3,
    cardCount: 12,
    build: (host) => {
      const kit = parseBrandDocument(SAMPLE_BRAND_DOCUMENTS[0]!.document);
      host.applyBrandBook(kit);
      host.selectCards([]);
    },
  },
  {
    id: 'kinetix-brand-sheet',
    filename: 'kinetix-brand-sheet.mosaika',
    name: 'Kinetix AI 1-Page Brand Sheet',
    category: 'Brand Guidelines',
    mode: 'stage',
    description:
      'Single-page dark-mode brand guidelines built from technical CSS tokens — complete with staggered reveal animation and live brand cards.',
    highlights: ['CSS token brand kit', '6 animated cards', 'Stage reveal'],
    accentHex: '#6366F1',
    bgHex: '#0B0D12',
    isDark: true,
    boardCount: 1,
    cardCount: 6,
    build: (host) => {
      const kit = parseBrandDocument(SAMPLE_BRAND_DOCUMENTS[1]!.document);
      host.applyBrandKit(kit, { generateGuidelinesBento: true, animateEntrance: true });
      host.selectCards([]);
    },
  },
  {
    id: 'series-a-pitch-deck',
    filename: 'series-a-pitch-deck.mosaika',
    name: 'Series A Investor Pitch Deck',
    category: 'Presentation',
    mode: 'boards',
    description:
      '4-slide linked executive presentation deck with traction charts, big-number KPI cards, comparison metrics, Presenter Sticky Notes & PowerPoint export.',
    highlights: ['4 linked slides', 'Presenter notes', 'PowerPoint + PDF'],
    accentHex: '#2563EB',
    bgHex: '#FFFFFF',
    isDark: false,
    boardCount: 4,
    cardCount: 17,
    build: (host) => {
      host.applyShowreel(STUDIO_SHOWREELS[0]!);
      host.renameSlide(0, '01 · Vision & Product');
      host.renameSlide(1, '02 · Market Velocity');
      host.renameSlide(2, '03 · Customer Proof');

      // Add a 4th connected slide focused on Series A Ask & Roadmap
      host.addConnectedScene();
      host.renameSlide(3, '04 · Series A & Roadmap');
      host.selectSlide(3);
      const askCards = host.getSnapshot().cards;
      if (askCards[0]) {
        host.setCardKicker(askCards[0].id, 'SERIES A · $12M');
        host.updateCardText(
          askCards[0].id,
          'Scaling to $25M ARR\nInvesting across core layout intelligence, enterprise teams & motion renderers.'
        );
      }
      if (askCards[1]) {
        host.setCardBlockType(askCards[1].id, 'kpi');
        host.updateCardText(askCards[1].id, '$12.0M\n18mo Runway\nSeries A Allocation');
      }
      if (askCards[2]) {
        host.setCardBlockType(askCards[2].id, 'checklist');
        host.updateCardText(
          askCards[2].id,
          '12-Month Milestones\nLaunch Team Workspaces\n4K Cloud & Local Export\nEnterprise SSO & Brand Kits\nPowerPoint & Web Sync'
        );
      }

      host.autoLinkStoryboard();
      host.selectSlide(0);
      host.addStickyNote(
        60,
        -260,
        'butter',
        'Presenter Note:\nOpen on the live product flow, then hit Present or Export to PowerPoint.'
      );
      host.addStickyNote(
        1700,
        -260,
        'mint',
        '## $4.8M ARR (+184% YoY)\nDrag this sticky onto any board to turn it into a stat card!'
      );
      host.setMotionPlaying(false);
      host.selectCards([]);
    },
  },
  {
    id: 'saas-web-hero-grid',
    filename: 'saas-web-hero-grid.mosaika',
    name: 'SaaS Landing Page Feature Grid',
    category: 'Web Layout',
    mode: 'stage',
    description:
      'Responsive 1440×900 glass bento section with live code snippet, sparkline chart, 5-star proof, comparison bars & React + Tailwind export.',
    highlights: ['React + Tailwind', '390px Mobile ready', 'Hover effects'],
    accentHex: '#2563EB',
    bgHex: '#FFFFFF',
    isDark: false,
    boardCount: 1,
    cardCount: 5,
    build: (host) => {
      host.applyShowcase(STUDIO_SHOWCASES[0]!);
      host.setStudioMode('stage');
      host.setHoverMode('lift');
      host.selectCards([]);
    },
  },
  {
    id: 'multi-format-campaign',
    filename: 'multi-format-campaign.mosaika',
    name: 'Multi-Format Launch Campaign',
    category: 'Social',
    mode: 'boards',
    description:
      'One campaign adapted cleanly across 3 connected sizes on the same canvas: Web Hero (1440×900), Square Post (1080×1080) & Portrait Feed (1080×1350).',
    highlights: ['3 canvas sizes', 'Synced colors & fonts', 'Social ready'],
    accentHex: '#7C3AED',
    bgHex: '#0D0F0F',
    isDark: true,
    boardCount: 3,
    cardCount: 15,
    build: (host) => {
      const darkShowcase =
        STUDIO_SHOWCASES.find((s) => s.isDark) ?? STUDIO_SHOWCASES[0]!;
      host.applyShowcase({
        ...darkShowcase,
        brandAccentHex: '#7C3AED',
      });
      host.setStudioMode('boards');
      host.renameSlide(0, 'Web Hero · 1440×900');
      host.adaptArtboardToPreset(0, 'ig-square');
      host.renameSlide(1, 'Social Square · 1080×1080');
      host.adaptArtboardToPreset(0, 'ig-portrait');
      host.renameSlide(2, 'Social Portrait · 1080×1350');
      host.autoLinkStoryboard();
      host.selectSlide(0);
      host.selectCards([]);
    },
  },
  {
    id: 'designer-asset-wireframe',
    filename: 'designer-asset-wireframe.mosaika',
    name: 'Designer Asset Placeholder Wireframe',
    category: 'Wireframe',
    mode: 'stage',
    description:
      'Clean paper wireframe built with clickable Mockup, Image, Video & Logo placeholders — click directly on any card to drop your own renders.',
    highlights: ['Click-to-upload cards', 'Bring your own 3D/PNG', '36px outer margin'],
    accentHex: '#18181B',
    bgHex: '#FFFFFF',
    isDark: false,
    boardCount: 1,
    cardCount: 6,
    build: (host) => {
      host.resetToStarter();
      host.setStudioMode('stage');
      host.setTheme(false);
      host.setBackdrop('paper');
      host.setBrandAccent('#18181B');
      host.setCanvasDimensions(1440, 900, 36);
      host.setBoxCount(6, false);
      host.setGutter(16, false);
      host.setRadius(18, false);
      const cards = host.getSnapshot().cards;
      if (cards[0]) {
        host.setCardBlockType(cards[0].id, 'mockup');
        host.setCardWidgetVariant(cards[0].id, 'none');
        host.setCardKicker(cards[0].id, '01 · HERO MOCKUP');
        host.updateCardText(
          cards[0].id,
          'Hero Mockup\nClick to add your own 3D render, packaging, or UI mockup.'
        );
      }
      if (cards[1]) {
        host.setCardBlockType(cards[1].id, 'image');
        host.setCardKicker(cards[1].id, '02 · PHOTOGRAPHY');
        host.updateCardText(
          cards[1].id,
          'Editorial Photo\nClick to add a hero image or illustration.'
        );
      }
      if (cards[2]) {
        host.setCardBlockType(cards[2].id, 'video');
        host.setCardKicker(cards[2].id, '03 · MOTION CLIP');
        host.updateCardText(
          cards[2].id,
          'Looping Video\nClick to add an MP4, WebM, or MOV video.'
        );
      }
      if (cards[3]) {
        host.setCardBlockType(cards[3].id, 'logo');
        host.setCardKicker(cards[3].id, '04 · BRAND MARK');
        host.updateCardText(
          cards[3].id,
          'Brand Logo\nClear-Space 1× Grid\nClick to add your logo PNG or SVG'
        );
      }
      if (cards[4]) {
        host.setCardBlockType(cards[4].id, 'text');
        host.setCardKicker(cards[4].id, '05 · STORY');
        host.updateCardText(
          cards[4].id,
          'Structure First. Assets Second.\nPlan spacing and proportions with placeholders before placing final exports.'
        );
      }
      if (cards[5]) {
        host.setCardBlockType(cards[5].id, 'tags');
        host.setCardKicker(cards[5].id, '06 · DELIVERABLES');
        host.updateCardText(
          cards[5].id,
          'Outputs\n4K Video, PowerPoint, React Code, Vector SVG, Brand Book'
        );
      }
      host.renameSlide(0, 'Placeholder Wireframe · 1440×900');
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

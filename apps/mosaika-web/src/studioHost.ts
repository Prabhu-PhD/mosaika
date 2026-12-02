import {
  BENTO_TAGS,
  type BentoDocumentState,
  type BentoTemplate,
  type CellRole,
  type CellShapeKind,
  type CellStyleSpec,
  type EntranceAnimationPreset,
  type EntranceAnimationSpec,
  type HierarchyMode,
  type HostCapabilities,
  type IBentoHost,
  type LayoutDiffPayload,
  type LayoutIntent,
  type MultiSlideItem,
  type RectPt,
  type SavedBentoBlueprint,
  type SelectionContext,
  type SplitAxis,
  type StyleApplyPayload,
  type StylePresetId,
} from '@bento/contract';
import {
  applyTemplateToDocument,
  buildCellRenderSpecs,
  buildEntranceAnimationSpec,
  computeLayoutDiff,
  computeStylePayload,
  createIntentBentoDocument,
  deleteLeafFromTree,
  getAutoContrastTextColor,
  getIntentDefinition,
  getPresetDefaultRadius,
  hydrateStateFromJson,
  instantiateSavedBlueprint,
  mirrorBentoLayout,
  nextDeterministicSeed,
  parseSeedCode,
  regenerateWithLocks,
  resizeSplitRatio,
  setLeafRole,
  setLeafShapeKind,
  splitLeaf,
  toggleLeafLock,
  updateNonStructuralParams,
  type MirrorDirection,
} from '@bento/core';
import {
  deleteBlueprintFromLibrary,
  loadSavedBlueprints,
  saveBlueprintToLibrary,
} from '@bento/ui';
import {
  buildBrandBookBoards,
  buildBrandGuidelineBentoCards,
  DEFAULT_BRAND_KIT,
  type BrandKit,
} from './brandIngestion.js';
import {
  CARD_BLOCK_OPTIONS,
  type CardBlockType,
  type CardBorderStyle,
  type CardPatternKind,
  type CardShadowDepth,
  type CardSurfaceTreatment,
  type CardTextScale,
  type CardWidgetVariant,
  type SlideshowTransition,
} from './cardBlocks.js';
import { CANVAS_PRESETS, computeArtboardContentRect } from './presets.js';
import {
  buildBeatFromDoc,
  buildChoreographyBeats,
  buildDocWithRatios,
  extractSplitRatios,
  type MorphBeat,
} from './bentoMorph.js';
import { parseNotesToBentoPlan, type NotesToBentoPlan } from './notesToBento.js';
import type { ShowcaseCardSeed, StudioShowcase } from './showcases.js';
import type { StudioShowreel } from './showreels.js';
import type { StageMotionTemplate } from './stageTemplates.js';
import {
  buildEntranceKeyframes,
  buildExitKeyframes,
  buildMarqueeRowKeyframes,
  computeOffStageRect,
  computeStageAlignedRect,
  computeStaggeredKeyframesForCard,
  evaluateCardAtTime,
  isRectIntersectingStage,
  makeKeyframeId,
  roundTimeSec,
  upsertCardKeyframe,
  type CardKeyframe,
  type StageAlignEdge,
  type StageEasingId,
  type StudioMode,
} from './stageTimeline.js';
import {
  DEFAULT_MOTION_SETTINGS,
  type ArtboardBackdropId,
  type CardIconId,
  type CardTextAlign,
  type CornerStyle,
  type FontPairingId,
  type HoverInteractionMode,
  type MotionStudioSettings,
} from './visualCraft.js';

export interface StudioCard {
  id: string;
  slotId: string;
  rect: RectPt;
  cornerAdjustment: number;
  shapeKind?: CellShapeKind;
  svgPath?: string;
  shapeName: string;
  role: CellRole;
  locked: boolean;
  zOrderIndex: number;
  contentHint?: string;
  tags: Record<string, string>;
  text: string;
  kicker?: string;
  icon?: CardIconId;
  textAlign?: CardTextAlign;
  blockType?: CardBlockType;
  widgetVariant?: CardWidgetVariant;
  pattern?: CardPatternKind;
  surfaceTreatment?: CardSurfaceTreatment;
  imageDataUrl?: string;
  images?: string[];
  videoUrl?: string;
  videoName?: string;
  mediaFit?: 'cover' | 'contain';
  mediaFocalX?: number;
  mediaFocalY?: number;
  slideshowTransition?: SlideshowTransition;
  slideshowIntervalSec?: number;
  hasScrim?: boolean;
  customFillHex?: string | null;
  borderStyle?: CardBorderStyle;
  shadowDepth?: CardShadowDepth;
  textScale?: CardTextScale;
  keyframes?: CardKeyframe[];
  style: CellStyleSpec;
}

export interface StudioSlidePreviewCell {
  left: number; // 0..1 normalized
  top: number; // 0..1 normalized
  width: number; // 0..1 normalized
  height: number; // 0..1 normalized
  isHero: boolean;
}

export type BoardTagColorId = 'none' | 'cobalt' | 'amber' | 'emerald' | 'rose' | 'violet';

export interface StudioSlideSummary {
  id: string;
  title: string;
  presetId: string;
  canvasWidth: number;
  canvasHeight: number;
  accentHex: string;
  bgHex: string;
  cardCount: number;
  boardX: number;
  boardY: number;
  boardColor: BoardTagColorId;
  previewCells: StudioSlidePreviewCell[];
}

interface StudioSlideRecord {
  id: string;
  title: string;
  customTitle?: boolean;
  presetId: string;
  canvasWidth: number;
  canvasHeight: number;
  canvasPadding: number;
  boardX: number;
  boardY: number;
  boardColor?: BoardTagColorId;
  canvasBgHex: string;
  brandAccentHex: string;
  backdrop: ArtboardBackdropId;
  backdropImageUrl?: string;
  grainEnabled: boolean;
  cornerStyle: CornerStyle;
  fontPairing: FontPairingId;
  hoverMode: HoverInteractionMode;
  motionSettings?: MotionStudioSettings;
  customBeats?: MorphBeat[];
  activeDoc: BentoDocumentState | null;
  cards: StudioCard[];
}

export type StickyColorId = 'butter' | 'mint' | 'sky' | 'blush' | 'lilac';

export interface StudioStickyNote {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: StickyColorId;
}

export type NodePortSide = 'top' | 'right' | 'bottom' | 'left';
export type ConnectorTransitionId = 'fade' | 'slide' | 'zoom';

export interface StudioConnector {
  id: string;
  fromId: string;
  fromPort: NodePortSide;
  toId: string;
  toPort: NodePortSide;
  label?: string;
  syncTheme?: boolean;
  transition?: ConnectorTransitionId;
}

export interface StudioSnapshot {
  studioMode: StudioMode;
  isDarkTheme: boolean;
  brandKit: BrandKit;
  snapToGrid: boolean;
  snapToBento: boolean;
  stageDurationSec: number;
  stageTimeSec: number;
  stagePlaying: boolean;
  stageLoop: boolean;
  stageAutoKeyframe: boolean;
  stageClipPreview: boolean;
  canvasWidth: number;
  canvasHeight: number;
  canvasPadding: number;
  canvasBgHex: string;
  brandAccentHex: string;
  backdrop: ArtboardBackdropId;
  backdropImageUrl?: string;
  grainEnabled: boolean;
  cornerStyle: CornerStyle;
  fontPairing: FontPairingId;
  hoverMode: HoverInteractionMode;
  motionSettings: MotionStudioSettings;
  customBeats: MorphBeat[];
  editingBeatId: string | null;
  motionPlaying: boolean;
  storyboardPlaying: boolean;
  presetId: string;
  cards: StudioCard[];
  selectedCardIds: string[];
  activeDoc: BentoDocumentState | null;
  activeAnimation: EntranceAnimationSpec | null;
  animationRunId: number;
  savedBlueprints: SavedBentoBlueprint[];
  slides: StudioSlideSummary[];
  activeSlideIndex: number;
  stickyNotes: StudioStickyNote[];
  connectors: StudioConnector[];
  canUndo: boolean;
  canRedo: boolean;
  canSeedBack: boolean;
  canSeedForward: boolean;
  version: number;
}

export interface ShareableStudioPayload {
  w: number;
  h: number;
  pad: number;
  bg: string;
  accent: string;
  backdrop?: ArtboardBackdropId;
  grain?: boolean;
  corners?: CornerStyle;
  font?: FontPairingId;
  hover?: HoverInteractionMode;
  state: BentoDocumentState;
  texts: Record<string, string>;
  kickers?: Record<string, string>;
  icons?: Record<string, CardIconId>;
  aligns?: Record<string, CardTextAlign>;
  blocks?: Record<string, CardBlockType>;
  variants?: Record<string, CardWidgetVariant>;
  patterns?: Record<string, CardPatternKind>;
  surfaces?: Record<string, CardSurfaceTreatment>;
}

interface StudioUndoRecord {
  canvasWidth: number;
  canvasHeight: number;
  canvasPadding: number;
  canvasBgHex: string;
  brandAccentHex: string;
  backdrop: ArtboardBackdropId;
  backdropImageUrl?: string;
  grainEnabled: boolean;
  cornerStyle: CornerStyle;
  fontPairing: FontPairingId;
  hoverMode: HoverInteractionMode;
  motionSettings?: MotionStudioSettings;
  activeDoc: BentoDocumentState | null;
  cards: StudioCard[];
  selectedCardIds: string[];
}

const STORAGE_KEY = 'mosaika_web_studio_v1';
const DECK_STORAGE_KEY = 'mosaika_web_studio_deck_v2';
const MAX_UNDO_STEPS = 40;

const STUDIO_CAPABILITIES: HostCapabilities = {
  platform: 'browser-harness',
  supportsCornerRadius: true,
  supportsNativeUndoGrouping: false,
  supportsLiveThemeBinding: true,
  supportsShadows: true,
  supportsAutoMorph: false,
  supportsSelectionEvents: true,
  supportsImageCropScrim: true,
  supportsSlideDuplication: false,
  supportsCustomGeometry: true,
  supportsMosaikafy: false,
  supportsEntranceAnimations: true,
};

const DEFAULT_CARD_STYLE: CellStyleSpec = {
  slotId: '',
  fillHex: '#F4F5F7',
  borderColorHex: '#111827',
  borderWeightPt: 0.75,
  borderTransparency: 0.88,
  borderDashed: false,
  textColorHex: '#111827',
  shadow: null,
};

function pickCrispTextOnCustomFill(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#111827';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const perceived = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return perceived < 0.64 ? '#FFFFFF' : '#111827';
}

function cloneUndoRecord(rec: StudioUndoRecord): StudioUndoRecord {
  return JSON.parse(JSON.stringify(rec)) as StudioUndoRecord;
}

export class WebStudioHost implements IBentoHost {
  private studioMode: StudioMode = 'stage';
  private brandKit: BrandKit = { ...DEFAULT_BRAND_KIT, guidelines: [...DEFAULT_BRAND_KIT.guidelines] };
  private snapToGrid = true;
  private snapToBento = false;
  private stageDurationSec = 6;
  private stageTimeSec = 0;
  private stagePlaying = false;
  private stageLoop = true;
  private stageAutoKeyframe = true;
  private stageClipPreview = false;
  private canvasWidth: number;
  private canvasHeight: number;
  private canvasPadding: number;
  private canvasBgHex = '#FFFFFF';
  private brandAccentHex = '#2563EB';
  private backdrop: ArtboardBackdropId = 'aurora';
  private backdropImageUrl: string | undefined;
  private grainEnabled = true;
  private cornerStyle: CornerStyle = 'squircle';
  private fontPairing: FontPairingId = 'swiss';
  private hoverMode: HoverInteractionMode = 'lift';
  private motionSettings: MotionStudioSettings = { ...DEFAULT_MOTION_SETTINGS };
  private customBeats: MorphBeat[] = [];
  private editingBeatId: string | null = null;
  private beatSeq = 1;
  private motionPlaying = false;
  private storyboardPlaying = false;
  private presetId: string;
  private cards: StudioCard[] = [];
  private selectedCardIds: string[] = [];
  private activeDoc: BentoDocumentState | null = null;
  private activeAnimation: EntranceAnimationSpec | null = null;
  private animationRunId = 0;
  private savedBlueprints: SavedBentoBlueprint[] = [];
  private slides: StudioSlideRecord[] = [];
  private activeSlideIndex = 0;
  private slideSeq = 1;
  private stickyNotes: StudioStickyNote[] = [];
  private stickySeq = 1;
  private connectors: StudioConnector[] = [];
  private connectorSeq = 1;
  private seedTrail: number[] = [48219];
  private seedIndex = 0;
  private undoStack: StudioUndoRecord[] = [];
  private redoStack: StudioUndoRecord[] = [];
  private cardSeq = 1;
  private version = 1;
  private isDarkTheme = false;
  private disablePersistence = false;
  private cachedSnapshot!: StudioSnapshot;

  private readonly stateListeners = new Set<() => void>();
  private readonly selectionListeners = new Set<() => void>();

  constructor(options?: {
    initialSharePayload?: ShareableStudioPayload | null;
    skipDefaultSeed?: boolean;
    startBlank?: boolean;
    disablePersistence?: boolean;
  }) {
    this.disablePersistence = Boolean(options?.disablePersistence);
    const initialPreset = CANVAS_PRESETS[0]!;
    this.presetId = initialPreset.id;
    this.canvasWidth = initialPreset.width;
    this.canvasHeight = initialPreset.height;
    this.canvasPadding = initialPreset.defaultPadding;
    this.savedBlueprints = loadSavedBlueprints();

    if (options?.initialSharePayload) {
      this.hydrateFromSharePayload(options.initialSharePayload);
    } else if (
      (this.disablePersistence || !this.tryRestoreFromLocalStorage()) &&
      !options?.skipDefaultSeed &&
      !options?.startBlank
    ) {
      this.seedStarterLayout();
    }
    this.ensurePrimarySlide();
    this.rebuildSnapshot();
  }

  private captureCurrentSlideRecord(
    existing?: StudioSlideRecord,
    overrideTitle?: string
  ): StudioSlideRecord {
    const heroCard = this.cards.find((c) => c.role === 'hero') ?? this.cards[0];
    const firstLine = heroCard?.text.trim().split(/\r?\n/)[0]?.trim();
    const fallbackTitle =
      this.cards.length === 0
        ? `Artboard ${this.activeSlideIndex + 1}`
        : `Board ${this.activeSlideIndex + 1}`;
    const customTitle = Boolean(overrideTitle || existing?.customTitle);
    const title =
      overrideTitle ||
      (existing?.customTitle ? existing.title : undefined) ||
      (firstLine ? firstLine.slice(0, 26) : fallbackTitle);
    const boardX = existing?.boardX ?? this.activeSlideIndex * (this.canvasWidth + 160);
    const boardY = existing?.boardY ?? 0;

    return JSON.parse(
      JSON.stringify({
        id: existing?.id ?? `slide_${this.slideSeq++}`,
        title,
        customTitle,
        presetId: this.presetId,
        canvasWidth: this.canvasWidth,
        canvasHeight: this.canvasHeight,
        canvasPadding: this.canvasPadding,
        boardX,
        boardY,
        boardColor: existing?.boardColor ?? 'none',
        canvasBgHex: this.canvasBgHex,
        brandAccentHex: this.brandAccentHex,
        backdrop: this.backdrop,
        backdropImageUrl: this.backdropImageUrl,
        grainEnabled: this.grainEnabled,
        cornerStyle: this.cornerStyle,
        fontPairing: this.fontPairing,
        hoverMode: this.hoverMode,
        motionSettings: { ...this.motionSettings },
        customBeats: this.customBeats.map((b) => ({ ...b, rectsBySlot: { ...b.rectsBySlot } })),
        activeDoc: this.activeDoc,
        cards: this.cards,
      })
    ) as StudioSlideRecord;
  }

  private ensurePrimarySlide(): void {
    if (this.slides.length === 0) {
      this.slides = [this.captureCurrentSlideRecord()];
      this.activeSlideIndex = 0;
    }
  }

  private syncActiveSlideRecord(): void {
    if (this.slides.length === 0) {
      this.ensurePrimarySlide();
      return;
    }
    const existing = this.slides[this.activeSlideIndex];
    const updated = this.captureCurrentSlideRecord(existing);
    this.slides[this.activeSlideIndex] = updated;
  }

  private captureUndoRecord(): StudioUndoRecord {
    return cloneUndoRecord({
      canvasWidth: this.canvasWidth,
      canvasHeight: this.canvasHeight,
      canvasPadding: this.canvasPadding,
      canvasBgHex: this.canvasBgHex,
      brandAccentHex: this.brandAccentHex,
      backdrop: this.backdrop,
      backdropImageUrl: this.backdropImageUrl,
      grainEnabled: this.grainEnabled,
      cornerStyle: this.cornerStyle,
      fontPairing: this.fontPairing,
      hoverMode: this.hoverMode,
      motionSettings: { ...this.motionSettings },
      activeDoc: this.activeDoc,
      cards: this.cards,
      selectedCardIds: this.selectedCardIds,
    });
  }

  private pushUndo(): void {
    this.undoStack.push(this.captureUndoRecord());
    if (this.undoStack.length > MAX_UNDO_STEPS) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  private restoreUndoRecord(rec: StudioUndoRecord): void {
    const copy = cloneUndoRecord(rec);
    this.canvasWidth = copy.canvasWidth;
    this.canvasHeight = copy.canvasHeight;
    this.canvasPadding = copy.canvasPadding;
    this.canvasBgHex = copy.canvasBgHex;
    this.brandAccentHex = copy.brandAccentHex;
    this.backdrop = copy.backdrop;
    this.backdropImageUrl = copy.backdropImageUrl;
    this.grainEnabled = copy.grainEnabled;
    this.cornerStyle = copy.cornerStyle;
    this.fontPairing = copy.fontPairing;
    this.hoverMode = copy.hoverMode ?? 'lift';
    this.motionSettings = copy.motionSettings
      ? { ...DEFAULT_MOTION_SETTINGS, ...copy.motionSettings }
      : { ...DEFAULT_MOTION_SETTINGS };
    this.presetId = this.detectPresetId(this.canvasWidth, this.canvasHeight);
    this.activeDoc = copy.activeDoc;
    this.cards = copy.cards;
    this.selectedCardIds = copy.selectedCardIds;
    this.persistToLocalStorage();
    this.emitChange(true);
  }

  public undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.captureUndoRecord());
    this.restoreUndoRecord(prev);
  }

  public redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.captureUndoRecord());
    this.restoreUndoRecord(next);
  }

  private seedStarterLayout(): void {
    const rect = computeArtboardContentRect(this.canvasWidth, this.canvasHeight, this.canvasPadding);
    const created = createIntentBentoDocument(rect, 'executive-brief', {
      count: 5,
      gutterPt: 16,
      radiusPt: 20,
      seed: 48219,
      stylePreset: 'soft-modern',
      hierarchyMode: 'hero-accent',
    });
    if (!created.ok) return;

    this.seedTrail = [48219];
    this.seedIndex = 0;
    this.applyDocumentDirectly(
      created.value,
      {
        slot_01: 'Mosaika Studio\nDesign bounded Swiss bento grids for web, social & PowerPoint.',
        slot_02: '144\n+12 Intents\nCurated Blueprints',
        slot_03: 'Export Anywhere\nEditable .pptx slides\nVector SVG & 2× PNG\nResponsive Tailwind',
        slot_04: 'Weekly Velocity\n+38% MoM\n24, 38, 32, 54, 48, 76, 92',
        slot_05: 'Quick Start\npnpm create mosaika\ncd my-grid && pnpm dev',
      },
      {
        slot_02: 'kpi',
        slot_03: 'checklist',
        slot_04: 'chart',
        slot_05: 'code',
      },
      {
        slot_01: 'mesh',
        slot_02: 'glass',
        slot_03: 'glass',
        slot_04: 'glass',
        slot_05: 'glass',
      },
      {
        slot_01: 'STUDIO 2.0',
        slot_04: 'LIVE DATA',
        slot_05: 'DEV READY',
      },
      {
        slot_01: 'sparkles',
        slot_04: 'trending',
        slot_05: 'command',
      },
      {
        slot_01: 'bl',
      },
      {
        slot_04: 'sparkline',
      },
      {
        slot_01: 'rings',
      }
    );
    // Start cleanly in Canvas mode so first-time users see the calm Canvas controls!
    this.selectedCardIds = [];
  }

  private applyDocumentDirectly(
    doc: BentoDocumentState,
    initialTexts?: Record<string, string>,
    initialBlocks?: Record<string, CardBlockType>,
    initialSurfaces?: Record<string, CardSurfaceTreatment>,
    initialKickers?: Record<string, string>,
    initialIcons?: Record<string, CardIconId>,
    initialAligns?: Record<string, CardTextAlign>,
    initialVariants?: Record<string, CardWidgetVariant>,
    initialPatterns?: Record<string, CardPatternKind>
  ): void {
    this.activeDoc = doc;
    const specs = buildCellRenderSpecs(doc, { supportsCustomGeometry: true });
    const stylePayload = this.applyBrandAccentOverride(
      computeStylePayload(doc, {
        supportsShadows: true,
        isDarkTheme: this.isDarkTheme,
        commitUndoEntry: false,
      })
    );
    const styleBySlot = new Map(stylePayload.cells.map((c) => [c.slotId, c]));
    const prevBySlot = new Map(this.cards.map((c) => [c.slotId, c]));

    this.cards = specs.map((spec) => {
      const prev = prevBySlot.get(spec.slotId);
      const baseStyle = styleBySlot.get(spec.slotId) ?? { ...DEFAULT_CARD_STYLE, slotId: spec.slotId };
      return {
        id: prev?.id ?? `card_${this.cardSeq++}`,
        slotId: spec.slotId,
        rect: { ...spec.rect },
        cornerAdjustment: spec.cornerAdjustment,
        shapeKind: spec.shapeKind,
        svgPath: spec.svgPath,
        shapeName: spec.shapeName,
        role: spec.role,
        locked: spec.locked,
        zOrderIndex: spec.zOrderIndex,
        contentHint: spec.contentHint,
        tags: { ...spec.tags },
        text: initialTexts?.[spec.slotId] ?? prev?.text ?? '',
        kicker: initialKickers?.[spec.slotId] ?? prev?.kicker,
        icon: initialIcons?.[spec.slotId] ?? prev?.icon ?? 'none',
        textAlign: initialAligns?.[spec.slotId] ?? prev?.textAlign ?? 'tl',
        blockType: initialBlocks?.[spec.slotId] ?? prev?.blockType ?? 'text',
        widgetVariant: initialVariants?.[spec.slotId] ?? prev?.widgetVariant,
        pattern: initialPatterns?.[spec.slotId] ?? prev?.pattern ?? 'none',
        surfaceTreatment:
          initialSurfaces?.[spec.slotId] ??
          prev?.surfaceTreatment ??
          (this.backdrop !== 'paper' && spec.role !== 'hero' ? 'glass' : 'solid'),
        imageDataUrl: prev?.imageDataUrl,
        images: prev?.images ? [...prev.images] : undefined,
        videoUrl: prev?.videoUrl,
        videoName: prev?.videoName,
        mediaFit: prev?.mediaFit,
        mediaFocalX: prev?.mediaFocalX,
        mediaFocalY: prev?.mediaFocalY,
        slideshowTransition: prev?.slideshowTransition,
        slideshowIntervalSec: prev?.slideshowIntervalSec,
        hasScrim: prev?.hasScrim,
        customFillHex: prev?.customFillHex,
        borderStyle: prev?.borderStyle,
        shadowDepth: prev?.shadowDepth,
        textScale: prev?.textScale,
        keyframes: prev?.keyframes ? prev.keyframes.map((k) => ({ ...k })) : undefined,
        style:
          prev?.imageDataUrl || prev?.videoUrl
            ? { ...baseStyle, textColorHex: '#FFFFFF' }
            : prev?.customFillHex
              ? {
                  ...baseStyle,
                  fillHex: prev.customFillHex,
                  textColorHex: pickCrispTextOnCustomFill(prev.customFillHex),
                }
              : baseStyle,
      };
    });

    // Preserve any free/off-stage cards created in Stage mode that live outside the BSP doc
    if (this.studioMode === 'stage') {
      const specSlots = new Set(specs.map((s) => s.slotId));
      const fallbackStdStyle =
        stylePayload.cells.find((c) => c.slotId !== specs[0]?.slotId) ??
        stylePayload.cells[0] ?? { ...DEFAULT_CARD_STYLE };
      for (const prev of prevBySlot.values()) {
        if (!specSlots.has(prev.slotId)) {
          const nextStyle: CellStyleSpec =
            prev.imageDataUrl || prev.videoUrl
              ? { ...fallbackStdStyle, slotId: prev.slotId, textColorHex: '#FFFFFF' }
              : prev.customFillHex
                ? {
                    ...fallbackStdStyle,
                    slotId: prev.slotId,
                    fillHex: prev.customFillHex,
                    textColorHex: pickCrispTextOnCustomFill(prev.customFillHex),
                  }
                : { ...fallbackStdStyle, slotId: prev.slotId };
          this.cards.push({
            ...prev,
            style: nextStyle,
            keyframes: prev.keyframes ? prev.keyframes.map((k) => ({ ...k })) : undefined,
          });
        }
      }
    }

    // Keep valid selectedCardIds if they still exist
    const liveIds = new Set(this.cards.map((c) => c.id));
    this.selectedCardIds = this.selectedCardIds.filter((id) => liveIds.has(id));
    this.persistToLocalStorage();
  }

  private applyBrandAccentOverride(payload: StyleApplyPayload): StyleApplyPayload {
    if (payload.hierarchyMode !== 'hero-accent' || payload.presetId === 'wireframe') {
      return payload;
    }
    const heroSlotIds = new Set(
      this.activeDoc
        ? buildCellRenderSpecs(this.activeDoc, { supportsCustomGeometry: true })
            .filter((s) => s.role === 'hero')
            .map((s) => s.slotId)
        : []
    );
    return {
      ...payload,
      cells: payload.cells.map((cell) => {
        if (!heroSlotIds.has(cell.slotId)) return cell;
        return {
          ...cell,
          fillHex: this.brandAccentHex,
          textColorHex: pickCrispTextOnCustomFill(this.brandAccentHex),
        };
      }),
    };
  }

  public hydrateFromSharePayload(payload: ShareableStudioPayload): void {
    this.canvasWidth = Math.max(320, Math.min(3840, Math.round(payload.w)));
    this.canvasHeight = Math.max(240, Math.min(3840, Math.round(payload.h)));
    this.canvasPadding = Math.max(0, Math.round(payload.pad));
    this.canvasBgHex = payload.bg || '#FFFFFF';
    this.brandAccentHex = payload.accent || '#2563EB';
    this.backdrop = payload.backdrop ?? 'paper';
    this.grainEnabled = Boolean(payload.grain);
    this.cornerStyle = payload.corners ?? 'squircle';
    this.fontPairing = payload.font ?? 'swiss';
    this.hoverMode = payload.hover ?? 'lift';
    this.presetId = this.detectPresetId(this.canvasWidth, this.canvasHeight);
    this.seedTrail = [payload.state.params.seed];
    this.seedIndex = 0;
    this.applyDocumentDirectly(
      payload.state,
      payload.texts,
      payload.blocks,
      payload.surfaces,
      payload.kickers,
      payload.icons,
      payload.aligns,
      payload.variants,
      payload.patterns
    );
    this.emitChange(true);
  }

  public toSharePayload(): ShareableStudioPayload | null {
    if (!this.activeDoc) return null;
    const texts: Record<string, string> = {};
    const kickers: Record<string, string> = {};
    const icons: Record<string, CardIconId> = {};
    const aligns: Record<string, CardTextAlign> = {};
    const blocks: Record<string, CardBlockType> = {};
    const variants: Record<string, CardWidgetVariant> = {};
    const patterns: Record<string, CardPatternKind> = {};
    const surfaces: Record<string, CardSurfaceTreatment> = {};

    for (const card of this.cards) {
      if (card.text.trim().length > 0) texts[card.slotId] = card.text;
      if (card.kicker?.trim()) kickers[card.slotId] = card.kicker.trim();
      if (card.icon && card.icon !== 'none') icons[card.slotId] = card.icon;
      if (card.textAlign && card.textAlign !== 'tl') aligns[card.slotId] = card.textAlign;
      if (card.blockType && card.blockType !== 'text') blocks[card.slotId] = card.blockType;
      if (card.widgetVariant) variants[card.slotId] = card.widgetVariant;
      if (card.pattern && card.pattern !== 'none') patterns[card.slotId] = card.pattern;
      if (card.surfaceTreatment && card.surfaceTreatment !== 'solid') {
        surfaces[card.slotId] = card.surfaceTreatment;
      }
    }

    return {
      w: this.canvasWidth,
      h: this.canvasHeight,
      pad: this.canvasPadding,
      bg: this.canvasBgHex,
      accent: this.brandAccentHex,
      backdrop: this.backdrop,
      grain: this.grainEnabled,
      corners: this.cornerStyle,
      font: this.fontPairing,
      hover: this.hoverMode,
      state: this.activeDoc,
      texts,
      ...(Object.keys(kickers).length > 0 ? { kickers } : {}),
      ...(Object.keys(icons).length > 0 ? { icons } : {}),
      ...(Object.keys(aligns).length > 0 ? { aligns } : {}),
      ...(Object.keys(blocks).length > 0 ? { blocks } : {}),
      ...(Object.keys(variants).length > 0 ? { variants } : {}),
      ...(Object.keys(patterns).length > 0 ? { patterns } : {}),
      ...(Object.keys(surfaces).length > 0 ? { surfaces } : {}),
    };
  }

  private persistToLocalStorage(): void {
    if (this.disablePersistence) return;
    try {
      if (typeof globalThis.localStorage === 'undefined') return;
      const payload = this.toSharePayload();
      if (payload) {
        globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } else if (this.slides.length <= 1) {
        globalThis.localStorage.removeItem(STORAGE_KEY);
      }

      // Persist full Multi-Board workspace whenever >1 artboards, sticky notes, or connectors exist
      if (this.slides.length > 1 || this.stickyNotes.length > 0 || this.connectors.length > 0) {
        this.syncActiveSlideRecord();
        const deckPayload = {
          w: this.canvasWidth,
          h: this.canvasHeight,
          pad: this.canvasPadding,
          activeSlideIndex: this.activeSlideIndex,
          stickyNotes: this.stickyNotes,
          connectors: this.connectors,
          slides: this.slides.map((s) => ({
            ...s,
            backdropImageUrl:
              s.backdropImageUrl && s.backdropImageUrl.length < 180_000
                ? s.backdropImageUrl
                : undefined,
            cards: s.cards.map((c) => ({
              ...c,
              imageDataUrl:
                c.imageDataUrl && c.imageDataUrl.length < 180_000 ? c.imageDataUrl : undefined,
              images: c.images
                ? c.images.filter((url) => url.length < 180_000).slice(0, 6)
                : undefined,
            })),
          })),
        };
        globalThis.localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(deckPayload));
      } else {
        globalThis.localStorage.removeItem(DECK_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota or SSR/test environments
    }
  }

  private syncCardSeqFromSlides(): void {
    let maxCard = this.cardSeq;
    const scanCards = (list: StudioCard[]) => {
      const seen = new Set<string>();
      for (const c of list) {
        const m = /^card_(\d+)$/.exec(c.id);
        if (m) {
          const n = Number.parseInt(m[1]!, 10);
          if (Number.isFinite(n) && n >= maxCard) {
            maxCard = n + 1;
          }
        }
        if (seen.has(c.id)) {
          c.id = `card_${maxCard++}`;
        }
        seen.add(c.id);
      }
    };
    scanCards(this.cards);
    for (const s of this.slides) {
      scanCards(s.cards);
    }
    this.cardSeq = maxCard;

    let maxSticky = this.stickySeq;
    const seenStickies = new Set<string>();
    for (const n of this.stickyNotes) {
      const m = /^sticky_(\d+)$/.exec(n.id);
      if (m) {
        const num = Number.parseInt(m[1]!, 10);
        if (Number.isFinite(num) && num >= maxSticky) {
          maxSticky = num + 1;
        }
      }
      if (seenStickies.has(n.id)) {
        n.id = `sticky_${maxSticky++}`;
      }
      seenStickies.add(n.id);
    }
    this.stickySeq = maxSticky;

    let maxSlide = this.slideSeq;
    const seenSlides = new Set<string>();
    for (const s of this.slides) {
      const m = /^slide_(\d+)$/.exec(s.id);
      if (m) {
        const num = Number.parseInt(m[1]!, 10);
        if (Number.isFinite(num) && num >= maxSlide) {
          maxSlide = num + 1;
        }
      }
      if (seenSlides.has(s.id)) {
        s.id = `slide_${maxSlide++}`;
      }
      seenSlides.add(s.id);
    }
    this.slideSeq = maxSlide;

    let maxConn = this.connectorSeq;
    const validIds = new Set([
      ...this.slides.map((s) => s.id),
      ...this.stickyNotes.map((n) => n.id),
    ]);
    this.connectors = this.connectors.filter(
      (c) => validIds.has(c.fromId) && validIds.has(c.toId) && c.fromId !== c.toId
    );
    const seenConns = new Set<string>();
    for (const c of this.connectors) {
      const m = /^conn_(\d+)$/.exec(c.id);
      if (m) {
        const num = Number.parseInt(m[1]!, 10);
        if (Number.isFinite(num) && num >= maxConn) {
          maxConn = num + 1;
        }
      }
      if (seenConns.has(c.id)) {
        c.id = `conn_${maxConn++}`;
      }
      seenConns.add(c.id);
    }
    this.connectorSeq = maxConn;
  }

  private tryRestoreFromLocalStorage(): boolean {
    try {
      if (typeof globalThis.localStorage === 'undefined') return false;

      // 1. Try restoring multi-slide carousel deck first
      const rawDeck = globalThis.localStorage.getItem(DECK_STORAGE_KEY);
      if (rawDeck) {
        const parsedDeck = JSON.parse(rawDeck) as {
          w?: number;
          h?: number;
          pad?: number;
          activeSlideIndex?: number;
          slides?: StudioSlideRecord[];
          stickyNotes?: StudioStickyNote[];
          connectors?: StudioConnector[];
        };
        if (
          typeof parsedDeck.w === 'number' &&
          typeof parsedDeck.h === 'number' &&
          Array.isArray(parsedDeck.slides) &&
          parsedDeck.slides.length > 0
        ) {
          this.canvasWidth = Math.max(320, Math.min(3840, Math.round(parsedDeck.w)));
          this.canvasHeight = Math.max(240, Math.min(3840, Math.round(parsedDeck.h)));
          this.canvasPadding = Math.max(0, Math.round(parsedDeck.pad ?? 40));
          this.presetId = this.detectPresetId(this.canvasWidth, this.canvasHeight);
          this.slides = parsedDeck.slides;
          this.slideSeq = parsedDeck.slides.length + 1;
          this.stickyNotes = Array.isArray(parsedDeck.stickyNotes) ? parsedDeck.stickyNotes : [];
          this.stickySeq = this.stickyNotes.length + 1;
          this.connectors = Array.isArray(parsedDeck.connectors) ? parsedDeck.connectors : [];
          this.connectorSeq = this.connectors.length + 1;
          this.activeSlideIndex = Math.max(
            0,
            Math.min(parsedDeck.slides.length - 1, parsedDeck.activeSlideIndex ?? 0)
          );
          const activeSlide = this.slides[this.activeSlideIndex]!;
          this.loadSlideRecordIntoActiveCanvas(activeSlide);
          this.syncCardSeqFromSlides();
          this.seedTrail = [this.activeDoc?.params.seed ?? 48219];
          this.seedIndex = 0;
          return true;
        }
      }

      // 2. Fallback to single-slide payload
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as Partial<ShareableStudioPayload>;
      if (!parsed.state || typeof parsed.w !== 'number' || typeof parsed.h !== 'number') {
        return false;
      }
      const validState = hydrateStateFromJson(JSON.stringify(parsed.state));
      if (!validState) return false;
      this.hydrateFromSharePayload({
        w: parsed.w,
        h: parsed.h,
        pad: typeof parsed.pad === 'number' ? parsed.pad : 40,
        bg: typeof parsed.bg === 'string' ? parsed.bg : '#FFFFFF',
        accent: typeof parsed.accent === 'string' ? parsed.accent : '#2563EB',
        backdrop: parsed.backdrop ?? 'aurora',
        grain: parsed.grain ?? true,
        corners: parsed.corners ?? 'squircle',
        font: parsed.font ?? 'swiss',
        hover: parsed.hover ?? 'lift',
        state: validState,
        texts: parsed.texts ?? {},
        kickers: parsed.kickers,
        icons: parsed.icons,
        aligns: parsed.aligns,
        blocks: parsed.blocks,
        variants: parsed.variants,
        patterns: parsed.patterns,
        surfaces: parsed.surfaces,
      });
      return true;
    } catch {
      return false;
    }
  }

  private detectPresetId(w: number, h: number): string {
    const match = CANVAS_PRESETS.find((p) => p.width === w && p.height === h);
    return match ? match.id : 'custom';
  }

  private rebuildSnapshot(): void {
    this.syncActiveSlideRecord();
    this.cachedSnapshot = {
      studioMode: this.studioMode,
      isDarkTheme: this.isDarkTheme,
      brandKit: { ...this.brandKit, guidelines: [...this.brandKit.guidelines] },
      snapToGrid: this.snapToGrid,
      snapToBento: this.snapToBento,
      stageDurationSec: this.stageDurationSec,
      stageTimeSec: this.stageTimeSec,
      stagePlaying: this.stagePlaying,
      stageLoop: this.stageLoop,
      stageAutoKeyframe: this.stageAutoKeyframe,
      stageClipPreview: this.stageClipPreview,
      canvasWidth: this.canvasWidth,
      canvasHeight: this.canvasHeight,
      canvasPadding: this.canvasPadding,
      canvasBgHex: this.canvasBgHex,
      brandAccentHex: this.brandAccentHex,
      backdrop: this.backdrop,
      backdropImageUrl: this.backdropImageUrl,
      grainEnabled: this.grainEnabled,
      cornerStyle: this.cornerStyle,
      fontPairing: this.fontPairing,
      hoverMode: this.hoverMode,
      motionSettings: { ...this.motionSettings },
      customBeats: this.customBeats.map((b) => ({
        ...b,
        rectsBySlot: { ...b.rectsBySlot },
        splitRatios: b.splitRatios ? { ...b.splitRatios } : undefined,
      })),
      editingBeatId: this.editingBeatId,
      motionPlaying: this.motionPlaying,
      storyboardPlaying: this.storyboardPlaying,
      presetId: this.presetId,
      cards: [...this.cards],
      selectedCardIds: [...this.selectedCardIds],
      activeDoc: this.activeDoc,
      activeAnimation: this.activeAnimation,
      animationRunId: this.animationRunId,
      savedBlueprints: [...this.savedBlueprints],
      slides: this.slides.map((s) => {
        const w = Math.max(1, s.canvasWidth || this.canvasWidth);
        const h = Math.max(1, s.canvasHeight || this.canvasHeight);
        return {
          id: s.id,
          title: s.title,
          presetId: s.presetId || this.presetId,
          canvasWidth: w,
          canvasHeight: h,
          accentHex: s.brandAccentHex,
          bgHex: s.canvasBgHex,
          cardCount: s.cards.length,
          boardX: s.boardX ?? 0,
          boardY: s.boardY ?? 0,
          boardColor: s.boardColor ?? 'none',
          previewCells: s.cards.map((c) => ({
            left: Math.max(0, Math.min(1, c.rect.left / w)),
            top: Math.max(0, Math.min(1, c.rect.top / h)),
            width: Math.max(0.02, Math.min(1, c.rect.width / w)),
            height: Math.max(0.02, Math.min(1, c.rect.height / h)),
            isHero: c.role === 'hero',
          })),
        };
      }),
      activeSlideIndex: this.activeSlideIndex,
      stickyNotes: this.stickyNotes.map((n) => ({ ...n })),
      connectors: this.connectors.map((c) => ({ ...c })),
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      canSeedBack: this.seedIndex > 0,
      canSeedForward: this.seedIndex < this.seedTrail.length - 1,
      version: this.version,
    };
  }

  private emitChange(notifySelection = false): void {
    this.version += 1;
    this.rebuildSnapshot();
    for (const listener of this.stateListeners) {
      listener();
    }
    if (notifySelection) {
      for (const listener of this.selectionListeners) {
        listener();
      }
    }
  }

  public subscribe(listener: () => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  public getSnapshot(): StudioSnapshot {
    return this.cachedSnapshot;
  }

  // --- Motion Stage Mode (Single Artboard + Infinite Pasteboard + Multi-Track Property Keyframes) ---

  public setStudioMode(mode: StudioMode): void {
    if (this.studioMode === mode) return;
    this.studioMode = mode;
    if (mode === 'stage') {
      this.motionPlaying = false;
      this.storyboardPlaying = false;
    } else {
      this.stagePlaying = false;
      // Ensure every card has a clean on-stage static rect when switching to Multi-Artboard Boards mode
      for (const card of this.cards) {
        if (
          card.keyframes &&
          card.keyframes.length > 0 &&
          !isRectIntersectingStage(
            card.rect.left,
            card.rect.top,
            card.rect.width,
            card.rect.height,
            this.canvasWidth,
            this.canvasHeight
          )
        ) {
          const onStageKf = [...card.keyframes]
            .reverse()
            .find((k) =>
              isRectIntersectingStage(
                k.x,
                k.y,
                k.width,
                k.height,
                this.canvasWidth,
                this.canvasHeight
              )
            );
          if (onStageKf) {
            card.rect = {
              left: onStageKf.x,
              top: onStageKf.y,
              width: onStageKf.width,
              height: onStageKf.height,
            };
          }
        }
      }
      this.syncActiveSlideRecord();
    }
    this.emitChange(false);
  }

  public setSnapOptions(patch: { snapToGrid?: boolean; snapToBento?: boolean }): void {
    if (patch.snapToGrid !== undefined) {
      this.snapToGrid = patch.snapToGrid;
    }
    if (patch.snapToBento !== undefined) {
      this.snapToBento = patch.snapToBento;
      if (patch.snapToBento && this.studioMode === 'stage') {
        this.snapOnStageCardsToBento(false);
        return;
      }
    }
    this.emitChange(false);
  }

  public setStageTime(timeSec: number): void {
    const clamped = Math.max(0, Math.min(this.stageDurationSec, roundTimeSec(timeSec)));
    if (Math.abs(clamped - this.stageTimeSec) < 0.001) return;
    this.stageTimeSec = clamped;
    this.emitChange(false);
  }

  public setStageDuration(durationSec: number): void {
    const next = Math.max(2, Math.min(20, Math.round(durationSec)));
    if (next === this.stageDurationSec) return;
    this.stageDurationSec = next;
    if (this.stageTimeSec > next) {
      this.stageTimeSec = next;
    }
    this.emitChange(false);
  }

  public setStagePlaying(playing: boolean): void {
    this.stagePlaying = playing;
    this.emitChange(false);
  }

  public setStageLoop(loop: boolean): void {
    this.stageLoop = loop;
    this.emitChange(false);
  }

  public setStageAutoKeyframe(auto: boolean): void {
    this.stageAutoKeyframe = auto;
    this.emitChange(false);
  }

  public setStageClipPreview(clip: boolean): void {
    this.stageClipPreview = clip;
    this.emitChange(false);
  }

  /**
   * Adds a brand-new freely movable & resizable card on the stage or parked around any edge of the Artboard.
   */
  public addFreeCard(
    placement: 'center' | 'left' | 'right' | 'top' | 'bottom' = 'right'
  ): StudioCard {
    this.pushUndo();
    const num = this.cards.length + 1;
    const slotNum = String(num).padStart(2, '0');
    const defaultW = Math.round(Math.min(440, Math.max(260, this.canvasWidth * 0.28)));
    const defaultH = Math.round(Math.min(340, Math.max(220, this.canvasHeight * 0.34)));
    const m = Math.max(16, this.canvasPadding);
    const offsetStep = ((num - 1) % 4) * 32;

    let left = Math.round((this.canvasWidth - defaultW) / 2 + offsetStep);
    let top = Math.round((this.canvasHeight - defaultH) / 2 + offsetStep);

    if (placement === 'left') {
      left = -defaultW - 96;
      top = Math.min(this.canvasHeight - defaultH - m, m + offsetStep * 2);
    } else if (placement === 'right') {
      left = this.canvasWidth + 96;
      top = Math.min(this.canvasHeight - defaultH - m, m + offsetStep * 2);
    } else if (placement === 'top') {
      left = Math.min(this.canvasWidth - defaultW - m, m + offsetStep * 3);
      top = -defaultH - 96;
    } else if (placement === 'bottom') {
      left = Math.min(this.canvasWidth - defaultW - m, m + offsetStep * 3);
      top = this.canvasHeight + 96;
    }

    const baseStyle = this.cards.find((c) => c.role !== 'hero')?.style ?? {
      ...DEFAULT_CARD_STYLE,
      fillHex: this.isDarkTheme ? '#181A20' : '#FFFFFF',
      textColorHex: this.isDarkTheme ? '#F4F4F5' : '#111827',
    };

    const newCard: StudioCard = {
      id: `card_${this.cardSeq++}`,
      slotId: `slot_free_${this.cardSeq}`,
      rect: { left, top, width: defaultW, height: defaultH },
      cornerAdjustment: 0.08,
      shapeKind: 'rect',
      shapeName: `Stage Card ${slotNum}`,
      role: 'standard',
      locked: false,
      zOrderIndex: this.cards.length,
      tags: {},
      text: `Card ${slotNum}\nDrag onto the stage or drop an image / video clip here.`,
      kicker: placement === 'center' ? 'STAGE CARD' : `OFF-STAGE · ${placement.toUpperCase()}`,
      icon: 'sparkles',
      textAlign: 'tl',
      blockType: 'text',
      surfaceTreatment: this.backdrop !== 'paper' ? 'glass' : 'solid',
      keyframes: [
        {
          id: makeKeyframeId('kf'),
          timeSec: roundTimeSec(this.stageTimeSec),
          x: left,
          y: top,
          width: defaultW,
          height: defaultH,
          opacity: 1,
          scale: 1,
          rotation: 0,
          easing: 'ease-out',
        },
      ],
      style: { ...baseStyle, slotId: `slot_free_${this.cardSeq}` },
    };

    this.cards.push(newCard);
    this.selectedCardIds = [newCard.id];
    if (this.snapToBento && placement === 'center') {
      this.snapOnStageCardsToBento(false);
    } else {
      this.persistToLocalStorage();
      this.emitChange(true);
    }
    return newCard;
  }

  /**
   * Free drag / resize / opacity / scale / rotation update for any card in Stage mode.
   * When auto-keyframe is enabled (or the card already has keyframes), updates/inserts a keyframe at `stageTimeSec`.
   */
  public updateCardFreeTransform(
    cardId: string,
    rect: RectPt,
    options?: {
      opacity?: number;
      scale?: number;
      rotation?: number;
      easing?: StageEasingId;
      recordUndo?: boolean;
    }
  ): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    if (options?.recordUndo) {
      this.pushUndo();
    }

    const nextRect: RectPt = {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      width: Math.max(60, Math.round(rect.width)),
      height: Math.max(60, Math.round(rect.height)),
    };

    const currentPose = evaluateCardAtTime(
      target,
      this.stageTimeSec,
      this.canvasWidth,
      this.canvasHeight
    );
    const nextOpacity = options?.opacity ?? currentPose.opacity;
    const nextScale = options?.scale ?? currentPose.scale;
    const nextRotation = options?.rotation ?? currentPose.rotation;

    const shouldKeyframe =
      this.studioMode === 'stage' &&
      (this.stageAutoKeyframe || (target.keyframes && target.keyframes.length > 0));

    if (shouldKeyframe) {
      // Seed an anchor at t=0 first if the user scrubbed forward and moved an un-keyframed card!
      let baseKfs = target.keyframes ? [...target.keyframes] : [];
      if (baseKfs.length === 0 && this.stageTimeSec > 0.08) {
        baseKfs = upsertCardKeyframe(baseKfs, {
          timeSec: 0,
          x: target.rect.left,
          y: target.rect.top,
          width: target.rect.width,
          height: target.rect.height,
          opacity: 1,
          scale: 1,
          rotation: 0,
          easing: 'linear',
        });
      }
      const existingAtT = baseKfs.find((k) => Math.abs(k.timeSec - this.stageTimeSec) <= 0.08);
      target.keyframes = upsertCardKeyframe(baseKfs, {
        timeSec: this.stageTimeSec,
        x: nextRect.left,
        y: nextRect.top,
        width: nextRect.width,
        height: nextRect.height,
        opacity: nextOpacity,
        scale: nextScale,
        rotation: nextRotation,
        easing: options?.easing ?? existingAtT?.easing ?? 'ease-out',
      });
    }

    if (!target.keyframes || target.keyframes.length <= 1 || this.stageTimeSec <= 0.08) {
      target.rect = nextRect;
    }

    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public upsertCardKeyframeAtCurrentTime(
    cardId: string,
    patch?: Partial<Omit<CardKeyframe, 'id'>>
  ): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    const pose = evaluateCardAtTime(target, this.stageTimeSec, this.canvasWidth, this.canvasHeight);
    const existingAtT = target.keyframes?.find(
      (k) => Math.abs(k.timeSec - this.stageTimeSec) <= 0.08
    );
    target.keyframes = upsertCardKeyframe(target.keyframes, {
      timeSec: patch?.timeSec ?? this.stageTimeSec,
      x: patch?.x ?? pose.x,
      y: patch?.y ?? pose.y,
      width: patch?.width ?? pose.width,
      height: patch?.height ?? pose.height,
      opacity: patch?.opacity ?? pose.opacity,
      scale: patch?.scale ?? pose.scale,
      rotation: patch?.rotation ?? pose.rotation,
      easing: patch?.easing ?? existingAtT?.easing ?? 'ease-out',
    });
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public moveCardKeyframeTime(cardId: string, keyframeId: string, nextTimeSec: number): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target || !target.keyframes) return;
    const kf = target.keyframes.find((k) => k.id === keyframeId);
    if (!kf) return;
    kf.timeSec = Math.max(0, Math.min(this.stageDurationSec, roundTimeSec(nextTimeSec)));
    target.keyframes = [...target.keyframes].sort((a, b) => a.timeSec - b.timeSec);
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardKeyframeEasing(cardId: string, keyframeId: string, easing: StageEasingId): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target || !target.keyframes) return;
    const kf = target.keyframes.find((k) => k.id === keyframeId);
    if (!kf) return;
    this.pushUndo();
    kf.easing = easing;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public deleteCardKeyframe(cardId: string, keyframeId: string): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target || !target.keyframes) return;
    this.pushUndo();
    const next = target.keyframes.filter((k) => k.id !== keyframeId);
    target.keyframes = next.length > 0 ? next : undefined;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public clearCardKeyframes(cardId: string): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    const pose = evaluateCardAtTime(target, this.stageTimeSec, this.canvasWidth, this.canvasHeight);
    target.rect = {
      left: Math.round(pose.x),
      top: Math.round(pose.y),
      width: Math.round(pose.width),
      height: Math.round(pose.height),
    };
    target.keyframes = undefined;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * 1-Click motion helper: creates crisp off-stage -> on-stage entrance, exit, or off-stage parking keyframes.
   */
  public applyCardMotionPreset(
    cardId: string,
    kind:
      | 'enter-left'
      | 'enter-right'
      | 'enter-top'
      | 'enter-bottom'
      | 'enter-center'
      | 'exit-left'
      | 'exit-right'
      | 'exit-top'
      | 'exit-bottom'
      | 'exit-fade'
      | 'park-left'
      | 'park-right'
      | 'park-bottom'
  ): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    const pose = evaluateCardAtTime(target, this.stageTimeSec, this.canvasWidth, this.canvasHeight);
    const currentRect: RectPt = {
      left: pose.x,
      top: pose.y,
      width: pose.width,
      height: pose.height,
    };

    // If card is currently off-stage and user clicks "Enter from ...", land it cleanly inside the stage!
    const m = Math.max(16, this.canvasPadding);
    const onStageTargetRect: RectPt = pose.isOnStage
      ? currentRect
      : {
          left: Math.round((this.canvasWidth - currentRect.width) / 2),
          top: Math.round((this.canvasHeight - currentRect.height) / 2),
          width: Math.min(this.canvasWidth - m * 2, currentRect.width),
          height: Math.min(this.canvasHeight - m * 2, currentRect.height),
        };

    if (kind.startsWith('park-')) {
      const dir = kind.replace('park-', '') as 'left' | 'right' | 'bottom';
      const off = computeOffStageRect(onStageTargetRect, dir, this.canvasWidth, this.canvasHeight);
      this.updateCardFreeTransform(
        cardId,
        {
          left: off.x,
          top: off.y,
          width: currentRect.width,
          height: currentRect.height,
        },
        { opacity: 1, scale: 1, easing: 'ease-in-out', recordUndo: false }
      );
      return;
    }

    if (kind.startsWith('enter-')) {
      const dir = kind.replace('enter-', '') as 'left' | 'right' | 'top' | 'bottom' | 'center';
      const landT = Math.min(this.stageDurationSec, Math.max(0.85, this.stageTimeSec || 0.9));
      const [k0, k1] = buildEntranceKeyframes(
        onStageTargetRect,
        dir,
        landT,
        0.85,
        this.canvasWidth,
        this.canvasHeight,
        dir === 'center' ? 'spring' : 'ease-out'
      );
      let nextKfs = upsertCardKeyframe(target.keyframes, k0);
      nextKfs = upsertCardKeyframe(nextKfs, k1);
      target.keyframes = nextKfs;
      this.stageTimeSec = k1.timeSec;
    } else if (kind.startsWith('exit-')) {
      const dir = kind.replace('exit-', '') as 'left' | 'right' | 'top' | 'bottom' | 'fade';
      const startT = Math.min(
        Math.max(0.4, this.stageDurationSec - 0.95),
        Math.max(0.8, this.stageTimeSec)
      );
      const [k0, k1] = buildExitKeyframes(
        onStageTargetRect,
        dir,
        startT,
        0.85,
        this.canvasWidth,
        this.canvasHeight,
        'ease-in'
      );
      let nextKfs = upsertCardKeyframe(target.keyframes, k0);
      nextKfs = upsertCardKeyframe(nextKfs, k1);
      target.keyframes = nextKfs;
      this.stageTimeSec = k1.timeSec;
    }

    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * Runs @bento/core's zero-overlap Swiss grid engine ONLY on cards currently on-stage
   * (inside the Artboard), respecting the consistent outer Artboard margin, and records
   * crisp keyframes at `stageTimeSec` while leaving off-stage cards parked undisturbed!
   */
  public snapOnStageCardsToBento(shuffle = false): void {
    const evaluated = this.cards.map((card) => ({
      card,
      pose: evaluateCardAtTime(card, this.stageTimeSec, this.canvasWidth, this.canvasHeight),
    }));
    const onStage = evaluated.filter((item) => item.pose.isOnStage);
    if (onStage.length === 0) return;

    this.pushUndo();
    const outerRect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    const baseSeed = this.activeDoc?.params.seed ?? 48219;
    const nextSeed = shuffle ? nextDeterministicSeed(baseSeed + 7919) : baseSeed;
    const gutterPt = this.activeDoc?.params.gutterPt ?? 16;
    const radiusPt = this.activeDoc?.params.radiusPt ?? 20;

    let targetRects: RectPt[] = [];
    if (onStage.length === 1) {
      targetRects = [outerRect];
    } else {
      const generated = createIntentBentoDocument(
        outerRect,
        this.activeDoc?.params.intent ?? 'executive-brief',
        {
          count: Math.min(8, onStage.length),
          gutterPt,
          radiusPt,
          seed: nextSeed,
          stylePreset: this.activeDoc?.params.stylePreset ?? 'soft-modern',
          hierarchyMode: this.activeDoc?.params.hierarchyMode ?? 'hero-accent',
        }
      );
      if (generated.ok) {
        this.activeDoc = generated.value;
        targetRects = buildCellRenderSpecs(generated.value, { supportsCustomGeometry: true }).map(
          (s) => s.rect
        );
      }
    }

    if (targetRects.length === 0) return;

    onStage.forEach(({ card, pose }, idx) => {
      const r = targetRects[idx % targetRects.length]!;
      let baseKfs = card.keyframes ? [...card.keyframes] : [];
      if (baseKfs.length === 0 && this.stageTimeSec > 0.08) {
        baseKfs = upsertCardKeyframe(baseKfs, {
          timeSec: 0,
          x: pose.x,
          y: pose.y,
          width: pose.width,
          height: pose.height,
          opacity: pose.opacity,
          scale: pose.scale,
          rotation: pose.rotation,
          easing: 'linear',
        });
      }
      card.keyframes = upsertCardKeyframe(baseKfs, {
        timeSec: this.stageTimeSec,
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
        opacity: 1,
        scale: 1,
        rotation: 0,
        easing: 'ease-in-out',
      });
      if (this.stageTimeSec <= 0.08 || card.keyframes.length <= 1) {
        card.rect = { ...r };
      }
    });

    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * Loads one of our curated Single-Stage Motion Templates (e.g., Off-Stage Launch Reveal,
   * Full-Bleed Marquee Reel, Two-Act Stage Swap) onto ONE Artboard with real property keyframes.
   */
  public applyStageTemplate(template: StageMotionTemplate): { isDark: boolean } {
    this.pushUndo();
    this.studioMode = 'stage';
    this.motionPlaying = false;
    this.storyboardPlaying = false;
    this.stagePlaying = false;

    this.isDarkTheme = template.isDark;
    this.presetId = template.canvasPresetId;
    this.canvasWidth = template.canvasWidth;
    this.canvasHeight = template.canvasHeight;
    this.canvasPadding = template.outerMargin;
    this.brandAccentHex = template.brandAccentHex;
    this.canvasBgHex = template.canvasBgHex;
    this.backdrop = template.backdrop;
    this.fontPairing = template.fontPairing;
    this.stageDurationSec = template.durationSec;
    this.stageTimeSec = 0;

    // Reset to a single clean Stage artboard
    const contentRect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    const docRes = createIntentBentoDocument(contentRect, 'executive-brief', {
      count: Math.min(6, Math.max(2, template.cards.length)),
      gutterPt: 16,
      radiusPt: 20,
      seed: 48219,
      stylePreset: 'soft-modern',
      hierarchyMode: 'hero-accent',
    });
    if (docRes.ok) {
      this.activeDoc = docRes.value;
    }

    this.cards = template.cards.map((spec, idx) => {
      const kfs: CardKeyframe[] = spec.keyframes.map((k, kIdx) => ({
        ...k,
        id: makeKeyframeId(`tpl_${idx}_${kIdx}`),
      }));
      const restKf =
        [...kfs]
          .reverse()
          .find((k) =>
            isRectIntersectingStage(
              k.x,
              k.y,
              k.width,
              k.height,
              this.canvasWidth,
              this.canvasHeight
            )
          ) ?? kfs[0]!;
      const isHero = spec.role === 'hero';
      const fillHex =
        spec.customFillHex ??
        (isHero
          ? template.brandAccentHex
          : template.isDark
            ? '#16181F'
            : '#FFFFFF');
      const textColorHex =
        spec.customFillHex
          ? pickCrispTextOnCustomFill(spec.customFillHex)
          : isHero
            ? '#FFFFFF'
            : template.isDark
              ? '#F4F4F5'
              : '#111827';

      return {
        id: `card_${this.cardSeq++}`,
        slotId: spec.slotId,
        rect: {
          left: restKf.x,
          top: restKf.y,
          width: restKf.width,
          height: restKf.height,
        },
        cornerAdjustment: 0.08,
        shapeKind: 'rect',
        shapeName: `Stage Card ${idx + 1}`,
        role: spec.role,
        locked: false,
        zOrderIndex: idx,
        tags: {},
        text: spec.text,
        kicker: spec.kicker,
        icon: spec.icon ?? 'none',
        textAlign: spec.textAlign ?? 'tl',
        blockType: spec.blockType ?? 'text',
        widgetVariant: spec.widgetVariant,
        pattern: spec.pattern ?? 'none',
        surfaceTreatment: spec.surfaceTreatment ?? (isHero ? 'mesh' : 'glass'),
        customFillHex: spec.customFillHex ?? null,
        keyframes: kfs,
        style: {
          slotId: spec.slotId,
          fillHex,
          borderColorHex: template.isDark ? '#FFFFFF' : '#111827',
          borderWeightPt: 0.75,
          borderTransparency: template.isDark ? 0.86 : 0.9,
          borderDashed: false,
          textColorHex,
          shadow: null,
        },
      };
    });

    this.slides = [this.captureCurrentSlideRecord(undefined, template.name)];
    this.activeSlideIndex = 0;
    this.connectors = [];
    this.stickyNotes = [];
    this.selectedCardIds = this.cards[0] ? [this.cards[0].id] : [];
    this.stagePlaying = true;
    this.persistToLocalStorage();
    this.emitChange(true);
    return { isDark: template.isDark };
  }

  /**
   * 1-Click Stagger on Motion Stage: offsets every card's keyframe timeline smoothly by `stepSec`
   * (auto-creating crisp off-stage entrances for cards without keyframes yet) and plays from 0s!
   */
  public staggerStageCards(stepSec = 0.18): void {
    if (this.cards.length === 0) return;
    this.pushUndo();
    const ordered = [...this.cards].sort((a, b) => a.zOrderIndex - b.zOrderIndex);
    ordered.forEach((card, idx) => {
      card.keyframes = computeStaggeredKeyframesForCard(
        idx,
        card.rect,
        card.keyframes,
        stepSec,
        this.stageDurationSec,
        this.canvasWidth,
        this.canvasHeight
      );
    });
    this.stageTimeSec = 0;
    this.stagePlaying = true;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * 1-Click Full-Bleed Marquee Strip: pins the Hero card at top (if >= 4 cards) and arranges
   * the remaining cards into a smooth linear full-bleed scrolling marquee strip across the Stage.
   */
  public applyStageMarqueeRow(): void {
    if (this.cards.length < 2) return;
    this.pushUndo();
    const m = Math.max(16, this.canvasPadding);
    const gutter = this.activeDoc?.params.gutterPt ?? 16;
    const ordered = [...this.cards].sort((a, b) => a.zOrderIndex - b.zOrderIndex);
    const hasPinnedHero = ordered.length >= 4;
    const marqueeCards = hasPinnedHero ? ordered.slice(1) : ordered;

    if (hasPinnedHero) {
      const hero = ordered[0]!;
      const heroH = Math.round((this.canvasHeight - m * 2 - gutter) * 0.44);
      const heroRect: RectPt = {
        left: m,
        top: m,
        width: this.canvasWidth - m * 2,
        height: heroH,
      };
      hero.rect = heroRect;
      hero.keyframes = [
        {
          id: makeKeyframeId('mq_hero_0'),
          timeSec: 0,
          x: heroRect.left,
          y: heroRect.top,
          width: heroRect.width,
          height: heroRect.height,
          opacity: 1,
          scale: 1,
          rotation: 0,
          easing: 'ease-out',
        },
        {
          id: makeKeyframeId('mq_hero_1'),
          timeSec: this.stageDurationSec,
          x: heroRect.left,
          y: heroRect.top,
          width: heroRect.width,
          height: heroRect.height,
          opacity: 1,
          scale: 1,
          rotation: 0,
          easing: 'linear',
        },
      ];
    }

    const rowTopY = hasPinnedHero
      ? Math.round(m + (this.canvasHeight - m * 2 - gutter) * 0.44 + gutter)
      : Math.round(m + (this.canvasHeight - m * 2) * 0.16);
    const rowHeight = hasPinnedHero
      ? Math.max(180, this.canvasHeight - rowTopY - m)
      : Math.round((this.canvasHeight - m * 2) * 0.68);

    marqueeCards.forEach((card, idx) => {
      const [k0, k1] = buildMarqueeRowKeyframes(
        idx,
        marqueeCards.length,
        this.canvasWidth,
        m,
        gutter,
        this.stageDurationSec,
        rowTopY,
        rowHeight
      );
      card.keyframes = [k0, k1];
      card.rect = { left: k0.x, top: k0.y, width: k0.width, height: k0.height };
    });

    this.stageTimeSec = 0;
    this.stagePlaying = true;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * Aligns a selected Stage card cleanly to an Outer Margin edge or Stage Center axis.
   */
  public alignStageCard(cardId: string, edge: StageAlignEdge): void {
    const card = this.cards.find((c) => c.id === cardId);
    if (!card) return;
    const pose = evaluateCardAtTime(card, this.stageTimeSec, this.canvasWidth, this.canvasHeight);
    const aligned = computeStageAlignedRect(
      { left: pose.x, top: pose.y, width: pose.width, height: pose.height },
      edge,
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    this.updateCardFreeTransform(cardId, aligned, { recordUndo: true });
  }

  /**
   * Duplicates a Stage card (Ctrl+D) with its visual style, media, and offset position.
   */
  public duplicateStageCard(cardId: string): StudioCard | null {
    const source = this.cards.find((c) => c.id === cardId);
    if (!source) return null;
    this.pushUndo();
    const pose = evaluateCardAtTime(source, this.stageTimeSec, this.canvasWidth, this.canvasHeight);
    const cloned = JSON.parse(JSON.stringify(source)) as StudioCard;
    const nextSeq = this.cardSeq++;
    cloned.id = `card_${nextSeq}`;
    cloned.slotId = `slot_free_${nextSeq}`;
    cloned.zOrderIndex = this.cards.length;
    cloned.role = 'standard';
    cloned.rect = {
      left: Math.round(pose.x + 32),
      top: Math.round(pose.y + 32),
      width: Math.round(pose.width),
      height: Math.round(pose.height),
    };
    cloned.keyframes = source.keyframes
      ? source.keyframes.map((k) => ({
          ...k,
          id: makeKeyframeId('dup'),
          x: Math.round(k.x + 32),
          y: Math.round(k.y + 32),
        }))
      : [
          {
            id: makeKeyframeId('dup'),
            timeSec: roundTimeSec(this.stageTimeSec),
            x: cloned.rect.left,
            y: cloned.rect.top,
            width: cloned.rect.width,
            height: cloned.rect.height,
            opacity: pose.opacity,
            scale: pose.scale,
            rotation: pose.rotation,
            easing: 'ease-out',
          },
        ];
    this.cards.push(cloned);
    this.selectedCardIds = [cloned.id];
    this.persistToLocalStorage();
    this.emitChange(true);
    return cloned;
  }

  /**
   * Brand Ingestion & Bento Brand Guidelines Generator:
   * Applies an ingested BrandKit (extracted from a brand doc, CSS/JSON tokens, or logo/assets)
   * to the workspace — and optionally builds a complete 6-card Bento Brand Guidelines architecture!
   */
  public applyBrandKit(
    kit: BrandKit,
    options?: { generateGuidelinesBento?: boolean; animateEntrance?: boolean }
  ): { isDark: boolean } {
    this.pushUndo();
    this.brandKit = { ...kit, guidelines: [...kit.guidelines] };
    this.isDarkTheme = kit.isDark;
    this.brandAccentHex = kit.primaryHex;
    this.canvasBgHex = kit.surfaceHex;
    this.fontPairing = kit.fontPairing;
    this.cornerStyle = kit.cornerStyle;
    this.canvasPadding = Math.max(8, Math.min(72, Math.round(kit.outerMargin)));
    this.backdrop = kit.isDark ? 'dusk' : 'paper';

    if (options?.generateGuidelinesBento) {
      const rect = computeArtboardContentRect(
        this.canvasWidth,
        this.canvasHeight,
        this.canvasPadding
      );
      const created = createIntentBentoDocument(rect, 'editorial-story', {
        count: 6,
        gutterPt: 16,
        radiusPt: kit.cornerStyle === 'squircle' ? 20 : 10,
        seed: 22109,
        stylePreset: 'soft-modern',
        hierarchyMode: 'hero-accent',
      });
      if (created.ok) {
        const seeds = buildBrandGuidelineBentoCards(kit);
        this.applyCardSeedsToDocument(created.value, seeds);
        // Attach ingested brand logo onto the Logo Lockup card cleanly
        if (kit.logoDataUrl) {
          const logoCard = this.cards.find((c) => c.blockType === 'logo');
          if (logoCard) {
            logoCard.imageDataUrl = kit.logoDataUrl;
            logoCard.hasScrim = false;
          }
        }
        // In Stage mode, add silky staggered off-stage entrances if requested
        if (this.studioMode === 'stage' && options.animateEntrance !== false) {
          const ordered = [...this.cards].sort((a, b) => a.zOrderIndex - b.zOrderIndex);
          ordered.forEach((card, idx) => {
            card.keyframes = computeStaggeredKeyframesForCard(
              idx,
              card.rect,
              undefined,
              0.16,
              this.stageDurationSec,
              this.canvasWidth,
              this.canvasHeight
            );
          });
          this.stageTimeSec = 0;
          this.stagePlaying = true;
        }
      }
    } else if (this.activeDoc) {
      const nextAnchor = computeArtboardContentRect(
        this.canvasWidth,
        this.canvasHeight,
        this.canvasPadding
      );
      const resizedDoc: BentoDocumentState = {
        ...this.activeDoc,
        revision: this.activeDoc.revision + 1,
        anchorRect: nextAnchor,
      };
      this.applyDocumentDirectly(resizedDoc);
    }

    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.persistToLocalStorage();
    this.emitChange(true);
    return { isDark: kit.isDark };
  }

  /**
   * Generates a complete 3-Board Brand Book (Identity & Logo -> Color & Typography -> Applications)
   * linked with Theme Sync connectors and clickable Image/Mockup/Video placeholders.
   */
  public applyBrandBook(kit: BrandKit): { isDark: boolean } {
    this.pushUndo();
    this.studioMode = 'boards';
    this.stagePlaying = false;
    this.brandKit = { ...kit, guidelines: [...kit.guidelines] };
    this.isDarkTheme = kit.isDark;
    this.brandAccentHex = kit.primaryHex;
    this.canvasBgHex = kit.surfaceHex;
    this.fontPairing = kit.fontPairing;
    this.cornerStyle = kit.cornerStyle;
    this.canvasPadding = Math.max(8, Math.min(72, Math.round(kit.outerMargin)));
    this.backdrop = kit.isDark ? 'dusk' : 'paper';

    const rect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    const boardSpecs = buildBrandBookBoards(kit);
    const nextSlides: StudioSlideRecord[] = [];
    const gapX = 200;

    boardSpecs.forEach((spec, idx) => {
      const created = createIntentBentoDocument(rect, 'editorial-story', {
        count: spec.count,
        gutterPt: 16,
        radiusPt: kit.cornerStyle === 'squircle' ? 20 : 10,
        seed: spec.seed,
        stylePreset: 'soft-modern',
        hierarchyMode: 'hero-accent',
      });
      if (!created.ok) return;
      this.applyCardSeedsToDocument(created.value, spec.cards);
      if (kit.logoDataUrl) {
        const logoCard = this.cards.find((c) => c.blockType === 'logo');
        if (logoCard) {
          logoCard.imageDataUrl = kit.logoDataUrl;
          logoCard.hasScrim = false;
        }
      }
      const rec = this.captureCurrentSlideRecord(undefined, spec.title);
      rec.customTitle = true;
      rec.boardX = idx * (this.canvasWidth + gapX);
      rec.boardY = 0;
      nextSlides.push(rec);
    });

    if (nextSlides.length === 0) return { isDark: kit.isDark };

    this.slides = nextSlides;
    this.activeSlideIndex = 0;
    this.loadSlideRecordIntoActiveCanvas(this.slides[0]!);
    this.connectors = [];
    for (let i = 0; i < this.slides.length - 1; i++) {
      this.connectors.push({
        id: `conn_${this.connectorSeq++}`,
        fromId: this.slides[i]!.id,
        fromPort: 'right',
        toId: this.slides[i + 1]!.id,
        toPort: 'left',
        label: 'Next',
        syncTheme: true,
        transition: 'slide',
      });
    }
    this.stickyNotes = [];
    this.persistToLocalStorage();
    this.emitChange(true);
    return { isDark: kit.isDark };
  }

  // --- Wave 1 Calm Studio Look & Craft Controls ---

  public setTheme(isDark: boolean): void {
    this.isDarkTheme = isDark;
    this.canvasBgHex = isDark ? '#0D0F0F' : '#FFFFFF';
    if (this.activeDoc) {
      this.applyDocumentDirectly(this.activeDoc);
    }
    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.emitChange(false);
  }

  public setBackdrop(backdrop: ArtboardBackdropId): void {
    this.pushUndo();
    this.backdrop = backdrop;
    // Automatically make standard cards glass when switching onto a scenic wallpaper if they were plain solid
    if (backdrop === 'aurora' || backdrop === 'dusk' || backdrop === 'photo') {
      for (const card of this.cards) {
        if (card.role !== 'hero' && (!card.surfaceTreatment || card.surfaceTreatment === 'solid')) {
          card.surfaceTreatment = 'glass';
        }
      }
    } else if (backdrop === 'paper') {
      for (const card of this.cards) {
        if (card.surfaceTreatment === 'glass') {
          card.surfaceTreatment = 'solid';
        }
      }
    }
    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setBackdropImage(dataUrl: string): void {
    this.pushUndo();
    this.backdropImageUrl = dataUrl;
    this.backdrop = 'photo';
    for (const card of this.cards) {
      if (card.role !== 'hero' && (!card.surfaceTreatment || card.surfaceTreatment === 'solid')) {
        card.surfaceTreatment = 'glass';
      }
    }
    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setGrainEnabled(enabled: boolean): void {
    this.grainEnabled = enabled;
    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCornerStyle(style: CornerStyle): void {
    this.pushUndo();
    this.cornerStyle = style;
    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setFontPairing(font: FontPairingId): void {
    this.pushUndo();
    this.fontPairing = font;
    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public selectPreset(presetId: string): void {
    const preset = CANVAS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.presetId = preset.id;
    this.setCanvasDimensions(preset.width, preset.height, preset.defaultPadding);
  }

  public setCanvasDimensions(width: number, height: number, padding = this.canvasPadding): void {
    this.pushUndo();
    const nextW = Math.max(320, Math.min(3840, Math.round(width)));
    const nextH = Math.max(240, Math.min(3840, Math.round(height)));
    const nextPad = Math.max(0, Math.min(Math.floor(Math.min(nextW, nextH) * 0.2), Math.round(padding)));

    this.canvasWidth = nextW;
    this.canvasHeight = nextH;
    this.canvasPadding = nextPad;
    this.presetId = this.detectPresetId(nextW, nextH);

    if (this.activeDoc) {
      const nextAnchor = computeArtboardContentRect(nextW, nextH, nextPad);
      const resizedDoc: BentoDocumentState = {
        ...this.activeDoc,
        revision: this.activeDoc.revision + 1,
        anchorRect: nextAnchor,
      };
      this.applyDocumentDirectly(resizedDoc);
    }

    this.emitChange(true);
  }

  public setBrandAccent(hex: string): void {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    this.pushUndo();
    this.brandAccentHex = hex.toUpperCase();
    if (this.activeDoc) {
      this.applyDocumentDirectly(this.activeDoc);
    }
    this.cascadeThemeSyncFromSlideIndex(this.activeSlideIndex);
    this.emitChange(false);
  }

  public setCanvasBg(hex: string): void {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    this.canvasBgHex = hex;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  // --- Direct @bento/core Layout & Seed Actions ---

  private commitDocMutation(nextDoc: BentoDocumentState, recordUndo = true): void {
    if (recordUndo) this.pushUndo();
    this.applyDocumentDirectly(nextDoc);
    this.emitChange(false);
  }

  public setIntent(intent: LayoutIntent): void {
    const rect = computeArtboardContentRect(this.canvasWidth, this.canvasHeight, this.canvasPadding);
    if (!this.activeDoc) {
      const created = createIntentBentoDocument(rect, intent, { seed: 48219 });
      if (created.ok) this.commitDocMutation(created.value);
      return;
    }
    const def = getIntentDefinition(intent);
    const next = regenerateWithLocks(this.activeDoc, {
      intent,
      count: def.recommendedParams.count,
      gutterPt: this.activeDoc.params.gutterPt,
      radiusPt: this.activeDoc.params.radiusPt,
      heroBias: def.recommendedParams.heroBias,
    });
    if (next.ok) this.commitDocMutation(next.value);
  }

  public applyTemplate(template: BentoTemplate): void {
    const rect = computeArtboardContentRect(this.canvasWidth, this.canvasHeight, this.canvasPadding);
    const result = this.activeDoc
      ? applyTemplateToDocument(this.activeDoc, template)
      : createIntentBentoDocument(rect, template.params.intent, {
          ...template.params,
        });
    if (result.ok) {
      this.recordSeed(result.value.params.seed);
      this.commitDocMutation(result.value);
    }
  }

  public setBoxCount(count: number, commitUndo = true): void {
    if (!this.activeDoc) return;
    const res = regenerateWithLocks(this.activeDoc, { count });
    if (res.ok) this.commitDocMutation(res.value, commitUndo);
  }

  public setGutter(gutterPt: number, commitUndo = false): void {
    if (!this.activeDoc) return;
    const next = updateNonStructuralParams(this.activeDoc, { gutterPt });
    this.commitDocMutation(next, commitUndo);
  }

  public setRadius(radiusPt: number, commitUndo = false): void {
    const clamped = Math.max(0, Math.min(48, radiusPt));
    if (this.activeDoc) {
      const next = updateNonStructuralParams(this.activeDoc, { radiusPt: clamped });
      this.commitDocMutation(next, commitUndo);
    } else if (commitUndo) {
      this.pushUndo();
    }
    // Also update live cornerAdjustment on free-added Stage cards so Roundness always applies universally!
    for (const card of this.cards) {
      const minSide = Math.max(40, Math.min(card.rect.width, card.rect.height));
      card.cornerAdjustment = Math.min(0.45, Math.max(0, clamped / minSide));
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setHeroBias(heroBias: number, commitUndo = false): void {
    if (!this.activeDoc) return;
    const res = regenerateWithLocks(this.activeDoc, { heroBias });
    if (res.ok) this.commitDocMutation(res.value, commitUndo);
  }

  public setStylePreset(stylePreset: StylePresetId): void {
    if (!this.activeDoc) return;
    const next = updateNonStructuralParams(this.activeDoc, {
      stylePreset,
      radiusPt: getPresetDefaultRadius(stylePreset),
    });
    this.commitDocMutation(next, true);
  }

  public setHierarchyMode(hierarchyMode: HierarchyMode): void {
    if (!this.activeDoc) return;
    const next = updateNonStructuralParams(this.activeDoc, { hierarchyMode });
    this.commitDocMutation(next, true);
  }

  public mirrorLayout(direction: MirrorDirection): void {
    if (!this.activeDoc) return;
    const mirrored = mirrorBentoLayout(this.activeDoc, direction);
    if (mirrored.ok) this.commitDocMutation(mirrored.value, true);
  }

  private recordSeed(seed: number): void {
    if (this.seedTrail[this.seedIndex] === seed) return;
    this.seedTrail = [...this.seedTrail.slice(0, this.seedIndex + 1), seed].slice(-30);
    this.seedIndex = this.seedTrail.length - 1;
  }

  public randomizeSeed(): void {
    if (!this.activeDoc) {
      this.seedStarterLayout();
      this.emitChange(true);
      return;
    }
    const nextSeed = nextDeterministicSeed(this.activeDoc.params.seed);
    const res = regenerateWithLocks(this.activeDoc, { seed: nextSeed });
    if (res.ok) {
      this.recordSeed(nextSeed);
      this.commitDocMutation(res.value, true);
    }
  }

  public prevSeed(): void {
    if (!this.activeDoc || this.seedIndex <= 0) return;
    this.seedIndex -= 1;
    const seed = this.seedTrail[this.seedIndex]!;
    const res = regenerateWithLocks(this.activeDoc, { seed });
    if (res.ok) this.commitDocMutation(res.value, true);
  }

  public nextSeed(): void {
    if (!this.activeDoc || this.seedIndex >= this.seedTrail.length - 1) return;
    this.seedIndex += 1;
    const seed = this.seedTrail[this.seedIndex]!;
    const res = regenerateWithLocks(this.activeDoc, { seed });
    if (res.ok) this.commitDocMutation(res.value, true);
  }

  public applySeedCode(rawCode: string): boolean {
    if (!this.activeDoc) return false;
    const parsed = parseSeedCode(rawCode);
    if (!parsed) return false;
    const res = regenerateWithLocks(this.activeDoc, { count: parsed.count, seed: parsed.seed });
    if (!res.ok) return false;
    this.recordSeed(parsed.seed);
    this.commitDocMutation(res.value, true);
    return true;
  }

  // --- Personal Saved Library ---

  public saveCurrentBlueprint(name: string): SavedBentoBlueprint | null {
    if (!this.activeDoc) return null;
    const def = getIntentDefinition(this.activeDoc.params.intent);
    const label = name.trim() || `${def.label} ${this.activeDoc.params.count}`;
    const { blueprint, nextList } = saveBlueprintToLibrary(
      this.savedBlueprints,
      label,
      this.activeDoc
    );
    this.savedBlueprints = nextList;
    this.emitChange(false);
    return blueprint;
  }

  public applySavedBlueprint(blueprint: SavedBentoBlueprint): void {
    const rect = computeArtboardContentRect(this.canvasWidth, this.canvasHeight, this.canvasPadding);
    const nextDoc = instantiateSavedBlueprint(blueprint, rect, this.activeDoc);
    this.recordSeed(nextDoc.params.seed);
    this.commitDocMutation(nextDoc, true);
  }

  public deleteSavedBlueprint(id: string): void {
    this.savedBlueprints = deleteBlueprintFromLibrary(this.savedBlueprints, id);
    this.emitChange(false);
  }

  // --- Card Selection, Content, Ergonomics & Drag-to-Swap ---

  public selectCards(cardIds: string[]): void {
    this.selectedCardIds = cardIds;
    this.emitChange(true);
  }

  public updateCardText(cardId: string, text: string): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    target.text = text;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardKicker(cardId: string, kicker: string): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    target.kicker = kicker;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardIcon(cardId: string, icon: CardIconId): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.icon = icon;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardTextAlign(cardId: string, align: CardTextAlign): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.textAlign = align;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardBlockType(cardId: string, blockType: CardBlockType): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    const prevType = target.blockType ?? 'text';
    target.blockType = blockType;

    // Seed clean sample content when switching to a specialized widget type
    if (prevType !== blockType) {
      const def = CARD_BLOCK_OPTIONS.find((o) => o.id === blockType);
      if (
        def &&
        (blockType === 'chart' ||
          blockType === 'code' ||
          blockType === 'quote' ||
          blockType === 'proof' ||
          blockType === 'qr' ||
          blockType === 'kpi' ||
          blockType === 'checklist' ||
          blockType === 'slideshow' ||
          blockType === 'compare' ||
          blockType === 'tags' ||
          !target.text.trim())
      ) {
        if (blockType === 'kpi' && target.text.trim() && target.text.trim().split(/\r?\n/).length < 2) {
          target.text = `$4.2M\n+24% YoY\n${target.text.trim()}`;
        } else if (blockType === 'checklist' && target.text.trim() && target.text.trim().split(/\r?\n/).length < 2) {
          target.text = `${target.text.trim()}\nEditable .pptx export\nVector SVG & Retina PNG\nZero-backend share link`;
        } else if (blockType !== 'text' && blockType !== 'mockup') {
          target.text = def.defaultText;
        } else if (!target.text.trim()) {
          target.text = def.defaultText;
        }
      }
      if (blockType === 'chart') {
        target.widgetVariant = 'sparkline';
      } else if (blockType === 'mockup') {
        target.widgetVariant = 'iphone';
      } else {
        target.widgetVariant = undefined;
      }
    }

    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardWidgetVariant(cardId: string, variant: CardWidgetVariant): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.widgetVariant = variant;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardPattern(cardId: string, pattern: CardPatternKind): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.pattern = pattern;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardSurfaceTreatment(cardId: string, treatment: CardSurfaceTreatment): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.surfaceTreatment = treatment;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardImageDataUrl(cardId: string, dataUrl: string, addScrim = true): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.imageDataUrl = dataUrl;
    target.images = [dataUrl];
    target.hasScrim = addScrim;
    target.style = { ...target.style, textColorHex: '#FFFFFF' };
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public addCardImages(cardId: string, dataUrls: string[], addScrim = true): void {
    const target = this.cards.find((c) => c.id === cardId);
    const valid = dataUrls.filter((u) => typeof u === 'string' && u.length > 0);
    if (!target || valid.length === 0) return;
    this.pushUndo();
    const existing =
      target.images && target.images.length > 0
        ? [...target.images]
        : target.imageDataUrl
          ? [target.imageDataUrl]
          : [];
    const nextImages = [...existing, ...valid].slice(0, 12);
    target.images = nextImages;
    target.imageDataUrl = nextImages[0];
    target.hasScrim = addScrim;
    if (!target.slideshowTransition) {
      target.slideshowTransition = 'crossfade';
    }
    if (!target.slideshowIntervalSec) {
      target.slideshowIntervalSec = 3.2;
    }
    if (nextImages.length >= 2 && (!target.blockType || target.blockType === 'text')) {
      target.blockType = 'slideshow';
    }
    target.style = { ...target.style, textColorHex: '#FFFFFF' };
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public removeCardImage(cardId: string, index: number): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    const current =
      target.images && target.images.length > 0
        ? [...target.images]
        : target.imageDataUrl
          ? [target.imageDataUrl]
          : [];
    if (index < 0 || index >= current.length) return;
    this.pushUndo();
    current.splice(index, 1);
    if (current.length === 0) {
      target.images = undefined;
      target.imageDataUrl = undefined;
      target.hasScrim = false;
      if (this.activeDoc) {
        this.applyDocumentDirectly(this.activeDoc);
      }
    } else {
      target.images = current;
      target.imageDataUrl = current[0];
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public reorderCardImage(cardId: string, fromIdx: number, toIdx: number): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target || !target.images || target.images.length < 2) return;
    if (
      fromIdx < 0 ||
      fromIdx >= target.images.length ||
      toIdx < 0 ||
      toIdx >= target.images.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    this.pushUndo();
    const next = [...target.images];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved!);
    target.images = next;
    target.imageDataUrl = next[0];
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardSlideshowSettings(
    cardId: string,
    patch: { transition?: SlideshowTransition; intervalSec?: number }
  ): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    if (patch.transition) target.slideshowTransition = patch.transition;
    if (typeof patch.intervalSec === 'number' && Number.isFinite(patch.intervalSec)) {
      target.slideshowIntervalSec = Math.max(1.2, Math.min(12, Math.round(patch.intervalSec * 10) / 10));
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardCustomStyle(
    cardId: string,
    patch: {
      customFillHex?: string | null;
      borderStyle?: CardBorderStyle;
      shadowDepth?: CardShadowDepth;
      textScale?: CardTextScale;
    }
  ): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    if (patch.customFillHex !== undefined) {
      target.customFillHex = patch.customFillHex;
      if (patch.customFillHex && /^#[0-9a-fA-F]{6}$/.test(patch.customFillHex)) {
        target.style = {
          ...target.style,
          fillHex: patch.customFillHex.toUpperCase(),
          textColorHex:
            target.imageDataUrl || target.videoUrl
              ? '#FFFFFF'
              : pickCrispTextOnCustomFill(patch.customFillHex),
        };
      } else if (this.activeDoc) {
        this.applyDocumentDirectly(this.activeDoc);
      }
    }
    if (patch.borderStyle !== undefined) target.borderStyle = patch.borderStyle;
    if (patch.shadowDepth !== undefined) target.shadowDepth = patch.shadowDepth;
    if (patch.textScale !== undefined) target.textScale = patch.textScale;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardVideo(
    cardId: string,
    videoUrl: string,
    videoName?: string,
    addScrim = true
  ): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.videoUrl = videoUrl;
    target.videoName = videoName || 'video-clip.mp4';
    target.hasScrim = addScrim;
    target.mediaFit = target.mediaFit ?? 'cover';
    target.mediaFocalX = target.mediaFocalX ?? 50;
    target.mediaFocalY = target.mediaFocalY ?? 50;
    target.style = { ...target.style, textColorHex: '#FFFFFF' };
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public clearCardVideo(cardId: string): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.videoUrl = undefined;
    target.videoName = undefined;
    if (!target.imageDataUrl && !(target.images && target.images.length > 0)) {
      target.hasScrim = false;
      if (this.activeDoc) {
        this.applyDocumentDirectly(this.activeDoc);
      }
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setCardMediaFraming(
    cardId: string,
    patch: {
      mediaFit?: 'cover' | 'contain';
      mediaFocalX?: number;
      mediaFocalY?: number;
    }
  ): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    if (patch.mediaFit !== undefined) target.mediaFit = patch.mediaFit;
    if (patch.mediaFocalX !== undefined) {
      target.mediaFocalX = Math.max(0, Math.min(100, Math.round(patch.mediaFocalX)));
    }
    if (patch.mediaFocalY !== undefined) {
      target.mediaFocalY = Math.max(0, Math.min(100, Math.round(patch.mediaFocalY)));
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public clearCardImage(cardId: string): void {
    const target = this.cards.find((c) => c.id === cardId);
    if (!target) return;
    this.pushUndo();
    target.imageDataUrl = undefined;
    target.images = undefined;
    if (!target.videoUrl) {
      target.hasScrim = false;
    }
    if (this.activeDoc) {
      this.applyDocumentDirectly(this.activeDoc);
    }
    this.emitChange(false);
  }

  /**
   * Drag-and-drop content swap (#17): swaps text, block type, kicker, icon, alignment,
   * image, and surface treatment between two tiles while preserving exact grid geometry!
   */
  public swapCardContents(sourceCardId: string, targetCardId: string): void {
    if (sourceCardId === targetCardId) return;
    const a = this.cards.find((c) => c.id === sourceCardId);
    const b = this.cards.find((c) => c.id === targetCardId);
    if (!a || !b) return;

    this.pushUndo();
    const tmp = {
      text: a.text,
      kicker: a.kicker,
      icon: a.icon,
      textAlign: a.textAlign,
      blockType: a.blockType,
      widgetVariant: a.widgetVariant,
      pattern: a.pattern,
      surfaceTreatment: a.surfaceTreatment,
      imageDataUrl: a.imageDataUrl,
      images: a.images,
      videoUrl: a.videoUrl,
      videoName: a.videoName,
      mediaFit: a.mediaFit,
      mediaFocalX: a.mediaFocalX,
      mediaFocalY: a.mediaFocalY,
      slideshowTransition: a.slideshowTransition,
      slideshowIntervalSec: a.slideshowIntervalSec,
      hasScrim: a.hasScrim,
      customFillHex: a.customFillHex,
      borderStyle: a.borderStyle,
      shadowDepth: a.shadowDepth,
      textScale: a.textScale,
    };

    a.text = b.text;
    a.kicker = b.kicker;
    a.icon = b.icon;
    a.textAlign = b.textAlign;
    a.blockType = b.blockType;
    a.widgetVariant = b.widgetVariant;
    a.pattern = b.pattern;
    a.surfaceTreatment = b.surfaceTreatment;
    a.imageDataUrl = b.imageDataUrl;
    a.images = b.images;
    a.videoUrl = b.videoUrl;
    a.videoName = b.videoName;
    a.mediaFit = b.mediaFit;
    a.mediaFocalX = b.mediaFocalX;
    a.mediaFocalY = b.mediaFocalY;
    a.slideshowTransition = b.slideshowTransition;
    a.slideshowIntervalSec = b.slideshowIntervalSec;
    a.hasScrim = b.hasScrim;
    a.customFillHex = b.customFillHex;
    a.borderStyle = b.borderStyle;
    a.shadowDepth = b.shadowDepth;
    a.textScale = b.textScale;

    b.text = tmp.text;
    b.kicker = tmp.kicker;
    b.icon = tmp.icon;
    b.textAlign = tmp.textAlign;
    b.blockType = tmp.blockType;
    b.widgetVariant = tmp.widgetVariant;
    b.pattern = tmp.pattern;
    b.surfaceTreatment = tmp.surfaceTreatment;
    b.imageDataUrl = tmp.imageDataUrl;
    b.images = tmp.images;
    b.videoUrl = tmp.videoUrl;
    b.videoName = tmp.videoName;
    b.mediaFit = tmp.mediaFit;
    b.mediaFocalX = tmp.mediaFocalX;
    b.mediaFocalY = tmp.mediaFocalY;
    b.slideshowTransition = tmp.slideshowTransition;
    b.slideshowIntervalSec = tmp.slideshowIntervalSec;
    b.hasScrim = tmp.hasScrim;
    b.customFillHex = tmp.customFillHex;
    b.borderStyle = tmp.borderStyle;
    b.shadowDepth = tmp.shadowDepth;
    b.textScale = tmp.textScale;

    if (this.activeDoc) {
      this.applyDocumentDirectly(this.activeDoc);
    }
    this.selectedCardIds = [b.id];
    this.emitChange(true);
  }

  public toggleCardLock(cardId: string): void {
    if (!this.activeDoc) return;
    const card = this.cards.find((c) => c.id === cardId);
    if (!card) return;
    const next = toggleLeafLock(this.activeDoc, card.slotId);
    this.commitDocMutation(next, true);
  }

  public toggleCardHero(cardId: string): void {
    if (!this.activeDoc) return;
    const card = this.cards.find((c) => c.id === cardId);
    if (!card) return;
    const nextRole: CellRole = card.role === 'hero' ? 'standard' : 'hero';
    const next = setLeafRole(this.activeDoc, card.slotId, nextRole);
    this.commitDocMutation(next, true);
  }

  public setCardShape(cardId: string, shapeKind: CellShapeKind): void {
    if (!this.activeDoc) return;
    const card = this.cards.find((c) => c.id === cardId);
    if (!card) return;
    const next = setLeafShapeKind(this.activeDoc, card.slotId, shapeKind);
    this.commitDocMutation(next, true);
  }

  public splitCard(cardId: string, axis: SplitAxis): void {
    if (!this.activeDoc) return;
    const card = this.cards.find((c) => c.id === cardId);
    if (!card) return;
    const res = splitLeaf(this.activeDoc, card.slotId, axis);
    if (res.ok) this.commitDocMutation(res.value, true);
  }

  public deleteCardAndReflow(cardId: string): void {
    const card = this.cards.find((c) => c.id === cardId);
    if (!card) return;
    if (this.activeDoc && this.cards.length > 2) {
      const next = deleteLeafFromTree(this.activeDoc, card.slotId);
      if (next) {
        this.selectedCardIds = [];
        this.commitDocMutation(next, true);
        return;
      }
    }
    this.deleteCardById(cardId);
  }

  public deleteCardById(cardId: string): void {
    this.pushUndo();
    this.cards = this.cards.filter((c) => c.id !== cardId);
    this.selectedCardIds = this.selectedCardIds.filter((id) => id !== cardId);
    this.persistToLocalStorage();
    this.emitChange(true);
  }

  public applyMotionPreset(preset: EntranceAnimationPreset): void {
    if (!this.activeDoc) return;
    const spec = buildEntranceAnimationSpec(this.activeDoc, preset, {
      supportsCustomGeometry: true,
    });
    void this.applyEntranceAnimations(this.activeDoc.bentoId, spec);
  }

  public setMotionSettings(
    patch: Partial<MotionStudioSettings>,
    triggerReplay = true
  ): void {
    this.motionSettings = {
      ...this.motionSettings,
      ...patch,
    };
    if (patch.choreography !== undefined) {
      this.motionPlaying = patch.choreography !== 'off';
    }
    if (triggerReplay && this.motionSettings.style !== 'none') {
      this.animationRunId += 1;
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public setMotionPlaying(playing: boolean): void {
    if (playing && this.motionSettings.choreography === 'off' && this.customBeats.length < 2) {
      this.motionSettings = { ...this.motionSettings, choreography: 'spotlight' };
    }
    this.motionPlaying = playing;
    if (playing) {
      this.editingBeatId = null;
    } else {
      this.storyboardPlaying = false;
    }
    this.emitChange(false);
  }

  public setStoryboardPlaying(playing: boolean): void {
    if (playing) {
      if (this.motionSettings.choreography === 'off' && this.customBeats.length < 2) {
        this.motionSettings = { ...this.motionSettings, choreography: 'spotlight' };
      }
      this.editingBeatId = null;
      this.motionPlaying = true;
      this.storyboardPlaying = true;
    } else {
      this.storyboardPlaying = false;
      this.motionPlaying = false;
    }
    this.emitChange(false);
  }

  public toggleMotionPlaying(): void {
    this.setMotionPlaying(!this.motionPlaying);
  }

  private applySplitRatiosLive(ratios: Record<string, number>): void {
    if (!this.activeDoc) return;
    const nextState = buildDocWithRatios(this.activeDoc, ratios);
    const existingSlots = new Set(this.cards.map((c) => c.slotId));
    const diff = computeLayoutDiff(this.activeDoc, nextState, existingSlots, {
      commitUndoEntry: false,
      supportsCustomGeometry: true,
    });
    this.activeDoc = nextState;
    for (const spec of diff.update) {
      const card = this.cards.find((c) => c.slotId === spec.slotId);
      if (card) {
        card.rect = { ...spec.rect };
        card.cornerAdjustment = spec.cornerAdjustment;
        card.shapeKind = spec.shapeKind;
        card.svgPath = spec.svgPath;
        card.tags = { ...spec.tags };
      }
    }
  }

  /**
   * Direct On-Canvas Keyframing (Jitter / aescripts Bento style):
   * Clicking any Beat pill on the timeline locks onto that Beat and applies its exact split ratios
   * to the canvas so dragging card gutters reshapes that Beat live!
   */
  public selectMotionBeat(beatId: string | null): void {
    if (!beatId || !this.activeDoc) {
      this.editingBeatId = null;
      this.emitChange(false);
      return;
    }

    this.motionPlaying = false;
    this.storyboardPlaying = false;

    if (this.customBeats.length < 2) {
      const choreo =
        this.motionSettings.choreography === 'off' ? 'spotlight' : this.motionSettings.choreography;
      const generated = buildChoreographyBeats(this.activeDoc, choreo, []);
      if (generated.length >= 2) {
        this.customBeats = generated;
        if (this.motionSettings.choreography === 'off') {
          this.motionSettings = { ...this.motionSettings, choreography: choreo };
        }
      }
    }

    const target = this.customBeats.find((b) => b.id === beatId);
    if (!target) {
      this.editingBeatId = null;
      this.emitChange(false);
      return;
    }

    this.editingBeatId = target.id;
    if (target.splitRatios) {
      this.applySplitRatiosLive(target.splitRatios);
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public captureMotionBeat(label?: string): MorphBeat | null {
    if (this.cards.length < 2 || !this.activeDoc) return null;
    const beat = buildBeatFromDoc(
      this.activeDoc,
      `beat_user_${this.beatSeq++}`,
      label?.trim() || `Beat ${this.customBeats.length + 1}`
    );
    this.customBeats = [...this.customBeats.slice(-5), beat];
    if (this.customBeats.length >= 2 && this.motionSettings.choreography === 'off') {
      this.motionSettings = { ...this.motionSettings, choreography: 'morph' };
    }
    this.editingBeatId = beat.id;
    this.persistToLocalStorage();
    this.emitChange(false);
    return beat;
  }

  public addKeyframedBeat(): MorphBeat | null {
    if (!this.activeDoc || this.cards.length < 2) return null;
    if (this.customBeats.length === 0) {
      const first = buildBeatFromDoc(this.activeDoc, `beat_user_${this.beatSeq++}`, 'Beat 1');
      this.customBeats = [first];
    }
    const baseRatios = extractSplitRatios(this.activeDoc.tree);
    const splitIds = Object.keys(baseRatios);
    const nextRatios: Record<string, number> = {};
    const flip = this.customBeats.length % 2 === 1;
    splitIds.forEach((nid, i) => {
      const cur = baseRatios[nid] ?? 0.5;
      const target = (i % 2 === 0) === flip ? Math.min(0.7, cur + 0.14) : Math.max(0.3, cur - 0.14);
      nextRatios[nid] = target;
    });
    this.applySplitRatiosLive(nextRatios);
    const created = buildBeatFromDoc(
      this.activeDoc,
      `beat_user_${this.beatSeq++}`,
      `Beat ${this.customBeats.length + 1}`
    );
    this.customBeats = [...this.customBeats.slice(-5), created];
    if (this.motionSettings.choreography === 'off') {
      this.motionSettings = { ...this.motionSettings, choreography: 'morph' };
    }
    this.motionPlaying = false;
    this.storyboardPlaying = false;
    this.editingBeatId = created.id;
    this.persistToLocalStorage();
    this.emitChange(false);
    return created;
  }

  public deleteMotionBeat(beatId: string): void {
    this.customBeats = this.customBeats.filter((b) => b.id !== beatId);
    if (this.editingBeatId === beatId) {
      this.editingBeatId = null;
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public clearMotionBeats(): void {
    this.customBeats = [];
    this.editingBeatId = null;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public replayMotion(): void {
    if (this.motionSettings.style === 'none') {
      this.motionSettings = { ...this.motionSettings, style: 'stagger' };
    }
    this.animationRunId += 1;
    this.emitChange(false);
  }

  public resizeActiveSplit(
    nodeId: string,
    nextRatio: number,
    snapHarmonic: boolean,
    commit: boolean
  ): void {
    if (!this.activeDoc) return;
    const { state: nextState } = resizeSplitRatio(this.activeDoc, nodeId, nextRatio, {
      snapHarmonic,
    });
    if (nextState === this.activeDoc && !commit) return;

    const existingSlots = new Set(this.cards.map((c) => c.slotId));
    const diff = computeLayoutDiff(this.activeDoc, nextState, existingSlots, {
      commitUndoEntry: commit,
      supportsCustomGeometry: true,
    });
    this.activeDoc = nextState;

    for (const spec of diff.update) {
      const card = this.cards.find((c) => c.slotId === spec.slotId);
      if (card) {
        card.rect = { ...spec.rect };
        card.cornerAdjustment = spec.cornerAdjustment;
        card.shapeKind = spec.shapeKind;
        card.svgPath = spec.svgPath;
        card.tags = { ...spec.tags };
      }
    }

    if (this.editingBeatId) {
      const updated = buildBeatFromDoc(nextState, this.editingBeatId, '');
      this.customBeats = this.customBeats.map((b) =>
        b.id === this.editingBeatId
          ? {
              ...b,
              rectsBySlot: updated.rectsBySlot,
              splitRatios: updated.splitRatios,
            }
          : b
      );
    }

    if (commit) {
      this.persistToLocalStorage();
    }
    this.emitChange(commit);
  }

  public clearCanvas(): void {
    this.pushUndo();
    this.cards = [];
    this.selectedCardIds = [];
    this.activeDoc = null;
    this.persistToLocalStorage();
    this.emitChange(true);
  }

  public resetToStarter(): void {
    this.pushUndo();
    this.backdrop = 'aurora';
    this.grainEnabled = true;
    this.cornerStyle = 'squircle';
    this.fontPairing = 'swiss';
    this.brandAccentHex = '#2563EB';
    this.cards = [];
    this.seedStarterLayout();
    this.emitChange(true);
  }

  private applyCardSeedsToDocument(
    doc: BentoDocumentState,
    seeds: readonly ShowcaseCardSeed[]
  ): void {
    const specs = buildCellRenderSpecs(doc, { supportsCustomGeometry: true });
    const sortedSpecs = [...specs].sort((a, b) => a.zOrderIndex - b.zOrderIndex);
    const heroSpecs = sortedSpecs.filter((s) => s.role === 'hero');
    const otherSpecs = sortedSpecs.filter((s) => s.role !== 'hero');
    const orderedSpecs = [...heroSpecs, ...otherSpecs];

    const texts: Record<string, string> = {};
    const blocks: Record<string, CardBlockType> = {};
    const surfaces: Record<string, CardSurfaceTreatment> = {};
    const kickers: Record<string, string> = {};
    const icons: Record<string, CardIconId> = {};
    const aligns: Record<string, CardTextAlign> = {};
    const variants: Record<string, CardWidgetVariant> = {};
    const patterns: Record<string, CardPatternKind> = {};

    orderedSpecs.forEach((spec, idx) => {
      const seed = seeds[idx];
      if (!seed) return;
      texts[spec.slotId] = seed.text;
      blocks[spec.slotId] = seed.blockType ?? 'text';
      if (seed.widgetVariant) {
        variants[spec.slotId] = seed.widgetVariant;
      }
      if (seed.kicker) {
        kickers[spec.slotId] = seed.kicker;
      }
      icons[spec.slotId] = seed.icon ?? 'none';
      aligns[spec.slotId] = seed.textAlign ?? 'tl';
      surfaces[spec.slotId] =
        seed.surfaceTreatment ??
        (this.backdrop !== 'paper' && spec.role !== 'hero' ? 'glass' : 'solid');
      patterns[spec.slotId] = seed.pattern ?? 'none';
    });

    // Clear previous cards so stale media/kickers never bleed across showcases
    this.cards = [];
    this.applyDocumentDirectly(
      doc,
      texts,
      blocks,
      surfaces,
      kickers,
      icons,
      aligns,
      variants,
      patterns
    );
    this.selectedCardIds = [];
  }

  /** Wave 3 (#8): Apply one of the 12 curated Starter Showcases in a single undoable step. */
  public applyShowcase(showcase: StudioShowcase): { isDark: boolean } {
    this.pushUndo();

    const preset = CANVAS_PRESETS.find((p) => p.id === showcase.presetId);
    if (preset) {
      this.presetId = preset.id;
      this.canvasWidth = preset.width;
      this.canvasHeight = preset.height;
      this.canvasPadding = preset.defaultPadding;
    }

    this.isDarkTheme = Boolean(showcase.isDark);
    this.canvasBgHex = this.isDarkTheme ? '#0D0F0F' : '#FFFFFF';
    this.brandAccentHex = showcase.brandAccentHex;
    this.backdrop = showcase.backdrop;
    this.backdropImageUrl = undefined;
    this.grainEnabled = showcase.grainEnabled;
    this.cornerStyle = showcase.cornerStyle;
    this.fontPairing = showcase.fontPairing;

    const rect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    const created = createIntentBentoDocument(rect, showcase.intent, {
      count: showcase.count,
      gutterPt: showcase.gutterPt,
      radiusPt: showcase.radiusPt,
      seed: showcase.seed,
      stylePreset: showcase.stylePreset,
      hierarchyMode: 'hero-accent',
    });

    if (created.ok) {
      this.seedTrail = [showcase.seed];
      this.seedIndex = 0;
      this.applyCardSeedsToDocument(created.value, showcase.cards);
    }

    this.emitChange(true);
    return { isDark: this.isDarkTheme };
  }

  /** Wave 3 (#9): Build a bounded Bento grid from parsed Raw Notes / Markdown. */
  public applyNotesPlan(plan: NotesToBentoPlan): boolean {
    if (plan.cards.length === 0) return false;
    this.pushUndo();

    const rect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    const count = Math.max(2, Math.min(9, plan.cards.length));
    const baseSeed = this.activeDoc?.params.seed ?? 48219;
    const nextSeed = nextDeterministicSeed(baseSeed + count * 137);
    const created = createIntentBentoDocument(rect, plan.intent, {
      count,
      gutterPt: this.activeDoc?.params.gutterPt ?? 16,
      radiusPt: this.activeDoc?.params.radiusPt ?? 20,
      seed: nextSeed,
      stylePreset: this.activeDoc?.params.stylePreset ?? 'soft-modern',
      hierarchyMode: this.activeDoc?.params.hierarchyMode ?? 'hero-accent',
    });

    if (!created.ok) return false;

    this.seedTrail = [...this.seedTrail.slice(0, this.seedIndex + 1), nextSeed];
    this.seedIndex = this.seedTrail.length - 1;
    this.applyCardSeedsToDocument(created.value, plan.cards);
    this.emitChange(true);
    return true;
  }

  // --- Wave 4: Hover Micro-Interactions (#11) & Opt-in Multi-Slide Carousel (#12) ---

  public setHoverMode(mode: HoverInteractionMode): void {
    if (this.hoverMode === mode) return;
    this.pushUndo();
    this.hoverMode = mode;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  private loadSlideRecordIntoActiveCanvas(slide: StudioSlideRecord): void {
    const cloned = JSON.parse(JSON.stringify(slide)) as StudioSlideRecord;
    if (typeof cloned.canvasWidth === 'number' && cloned.canvasWidth >= 320) {
      this.canvasWidth = cloned.canvasWidth;
    }
    if (typeof cloned.canvasHeight === 'number' && cloned.canvasHeight >= 240) {
      this.canvasHeight = cloned.canvasHeight;
    }
    if (typeof cloned.canvasPadding === 'number') {
      this.canvasPadding = cloned.canvasPadding;
    }
    this.presetId = cloned.presetId || this.detectPresetId(this.canvasWidth, this.canvasHeight);
    this.canvasBgHex = cloned.canvasBgHex;
    this.brandAccentHex = cloned.brandAccentHex;
    this.backdrop = cloned.backdrop;
    this.backdropImageUrl = cloned.backdropImageUrl;
    this.grainEnabled = cloned.grainEnabled;
    this.cornerStyle = cloned.cornerStyle;
    this.fontPairing = cloned.fontPairing;
    this.hoverMode = cloned.hoverMode ?? 'lift';
    this.motionSettings = cloned.motionSettings
      ? { ...DEFAULT_MOTION_SETTINGS, ...cloned.motionSettings }
      : { ...DEFAULT_MOTION_SETTINGS };
    this.customBeats = Array.isArray(cloned.customBeats) ? cloned.customBeats : [];
    this.editingBeatId = null;
    if (this.storyboardPlaying) {
      if (this.motionSettings.choreography === 'off' && this.customBeats.length < 2) {
        this.motionSettings = { ...this.motionSettings, choreography: 'spotlight' };
      }
      this.motionPlaying = true;
    } else {
      this.motionPlaying = false;
    }
    this.activeDoc = cloned.activeDoc;
    this.cards = cloned.cards;
    this.syncCardSeqFromSlides();
    this.selectedCardIds = [];
  }

  /**
   * Spatial Canvas Phase A: Progressive "+ Add a card" builder (0 -> 1 -> 2 -> 3 ... -> 12).
   * Starts cleanly from a blank artboard and smoothly auto-reflows into a Swiss Bento grid.
   */
  public addCard(): StudioCard | null {
    if (this.cards.length >= 12) return null;
    this.pushUndo();

    const rect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );

    // 0 -> 1: Single full-bleed Hero card
    if (this.cards.length === 0 || !this.activeDoc) {
      const nextSeed = nextDeterministicSeed(48219 + this.slides.length * 131);
      const singleDoc: BentoDocumentState = {
        schemaVersion: '1.0',
        bentoId: `bnt_${nextSeed.toString(36)}`,
        revision: 1,
        anchorRect: rect,
        params: {
          intent: 'executive-brief',
          gridSystem: 'swiss-12x6',
          count: 1,
          gutterPt: 16,
          radiusPt: 20,
          heroBias: 0.5,
          seed: nextSeed,
          stylePreset: 'soft-modern',
          hierarchyMode: 'hero-accent',
          morphEnabled: false,
        },
        tree: {
          kind: 'leaf',
          nodeId: 'n_root',
          slotId: 'slot_01',
          role: 'hero',
          locked: false,
        },
        nextSlotSeq: 2,
      };
      this.cards = [];
      this.seedTrail = [nextSeed];
      this.seedIndex = 0;
      this.applyDocumentDirectly(
        singleDoc,
        { slot_01: 'Untitled Card\nEdit this text or pick a Card Type on the right.' },
        { slot_01: 'text' },
        { slot_01: 'mesh' },
        { slot_01: 'FEATURED' },
        { slot_01: 'sparkles' },
        { slot_01: 'bl' }
      );
      const created = this.cards[0] ?? null;
      this.selectedCardIds = created ? [created.id] : [];
      this.emitChange(true);
      return created;
    }

    // 1 -> 2: Promote single Hero card into a 2-card Swiss Bento preserving Card 1 verbatim
    if (this.cards.length === 1) {
      const first = this.cards[0]!;
      const nextSeed = nextDeterministicSeed(this.activeDoc.params.seed + 17);
      const created = createIntentBentoDocument(rect, this.activeDoc.params.intent, {
        count: 2,
        gutterPt: this.activeDoc.params.gutterPt,
        radiusPt: this.activeDoc.params.radiusPt,
        seed: nextSeed,
        stylePreset: this.activeDoc.params.stylePreset,
        hierarchyMode: this.activeDoc.params.hierarchyMode,
      });
      if (!created.ok) return null;

      this.applyCardSeedsToDocument(created.value, [
        {
          text: first.text,
          blockType: first.blockType,
          widgetVariant: first.widgetVariant,
          kicker: first.kicker,
          icon: first.icon,
          textAlign: first.textAlign,
          surfaceTreatment: first.surfaceTreatment,
          pattern: first.pattern,
        },
        {
          text: 'New Card\nAdd text, KPI, chart, QR code, or device mockup.',
          blockType: 'text',
          surfaceTreatment: this.backdrop !== 'paper' ? 'glass' : 'solid',
        },
      ]);
      // Preserve uploaded photo on Hero card if any
      if (first.imageDataUrl) {
        const heroCard = this.cards.find((c) => c.role === 'hero') ?? this.cards[0];
        if (heroCard) {
          heroCard.imageDataUrl = first.imageDataUrl;
          heroCard.hasScrim = first.hasScrim;
        }
      }
      const newest = this.cards.find((c) => c.role !== 'hero') ?? this.cards[1] ?? null;
      this.selectedCardIds = newest ? [newest.id] : [];
      this.persistToLocalStorage();
      this.emitChange(true);
      return newest;
    }

    // N -> N + 1 (2..11): Reflow via regenerateWithLocks preserving all existing cards
    const prevIds = new Set(this.cards.map((c) => c.slotId));
    const regen = regenerateWithLocks(this.activeDoc, {
      count: Math.min(12, this.cards.length + 1),
    });
    if (!regen.ok) return null;
    this.applyDocumentDirectly(regen.value);
    const added = this.cards.find((c) => !prevIds.has(c.slotId)) ?? this.cards[this.cards.length - 1] ?? null;
    if (added && !added.text.trim()) {
      added.text = 'New Card\nEdit content or choose a Card Type on the right.';
      added.surfaceTreatment = this.backdrop !== 'paper' && added.role !== 'hero' ? 'glass' : 'solid';
    }
    this.selectedCardIds = added ? [added.id] : [];
    this.persistToLocalStorage();
    this.emitChange(true);
    return added;
  }

  /**
   * Spatial Canvas Phase A: Adds a fresh blank Artboard (0 cards) with its own preset dimensions.
   */
  public addBlankArtboard(
    presetId?: string,
    position?: { x: number; y: number }
  ): void {
    this.syncActiveSlideRecord();
    this.pushUndo();

    const preset =
      (presetId ? CANVAS_PRESETS.find((p) => p.id === presetId) : undefined) ??
      CANVAS_PRESETS.find((p) => p.id === this.presetId) ??
      CANVAS_PRESETS[0]!;

    const nextIdx = this.slides.length;
    const maxRight = this.slides.reduce(
      (acc, s) => Math.max(acc, (s.boardX ?? 0) + (s.canvasWidth || this.canvasWidth)),
      0
    );

    const newRecord: StudioSlideRecord = {
      id: `slide_${this.slideSeq++}`,
      title: `Artboard ${nextIdx + 1}`,
      customTitle: false,
      presetId: preset.id,
      canvasWidth: preset.width,
      canvasHeight: preset.height,
      canvasPadding: preset.defaultPadding,
      boardX: position ? Math.round(position.x) : maxRight + 160,
      boardY: position ? Math.round(position.y) : 0,
      boardColor: 'none',
      canvasBgHex: this.canvasBgHex,
      brandAccentHex: this.brandAccentHex,
      backdrop: this.backdrop,
      backdropImageUrl: this.backdropImageUrl,
      grainEnabled: this.grainEnabled,
      cornerStyle: this.cornerStyle,
      fontPairing: this.fontPairing,
      hoverMode: this.hoverMode,
      activeDoc: null,
      cards: [],
    };

    this.slides.push(newRecord);
    this.activeSlideIndex = nextIdx;
    this.loadSlideRecordIntoActiveCanvas(newRecord);
    this.persistToLocalStorage();
    this.emitChange(true);
  }

  public renameSlide(index: number, nextTitle: string): void {
    const trimmed = nextTitle.trim();
    if (!trimmed || index < 0 || index >= this.slides.length) return;
    this.syncActiveSlideRecord();
    const target = this.slides[index];
    if (!target) return;
    target.title = trimmed.slice(0, 48);
    target.customTitle = true;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  // --- Spatial Canvas Phase B: Movable Artboards, Tidy, + Adapt Size & Freeform Sticky Notes ---

  public moveArtboard(index: number, nextX: number, nextY: number, commit = true): void {
    if (index < 0 || index >= this.slides.length) return;
    this.syncActiveSlideRecord();
    const target = this.slides[index];
    if (!target) return;
    target.boardX = Math.round(nextX);
    target.boardY = Math.round(nextY);
    if (commit) {
      this.persistToLocalStorage();
    }
    this.emitChange(false);
  }

  public setBoardColor(index: number, color: BoardTagColorId): void {
    if (index < 0 || index >= this.slides.length) return;
    this.syncActiveSlideRecord();
    const target = this.slides[index];
    if (!target) return;
    target.boardColor = color;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public tidyArtboards(mode: 'row' | 'grid' = 'row'): void {
    this.syncActiveSlideRecord();
    const gapX = 180;
    const gapY = 200;

    if (mode === 'grid' && this.slides.length > 2) {
      const cols = Math.ceil(Math.sqrt(this.slides.length));
      const maxW = this.slides.reduce((acc, s) => Math.max(acc, s.canvasWidth || 1440), 1080);
      const maxH = this.slides.reduce((acc, s) => Math.max(acc, s.canvasHeight || 900), 720);
      this.slides.forEach((slide, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        slide.boardX = col * (maxW + gapX);
        slide.boardY = row * (maxH + gapY);
      });
    } else {
      const maxH = this.slides.reduce((acc, s) => Math.max(acc, s.canvasHeight || 900), 900);
      let cursorX = 0;
      for (const slide of this.slides) {
        const h = slide.canvasHeight || 900;
        const w = slide.canvasWidth || 1440;
        slide.boardX = cursorX;
        slide.boardY = Math.round((maxH - h) / 2);
        cursorX += w + gapX;
      }
    }

    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * 1-Click Storyboard Auto-Layout & Linking:
   * Aligns every Artboard into a numbered horizontal Storyboard row and wires smooth
   * Slide + Theme Sync node connectors from Scene 01 -> 02 -> ... -> N.
   */
  public autoLinkStoryboard(): void {
    this.syncActiveSlideRecord();
    if (this.slides.length < 2) {
      this.tidyArtboards('row');
      return;
    }
    this.pushUndo();
    const gapX = 200;
    const maxH = this.slides.reduce((acc, s) => Math.max(acc, s.canvasHeight || 900), 900);
    let cursorX = 0;
    for (const slide of this.slides) {
      const h = slide.canvasHeight || 900;
      const w = slide.canvasWidth || 1440;
      slide.boardX = cursorX;
      slide.boardY = Math.round((maxH - h) / 2);
      cursorX += w + gapX;
    }

    const boardIds = new Set(this.slides.map((s) => s.id));
    this.connectors = this.connectors.filter(
      (c) => !(boardIds.has(c.fromId) && boardIds.has(c.toId))
    );
    for (let i = 0; i < this.slides.length - 1; i++) {
      const from = this.slides[i]!;
      const to = this.slides[i + 1]!;
      this.connectors.push({
        id: `conn_${this.connectorSeq++}`,
        fromId: from.id,
        fromPort: 'right',
        toId: to.id,
        toPort: 'left',
        label: 'Slide',
        syncTheme: true,
        transition: 'slide',
      });
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * Spawns a new Artboard scene aligned right beside the last board in the storyboard,
   * inheriting the Brand System (accent, font, backdrop, motion) and pre-wired with a Flow connector.
   */
  public addConnectedScene(): void {
    this.syncActiveSlideRecord();
    const prevLast = this.slides[this.slides.length - 1];
    const prevMotion = { ...this.motionSettings };
    const nextIdx = this.slides.length;
    const intentCycle: readonly LayoutIntent[] = [
      'executive-brief',
      'kpi-dashboard',
      'editorial-story',
      'product-showcase',
      'comparison',
    ];
    const nextIntent = intentCycle[nextIdx % intentCycle.length]!;
    const rect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    const seed = nextDeterministicSeed((this.activeDoc?.params.seed ?? 48219) + (nextIdx + 1) * 7919);
    const count = Math.max(3, Math.min(5, this.activeDoc?.params.count ?? 4));
    const created = createIntentBentoDocument(rect, nextIntent, {
      count,
      gutterPt: this.activeDoc?.params.gutterPt ?? 16,
      radiusPt: this.activeDoc?.params.radiusPt ?? 20,
      seed,
      stylePreset: this.activeDoc?.params.stylePreset ?? 'soft-modern',
      hierarchyMode: this.activeDoc?.params.hierarchyMode ?? 'hero-accent',
    });

    if (!created.ok) return;
    this.pushUndo();

    const sceneNum = String(nextIdx + 1).padStart(2, '0');
    // Push the new slide record and advance activeSlideIndex BEFORE populating cards
    // so the previously active Artboard's cards/title are NEVER touched.
    const placeholderRecord = this.captureCurrentSlideRecord(undefined, `Scene ${sceneNum}`);
    placeholderRecord.customTitle = true;
    placeholderRecord.cards = [];
    placeholderRecord.activeDoc = null;
    if (prevLast) {
      placeholderRecord.boardX =
        (prevLast.boardX ?? 0) + (prevLast.canvasWidth || this.canvasWidth) + 200;
      placeholderRecord.boardY = prevLast.boardY ?? 0;
    }
    this.slides.push(placeholderRecord);
    this.activeSlideIndex = nextIdx;

    this.cards = [];
    this.customBeats = [];
    this.editingBeatId = null;
    this.motionSettings = {
      ...prevMotion,
      choreography: prevMotion.choreography === 'off' ? 'spotlight' : prevMotion.choreography,
    };

    this.applyCardSeedsToDocument(created.value, [
      {
        text: `Scene ${sceneNum}\nDrop screenshots, stats, or headlines to continue your reel.`,
        kicker: `SCENE ${sceneNum}`,
        icon: 'sparkles',
        textAlign: 'bl',
        surfaceTreatment: 'mesh',
      },
      {
        text: '98.4%\nFluid Motion\nSynced across every artboard',
        blockType: 'kpi',
        surfaceTreatment: this.backdrop !== 'paper' ? 'glass' : 'solid',
      },
      {
        text: 'Brand Highlight\nConsistent grid rhythm & palette.',
        surfaceTreatment: this.backdrop !== 'paper' ? 'glass' : 'solid',
      },
    ]);

    this.syncActiveSlideRecord();

    if (prevLast) {
      this.connectors.push({
        id: `conn_${this.connectorSeq++}`,
        fromId: prevLast.id,
        fromPort: 'right',
        toId: placeholderRecord.id,
        toPort: 'left',
        label: 'Slide',
        syncTheme: true,
        transition: 'slide',
      });
    }

    this.persistToLocalStorage();
    this.emitChange(true);
  }

  /**
   * Loads a curated multi-scene Showreel Template (3 linked Artboards on the infinite canvas,
   * unified Brand Kit, per-scene morph choreography, and automatic Slide + Theme Sync arrows).
   */
  public applyShowreel(reel: StudioShowreel): { isDark: boolean } {
    const preset = CANVAS_PRESETS.find((p) => p.id === reel.presetId) ?? CANVAS_PRESETS[0]!;
    this.pushUndo();
    this.studioMode = 'boards';
    this.stagePlaying = false;

    this.presetId = preset.id;
    this.canvasWidth = preset.width;
    this.canvasHeight = preset.height;
    this.canvasPadding = preset.defaultPadding;
    this.isDarkTheme = reel.isDark;
    this.canvasBgHex = reel.isDark ? '#0B0D12' : '#FFFFFF';
    this.brandAccentHex = reel.brandAccentHex;
    this.backdrop = reel.backdrop;
    this.backdropImageUrl = undefined;
    this.grainEnabled = reel.grainEnabled;
    this.cornerStyle = reel.cornerStyle;
    this.fontPairing = reel.fontPairing;
    this.hoverMode = 'lift';

    const rect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );

    const nextSlides: StudioSlideRecord[] = [];
    const gapX = 200;
    const savedSlides = this.slides;
    this.slides = [];

    reel.scenes.forEach((scene, idx) => {
      const created = createIntentBentoDocument(rect, scene.intent, {
        count: scene.count,
        gutterPt: reel.gutterPt,
        radiusPt: reel.radiusPt,
        seed: scene.seed,
        stylePreset: reel.stylePreset,
        hierarchyMode: 'hero-accent',
      });
      if (!created.ok) return;

      this.motionSettings = {
        ...DEFAULT_MOTION_SETTINGS,
        style: 'spring',
        choreography: scene.choreography,
        easing: reel.easing,
        cameraMotion: reel.cameraMotion,
        loopDurationSec: reel.sceneDurationSec,
        lightSweep: true,
        syncSlideshows: true,
        animateMetrics: true,
      };
      this.customBeats = [];
      this.editingBeatId = null;

      const rec = this.captureCurrentSlideRecord(undefined, scene.title);
      rec.customTitle = true;
      rec.boardX = idx * (this.canvasWidth + gapX);
      rec.boardY = 0;
      nextSlides.push(rec);
      this.slides = nextSlides;
      this.activeSlideIndex = nextSlides.length - 1;

      this.cards = [];
      this.applyCardSeedsToDocument(created.value, scene.cards);
      this.syncActiveSlideRecord();
    });

    if (nextSlides.length === 0) {
      this.slides = savedSlides;
      return { isDark: this.isDarkTheme };
    }

    this.slides = nextSlides;
    this.connectors = [];
    for (let i = 0; i < nextSlides.length - 1; i++) {
      this.connectors.push({
        id: `conn_${this.connectorSeq++}`,
        fromId: nextSlides[i]!.id,
        fromPort: 'right',
        toId: nextSlides[i + 1]!.id,
        toPort: 'left',
        label: 'Slide',
        syncTheme: true,
        transition: 'slide',
      });
    }

    this.activeSlideIndex = 0;
    this.storyboardPlaying = false;
    this.loadSlideRecordIntoActiveCanvas(nextSlides[0]!);
    this.motionPlaying = true;
    this.animationRunId += 1;
    this.persistToLocalStorage();
    this.emitChange(true);
    return { isDark: this.isDarkTheme };
  }

  /**
   * Idea #2: 1-Click "+ Adapt Size" Sibling Board.
   * Clones the source artboard's content, widgets, and brand theme onto a new size right beside it.
   */
  public adaptArtboardToPreset(sourceIndex: number, targetPresetId: string): boolean {
    if (sourceIndex < 0 || sourceIndex >= this.slides.length) return false;
    const preset = CANVAS_PRESETS.find((p) => p.id === targetPresetId);
    if (!preset) return false;

    this.syncActiveSlideRecord();
    this.pushUndo();

    const source = JSON.parse(JSON.stringify(this.slides[sourceIndex]!)) as StudioSlideRecord;
    const sourceCards = [...source.cards].sort((a, b) => {
      if (a.role === 'hero' && b.role !== 'hero') return -1;
      if (b.role === 'hero' && a.role !== 'hero') return 1;
      return a.zOrderIndex - b.zOrderIndex;
    });

    const rect = computeArtboardContentRect(preset.width, preset.height, preset.defaultPadding);
    const shortPresetLabel = preset.label.split('(')[0]?.trim() || preset.id;
    const nextX = (source.boardX ?? 0) + (source.canvasWidth || 1440) + 180;
    const nextY = source.boardY ?? 0;

    // Reserve new slide slot FIRST so applyDocumentDirectly's syncActiveSlideRecord NEVER overwrites source!
    const placeholderRecord: StudioSlideRecord = {
      ...source,
      id: `slide_${this.slideSeq++}`,
      title: `${source.title} · ${shortPresetLabel}`,
      customTitle: true,
      presetId: preset.id,
      canvasWidth: preset.width,
      canvasHeight: preset.height,
      canvasPadding: preset.defaultPadding,
      boardX: nextX,
      boardY: nextY,
      activeDoc: null,
      cards: [],
    };
    this.slides.push(placeholderRecord);
    this.activeSlideIndex = this.slides.length - 1;

    this.presetId = preset.id;
    this.canvasWidth = preset.width;
    this.canvasHeight = preset.height;
    this.canvasPadding = preset.defaultPadding;
    this.canvasBgHex = source.canvasBgHex;
    this.brandAccentHex = source.brandAccentHex;
    this.backdrop = source.backdrop;
    this.backdropImageUrl = source.backdropImageUrl;
    this.grainEnabled = source.grainEnabled;
    this.cornerStyle = source.cornerStyle;
    this.fontPairing = source.fontPairing;
    this.hoverMode = source.hoverMode ?? 'lift';

    if (sourceCards.length >= 2 && source.activeDoc) {
      const created = createIntentBentoDocument(rect, source.activeDoc.params.intent, {
        count: Math.max(2, Math.min(12, sourceCards.length)),
        gutterPt: source.activeDoc.params.gutterPt,
        radiusPt: source.activeDoc.params.radiusPt,
        seed: source.activeDoc.params.seed,
        stylePreset: source.activeDoc.params.stylePreset,
        hierarchyMode: source.activeDoc.params.hierarchyMode,
      });
      if (created.ok) {
        this.applyCardSeedsToDocument(
          created.value,
          sourceCards.map((c) => ({
            text: c.text,
            blockType: c.blockType,
            widgetVariant: c.widgetVariant,
            kicker: c.kicker,
            icon: c.icon,
            textAlign: c.textAlign,
            surfaceTreatment: c.surfaceTreatment,
            pattern: c.pattern,
          }))
        );
        this.cards.forEach((dst, idx) => {
          const src = sourceCards[idx];
          if (!src) return;
          if (src.imageDataUrl) {
            dst.imageDataUrl = src.imageDataUrl;
            dst.images = src.images ? [...src.images] : [src.imageDataUrl];
            dst.slideshowTransition = src.slideshowTransition;
            dst.slideshowIntervalSec = src.slideshowIntervalSec;
            dst.hasScrim = src.hasScrim;
          }
          if (src.customFillHex) dst.customFillHex = src.customFillHex;
          if (src.borderStyle) dst.borderStyle = src.borderStyle;
          if (src.shadowDepth) dst.shadowDepth = src.shadowDepth;
          if (src.textScale) dst.textScale = src.textScale;
        });
      }
    } else if (sourceCards.length === 1) {
      this.cards = [];
      this.activeDoc = null;
      const added = this.addCard();
      if (added) {
        const src = sourceCards[0]!;
        added.text = src.text;
        added.blockType = src.blockType;
        added.widgetVariant = src.widgetVariant;
        added.kicker = src.kicker;
        added.icon = src.icon;
        added.textAlign = src.textAlign;
        added.surfaceTreatment = src.surfaceTreatment;
        added.pattern = src.pattern;
        added.imageDataUrl = src.imageDataUrl;
        added.hasScrim = src.hasScrim;
      }
    } else {
      this.cards = [];
      this.activeDoc = null;
    }

    this.selectedCardIds = [];
    this.syncActiveSlideRecord();
    this.persistToLocalStorage();
    this.emitChange(true);
    return true;
  }

  public addStickyNote(
    x?: number,
    y?: number,
    color?: StickyColorId,
    text = ''
  ): StudioStickyNote {
    this.syncActiveSlideRecord();
    const activeBoard = this.slides[this.activeSlideIndex];
    const defaultX = (activeBoard?.boardX ?? 0) - 340;
    const defaultY = (activeBoard?.boardY ?? 0) + (this.stickyNotes.length % 4) * 56;
    const paletteOrder: StickyColorId[] = ['butter', 'mint', 'sky', 'blush', 'lilac'];
    const autoColor =
      color ?? paletteOrder[this.stickyNotes.length % paletteOrder.length]!;

    const note: StudioStickyNote = {
      id: `sticky_${this.stickySeq++}`,
      x: Math.round(x ?? defaultX),
      y: Math.round(y ?? defaultY),
      width: 260,
      height: 220,
      text:
        text ||
        'Quick idea...\nTip: Drag this sticky note onto any Artboard to turn it into a Bento card!',
      color: autoColor,
    };
    this.stickyNotes.push(note);
    this.persistToLocalStorage();
    this.emitChange(false);
    return note;
  }

  public updateStickyNote(
    id: string,
    patch: Partial<Pick<StudioStickyNote, 'x' | 'y' | 'text' | 'color'>>,
    commit = true
  ): void {
    const note = this.stickyNotes.find((n) => n.id === id);
    if (!note) return;
    if (typeof patch.x === 'number') note.x = Math.round(patch.x);
    if (typeof patch.y === 'number') note.y = Math.round(patch.y);
    if (typeof patch.text === 'string') note.text = patch.text;
    if (patch.color) note.color = patch.color;
    if (commit) {
      this.persistToLocalStorage();
    }
    this.emitChange(false);
  }

  public deleteStickyNote(id: string): void {
    const prevLen = this.stickyNotes.length;
    this.stickyNotes = this.stickyNotes.filter((n) => n.id !== id);
    if (this.stickyNotes.length === prevLen) return;
    this.connectors = this.connectors.filter((c) => c.fromId !== id && c.toId !== id);
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * Idea #1: Drag a freeform Sticky Note onto any Bento Artboard -> auto-converts it into
   * a structured Bento card (auto-detecting KPI, Chart, QR, Checklist, Quote, Code, or Text)!
   */
  public absorbStickyNoteIntoArtboard(stickyId: string, boardIndex: number): boolean {
    const note = this.stickyNotes.find((n) => n.id === stickyId);
    if (!note || boardIndex < 0 || boardIndex >= this.slides.length) return false;

    if (boardIndex !== this.activeSlideIndex) {
      this.selectSlide(boardIndex);
    }

    // Prefix a dummy title chunk so the sticky note is classified as a smart widget (KPI/Chart/QR/etc.) rather than forced Hero text
    const trimmedNote = note.text.trim();
    const parsed = parseNotesToBentoPlan(`# Note\n\n${trimmedNote}`);
    const seed = parsed.cards[1] ?? parsed.cards[0] ?? {
      text: trimmedNote || 'New Idea',
      blockType: 'text' as CardBlockType,
    };

    const added = this.addCard();
    if (!added) return false;

    added.text = seed.text;
    added.blockType = seed.blockType ?? 'text';
    if (seed.widgetVariant) added.widgetVariant = seed.widgetVariant;
    if (seed.kicker) added.kicker = seed.kicker;
    if (seed.icon) added.icon = seed.icon;

    this.stickyNotes = this.stickyNotes.filter((n) => n.id !== stickyId);
    this.selectedCardIds = [added.id];
    this.persistToLocalStorage();
    this.emitChange(true);
    return true;
  }

  public addSlide(duplicateCurrent = false): void {
    this.syncActiveSlideRecord();
    this.pushUndo();

    const nextIdx = this.slides.length;
    if (duplicateCurrent) {
      const cloned = this.captureCurrentSlideRecord(
        undefined,
        `Board ${nextIdx + 1}`
      );
      this.slides.push(cloned);
      this.activeSlideIndex = nextIdx;
      this.loadSlideRecordIntoActiveCanvas(cloned);
      this.persistToLocalStorage();
      this.emitChange(true);
      return;
    }

    // Create a fresh variation slide preserving the deck's artboard size, backdrop, brand, and fonts
    const rect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );
    const seed = nextDeterministicSeed((this.activeDoc?.params.seed ?? 48219) + (nextIdx + 1) * 7919);
    const intent = this.activeDoc?.params.intent ?? 'executive-brief';
    const count = Math.max(3, Math.min(6, this.activeDoc?.params.count ?? 4));
    const created = createIntentBentoDocument(rect, intent, {
      count,
      gutterPt: this.activeDoc?.params.gutterPt ?? 16,
      radiusPt: this.activeDoc?.params.radiusPt ?? 20,
      seed,
      stylePreset: this.activeDoc?.params.stylePreset ?? 'soft-modern',
      hierarchyMode: this.activeDoc?.params.hierarchyMode ?? 'hero-accent',
    });

    if (created.ok) {
      this.cards = [];
      this.applyCardSeedsToDocument(created.value, [
        {
          text: `Slide ${nextIdx + 1}\nContinue your visual story with consistent Swiss alignment.`,
          kicker: `PART 0${nextIdx + 1}`,
          icon: 'layers',
          textAlign: 'bl',
          surfaceTreatment: 'mesh',
        },
        {
          text: 'Key Takeaway\nDouble-click any tile to write copy or switch widget type.',
          surfaceTreatment: this.backdrop !== 'paper' ? 'glass' : 'solid',
        },
        {
          text: '100%\nConsistent\nMatched brand kit & typography',
          blockType: 'kpi',
          surfaceTreatment: this.backdrop !== 'paper' ? 'glass' : 'solid',
        },
      ]);
      const newRecord = this.captureCurrentSlideRecord();
      this.slides.push(newRecord);
      this.activeSlideIndex = nextIdx;
      this.persistToLocalStorage();
    }

    this.emitChange(true);
  }

  public selectSlide(index: number): void {
    if (index < 0 || index >= this.slides.length || index === this.activeSlideIndex) return;
    this.syncActiveSlideRecord();
    this.activeSlideIndex = index;
    const target = this.slides[index];
    if (target) {
      this.loadSlideRecordIntoActiveCanvas(target);
    }
    this.persistToLocalStorage();
    this.emitChange(true);
  }

  public duplicateSlide(index: number): void {
    if (index < 0 || index >= this.slides.length) return;
    this.syncActiveSlideRecord();
    const source = this.slides[index]!;
    const cloned = JSON.parse(JSON.stringify(source)) as StudioSlideRecord;
    cloned.id = `slide_${this.slideSeq++}`;
    cloned.title = `${source.title} (Copy)`;
    this.slides.splice(index + 1, 0, cloned);
    this.activeSlideIndex = index + 1;
    this.loadSlideRecordIntoActiveCanvas(cloned);
    this.persistToLocalStorage();
    this.emitChange(true);
  }

  public deleteSlide(index: number): void {
    if (this.slides.length <= 1 || index < 0 || index >= this.slides.length) return;
    this.syncActiveSlideRecord();
    const removed = this.slides[index];
    this.slides.splice(index, 1);
    if (removed) {
      this.connectors = this.connectors.filter(
        (c) => c.fromId !== removed.id && c.toId !== removed.id
      );
    }
    const nextIdx = Math.min(index, this.slides.length - 1);
    this.activeSlideIndex = nextIdx;
    const target = this.slides[nextIdx];
    if (target) {
      this.loadSlideRecordIntoActiveCanvas(target);
    }
    this.persistToLocalStorage();
    this.emitChange(true);
  }

  // --- Spatial Canvas Phase C: Node Connectors, Flow-Ordered Export & Portable .mosaika Files ---

  public addConnector(
    fromId: string,
    fromPort: NodePortSide,
    toId: string,
    toPort: NodePortSide,
    label?: string
  ): StudioConnector | null {
    if (!fromId || !toId || fromId === toId) return null;
    const existing = this.connectors.find((c) => c.fromId === fromId && c.toId === toId);
    if (existing) {
      existing.fromPort = fromPort;
      existing.toPort = toPort;
      if (label !== undefined) existing.label = label.trim() || undefined;
      this.persistToLocalStorage();
      this.emitChange(false);
      return existing;
    }

    const conn: StudioConnector = {
      id: `conn_${this.connectorSeq++}`,
      fromId,
      fromPort,
      toId,
      toPort,
      ...(label?.trim() ? { label: label.trim() } : {}),
    };
    this.connectors.push(conn);
    this.persistToLocalStorage();
    this.emitChange(false);
    return conn;
  }

  public updateConnectorLabel(id: string, label: string): void {
    const conn = this.connectors.find((c) => c.id === id);
    if (!conn) return;
    const trimmed = label.trim();
    conn.label = trimmed.length > 0 ? trimmed.slice(0, 48) : undefined;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public updateConnectorSettings(
    id: string,
    patch: {
      label?: string;
      syncTheme?: boolean;
      transition?: ConnectorTransitionId;
    }
  ): void {
    const conn = this.connectors.find((c) => c.id === id);
    if (!conn) return;
    if (patch.label !== undefined) {
      const trimmed = patch.label.trim();
      conn.label = trimmed.length > 0 ? trimmed.slice(0, 48) : undefined;
    }
    if (patch.transition !== undefined) {
      conn.transition = patch.transition;
    }
    if (patch.syncTheme !== undefined) {
      conn.syncTheme = patch.syncTheme;
      if (patch.syncTheme) {
        const srcIdx = this.slides.findIndex((s) => s.id === conn.fromId);
        if (srcIdx >= 0) {
          this.cascadeThemeSyncFromSlideIndex(srcIdx);
        }
      }
    }
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * Smart Functional Node Cascade: walks outgoing `syncTheme: true` connectors from `sourceIndex`
   * via BFS and automatically propagates Brand Accent, Backdrop, Font Pairing, Corner Style & Grain
   * to connected downstream Artboards!
   */
  private cascadeThemeSyncFromSlideIndex(sourceIndex: number): void {
    if (sourceIndex < 0 || sourceIndex >= this.slides.length) return;
    this.syncActiveSlideRecord();
    const sourceSlide = this.slides[sourceIndex];
    if (!sourceSlide) return;

    const idToIdx = new Map<string, number>();
    this.slides.forEach((s, i) => idToIdx.set(s.id, i));

    const visited = new Set<number>([sourceIndex]);
    const queue: number[] = [sourceIndex];

    while (queue.length > 0) {
      const curIdx = queue.shift()!;
      const curSlide = this.slides[curIdx];
      if (!curSlide) continue;

      for (const conn of this.connectors) {
        if (!conn.syncTheme || conn.fromId !== curSlide.id) continue;
        const dstIdx = idToIdx.get(conn.toId);
        if (dstIdx === undefined || visited.has(dstIdx)) continue;
        visited.add(dstIdx);
        queue.push(dstIdx);

        const dst = this.slides[dstIdx]!;
        dst.brandAccentHex = sourceSlide.brandAccentHex;
        dst.backdrop = sourceSlide.backdrop;
        dst.backdropImageUrl = sourceSlide.backdropImageUrl;
        dst.fontPairing = sourceSlide.fontPairing;
        dst.canvasBgHex = sourceSlide.canvasBgHex;
        dst.grainEnabled = sourceSlide.grainEnabled;
        dst.cornerStyle = sourceSlide.cornerStyle;

        // Re-tint hero cards on downstream boards to match the synced brand accent
        for (const card of dst.cards) {
          if (card.role === 'hero' && !card.customFillHex) {
            card.style = {
              ...card.style,
              fillHex: sourceSlide.brandAccentHex,
              textColorHex: card.imageDataUrl
                ? '#FFFFFF'
                : getAutoContrastTextColor(sourceSlide.brandAccentHex, this.isDarkTheme),
            };
          }
        }
      }
    }
  }

  public deleteConnector(id: string): void {
    const prevLen = this.connectors.length;
    this.connectors = this.connectors.filter((c) => c.id !== id);
    if (this.connectors.length === prevLen) return;
    this.persistToLocalStorage();
    this.emitChange(false);
  }

  /**
   * Computes presentation & export order by walking connected Artboard -> Artboard node arrows.
   * Starts from root artboards (in-degree 0, sorted left-to-right), walks outgoing arrows cleanly,
   * and appends any remaining unconnected artboards in array order.
   */
  public getFlowOrderedSlideIndices(): number[] {
    const n = this.slides.length;
    if (n <= 1) return n === 1 ? [0] : [];

    const idToIdx = new Map<string, number>();
    this.slides.forEach((s, i) => idToIdx.set(s.id, i));

    const outEdges = new Map<number, number[]>();
    const inDegree = new Array<number>(n).fill(0);
    let hasBoardEdge = false;

    for (const conn of this.connectors) {
      const fromIdx = idToIdx.get(conn.fromId);
      const toIdx = idToIdx.get(conn.toId);
      if (fromIdx === undefined || toIdx === undefined || fromIdx === toIdx) continue;
      hasBoardEdge = true;
      const list = outEdges.get(fromIdx) ?? [];
      if (!list.includes(toIdx)) {
        list.push(toIdx);
        outEdges.set(fromIdx, list);
        inDegree[toIdx] = (inDegree[toIdx] ?? 0) + 1;
      }
    }

    if (!hasBoardEdge) {
      return this.slides.map((_, i) => i);
    }

    const visited = new Set<number>();
    const result: number[] = [];

    const visitChain = (start: number) => {
      const queue = [start];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        result.push(cur);
        const nexts = outEdges.get(cur) ?? [];
        for (const nxt of nexts) {
          if (!visited.has(nxt)) queue.push(nxt);
        }
      }
    };

    // Prioritize roots (in-degree 0) that participate in the graph, sorted left-to-right
    const connectedRoots = Array.from({ length: n }, (_, i) => i)
      .filter((i) => inDegree[i] === 0 && (outEdges.get(i)?.length ?? 0) > 0)
      .sort((a, b) => (this.slides[a]!.boardX ?? 0) - (this.slides[b]!.boardX ?? 0));

    for (const root of connectedRoots) {
      visitChain(root);
    }

    // Include any cycle components, then unconnected boards in clean order
    for (let i = 0; i < n; i++) {
      if (!visited.has(i)) {
        visitChain(i);
      }
    }

    return result;
  }

  public getFlowOrderedSlideSnapshots(): StudioSnapshot[] {
    const all = this.getAllSlideSnapshots();
    return this.getFlowOrderedSlideIndices()
      .map((idx) => all[idx])
      .filter((s): s is StudioSnapshot => Boolean(s));
  }

  /**
   * Portable offline `.mosaika` project serialization:
   * Captures Studio Mode (Stage / Boards), Theme, Brand Kit, Stage Timeline settings,
   * all Artboards, Card Keyframes, Sticky Notes & Node Connectors losslessly.
   */
  public exportWorkspaceJson(): string {
    this.syncActiveSlideRecord();
    return JSON.stringify(
      {
        schema: 'mosaika-workspace/1.0',
        exportedAtIso: new Date().toISOString(),
        studioMode: this.studioMode,
        isDarkTheme: this.isDarkTheme,
        brandKit: this.brandKit,
        stageDurationSec: this.stageDurationSec,
        snapToGrid: this.snapToGrid,
        snapToBento: this.snapToBento,
        activeSlideIndex: this.activeSlideIndex,
        slides: this.slides,
        stickyNotes: this.stickyNotes,
        connectors: this.connectors,
      },
      null,
      2
    );
  }

  public importWorkspaceJson(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as {
        schema?: string;
        studioMode?: StudioMode;
        isDarkTheme?: boolean;
        brandKit?: BrandKit;
        stageDurationSec?: number;
        snapToGrid?: boolean;
        snapToBento?: boolean;
        activeSlideIndex?: number;
        slides?: StudioSlideRecord[];
        stickyNotes?: StudioStickyNote[];
        connectors?: StudioConnector[];
      };
      if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) return false;

      this.pushUndo();
      this.slides = JSON.parse(JSON.stringify(parsed.slides)) as StudioSlideRecord[];
      this.slideSeq = parsed.slides.length + 1;
      this.stickyNotes = Array.isArray(parsed.stickyNotes)
        ? (JSON.parse(JSON.stringify(parsed.stickyNotes)) as StudioStickyNote[])
        : [];
      this.connectors = Array.isArray(parsed.connectors)
        ? (JSON.parse(JSON.stringify(parsed.connectors)) as StudioConnector[])
        : [];
      this.activeSlideIndex = Math.max(
        0,
        Math.min(parsed.slides.length - 1, parsed.activeSlideIndex ?? 0)
      );

      if (parsed.brandKit) {
        this.brandKit = {
          ...DEFAULT_BRAND_KIT,
          ...parsed.brandKit,
          guidelines: Array.isArray(parsed.brandKit.guidelines)
            ? [...parsed.brandKit.guidelines]
            : [...DEFAULT_BRAND_KIT.guidelines],
        };
      }
      if (typeof parsed.isDarkTheme === 'boolean') {
        this.isDarkTheme = parsed.isDarkTheme;
      }
      if (typeof parsed.stageDurationSec === 'number' && Number.isFinite(parsed.stageDurationSec)) {
        this.stageDurationSec = Math.max(2, Math.min(20, Math.round(parsed.stageDurationSec)));
      }
      if (typeof parsed.snapToGrid === 'boolean') {
        this.snapToGrid = parsed.snapToGrid;
      }
      if (typeof parsed.snapToBento === 'boolean') {
        this.snapToBento = parsed.snapToBento;
      }

      const target = this.slides[this.activeSlideIndex]!;
      this.storyboardPlaying = false;
      this.loadSlideRecordIntoActiveCanvas(target);
      this.syncCardSeqFromSlides();

      // Restore mode explicitly (infer 'boards' if >1 slides and no explicit studioMode saved)
      this.studioMode =
        parsed.studioMode === 'stage' || parsed.studioMode === 'boards'
          ? parsed.studioMode
          : this.slides.length > 1
            ? 'boards'
            : 'stage';
      this.stageTimeSec = 0;
      const hasStageKfs = this.cards.some((c) => c.keyframes && c.keyframes.length >= 2);
      this.stagePlaying = this.studioMode === 'stage' && hasStageKfs;
      this.motionPlaying = false;

      this.persistToLocalStorage();
      this.emitChange(true);
      return true;
    } catch {
      return false;
    }
  }

  public getAllSlideSnapshots(): StudioSnapshot[] {
    this.syncActiveSlideRecord();
    const base = this.getSnapshot();
    return this.slides.map((slide, idx) => ({
      ...base,
      presetId: slide.presetId || base.presetId,
      canvasWidth: slide.canvasWidth || base.canvasWidth,
      canvasHeight: slide.canvasHeight || base.canvasHeight,
      canvasPadding: slide.canvasPadding ?? base.canvasPadding,
      canvasBgHex: slide.canvasBgHex,
      brandAccentHex: slide.brandAccentHex,
      backdrop: slide.backdrop,
      backdropImageUrl: slide.backdropImageUrl,
      grainEnabled: slide.grainEnabled,
      cornerStyle: slide.cornerStyle,
      fontPairing: slide.fontPairing,
      hoverMode: slide.hoverMode,
      motionSettings: slide.motionSettings
        ? { ...DEFAULT_MOTION_SETTINGS, ...slide.motionSettings }
        : { ...DEFAULT_MOTION_SETTINGS },
      customBeats: Array.isArray(slide.customBeats) ? slide.customBeats : [],
      motionPlaying:
        (slide.motionSettings?.choreography ?? 'off') !== 'off' ||
        (slide.customBeats?.length ?? 0) >= 2,
      activeDoc: slide.activeDoc,
      cards: slide.cards.map((c) => ({ ...c, rect: { ...c.rect }, style: { ...c.style } })),
      selectedCardIds: [],
      activeSlideIndex: idx,
    }));
  }

  // --- IBentoHost Implementation ---

  public async getCapabilities(): Promise<HostCapabilities> {
    return { ...STUDIO_CAPABILITIES };
  }

  public async getSelectionContext(): Promise<SelectionContext> {
    const slideBounds: RectPt = { left: 0, top: 0, width: this.canvasWidth, height: this.canvasHeight };
    const contentRect = computeArtboardContentRect(
      this.canvasWidth,
      this.canvasHeight,
      this.canvasPadding
    );

    if (this.activeDoc && this.cards.length > 0) {
      const selectedCards = this.cards.filter((c) => this.selectedCardIds.includes(c.id));
      return {
        slideId: 'studio_artboard',
        slideBounds,
        selectedShapeCount: selectedCards.length || 1,
        activeBentoId: this.activeDoc.bentoId,
        hydratedStateJson: JSON.stringify(this.activeDoc),
        survivingSlotIds: this.cards.map((c) => c.slotId),
        selectedSlotIds: selectedCards.map((c) => c.slotId),
        hasDuplicateSlotConflict: false,
      };
    }

    return {
      slideId: 'studio_artboard',
      slideBounds,
      selectedShapeCount: 1,
      selectedShapeBounds: contentRect,
      survivingSlotIds: [],
      selectedSlotIds: [],
      hasDuplicateSlotConflict: false,
    };
  }

  public async applyLayoutDiff(diff: LayoutDiffPayload): Promise<{ stashedCount: number }> {
    const bySlot = new Map(this.cards.map((c) => [c.slotId, c]));
    const firstSpec = diff.update[0] ?? diff.create[0];
    const stateTag = firstSpec?.tags[BENTO_TAGS.STATE];
    if (stateTag) {
      const parsed = hydrateStateFromJson(stateTag);
      if (parsed) {
        this.activeDoc = parsed;
      }
    }

    for (const spec of diff.update) {
      const card = bySlot.get(spec.slotId);
      if (!card) continue;
      card.rect = { ...spec.rect };
      card.cornerAdjustment = spec.cornerAdjustment;
      card.shapeKind = spec.shapeKind;
      card.svgPath = spec.svgPath;
      card.shapeName = spec.shapeName;
      card.role = spec.role;
      card.locked = spec.locked;
      card.zOrderIndex = spec.zOrderIndex;
      card.contentHint = spec.contentHint;
      card.tags = { ...spec.tags };
    }

    for (const spec of diff.create) {
      const id = `card_${this.cardSeq++}`;
      this.cards.push({
        id,
        slotId: spec.slotId,
        rect: { ...spec.rect },
        cornerAdjustment: spec.cornerAdjustment,
        shapeKind: spec.shapeKind,
        svgPath: spec.svgPath,
        shapeName: spec.shapeName,
        role: spec.role,
        locked: spec.locked,
        zOrderIndex: spec.zOrderIndex,
        contentHint: spec.contentHint,
        tags: { ...spec.tags },
        text: '',
        icon: 'none',
        textAlign: 'tl',
        blockType: 'text',
        surfaceTreatment: this.backdrop !== 'paper' && spec.role !== 'hero' ? 'glass' : 'solid',
        style: { ...DEFAULT_CARD_STYLE, slotId: spec.slotId },
      });
    }

    const retireSet = new Set(diff.retireSlotIds);
    if (retireSet.size > 0) {
      this.cards = this.cards.filter((c) => !retireSet.has(c.slotId));
    }

    this.cards.sort((a, b) => a.zOrderIndex - b.zOrderIndex);
    this.persistToLocalStorage();
    this.emitChange(false);
    return { stashedCount: 0 };
  }

  public async applyStyle(_bentoId: string, payload: StyleApplyPayload): Promise<void> {
    const accented = this.applyBrandAccentOverride(payload);
    const bySlot = new Map(accented.cells.map((c) => [c.slotId, c]));

    for (const card of this.cards) {
      const style = bySlot.get(card.slotId);
      if (!style) continue;
      if (card.imageDataUrl || card.videoUrl) {
        card.style = { ...style, textColorHex: '#FFFFFF' };
      } else if (card.customFillHex) {
        card.style = {
          ...style,
          fillHex: card.customFillHex,
          textColorHex: pickCrispTextOnCustomFill(card.customFillHex),
        };
      } else {
        card.style = { ...style };
      }
    }

    this.persistToLocalStorage();
    this.emitChange(false);
  }

  public async syncStyleFromSelected(_bentoId: string): Promise<void> {
    const source = this.cards.find((c) => this.selectedCardIds.includes(c.id));
    if (!source) return;
    for (const card of this.cards) {
      if (card.id === source.id || card.imageDataUrl || card.videoUrl) continue;
      card.style = { ...source.style, slotId: card.slotId };
    }
    this.emitChange(false);
  }

  public async setImageSlot(
    _bentoId: string,
    slotId: string,
    imageBase64: string,
    addScrim: boolean
  ): Promise<void> {
    const target = this.cards.find((c) => c.slotId === slotId);
    if (!target) return;
    target.imageDataUrl = imageBase64;
    target.hasScrim = addScrim;
    target.style = { ...target.style, textColorHex: '#FFFFFF' };
    this.emitChange(false);
  }

  public async generateMultiSlides(_items: MultiSlideItem[]): Promise<{ createdSlideCount: number }> {
    return { createdSlideCount: 0 };
  }

  public async reorderReadingOrder(_bentoId: string, orderedSlotIds: string[]): Promise<void> {
    const orderMap = new Map(orderedSlotIds.map((id, idx) => [id, idx]));
    for (const card of this.cards) {
      card.zOrderIndex = orderMap.get(card.slotId) ?? card.zOrderIndex;
    }
    this.cards.sort((a, b) => a.zOrderIndex - b.zOrderIndex);
    this.emitChange(false);
  }

  public async detachBento(_bentoId: string): Promise<void> {
    this.clearCanvas();
  }

  public async applyEntranceAnimations(
    _bentoId: string,
    spec: EntranceAnimationSpec
  ): Promise<void> {
    this.activeAnimation = spec.preset === 'none' ? null : spec;
    this.animationRunId += 1;
    this.emitChange(false);
  }

  public onSelectionChanged(handler: () => void): () => void {
    this.selectionListeners.add(handler);
    return () => this.selectionListeners.delete(handler);
  }
}

import type { BentoDocumentState, BspNode, RectPt } from '@bento/contract';
import { buildCellRenderSpecs } from '@bento/core';

export type MorphChoreographyId = 'off' | 'spotlight' | 'morph' | 'breathe';

export interface MorphBeat {
  id: string;
  label: string;
  rectsBySlot: Record<string, RectPt>;
  /** Optional BSP split-ratio map for mathematically zero-overlap hydraulic morphing */
  splitRatios?: Record<string, number>;
  heroSlotId?: string;
}

export interface MorphFrameResult {
  beatIndex: number;
  nextBeatIndex: number;
  /** 0..1 overall progress through the current beat */
  beatProgress: number;
  /** 0..1 morph blend factor (0 during hold, 0->1 during morph transition) */
  morphFactor: number;
  /** 0..1 progress through entire loop */
  loopProgress: number;
  /** 0..1 diagonal canvas light-sweep position */
  sweepPhase: number;
  rectsBySlot: Record<string, RectPt>;
  focusedSlotId: string | null;
}

export const MORPH_CHOREOGRAPHY_OPTIONS: ReadonlyArray<{
  id: MorphChoreographyId;
  label: string;
  caption: string;
}> = [
  { id: 'off', label: 'Static', caption: 'No layout morphing' },
  { id: 'spotlight', label: 'Spotlight', caption: 'Cards take turns expanding' },
  { id: 'morph', label: 'Bento Morph', caption: 'Fluid grid proportion shifts' },
  { id: 'breathe', label: 'Breathe', caption: 'Calm rhythmic split pulse' },
];

function extractSplitRatios(node: BspNode, out: Record<string, number> = {}): Record<string, number> {
  if (node.kind === 'split') {
    out[node.nodeId] = node.ratio;
    extractSplitRatios(node.first, out);
    extractSplitRatios(node.second, out);
  }
  return out;
}

function applySplitRatiosToTree(node: BspNode, ratios: Record<string, number>): BspNode {
  if (node.kind === 'leaf') return node;
  const nextRatio = ratios[node.nodeId];
  return {
    ...node,
    ratio: typeof nextRatio === 'number' ? Math.max(0.22, Math.min(0.78, nextRatio)) : node.ratio,
    first: applySplitRatiosToTree(node.first, ratios),
    second: applySplitRatiosToTree(node.second, ratios),
  };
}

function findAncestorSplitDirections(
  node: BspNode,
  targetSlotId: string
): Array<{ nodeId: string; side: 'a' | 'b'; depth: number }> | null {
  const walk = (
    cur: BspNode,
    depth: number
  ): Array<{ nodeId: string; side: 'a' | 'b'; depth: number }> | null => {
    if (cur.kind === 'leaf') {
      return cur.slotId === targetSlotId ? [] : null;
    }
    const inA = walk(cur.first, depth + 1);
    if (inA) return [{ nodeId: cur.nodeId, side: 'a', depth }, ...inA];
    const inB = walk(cur.second, depth + 1);
    if (inB) return [{ nodeId: cur.nodeId, side: 'b', depth }, ...inB];
    return null;
  };
  return walk(node, 0);
}

function extractRectsFromDoc(doc: BentoDocumentState): {
  rectsBySlot: Record<string, RectPt>;
  heroSlotId?: string;
} {
  const specs = buildCellRenderSpecs(doc, { supportsCustomGeometry: true });
  const rectsBySlot: Record<string, RectPt> = {};
  let heroSlotId: string | undefined;
  for (const s of specs) {
    rectsBySlot[s.slotId] = { ...s.rect };
    if (s.role === 'hero' && !heroSlotId) {
      heroSlotId = s.slotId;
    }
  }
  return { rectsBySlot, heroSlotId };
}

function buildDocWithRatios(
  doc: BentoDocumentState,
  ratios: Record<string, number>
): BentoDocumentState {
  return {
    ...doc,
    tree: applySplitRatiosToTree(doc.tree, ratios),
  };
}

function rectsMeaningfullyDiffer(
  a: Record<string, RectPt>,
  b: Record<string, RectPt>
): boolean {
  let maxDelta = 0;
  for (const slotId of Object.keys(a)) {
    const ra = a[slotId];
    const rb = b[slotId];
    if (!ra || !rb) continue;
    maxDelta = Math.max(
      maxDelta,
      Math.abs(ra.left - rb.left),
      Math.abs(ra.top - rb.top),
      Math.abs(ra.width - rb.width),
      Math.abs(ra.height - rb.height)
    );
  }
  return maxDelta > 10;
}

/**
 * Generates deterministic, bounded, mathematically ZERO-OVERLAP Keyframe Beats for the active Bento grid.
 * Built-in choreographies (`spotlight`, `morph`, `breathe`) drive continuous BSP split-ratio morphing
 * so gutters stay razor-sharp and cards glide like hydraulic Swiss tiles without ever crossing or colliding.
 * If the user captured 2+ custom Beats, those take priority cleanly.
 */
export function buildChoreographyBeats(
  doc: BentoDocumentState | null,
  choreography: MorphChoreographyId,
  customBeats: readonly MorphBeat[] = []
): MorphBeat[] {
  if (!doc) return [];

  if (customBeats.length >= 2) {
    return customBeats.map((b) => ({
      ...b,
      rectsBySlot: { ...b.rectsBySlot },
      splitRatios: b.splitRatios ? { ...b.splitRatios } : undefined,
    }));
  }

  const base = extractRectsFromDoc(doc);
  const baseRatios = extractSplitRatios(doc.tree);
  const slotIds = Object.keys(base.rectsBySlot);
  const splitIds = Object.keys(baseRatios);

  if (slotIds.length < 2 || splitIds.length === 0 || choreography === 'off') {
    return [
      {
        id: 'beat_base',
        label: 'Beat 1',
        rectsBySlot: base.rectsBySlot,
        splitRatios: baseRatios,
        heroSlotId: base.heroSlotId,
      },
    ];
  }

  const beats: MorphBeat[] = [
    {
      id: 'beat_0',
      label: 'Beat 1',
      rectsBySlot: base.rectsBySlot,
      splitRatios: baseRatios,
      heroSlotId: base.heroSlotId,
    },
  ];

  if (choreography === 'spotlight') {
    // Expand up to 3 additional cards in turn by widening every ancestor split along that card's path
    const candidates = slotIds.filter((id) => id !== base.heroSlotId).slice(0, 3);
    candidates.forEach((slotId, idx) => {
      const path = findAncestorSplitDirections(doc.tree, slotId);
      if (!path || path.length === 0) return;

      const nextRatios: Record<string, number> = { ...baseRatios };
      for (const step of path) {
        // Stronger expansion at deeper splits, balanced at root so neighbors stay crisp and legible
        const targetForA = step.depth === 0 ? 0.64 : 0.68;
        nextRatios[step.nodeId] = step.side === 'a' ? targetForA : 1 - targetForA;
      }

      const nextDoc = buildDocWithRatios(doc, nextRatios);
      const extracted = extractRectsFromDoc(nextDoc);
      if (rectsMeaningfullyDiffer(beats[beats.length - 1]!.rectsBySlot, extracted.rectsBySlot)) {
        beats.push({
          id: `beat_spot_${idx + 1}`,
          label: `Focus #${slotId.replace('slot_', '')}`,
          rectsBySlot: extracted.rectsBySlot,
          splitRatios: nextRatios,
          heroSlotId: slotId,
        });
      }
    });
  } else if (choreography === 'morph') {
    // Dramatic proportion-inversion Beats across the active BSP tree (wide <-> tall <-> balanced)
    const profiles: ReadonlyArray<{ label: string; evenRatio: number; oddRatio: number }> = [
      { label: 'Beat 2', evenRatio: 0.67, oddRatio: 0.34 },
      { label: 'Beat 3', evenRatio: 0.33, oddRatio: 0.66 },
    ];
    profiles.forEach((prof, pIdx) => {
      const nextRatios: Record<string, number> = {};
      splitIds.forEach((nid, i) => {
        nextRatios[nid] = i % 2 === 0 ? prof.evenRatio : prof.oddRatio;
      });
      const nextDoc = buildDocWithRatios(doc, nextRatios);
      const extracted = extractRectsFromDoc(nextDoc);
      if (rectsMeaningfullyDiffer(beats[beats.length - 1]!.rectsBySlot, extracted.rectsBySlot)) {
        beats.push({
          id: `beat_morph_${pIdx + 1}`,
          label: prof.label,
          rectsBySlot: extracted.rectsBySlot,
          splitRatios: nextRatios,
          heroSlotId: base.heroSlotId,
        });
      }
    });
  } else if (choreography === 'breathe') {
    // Organic calm split-ratio wave around the user's exact layout
    const phases: readonly number[] = [0.095, -0.095];
    phases.forEach((delta, phaseIdx) => {
      const nextRatios: Record<string, number> = {};
      splitIds.forEach((nid, i) => {
        const sign = i % 2 === 0 ? 1 : -1;
        nextRatios[nid] = Math.max(0.25, Math.min(0.75, (baseRatios[nid] ?? 0.5) + delta * sign));
      });
      const nextDoc = buildDocWithRatios(doc, nextRatios);
      const extracted = extractRectsFromDoc(nextDoc);
      if (rectsMeaningfullyDiffer(base.rectsBySlot, extracted.rectsBySlot)) {
        beats.push({
          id: `beat_breathe_${phaseIdx + 1}`,
          label: phaseIdx === 0 ? 'Expand' : 'Shift',
          rectsBySlot: extracted.rectsBySlot,
          splitRatios: nextRatios,
          heroSlotId: base.heroSlotId,
        });
      }
    });
  }

  return beats;
}

/**
 * Silky Apple-style ease-in-out curve for fluid tile glide.
 */
function easeMorphCurve(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Pure 60fps frame evaluator:
 * - When both Beats carry `splitRatios` + `sourceDoc` is supplied, interpolates split ratios directly
 *   inside the bounded BSP tree -> mathematically GUARANTEED 0.00px overlap and constant gutters!
 * - Otherwise smoothly interpolates per-slot rects for custom shuffled Beats.
 */
export function evaluateMorphFrame(
  beats: readonly MorphBeat[],
  elapsedSec: number,
  loopDurationSec = 6,
  sourceDoc?: BentoDocumentState | null
): MorphFrameResult {
  const safeDuration = Math.max(2, loopDurationSec);
  const loopProgress = (((elapsedSec % safeDuration) + safeDuration) % safeDuration) / safeDuration;

  if (beats.length === 0) {
    return {
      beatIndex: 0,
      nextBeatIndex: 0,
      beatProgress: 0,
      morphFactor: 0,
      loopProgress,
      sweepPhase: loopProgress,
      rectsBySlot: {},
      focusedSlotId: null,
    };
  }

  if (beats.length === 1) {
    return {
      beatIndex: 0,
      nextBeatIndex: 0,
      beatProgress: loopProgress,
      morphFactor: 0,
      loopProgress,
      sweepPhase: loopProgress,
      rectsBySlot: { ...beats[0]!.rectsBySlot },
      focusedSlotId: beats[0]!.heroSlotId ?? null,
    };
  }

  const n = beats.length;
  const scaled = loopProgress * n;
  const beatIndex = Math.floor(scaled) % n;
  const nextBeatIndex = (beatIndex + 1) % n;
  const beatProgress = scaled - Math.floor(scaled);

  // Hold 52% for effortless readability, then smoothly morph across remaining 48%
  const holdFrac = 0.52;
  const rawMorph =
    beatProgress <= holdFrac ? 0 : (beatProgress - holdFrac) / (1 - holdFrac);
  const morphFactor = easeMorphCurve(rawMorph);

  const fromBeat = beats[beatIndex]!;
  const toBeat = beats[nextBeatIndex]!;
  let rectsBySlot: Record<string, RectPt> = {};

  if (sourceDoc && fromBeat.splitRatios && toBeat.splitRatios) {
    const liveRatios: Record<string, number> = {};
    const allIds = new Set([
      ...Object.keys(fromBeat.splitRatios),
      ...Object.keys(toBeat.splitRatios),
    ]);
    for (const nid of allIds) {
      const ra = fromBeat.splitRatios[nid] ?? 0.5;
      const rb = toBeat.splitRatios[nid] ?? ra;
      liveRatios[nid] = lerp(ra, rb, morphFactor);
    }
    rectsBySlot = extractRectsFromDoc(buildDocWithRatios(sourceDoc, liveRatios)).rectsBySlot;
  } else {
    for (const slotId of Object.keys(fromBeat.rectsBySlot)) {
      const a = fromBeat.rectsBySlot[slotId]!;
      const b = toBeat.rectsBySlot[slotId] ?? a;
      rectsBySlot[slotId] = {
        left: lerp(a.left, b.left, morphFactor),
        top: lerp(a.top, b.top, morphFactor),
        width: Math.max(24, lerp(a.width, b.width, morphFactor)),
        height: Math.max(24, lerp(a.height, b.height, morphFactor)),
      };
    }
  }

  const activeBeat = morphFactor >= 0.5 ? toBeat : fromBeat;
  return {
    beatIndex,
    nextBeatIndex,
    beatProgress,
    morphFactor,
    loopProgress,
    sweepPhase: loopProgress,
    rectsBySlot,
    focusedSlotId: activeBeat.heroSlotId ?? null,
  };
}

import type { RectPt } from '@bento/contract';

export type StudioMode = 'stage' | 'boards';

export type StageEasingId = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'spring';

export type StageDirection = 'left' | 'right' | 'top' | 'bottom' | 'center';

export type StageExitDirection = 'left' | 'right' | 'top' | 'bottom' | 'fade';

export interface CardKeyframe {
  id: string;
  timeSec: number;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  scale: number;
  rotation: number;
  easing: StageEasingId;
}

export interface EvaluatedCardPose {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  scale: number;
  rotation: number;
  isOnStage: boolean;
}

export interface StageSnapGuide {
  axis: 'x' | 'y';
  position: number;
  kind: 'margin' | 'center' | 'card';
}

export const STAGE_EASING_OPTIONS: ReadonlyArray<{
  id: StageEasingId;
  label: string;
  shortLabel: string;
}> = [
  { id: 'linear', label: 'Linear', shortLabel: 'Linear' },
  { id: 'ease-in', label: 'Ease In', shortLabel: 'Ease In' },
  { id: 'ease-out', label: 'Ease Out', shortLabel: 'Ease Out' },
  { id: 'ease-in-out', label: 'Ease In-Out', shortLabel: 'In-Out' },
  { id: 'spring', label: 'Spring', shortLabel: 'Spring' },
];

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

export function roundTimeSec(timeSec: number): number {
  return Math.max(0, Math.round(timeSec * 20) / 20); // 0.05s precision
}

/**
 * Evaluates standard motion-design easing curves for property keyframe interpolation.
 */
export function evaluateStageEasing(easing: StageEasingId, rawT: number): number {
  const t = clamp01(rawT);
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  switch (easing) {
    case 'linear':
      return t;
    case 'ease-in':
      return t * t * t;
    case 'ease-out':
      return 1 - Math.pow(1 - t, 3);
    case 'ease-in-out':
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case 'spring': {
      // Smooth damped overshoot that settles cleanly at 1.0
      const decay = Math.exp(-6.2 * t);
      const osc = Math.cos(t * Math.PI * 2.4);
      const raw = 1 - decay * osc;
      return raw * (1 - Math.pow(t, 6)) + Math.pow(t, 6);
    }
    default:
      return 1 - Math.pow(1 - t, 3);
  }
}

export function isRectIntersectingStage(
  x: number,
  y: number,
  width: number,
  height: number,
  canvasW: number,
  canvasH: number
): boolean {
  return x + width > 2 && x < canvasW - 2 && y + height > 2 && y < canvasH - 2;
}

/**
 * Evaluates a card's exact visual pose (position, size, opacity, scale, rotation) at `timeSec`
 * by interpolating across its sorted property keyframes.
 */
export function evaluateCardAtTime(
  card: {
    rect: RectPt;
    keyframes?: readonly CardKeyframe[];
  },
  timeSec: number,
  canvasW: number,
  canvasH: number
): EvaluatedCardPose {
  const kfs = card.keyframes;
  if (!kfs || kfs.length === 0) {
    const r = card.rect;
    return {
      x: r.left,
      y: r.top,
      width: r.width,
      height: r.height,
      opacity: 1,
      scale: 1,
      rotation: 0,
      isOnStage: isRectIntersectingStage(r.left, r.top, r.width, r.height, canvasW, canvasH),
    };
  }

  const sorted = [...kfs].sort((a, b) => a.timeSec - b.timeSec);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;

  if (sorted.length === 1 || timeSec <= first.timeSec) {
    return {
      x: first.x,
      y: first.y,
      width: Math.max(24, first.width),
      height: Math.max(24, first.height),
      opacity: clamp01(first.opacity),
      scale: Math.max(0.05, first.scale),
      rotation: first.rotation,
      isOnStage: isRectIntersectingStage(
        first.x,
        first.y,
        first.width,
        first.height,
        canvasW,
        canvasH
      ),
    };
  }

  if (timeSec >= last.timeSec) {
    return {
      x: last.x,
      y: last.y,
      width: Math.max(24, last.width),
      height: Math.max(24, last.height),
      opacity: clamp01(last.opacity),
      scale: Math.max(0.05, last.scale),
      rotation: last.rotation,
      isOnStage: isRectIntersectingStage(
        last.x,
        last.y,
        last.width,
        last.height,
        canvasW,
        canvasH
      ),
    };
  }

  let prev = first;
  let next = last;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (timeSec >= a.timeSec && timeSec <= b.timeSec) {
      prev = a;
      next = b;
      break;
    }
  }

  const span = Math.max(0.001, next.timeSec - prev.timeSec);
  const rawT = clamp01((timeSec - prev.timeSec) / span);
  const eased = evaluateStageEasing(next.easing, rawT);

  const lerp = (a: number, b: number) => a + (b - a) * eased;
  const x = lerp(prev.x, next.x);
  const y = lerp(prev.y, next.y);
  const width = Math.max(24, lerp(prev.width, next.width));
  const height = Math.max(24, lerp(prev.height, next.height));
  const opacity = clamp01(lerp(prev.opacity, next.opacity));
  const scale = Math.max(0.05, lerp(prev.scale, next.scale));
  const rotation = lerp(prev.rotation, next.rotation);

  return {
    x,
    y,
    width,
    height,
    opacity,
    scale,
    rotation,
    isOnStage: isRectIntersectingStage(x, y, width, height, canvasW, canvasH),
  };
}

let kfCounter = 1;
export function makeKeyframeId(prefix = 'kf'): string {
  return `${prefix}_${Date.now().toString(36)}_${(kfCounter++).toString(36)}`;
}

/**
 * Inserts or updates a keyframe on a card at `patch.timeSec` (merging with any keyframe within `toleranceSec`).
 */
export function upsertCardKeyframe(
  existing: readonly CardKeyframe[] | undefined,
  patch: Omit<CardKeyframe, 'id'> & { id?: string },
  toleranceSec = 0.08
): CardKeyframe[] {
  const list = existing ? existing.map((k) => ({ ...k })) : [];
  const t = roundTimeSec(patch.timeSec);
  const matchIdx = list.findIndex((k) => Math.abs(k.timeSec - t) <= toleranceSec);

  if (matchIdx >= 0) {
    const prev = list[matchIdx]!;
    list[matchIdx] = {
      ...prev,
      ...patch,
      id: prev.id,
      timeSec: t,
      width: Math.max(40, Math.round(patch.width)),
      height: Math.max(40, Math.round(patch.height)),
      x: Math.round(patch.x),
      y: Math.round(patch.y),
      opacity: clamp01(patch.opacity),
      scale: Math.max(0.1, Math.min(2.5, Math.round(patch.scale * 100) / 100)),
      rotation: Math.max(-180, Math.min(180, Math.round(patch.rotation * 10) / 10)),
    };
  } else {
    list.push({
      id: patch.id ?? makeKeyframeId(),
      timeSec: t,
      x: Math.round(patch.x),
      y: Math.round(patch.y),
      width: Math.max(40, Math.round(patch.width)),
      height: Math.max(40, Math.round(patch.height)),
      opacity: clamp01(patch.opacity),
      scale: Math.max(0.1, Math.min(2.5, Math.round(patch.scale * 100) / 100)),
      rotation: Math.max(-180, Math.min(180, Math.round(patch.rotation * 10) / 10)),
      easing: patch.easing,
    });
  }

  return list.sort((a, b) => a.timeSec - b.timeSec);
}

/**
 * Computes an off-stage parking rectangle just outside the chosen Artboard edge.
 */
export function computeOffStageRect(
  rect: RectPt,
  direction: StageDirection,
  canvasW: number,
  canvasH: number,
  gutterOutside = 96
): { x: number; y: number; scale: number; opacity: number } {
  switch (direction) {
    case 'left':
      return { x: Math.round(-rect.width - gutterOutside), y: Math.round(rect.top), scale: 1, opacity: 0.9 };
    case 'right':
      return { x: Math.round(canvasW + gutterOutside), y: Math.round(rect.top), scale: 1, opacity: 0.9 };
    case 'top':
      return { x: Math.round(rect.left), y: Math.round(-rect.height - gutterOutside), scale: 1, opacity: 0.9 };
    case 'bottom':
      return { x: Math.round(rect.left), y: Math.round(canvasH + gutterOutside), scale: 1, opacity: 0.9 };
    case 'center':
    default:
      return { x: Math.round(rect.left), y: Math.round(rect.top), scale: 0.55, opacity: 0 };
  }
}

/**
 * Generates an off-stage-to-on-stage entrance pair of keyframes for a card.
 */
export function buildEntranceKeyframes(
  targetRect: RectPt,
  direction: StageDirection,
  landTimeSec: number,
  durationSec: number,
  canvasW: number,
  canvasH: number,
  easing: StageEasingId = 'ease-out'
): [CardKeyframe, CardKeyframe] {
  const landT = roundTimeSec(Math.max(0.35, landTimeSec));
  const startT = roundTimeSec(Math.max(0, landT - Math.max(0.25, durationSec)));
  const off = computeOffStageRect(targetRect, direction, canvasW, canvasH);

  return [
    {
      id: makeKeyframeId('enter_start'),
      timeSec: startT,
      x: off.x,
      y: off.y,
      width: Math.round(targetRect.width),
      height: Math.round(targetRect.height),
      opacity: off.opacity,
      scale: off.scale,
      rotation: 0,
      easing: 'linear',
    },
    {
      id: makeKeyframeId('enter_end'),
      timeSec: landT,
      x: Math.round(targetRect.left),
      y: Math.round(targetRect.top),
      width: Math.round(targetRect.width),
      height: Math.round(targetRect.height),
      opacity: 1,
      scale: 1,
      rotation: 0,
      easing,
    },
  ];
}

/**
 * Generates an on-stage-to-off-stage exit pair of keyframes for a card.
 */
export function buildExitKeyframes(
  currentRect: RectPt,
  direction: StageExitDirection,
  exitStartSec: number,
  durationSec: number,
  canvasW: number,
  canvasH: number,
  easing: StageEasingId = 'ease-in'
): [CardKeyframe, CardKeyframe] {
  const startT = roundTimeSec(Math.max(0, exitStartSec));
  const endT = roundTimeSec(startT + Math.max(0.25, durationSec));
  const off =
    direction === 'fade'
      ? { x: Math.round(currentRect.left), y: Math.round(currentRect.top), scale: 0.88, opacity: 0 }
      : computeOffStageRect(currentRect, direction, canvasW, canvasH);

  return [
    {
      id: makeKeyframeId('exit_start'),
      timeSec: startT,
      x: Math.round(currentRect.left),
      y: Math.round(currentRect.top),
      width: Math.round(currentRect.width),
      height: Math.round(currentRect.height),
      opacity: 1,
      scale: 1,
      rotation: 0,
      easing: 'ease-in-out',
    },
    {
      id: makeKeyframeId('exit_end'),
      timeSec: endT,
      x: off.x,
      y: off.y,
      width: Math.round(currentRect.width),
      height: Math.round(currentRect.height),
      opacity: direction === 'fade' ? 0 : off.opacity,
      scale: off.scale,
      rotation: 0,
      easing,
    },
  ];
}

/**
 * Smart magnetic snapping for free card dragging/resizing:
 * Enforces/snaps cleanly to the consistent outer Artboard margin, center axes,
 * and sibling card edges + gutter while keeping inner layout placement completely free.
 */
export function computeSmartSnapRect(
  movingRect: RectPt,
  otherRects: readonly RectPt[],
  canvasW: number,
  canvasH: number,
  outerMargin: number,
  gutter: number,
  snapToGrid: boolean,
  mode: 'move' | 'resize' = 'move',
  threshold = 12
): { rect: RectPt; guides: StageSnapGuide[] } {
  if (!snapToGrid) {
    return {
      rect: {
        left: Math.round(movingRect.left),
        top: Math.round(movingRect.top),
        width: Math.max(60, Math.round(movingRect.width)),
        height: Math.max(60, Math.round(movingRect.height)),
      },
      guides: [],
    };
  }

  const m = Math.max(0, outerMargin);
  const g = Math.max(0, gutter);
  const guides: StageSnapGuide[] = [];

  const xTargets: Array<{ value: number; kind: StageSnapGuide['kind'] }> = [
    { value: m, kind: 'margin' },
    { value: canvasW - m, kind: 'margin' },
    { value: Math.round(canvasW / 2), kind: 'center' },
  ];
  const yTargets: Array<{ value: number; kind: StageSnapGuide['kind'] }> = [
    { value: m, kind: 'margin' },
    { value: canvasH - m, kind: 'margin' },
    { value: Math.round(canvasH / 2), kind: 'center' },
  ];

  for (const r of otherRects) {
    xTargets.push(
      { value: r.left, kind: 'card' },
      { value: r.left + r.width, kind: 'card' },
      { value: r.left - g, kind: 'card' },
      { value: r.left + r.width + g, kind: 'card' }
    );
    yTargets.push(
      { value: r.top, kind: 'card' },
      { value: r.top + r.height, kind: 'card' },
      { value: r.top - g, kind: 'card' },
      { value: r.top + r.height + g, kind: 'card' }
    );
  }

  let left = movingRect.left;
  let top = movingRect.top;
  let width = Math.max(60, movingRect.width);
  let height = Math.max(60, movingRect.height);

  if (mode === 'move') {
    // Check left edge, right edge, and horizontal center
    let bestDx = threshold + 1;
    let snappedX: { delta: number; guide: StageSnapGuide } | null = null;
    for (const target of xTargets) {
      const checks = [
        target.value - left,
        target.value - (left + width),
        target.kind === 'center' ? target.value - (left + width / 2) : Infinity,
      ];
      for (const delta of checks) {
        if (Math.abs(delta) < Math.abs(bestDx)) {
          bestDx = delta;
          snappedX = { delta, guide: { axis: 'x', position: target.value, kind: target.kind } };
        }
      }
    }
    if (snappedX && Math.abs(snappedX.delta) <= threshold) {
      left += snappedX.delta;
      guides.push(snappedX.guide);
    }

    // Check top edge, bottom edge, and vertical center
    let bestDy = threshold + 1;
    let snappedY: { delta: number; guide: StageSnapGuide } | null = null;
    for (const target of yTargets) {
      const checks = [
        target.value - top,
        target.value - (top + height),
        target.kind === 'center' ? target.value - (top + height / 2) : Infinity,
      ];
      for (const delta of checks) {
        if (Math.abs(delta) < Math.abs(bestDy)) {
          bestDy = delta;
          snappedY = { delta, guide: { axis: 'y', position: target.value, kind: target.kind } };
        }
      }
    }
    if (snappedY && Math.abs(snappedY.delta) <= threshold) {
      top += snappedY.delta;
      guides.push(snappedY.guide);
    }
  } else {
    // Resize: snap right & bottom edges cleanly to targets
    const right = left + width;
    for (const target of xTargets) {
      if (Math.abs(target.value - right) <= threshold) {
        width = Math.max(60, target.value - left);
        guides.push({ axis: 'x', position: target.value, kind: target.kind });
        break;
      }
    }
    const bottom = top + height;
    for (const target of yTargets) {
      if (Math.abs(target.value - bottom) <= threshold) {
        height = Math.max(60, target.value - top);
        guides.push({ axis: 'y', position: target.value, kind: target.kind });
        break;
      }
    }
  }

  return {
    rect: {
      left: Math.round(left),
      top: Math.round(top),
      width: Math.max(60, Math.round(width)),
      height: Math.max(60, Math.round(height)),
    },
    guides,
  };
}

export type StageAlignEdge = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

/**
 * Aligns a Stage card to the outer Artboard margin or stage center axes.
 */
export function computeStageAlignedRect(
  rect: RectPt,
  edge: StageAlignEdge,
  canvasW: number,
  canvasH: number,
  outerMargin: number
): RectPt {
  const m = Math.max(0, outerMargin);
  switch (edge) {
    case 'left':
      return { ...rect, left: m };
    case 'center-x':
      return { ...rect, left: Math.round((canvasW - rect.width) / 2) };
    case 'right':
      return { ...rect, left: Math.round(canvasW - m - rect.width) };
    case 'top':
      return { ...rect, top: m };
    case 'center-y':
      return { ...rect, top: Math.round((canvasH - rect.height) / 2) };
    case 'bottom':
      return { ...rect, top: Math.round(canvasH - m - rect.height) };
  }
}

/**
 * 1-Click Stagger: offsets all cards' keyframe entrances smoothly by `stepSec` per card.
 * Cards that don't yet have motion automatically receive a crisp staggered entrance from outside the stage!
 */
export function computeStaggeredKeyframesForCard(
  cardIndex: number,
  rect: RectPt,
  existingKeyframes: readonly CardKeyframe[] | undefined,
  stepSec: number,
  durationSec: number,
  canvasW: number,
  canvasH: number
): CardKeyframe[] {
  const delay = roundTimeSec(cardIndex * Math.max(0.05, stepSec));
  if (!existingKeyframes || existingKeyframes.length < 2) {
    const dirs: readonly StageDirection[] = ['left', 'right', 'bottom', 'top', 'center'];
    const dir = dirs[cardIndex % dirs.length]!;
    const landT = Math.min(durationSec - 0.1, roundTimeSec(delay + 0.85));
    const [k0, k1] = buildEntranceKeyframes(
      rect,
      dir,
      Math.max(0.45, landT),
      0.8,
      canvasW,
      canvasH,
      'ease-out'
    );
    return [k0, k1];
  }

  const sorted = [...existingKeyframes].sort((a, b) => a.timeSec - b.timeSec);
  const firstT = sorted[0]!.timeSec;
  const maxSpan = sorted[sorted.length - 1]!.timeSec - firstT;
  const maxAllowedStart = Math.max(0, durationSec - Math.max(0.3, maxSpan));
  const clampedStart = Math.min(delay, maxAllowedStart);
  const shift = clampedStart - firstT;

  return sorted.map((k) => ({
    ...k,
    timeSec: Math.max(0, Math.min(durationSec, roundTimeSec(k.timeSec + shift))),
  }));
}

/**
 * Generates linear full-bleed marquee keyframes for a horizontal strip of cards
 * scrolling smoothly right-to-left across the stage beneath/around a pinned header.
 */
export function buildMarqueeRowKeyframes(
  cardIndexInRow: number,
  rowCount: number,
  canvasW: number,
  outerMargin: number,
  gutter: number,
  durationSec: number,
  rowTopY: number,
  rowHeight: number
): [CardKeyframe, CardKeyframe] {
  const cardW = Math.round(Math.max(300, Math.min(500, (canvasW - outerMargin * 2 - gutter * 2) / 3)));
  const stride = cardW + Math.max(12, gutter);
  const startX = outerMargin + cardIndexInRow * stride;
  const travel = Math.max(canvasW, stride * Math.max(2, Math.ceil(rowCount / 2)));
  const endX = startX - travel;

  return [
    {
      id: makeKeyframeId('mq_start'),
      timeSec: 0,
      x: Math.round(startX),
      y: Math.round(rowTopY),
      width: cardW,
      height: Math.round(rowHeight),
      opacity: 1,
      scale: 1,
      rotation: 0,
      easing: 'linear',
    },
    {
      id: makeKeyframeId('mq_end'),
      timeSec: roundTimeSec(Math.max(2, durationSec)),
      x: Math.round(endX),
      y: Math.round(rowTopY),
      width: cardW,
      height: Math.round(rowHeight),
      opacity: 1,
      scale: 1,
      rotation: 0,
      easing: 'linear',
    },
  ];
}

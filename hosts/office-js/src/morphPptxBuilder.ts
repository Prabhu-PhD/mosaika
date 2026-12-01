import type { BentoDocumentState, BspNode } from '@bento/contract';
import {
  buildCellRenderSpecs,
  computeStylePayload,
  getAutoContrastTextColor,
} from '@bento/core';

export type OfficeMorphChoreography = 'spotlight' | 'morph' | 'breathe';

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
    ratio: typeof nextRatio === 'number' ? Math.max(0.24, Math.min(0.76, nextRatio)) : node.ratio,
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

/**
 * Generates 3 deterministic zero-overlap BSP Beat documents for PowerPoint's native Morph transition.
 */
export function buildOfficeMorphBeatDocs(
  doc: BentoDocumentState,
  choreography: OfficeMorphChoreography
): BentoDocumentState[] {
  const baseRatios = extractSplitRatios(doc.tree);
  const splitIds = Object.keys(baseRatios);
  const baseSpecs = buildCellRenderSpecs(doc, { supportsCustomGeometry: false });
  if (splitIds.length === 0 || baseSpecs.length < 2) {
    return [doc];
  }

  const docs: BentoDocumentState[] = [doc];

  if (choreography === 'spotlight') {
    const heroSlot = baseSpecs.find((s) => s.role === 'hero')?.slotId;
    const targets = baseSpecs
      .map((s) => s.slotId)
      .filter((id) => id !== heroSlot)
      .slice(0, 2);

    for (const slotId of targets) {
      const path = findAncestorSplitDirections(doc.tree, slotId);
      if (!path || path.length === 0) continue;
      const nextRatios: Record<string, number> = { ...baseRatios };
      for (const step of path) {
        const targetForA = step.depth === 0 ? 0.64 : 0.68;
        nextRatios[step.nodeId] = step.side === 'a' ? targetForA : 1 - targetForA;
      }
      docs.push({
        ...doc,
        revision: doc.revision + docs.length,
        tree: applySplitRatiosToTree(doc.tree, nextRatios),
      });
    }
  } else if (choreography === 'morph') {
    const profiles: ReadonlyArray<{ even: number; odd: number }> = [
      { even: 0.67, odd: 0.34 },
      { even: 0.33, odd: 0.66 },
    ];
    for (const prof of profiles) {
      const nextRatios: Record<string, number> = {};
      splitIds.forEach((nid, i) => {
        nextRatios[nid] = i % 2 === 0 ? prof.even : prof.odd;
      });
      docs.push({
        ...doc,
        revision: doc.revision + docs.length,
        tree: applySplitRatiosToTree(doc.tree, nextRatios),
      });
    }
  } else {
    // 'breathe'
    const deltas = [0.095, -0.095];
    for (const delta of deltas) {
      const nextRatios: Record<string, number> = {};
      splitIds.forEach((nid, i) => {
        const sign = i % 2 === 0 ? 1 : -1;
        nextRatios[nid] = Math.max(0.25, Math.min(0.75, (baseRatios[nid] ?? 0.5) + delta * sign));
      });
      docs.push({
        ...doc,
        revision: doc.revision + docs.length,
        tree: applySplitRatiosToTree(doc.tree, nextRatios),
      });
    }
  }

  return docs;
}

function cleanHex(hex: string | null | undefined, fallback: string): string {
  if (!hex) return fallback;
  const cleaned = hex.replace('#', '').trim().toUpperCase();
  return /^[0-9A-F]{6}$/.test(cleaned) ? cleaned : fallback;
}

/**
 * Generates a native 3-slide `.pptx` encoded as base64 for Office.js `insertSlidesFromBase64`.
 * Every card carries PowerPoint's official `!!bento_slot_XX` Morph object name, crisp rounded
 * corners, subtle shadows, and WCAG-checked typography so PowerPoint's Morph transition smoothly
 * morphs every card's proportions at 60fps.
 */
export async function buildMorphSequenceBase64Pptx(
  doc: BentoDocumentState,
  options: {
    choreography: OfficeMorphChoreography;
    slideWidthPt: number;
    slideHeightPt: number;
    brandAccentHex?: string;
    isDarkTheme?: boolean;
    textBySlot?: Record<string, string>;
  }
): Promise<{ base64: string; slideCount: number }> {
  const PptxGenMod = await import('pptxgenjs');
  const PptxGenJS =
    (PptxGenMod as unknown as { default?: new () => unknown }).default ??
    (PptxGenMod as unknown as new () => unknown);

  type PptxSlideApi = {
    background?: { color: string };
    addShape(type: string, opts: Record<string, unknown>): void;
    addText(text: unknown, opts: Record<string, unknown>): void;
  };
  type PptxApi = {
    defineLayout(opts: { name: string; width: number; height: number }): void;
    layout: string;
    title: string;
    addSlide(): PptxSlideApi;
    write(opts: { outputType: 'base64' }): Promise<string>;
  };

  const pptx = new PptxGenJS() as PptxApi;
  const widthIn = Math.max(4, options.slideWidthPt / 72);
  const heightIn = Math.max(3, options.slideHeightPt / 72);
  pptx.defineLayout({ name: 'MOSAIKA_MORPH', width: widthIn, height: heightIn });
  pptx.layout = 'MOSAIKA_MORPH';
  pptx.title = 'Mosaika Bento Morph Sequence';

  const beatDocs = buildOfficeMorphBeatDocs(doc, options.choreography);
  const isDark = Boolean(options.isDarkTheme);
  const slideBgHex = isDark ? '0D0F0F' : 'F6F7FA';

  for (const beatDoc of beatDocs) {
    const slide = pptx.addSlide();
    slide.background = { color: slideBgHex };

    const specs = buildCellRenderSpecs(beatDoc, { supportsCustomGeometry: false });
    const stylePayload = computeStylePayload(beatDoc, {
      supportsShadows: true,
      isDarkTheme: isDark,
      commitUndoEntry: false,
    });
    const styleBySlot = new Map(stylePayload.cells.map((c) => [c.slotId, c]));

    for (const spec of specs) {
      const cellStyle = styleBySlot.get(spec.slotId);
      const isHero = spec.role === 'hero';
      const fillHex =
        isHero && options.brandAccentHex
          ? cleanHex(options.brandAccentHex, '2563EB')
          : cleanHex(cellStyle?.fillHex, isDark ? '181A20' : 'FFFFFF');
      const textHex =
        isHero && options.brandAccentHex
          ? cleanHex(getAutoContrastTextColor(options.brandAccentHex, isDark), 'FFFFFF')
          : cleanHex(cellStyle?.textColorHex, isDark ? 'F4F4F5' : '18181B');

      const x = spec.rect.left / 72;
      const y = spec.rect.top / 72;
      const w = Math.max(0.3, spec.rect.width / 72);
      const h = Math.max(0.3, spec.rect.height / 72);
      const rectRadius = Math.max(0, Math.min(0.35, spec.cornerAdjustment));
      const rawText = options.textBySlot?.[spec.slotId]?.trim() || spec.contentHint || '';
      const lines = rawText.split(/\r?\n/).filter(Boolean);
      const heading = lines[0] ?? '';
      const body = lines.slice(1).join('\n');

      const runs: Array<{ text: string; options: Record<string, unknown> }> = [];
      if (heading) {
        runs.push({
          text: body ? `${heading}\n` : heading,
          options: {
            fontSize: isHero ? 20 : 14,
            bold: true,
            color: textHex,
            fontFace: 'Segoe UI',
          },
        });
      }
      if (body) {
        runs.push({
          text: body,
          options: {
            fontSize: isHero ? 12 : 10.5,
            bold: false,
            color: textHex,
            fontFace: 'Segoe UI',
          },
        });
      }

      const shapeOpts: Record<string, unknown> = {
        shape: 'roundRect',
        objectName: `!!bento_${spec.slotId}`,
        x,
        y,
        w,
        h,
        rectRadius,
        fill: { color: fillHex },
        line:
          cellStyle?.borderColorHex && cellStyle.borderWeightPt > 0
            ? {
                color: cleanHex(cellStyle.borderColorHex, isDark ? '2D303A' : 'E2E8F0'),
                pt: Math.max(0.5, cellStyle.borderWeightPt),
              }
            : { color: isDark ? '262933' : 'E5E7EB', pt: 0.75 },
        shadow: {
          type: 'outer',
          color: '0F172A',
          blur: 10,
          offset: 4,
          angle: 90,
          opacity: isDark ? 0.38 : 0.10,
        },
        margin: [14, 16, 14, 16],
        valign: 'top',
        align: 'left',
      };

      if (runs.length > 0) {
        slide.addText(runs, shapeOpts);
      } else {
        slide.addShape('roundRect', shapeOpts);
      }
    }
  }

  const base64 = await pptx.write({ outputType: 'base64' });
  return { base64, slideCount: beatDocs.length };
}

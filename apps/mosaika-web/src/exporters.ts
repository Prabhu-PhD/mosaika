import {
  buildCardCssBackground,
  computeGradientStops,
  parseChecklistBlock,
  parseKpiBlock,
} from './cardBlocks.js';
import type { ShareableStudioPayload, StudioCard, StudioSnapshot } from './studioHost.js';
import {
  buildSquirclePath,
  computeBackdropPalette,
  getFontPairing,
} from './visualCraft.js';
import {
  buildCardPatternDefString,
  buildQrMatrix,
  computeSparklineGeometry,
  parseChartBlock,
  parseCodeBlock,
  parseCompareBlock,
  parseProofBlock,
  parseQrBlock,
  parseQuoteBlock,
  parseTagsBlock,
  resolveChartVariant,
  resolveMockupDevice,
} from './widgets.js';

function buildInlineQrSvg(url: string, isJsx: boolean): string {
  const matrix = buildQrMatrix(url);
  const n = matrix.length;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r]![c]) {
        parts.push(`M${c} ${r}h1v1h-1z`);
      }
    }
  }
  const cls = isJsx ? 'className' : 'class';
  return `<svg viewBox="0 0 ${n} ${n}" ${cls}="w-20 h-20 rounded-lg bg-white p-1.5 shrink-0"><path d="${parts.join('')}" fill="#111216" /></svg>`;
}

function buildInlineChartSvg(
  values: readonly number[],
  variant: 'sparkline' | 'bars' | 'ring',
  accent: string,
  isJsx: boolean
): string {
  const cls = isJsx ? 'className' : 'class';
  const sw = isJsx ? 'strokeWidth={3}' : 'stroke-width="3"';
  const slc = isJsx ? 'strokeLinecap="round"' : 'stroke-linecap="round"';

  if (variant === 'bars') {
    const maxVal = Math.max(1, ...values);
    const peakIdx = values.indexOf(maxVal);
    const gap = 8;
    const bw = Math.max(8, (240 - gap * (values.length - 1)) / Math.max(1, values.length));
    const rects = values
      .map((val, i) => {
        const bh = Math.max(8, (val / maxVal) * 64);
        const bx = i * (bw + gap);
        const by = 70 - bh;
        const fill = i === peakIdx ? accent : 'currentColor';
        const opAttr = isJsx
          ? `fillOpacity={${i === peakIdx ? 0.95 : 0.22}}`
          : `fill-opacity="${i === peakIdx ? '0.95' : '0.22'}"`;
        return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${fill}" ${opAttr} />`;
      })
      .join('');
    return `<svg viewBox="0 0 240 72" ${cls}="w-full mt-3">${rects}</svg>`;
  }

  if (variant === 'ring') {
    const pct = Math.max(0, Math.min(100, values[values.length - 1] ?? 78));
    const r = 26;
    const circ = +(2 * Math.PI * r).toFixed(1);
    const offset = +(circ * (1 - pct / 100)).toFixed(1);
    const swRing = isJsx ? 'strokeWidth={7}' : 'stroke-width="7"';
    const soRing = isJsx ? 'strokeOpacity={0.16}' : 'stroke-opacity="0.16"';
    const sda = isJsx ? `strokeDasharray="${circ}"` : `stroke-dasharray="${circ}"`;
    const sdo = isJsx ? `strokeDashoffset="${offset}"` : `stroke-dashoffset="${offset}"`;
    const ta = isJsx ? 'textAnchor="middle"' : 'text-anchor="middle"';
    const fs = isJsx ? 'fontSize={14}' : 'font-size="14"';
    const fw = isJsx ? 'fontWeight={700}' : 'font-weight="700"';
    return `<svg viewBox="0 0 240 72" ${cls}="w-full mt-3"><circle cx="120" cy="36" r="${r}" fill="none" stroke="currentColor" ${soRing} ${swRing} /><circle cx="120" cy="36" r="${r}" fill="none" stroke="${accent}" ${swRing} ${slc} ${sda} ${sdo} transform="rotate(-90 120 36)" /><text x="120" y="41" ${ta} fill="currentColor" ${fs} ${fw}>${Math.round(pct)}%</text></svg>`;
  }

  const { linePath } = computeSparklineGeometry(values, 240, 72);
  return `<svg viewBox="0 0 240 72" ${cls}="w-full mt-3"><path d="${linePath}" fill="none" stroke="${accent}" ${sw} ${slc} /></svg>`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hexToRgba(hex: string, transparency: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const alpha = Math.max(0, Math.min(1, 1 - transparency));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function computeNotchSafePadding(
  card: StudioCard,
  allCards: readonly StudioCard[],
  basePadX: number,
  basePadY: number
): { padLeft: number; padTop: number; padRight: number; padBottom: number } {
  let padLeft = basePadX;
  let padTop = basePadY;
  const padRight = basePadX;
  const padBottom = basePadY;

  if (!card.svgPath || card.shapeKind === 'circle') {
    return { padLeft, padTop, padRight, padBottom };
  }

  for (const other of allCards) {
    if (other.id === card.id) continue;
    // Check if `other` (e.g. a center-hub circle or L-wrap inset tile) intrudes into this card's top-left corner
    const ox1 = Math.max(card.rect.left, other.rect.left);
    const oy1 = Math.max(card.rect.top, other.rect.top);
    const ox2 = Math.min(card.rect.left + card.rect.width, other.rect.left + other.rect.width);
    const oy2 = Math.min(card.rect.top + card.rect.height, other.rect.top + other.rect.height);
    if (ox2 <= ox1 || oy2 <= oy1) continue;

    const intrudesTopLeft =
      ox1 <= card.rect.left + basePadX + 48 && oy1 <= card.rect.top + basePadY + 48;
    if (!intrudesTopLeft) continue;

    const clearRightX = ox2 - card.rect.left + 20;
    const clearBelowY = oy2 - card.rect.top + 18;
    const remainW = card.rect.width - clearRightX - padRight;
    const remainH = card.rect.height - clearBelowY - padBottom;

    if (remainW >= card.rect.width * 0.42) {
      padLeft = Math.max(padLeft, Math.round(clearRightX));
    } else if (remainH >= card.rect.height * 0.35) {
      padTop = Math.max(padTop, Math.round(clearBelowY));
    } else {
      padLeft = Math.max(padLeft, Math.round(clearRightX));
    }
  }

  return { padLeft, padTop, padRight, padBottom };
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const result: string[] = [];
  const paragraphs = text.split(/\r?\n/);

  for (const para of paragraphs) {
    if (result.length >= maxLines) break;
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length <= maxCharsPerLine) {
        line = candidate;
      } else {
        if (line) result.push(line);
        line = word;
        if (result.length >= maxLines) break;
      }
    }
    if (line && result.length < maxLines) {
      result.push(line);
    }
  }

  return result.slice(0, maxLines);
}

/**
 * Generates a completely self-contained, Figma/Illustrator-ready standalone SVG string.
 * Uses pure vector primitives (<rect>, <path>, <clipPath>, <image>, <text>/<tspan>) with
 * zero <foreignObject> so it opens cleanly in every design app and renders crisp Retina PNGs.
 */
export function exportToSvg(
  snapshot: StudioSnapshot,
  options?: { idPrefix?: string }
): string {
  const { canvasWidth: w, canvasHeight: h, canvasBgHex, cards, backdrop, grainEnabled } = snapshot;
  const isDarkBg = canvasBgHex.toLowerCase() === '#0d0f0f' || canvasBgHex.toLowerCase() === '#090a0d';
  const palette = computeBackdropPalette(snapshot.brandAccentHex, isDarkBg);
  const fontSpec = getFontPairing(snapshot.fontPairing);
  const px = options?.idPrefix ?? '';

  const defs: string[] = [
    `<filter id="${px}mosaika-shadow" x="-10%" y="-10%" width="120%" height="124%">` +
      `<feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#0F172A" flood-opacity="0.09"/>` +
      `</filter>`,
    `<linearGradient id="${px}mosaika-scrim" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="#000000" stop-opacity="0.08"/>` +
      `<stop offset="55%" stop-color="#000000" stop-opacity="0.22"/>` +
      `<stop offset="100%" stop-color="#000000" stop-opacity="0.72"/>` +
      `</linearGradient>`,
  ];

  const layers: string[] = [];

  if (backdrop === 'aurora') {
    defs.push(
      `<radialGradient id="${px}bg-aurora-a" cx="18%" cy="18%" r="58%"><stop offset="0%" stop-color="${palette.blobA}" stop-opacity="0.48"/><stop offset="100%" stop-color="${palette.blobA}" stop-opacity="0"/></radialGradient>`,
      `<radialGradient id="${px}bg-aurora-b" cx="84%" cy="24%" r="54%"><stop offset="0%" stop-color="${palette.blobB}" stop-opacity="0.44"/><stop offset="100%" stop-color="${palette.blobB}" stop-opacity="0"/></radialGradient>`,
      `<radialGradient id="${px}bg-aurora-c" cx="55%" cy="88%" r="58%"><stop offset="0%" stop-color="${palette.blobC}" stop-opacity="0.42"/><stop offset="100%" stop-color="${palette.blobC}" stop-opacity="0"/></radialGradient>`
    );
    layers.push(
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${palette.baseBg}"/>`,
      `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${px}bg-aurora-a)"/>`,
      `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${px}bg-aurora-b)"/>`,
      `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${px}bg-aurora-c)"/>`
    );
  } else if (backdrop === 'dusk') {
    defs.push(
      `<linearGradient id="${px}bg-dusk" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${isDarkBg ? '#0B0F1A' : '#FDFBF7'}"/><stop offset="52%" stop-color="${isDarkBg ? '#131826' : '#F3F4F8'}"/><stop offset="100%" stop-color="${isDarkBg ? '#1C1628' : '#EBF0F9'}"/></linearGradient>`
    );
    layers.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${px}bg-dusk)"/>`);
  } else if (backdrop === 'dots') {
    defs.push(
      `<pattern id="${px}bg-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.4" fill="${palette.dotColor}"/></pattern>`
    );
    layers.push(
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${escapeXml(canvasBgHex)}"/>`,
      `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${px}bg-dots)"/>`
    );
  } else if (backdrop === 'photo' && snapshot.backdropImageUrl) {
    layers.push(
      `<rect x="0" y="0" width="${w}" height="${h}" fill="#111216"/>`,
      `<image href="${escapeXml(snapshot.backdropImageUrl)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`
    );
  } else {
    layers.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="${escapeXml(canvasBgHex)}"/>`);
  }

  for (const card of cards) {
    const clipId = `${px}clip-${card.slotId}`;
    const rx = +(card.cornerAdjustment * Math.min(card.rect.width, card.rect.height)).toFixed(2);
    const useSquircle =
      snapshot.cornerStyle === 'squircle' &&
      !card.svgPath &&
      card.shapeKind !== 'circle' &&
      card.shapeKind !== 'pill';
    const contourPath =
      card.svgPath ??
      (useSquircle ? buildSquirclePath(card.rect.width, card.rect.height, rx) : null);

    const isGlass = card.surfaceTreatment === 'glass' && !card.imageDataUrl;
    const hasGrad = Boolean(
      card.style.fillHex &&
        (card.surfaceTreatment === 'sheen' || card.surfaceTreatment === 'mesh')
    );
    const fill = isGlass
      ? isDarkBg
        ? 'rgba(20, 22, 29, 0.54)'
        : 'rgba(255, 255, 255, 0.68)'
      : hasGrad
        ? `url(#${px}grad-${card.slotId})`
        : card.style.fillHex
          ? escapeXml(card.style.fillHex)
          : 'none';
    const stroke = isGlass
      ? isDarkBg
        ? 'rgba(255, 255, 255, 0.18)'
        : 'rgba(255, 255, 255, 0.90)'
      : card.style.borderColorHex && card.style.borderWeightPt > 0
        ? hexToRgba(card.style.borderColorHex, card.style.borderTransparency)
        : 'none';
    const strokeW = isGlass ? 1.25 : card.style.borderWeightPt;
    const dashAttr = card.style.borderDashed ? ` stroke-dasharray="6 4"` : '';
    const filterAttr = card.style.shadow ? ` filter="url(#${px}mosaika-shadow)"` : '';

    if (hasGrad && card.style.fillHex) {
      const stops = computeGradientStops(card.style.fillHex);
      defs.push(
        `<linearGradient id="${px}grad-${card.slotId}" x1="0%" y1="0%" x2="100%" y2="100%">` +
          `<stop offset="0%" stop-color="${stops.startHex}"/>` +
          `<stop offset="52%" stop-color="${stops.midHex}"/>` +
          `<stop offset="100%" stop-color="${stops.endHex}"/>` +
          `</linearGradient>`
      );
      if (card.surfaceTreatment === 'mesh') {
        defs.push(
          `<radialGradient id="${px}mesh-${card.slotId}" cx="85%" cy="18%" r="62%">` +
            `<stop offset="0%" stop-color="${stops.glowHex}" stop-opacity="0.42"/>` +
            `<stop offset="100%" stop-color="${stops.glowHex}" stop-opacity="0"/>` +
            `</radialGradient>`
        );
      }
    }

    if (contourPath) {
      defs.push(
        `<clipPath id="${clipId}"><path d="${escapeXml(contourPath)}" transform="translate(${card.rect.left} ${card.rect.top})"/></clipPath>`
      );
    } else {
      defs.push(
        `<clipPath id="${clipId}"><rect x="${card.rect.left}" y="${card.rect.top}" width="${card.rect.width}" height="${card.rect.height}" rx="${rx}" ry="${rx}"/></clipPath>`
      );
    }

    const cardParts: string[] = [];
    if (contourPath) {
      cardParts.push(
        `<path d="${escapeXml(contourPath)}" transform="translate(${card.rect.left} ${card.rect.top})" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"${dashAttr}${filterAttr}/>`
      );
    } else {
      cardParts.push(
        `<rect x="${card.rect.left}" y="${card.rect.top}" width="${card.rect.width}" height="${card.rect.height}" rx="${rx}" ry="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"${dashAttr}${filterAttr}/>`
      );
    }

    if (hasGrad && card.surfaceTreatment === 'mesh') {
      cardParts.push(
        `<g clip-path="url(#${clipId})"><rect x="${card.rect.left}" y="${card.rect.top}" width="${card.rect.width}" height="${card.rect.height}" fill="url(#${px}mesh-${card.slotId})"/></g>`
      );
    }

    if (card.pattern && card.pattern !== 'none') {
      const patId = `${px}pat-${card.slotId}`;
      const patDef = buildCardPatternDefString(patId, card.pattern, card.style.textColorHex);
      if (patDef) {
        defs.push(patDef);
        cardParts.push(
          `<g clip-path="url(#${clipId})"><rect x="${card.rect.left}" y="${card.rect.top}" width="${card.rect.width}" height="${card.rect.height}" fill="url(#${patId})"/></g>`
        );
      }
    }

    if (card.imageDataUrl && card.blockType !== 'mockup' && card.blockType !== 'logo') {
      cardParts.push(
        `<g clip-path="url(#${clipId})">` +
          `<image href="${escapeXml(card.imageDataUrl)}" x="${card.rect.left}" y="${card.rect.top}" width="${card.rect.width}" height="${card.rect.height}" preserveAspectRatio="xMidYMid slice"/>` +
          (card.hasScrim
            ? `<rect x="${card.rect.left}" y="${card.rect.top}" width="${card.rect.width}" height="${card.rect.height}" fill="url(#${px}mosaika-scrim)"/>`
            : '') +
          `</g>`
      );
    }

    const content = card.text.trim();
    if (content.length > 0) {
      const fontSize = card.role === 'hero' ? Math.max(18, Math.min(34, Math.round(card.rect.width * 0.048))) : Math.max(14, Math.min(22, Math.round(card.rect.width * 0.045)));
      const basePadX = Math.max(18, Math.round(card.rect.width * 0.055));
      const basePadY = Math.max(20, Math.round(card.rect.height * 0.075));
      const { padLeft, padTop, padRight, padBottom } = computeNotchSafePadding(
        card,
        cards,
        basePadX,
        basePadY
      );
      const approxCharW = fontSize * 0.56;
      const maxChars = Math.max(10, Math.floor((card.rect.width - padLeft - padRight) / approxCharW));
      const maxLines = Math.max(1, Math.floor((card.rect.height - padTop - padBottom) / (fontSize * 1.35)));
      const lines = wrapTextLines(content, maxChars, maxLines);

      const isCircle = card.shapeKind === 'circle';
      const textX = isCircle ? card.rect.left + card.rect.width / 2 : card.rect.left + padLeft;
      const anchorAttr = isCircle ? ` text-anchor="middle"` : '';

      if (card.blockType === 'kpi') {
        const kpi = parseKpiBlock(content);
        const metricSize = Math.max(26, Math.min(58, Math.round(card.rect.width * 0.135)));
        const kpiY = card.rect.top + padTop + metricSize;
        const kpiTspans = [
          `<tspan x="${textX.toFixed(1)}" dy="0" font-size="${metricSize}" font-weight="700">${escapeXml(kpi.value)}</tspan>`,
          kpi.delta
            ? `<tspan dx="12" font-size="${Math.max(12, Math.round(fontSize * 0.65))}" font-weight="600" opacity="0.85">${escapeXml(kpi.delta)}</tspan>`
            : '',
          kpi.label
            ? `<tspan x="${textX.toFixed(1)}" dy="${Math.round(fontSize * 1.6)}" font-size="${Math.max(13, Math.round(fontSize * 0.78))}" font-weight="500" opacity="0.8">${escapeXml(kpi.label)}</tspan>`
            : '',
        ].join('');
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${kpiY.toFixed(1)}"${anchorAttr} fill="${escapeXml(card.style.textColorHex)}" font-family="Inter, -apple-system, 'Segoe UI', sans-serif">${kpiTspans}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'checklist') {
        const list = parseChecklistBlock(content);
        const startY = card.rect.top + padTop + fontSize;
        const itemSize = Math.max(12, Math.round(fontSize * 0.72));
        const listTspans = [
          `<tspan x="${textX.toFixed(1)}" dy="0" font-size="${fontSize}" font-weight="600">${escapeXml(list.title)}</tspan>`,
          ...list.items.slice(0, Math.max(1, maxLines - 1)).map(
            (item) =>
              `<tspan x="${textX.toFixed(1)}" dy="${Math.round(itemSize * 1.55)}" font-size="${itemSize}" font-weight="400" opacity="0.86">✓  ${escapeXml(item)}</tspan>`
          ),
        ].join('');
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${startY.toFixed(1)}"${anchorAttr} fill="${escapeXml(card.style.textColorHex)}" font-family="Inter, -apple-system, 'Segoe UI', sans-serif">${listTspans}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'chart') {
        const chart = parseChartBlock(content);
        const variant = resolveChartVariant(card.widgetVariant);
        const accent = card.role === 'hero' ? card.style.textColorHex : snapshot.brandAccentHex;
        const chartLeft = card.rect.left + padLeft;
        const chartTop = card.rect.top + padTop + fontSize + 18;
        const chartW = Math.max(60, card.rect.width - padLeft - padRight);
        const chartH = Math.max(44, card.rect.height - (chartTop - card.rect.top) - padBottom);
        let chartSvg = `<text x="${chartLeft.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(chart.title)}</text>`;
        if (variant === 'bars') {
          const maxVal = Math.max(1, ...chart.values);
          const peakIdx = chart.values.indexOf(maxVal);
          const gap = 8;
          const bw = Math.max(6, (chartW - gap * (chart.values.length - 1)) / chart.values.length);
          chartSvg += chart.values
            .map((val, i) => {
              const bh = Math.max(6, (val / maxVal) * chartH);
              const bx = chartLeft + i * (bw + gap);
              const by = chartTop + chartH - bh;
              return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${i === peakIdx ? escapeXml(accent) : escapeXml(card.style.textColorHex)}" fill-opacity="${i === peakIdx ? '0.95' : '0.22'}"/>`;
            })
            .join('');
        } else if (variant === 'ring') {
          const pct = Math.max(0, Math.min(100, chart.values[chart.values.length - 1] ?? 78));
          const r = Math.min(chartW, chartH) * 0.42;
          const cx = card.rect.left + card.rect.width / 2;
          const cy = chartTop + chartH / 2;
          const circ = 2 * Math.PI * r;
          chartSvg +=
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${escapeXml(card.style.textColorHex)}" stroke-opacity="0.15" stroke-width="8"/>` +
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${escapeXml(accent)}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - pct / 100)).toFixed(1)}" transform="rotate(-90 ${cx.toFixed(1)} ${cy.toFixed(1)})"/>` +
            `<text x="${cx.toFixed(1)}" y="${(cy + 7).toFixed(1)}" text-anchor="middle" fill="${escapeXml(card.style.textColorHex)}" font-size="18" font-weight="700" font-family="Inter, sans-serif">${Math.round(pct)}%</text>`;
        } else {
          const { linePath, areaPath, points } = computeSparklineGeometry(chart.values, chartW, chartH);
          const last = points[points.length - 1]!;
          chartSvg +=
            `<g transform="translate(${chartLeft.toFixed(1)} ${chartTop.toFixed(1)})">` +
            `<path d="${areaPath}" fill="${escapeXml(accent)}" fill-opacity="0.16"/>` +
            `<path d="${linePath}" fill="none" stroke="${escapeXml(accent)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
            `<circle cx="${last.x}" cy="${last.y}" r="4.5" fill="${escapeXml(accent)}" stroke="#FFFFFF" stroke-width="2"/>` +
            `</g>`;
        }
        cardParts.push(`<g clip-path="url(#${clipId})">${chartSvg}</g>`);
      } else if (card.blockType === 'code') {
        const code = parseCodeBlock(content);
        const boxX = card.rect.left + padLeft;
        const boxY = card.rect.top + padTop + fontSize + 12;
        const boxW = Math.max(60, card.rect.width - padLeft - padRight);
        const boxH = Math.max(48, card.rect.height - (boxY - card.rect.top) - padBottom);
        const codeLines = code.lines
          .slice(0, 6)
          .map(
            (ln, i) =>
              `<tspan x="${(boxX + 14).toFixed(1)}" dy="${i === 0 ? 0 : 18}">$ ${escapeXml(ln)}</tspan>`
          )
          .join('');
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${boxX.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(code.title)}</text>` +
            `<rect x="${boxX.toFixed(1)}" y="${boxY.toFixed(1)}" width="${boxW.toFixed(1)}" height="${boxH.toFixed(1)}" rx="10" fill="#0D0F14"/>` +
            `<circle cx="${(boxX + 14).toFixed(1)}" cy="${(boxY + 13).toFixed(1)}" r="3.5" fill="#FB7185"/>` +
            `<circle cx="${(boxX + 25).toFixed(1)}" cy="${(boxY + 13).toFixed(1)}" r="3.5" fill="#FBBF24"/>` +
            `<circle cx="${(boxX + 36).toFixed(1)}" cy="${(boxY + 13).toFixed(1)}" r="3.5" fill="#34D399"/>` +
            `<text x="${(boxX + 14).toFixed(1)}" y="${(boxY + 38).toFixed(1)}" fill="#E4E4E7" font-size="12" font-family="JetBrains Mono, monospace">${codeLines}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'qr') {
        const qr = parseQrBlock(content);
        const matrix = buildQrMatrix(qr.url);
        const n = matrix.length;
        const qrBox = Math.max(64, Math.min(130, Math.round(Math.min(card.rect.width, card.rect.height) * 0.48)));
        const qrX = card.rect.left + padLeft;
        const qrY = card.rect.top + (card.rect.height - qrBox) / 2;
        const cellSz = (qrBox - 16) / n;
        const rects: string[] = [];
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (matrix[r]![c]) {
              rects.push(
                `<rect x="${(qrX + 8 + c * cellSz).toFixed(2)}" y="${(qrY + 8 + r * cellSz).toFixed(2)}" width="${(cellSz + 0.1).toFixed(2)}" height="${(cellSz + 0.1).toFixed(2)}" fill="#111216"/>`
              );
            }
          }
        }
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<rect x="${qrX.toFixed(1)}" y="${qrY.toFixed(1)}" width="${qrBox}" height="${qrBox}" rx="10" fill="#FFFFFF"/>` +
            rects.join('') +
            `<text x="${(qrX + qrBox + 18).toFixed(1)}" y="${(qrY + qrBox / 2).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${Math.max(14, Math.round(fontSize * 0.85))}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(qr.caption)}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'quote') {
        const q = parseQuoteBlock(content);
        const qLines = wrapTextLines(`“${q.quote}”`, Math.max(12, maxChars), Math.max(2, maxLines - 1));
        const qTspans = [
          ...qLines.map(
            (l, i) =>
              `<tspan x="${textX.toFixed(1)}" dy="${i === 0 ? 0 : Math.round(fontSize * 1.35)}" font-size="${fontSize}" font-style="italic">${escapeXml(l)}</tspan>`
          ),
          q.author
            ? `<tspan x="${textX.toFixed(1)}" dy="${Math.round(fontSize * 1.6)}" font-size="${Math.max(12, Math.round(fontSize * 0.6))}" font-weight="600" opacity="0.72">— ${escapeXml(q.author)}</tspan>`
            : '',
        ].join('');
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-family="Instrument Serif, Georgia, serif">${qTspans}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'proof') {
        const proof = parseProofBlock(content);
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + 18).toFixed(1)}" fill="#F59E0B" font-size="15">★★★★★</text>` +
            `<text x="${(textX + 92).toFixed(1)}" y="${(card.rect.top + padTop + 18).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="13" font-weight="600">${escapeXml(proof.rating)}</text>` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + 56).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(proof.headline)}</text>` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + 80).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="13" opacity="0.78" font-family="Inter, sans-serif">${escapeXml(proof.caption)}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'compare') {
        const cmp = parseCompareBlock(content);
        const cmpAccent = card.role === 'hero' ? card.style.textColorHex : snapshot.brandAccentHex;
        const maxVal = Math.max(1, ...cmp.rows.map((r) => r.value));
        const barW = Math.max(60, card.rect.width - padLeft - padRight);
        const rowStartY = card.rect.top + padTop + fontSize + 18;
        const rowStep = Math.max(28, Math.min(44, (card.rect.height - padTop - padBottom - fontSize - 22) / Math.max(1, cmp.rows.length)));
        const rowsSvg = cmp.rows
          .map((row, i) => {
            const ry = rowStartY + i * rowStep;
            const fillW = Math.max(8, (row.value / maxVal) * barW);
            const barColor = i === 0 ? cmpAccent : card.style.textColorHex;
            return (
              `<text x="${textX.toFixed(1)}" y="${ry.toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="12" font-weight="${i === 0 ? 600 : 500}" font-family="Inter, sans-serif">${escapeXml(row.label)}</text>` +
              `<text x="${(textX + barW).toFixed(1)}" y="${ry.toFixed(1)}" text-anchor="end" fill="${escapeXml(card.style.textColorHex)}" font-size="12" font-family="monospace" opacity="0.82">${escapeXml(row.display)}</text>` +
              `<rect x="${textX.toFixed(1)}" y="${(ry + 6).toFixed(1)}" width="${barW.toFixed(1)}" height="8" rx="4" fill="${escapeXml(card.style.textColorHex)}" fill-opacity="0.14"/>` +
              `<rect x="${textX.toFixed(1)}" y="${(ry + 6).toFixed(1)}" width="${fillW.toFixed(1)}" height="8" rx="4" fill="${escapeXml(barColor)}" fill-opacity="${i === 0 ? '0.96' : '0.36'}"/>`
            );
          })
          .join('');
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(cmp.title)}</text>` +
            rowsSvg +
            `</g>`
        );
      } else if (card.blockType === 'tags') {
        const parsed = parseTagsBlock(content);
        const tagAccent = card.role === 'hero' ? card.style.textColorHex : snapshot.brandAccentHex;
        let curX = textX;
        let curY = card.rect.top + padTop + fontSize + 18;
        const maxRightX = card.rect.left + card.rect.width - padRight;
        const pillsSvg = parsed.tags
          .map((tag, i) => {
            const pillW = Math.min(maxRightX - textX, Math.max(46, tag.length * 7.2 + 22));
            if (curX + pillW > maxRightX && curX > textX) {
              curX = textX;
              curY += 32;
            }
            const px = curX;
            curX += pillW + 8;
            return (
              `<rect x="${px.toFixed(1)}" y="${curY.toFixed(1)}" width="${pillW.toFixed(1)}" height="24" rx="12" fill="${i === 0 ? escapeXml(tagAccent) : escapeXml(card.style.textColorHex)}" fill-opacity="${i === 0 ? '1' : '0.12'}"/>` +
              `<text x="${(px + pillW / 2).toFixed(1)}" y="${(curY + 16).toFixed(1)}" text-anchor="middle" fill="${i === 0 ? '#FFFFFF' : escapeXml(card.style.textColorHex)}" font-size="11.5" font-weight="600" font-family="Inter, sans-serif">${escapeXml(tag)}</text>`
            );
          })
          .join('');
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(parsed.title)}</text>` +
            pillsSvg +
            `</g>`
        );
      } else if (card.blockType === 'palette') {
        const pLines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const title = pLines[0] ?? 'Color System';
        const swatches = pLines.slice(1).map((ln) => {
          const [lbl, rawHex] = ln.split('|').map((s) => s.trim());
          const m = (rawHex || ln).match(/#[0-9a-fA-F]{6}/);
          return { label: lbl || (m ? m[0] : 'Color'), hex: m ? m[0].toUpperCase() : snapshot.brandAccentHex };
        }).slice(0, 5);
        const list = swatches.length > 0 ? swatches : [{ label: 'Primary', hex: snapshot.brandAccentHex }];
        const boxX = card.rect.left + padLeft;
        const boxY = card.rect.top + padTop + fontSize + 14;
        const boxW = Math.max(60, card.rect.width - padLeft - padRight);
        const boxH = Math.max(48, card.rect.height - (boxY - card.rect.top) - padBottom - 26);
        const gap = 10;
        const swW = (boxW - gap * (list.length - 1)) / list.length;
        const swSvg = list.map((sw, i) => {
          const sx = boxX + i * (swW + gap);
          return (
            `<rect x="${sx.toFixed(1)}" y="${boxY.toFixed(1)}" width="${swW.toFixed(1)}" height="${boxH.toFixed(1)}" rx="10" fill="${escapeXml(sw.hex)}" stroke="rgba(128,128,128,0.22)" stroke-width="1"/>` +
            `<text x="${sx.toFixed(1)}" y="${(boxY + boxH + 15).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="11" font-weight="600" font-family="Inter, sans-serif">${escapeXml(sw.label)}</text>` +
            `<text x="${sx.toFixed(1)}" y="${(boxY + boxH + 28).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="10" opacity="0.65" font-family="monospace">${escapeXml(sw.hex)}</text>`
          );
        }).join('');
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${boxX.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(title)}</text>` +
            swSvg +
            `</g>`
        );
      } else if (card.blockType === 'typography') {
        const tLines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const title = tLines[0] ?? 'Typography';
        const fontLabel = tLines[1] ?? fontSpec.label;
        const specimen = tLines[2] ?? 'Aa Bb Cc';
        const scale = tLines[3] ?? 'Display 48 · Headline 24 · Body 15';
        const specSize = Math.max(32, Math.min(64, Math.round(fontSize * 2.2)));
        const accent = card.role === 'hero' ? card.style.textColorHex : snapshot.brandAccentHex;
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(title)}</text>` +
            `<text x="${(card.rect.left + card.rect.width - padRight).toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" text-anchor="end" fill="${escapeXml(card.style.textColorHex)}" font-size="11" opacity="0.65" font-family="monospace">${escapeXml(fontLabel)}</text>` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + card.rect.height * 0.58).toFixed(1)}" fill="${escapeXml(accent)}" font-size="${specSize}" font-weight="${fontSpec.headingWeight}" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(specimen)}</text>` +
            `<text x="${textX.toFixed(1)}" y="${(card.rect.top + card.rect.height - padBottom - 4).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="11.5" opacity="0.72" font-family="monospace">${escapeXml(scale)}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'logo') {
        const lLines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const brandTitle = lLines[0] ?? 'Brand Mark';
        const sub = lLines[1] ?? 'Clear-Space 1× Grid';
        const boxX = card.rect.left + padLeft;
        const boxY = card.rect.top + padTop;
        const boxW = Math.max(60, card.rect.width - padLeft - padRight);
        const boxH = Math.max(56, card.rect.height - padTop - padBottom - 26);
        const monogram = brandTitle.split(/\s+/).map((w2) => w2[0] ?? '').join('').slice(0, 2).toUpperCase() || 'M';
        const logoInner = card.imageDataUrl
          ? `<image href="${escapeXml(card.imageDataUrl)}" x="${(boxX + boxW * 0.15).toFixed(1)}" y="${(boxY + boxH * 0.15).toFixed(1)}" width="${(boxW * 0.7).toFixed(1)}" height="${(boxH * 0.7).toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`
          : `<rect x="${(boxX + boxW / 2 - 22).toFixed(1)}" y="${(boxY + boxH / 2 - 22).toFixed(1)}" width="44" height="44" rx="10" fill="${escapeXml(snapshot.brandAccentHex)}"/>` +
            `<text x="${(boxX + boxW / 2).toFixed(1)}" y="${(boxY + boxH / 2 + 7).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-size="18" font-weight="700" font-family="Inter, sans-serif">${escapeXml(monogram)}</text>`;
        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<rect x="${boxX.toFixed(1)}" y="${boxY.toFixed(1)}" width="${boxW.toFixed(1)}" height="${boxH.toFixed(1)}" rx="10" fill="none" stroke="rgba(128,128,128,0.38)" stroke-dasharray="5 4" stroke-width="1.5"/>` +
            logoInner +
            `<text x="${boxX.toFixed(1)}" y="${(card.rect.top + card.rect.height - padBottom).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="11.5" font-weight="600" font-family="Inter, sans-serif">${escapeXml(brandTitle)}</text>` +
            `<text x="${(boxX + boxW).toFixed(1)}" y="${(card.rect.top + card.rect.height - padBottom).toFixed(1)}" text-anchor="end" fill="${escapeXml(card.style.textColorHex)}" font-size="10" opacity="0.7" font-family="monospace">${escapeXml(sub)}</text>` +
            `</g>`
        );
      } else if (card.blockType === 'mockup') {
        const mLines = content.split(/\r?\n/);
        const device = resolveMockupDevice(card.widgetVariant);
        const titleEl = `<text x="${textX.toFixed(1)}" y="${(card.rect.top + padTop + fontSize).toFixed(1)}" fill="${escapeXml(card.style.textColorHex)}" font-size="${fontSize}" font-weight="600" font-family="${escapeXml(fontSpec.headingFamily)}">${escapeXml(mLines[0] ?? 'Product Preview')}</text>`;
        let frameSvg = '';
        if (device === 'browser') {
          const devW = Math.min(card.rect.width * 0.9, 700);
          const devH = Math.max(84, card.rect.height * 0.64);
          const devX = card.rect.left + (card.rect.width - devW) / 2;
          const devY = card.rect.top + card.rect.height - devH + 10;
          frameSvg =
            `<rect x="${devX.toFixed(1)}" y="${devY.toFixed(1)}" width="${devW.toFixed(1)}" height="${devH.toFixed(1)}" rx="10" fill="#18181B" stroke="rgba(255,255,255,0.2)" stroke-width="1.5"/>` +
            `<circle cx="${(devX + 14).toFixed(1)}" cy="${(devY + 12).toFixed(1)}" r="3.5" fill="#FB7185"/>` +
            `<circle cx="${(devX + 25).toFixed(1)}" cy="${(devY + 12).toFixed(1)}" r="3.5" fill="#FBBF24"/>` +
            `<circle cx="${(devX + 36).toFixed(1)}" cy="${(devY + 12).toFixed(1)}" r="3.5" fill="#34D399"/>` +
            `<rect x="${(devX + 52).toFixed(1)}" y="${(devY + 7).toFixed(1)}" width="${(devW - 66).toFixed(1)}" height="10" rx="5" fill="rgba(255,255,255,0.12)"/>` +
            `<rect x="${(devX + 2).toFixed(1)}" y="${(devY + 24).toFixed(1)}" width="${(devW - 4).toFixed(1)}" height="${(devH - 26).toFixed(1)}" rx="6" fill="#FFFFFF"/>` +
            (card.imageDataUrl
              ? `<image href="${escapeXml(card.imageDataUrl)}" x="${(devX + 2).toFixed(1)}" y="${(devY + 24).toFixed(1)}" width="${(devW - 4).toFixed(1)}" height="${(devH - 26).toFixed(1)}" preserveAspectRatio="xMidYMin slice"/>`
              : '');
        } else if (device === 'macbook') {
          const devW = Math.min(card.rect.width * 0.86, 640);
          const devH = Math.max(82, card.rect.height * 0.58);
          const devX = card.rect.left + (card.rect.width - devW) / 2;
          const devY = card.rect.top + card.rect.height - devH - 8;
          frameSvg =
            `<rect x="${devX.toFixed(1)}" y="${devY.toFixed(1)}" width="${devW.toFixed(1)}" height="${devH.toFixed(1)}" rx="10" fill="#18181B" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>` +
            `<rect x="${(devX + 7).toFixed(1)}" y="${(devY + 8).toFixed(1)}" width="${(devW - 14).toFixed(1)}" height="${(devH - 16).toFixed(1)}" rx="4" fill="#FFFFFF"/>` +
            (card.imageDataUrl
              ? `<image href="${escapeXml(card.imageDataUrl)}" x="${(devX + 7).toFixed(1)}" y="${(devY + 8).toFixed(1)}" width="${(devW - 14).toFixed(1)}" height="${(devH - 16).toFixed(1)}" preserveAspectRatio="xMidYMin slice"/>`
              : '') +
            `<rect x="${(devX - 14).toFixed(1)}" y="${(devY + devH).toFixed(1)}" width="${(devW + 28).toFixed(1)}" height="8" rx="4" fill="#A1A1AA"/>`;
        } else {
          const devW = Math.min(card.rect.width * 0.72, 240);
          const devH = Math.max(80, card.rect.height * 0.56);
          const devX = card.rect.left + (card.rect.width - devW) / 2;
          const devY = card.rect.top + card.rect.height - devH + 16;
          frameSvg =
            `<rect x="${devX.toFixed(1)}" y="${devY.toFixed(1)}" width="${devW.toFixed(1)}" height="${devH.toFixed(1)}" rx="24" fill="#18181B" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>` +
            `<rect x="${(devX + devW / 2 - 22).toFixed(1)}" y="${(devY + 7).toFixed(1)}" width="44" height="7" rx="3.5" fill="#09090B"/>` +
            `<rect x="${(devX + 7).toFixed(1)}" y="${(devY + 18).toFixed(1)}" width="${(devW - 14).toFixed(1)}" height="${(devH - 18).toFixed(1)}" rx="15" fill="#FFFFFF"/>` +
            (card.imageDataUrl
              ? `<image href="${escapeXml(card.imageDataUrl)}" x="${(devX + 7).toFixed(1)}" y="${(devY + 18).toFixed(1)}" width="${(devW - 14).toFixed(1)}" height="${(devH - 18).toFixed(1)}" preserveAspectRatio="xMidYMin slice"/>`
              : '');
        }
        cardParts.push(`<g clip-path="url(#${clipId})">${titleEl}${frameSvg}</g>`);
      } else {
        const startY = isCircle
          ? card.rect.top + card.rect.height / 2 - ((lines.length - 1) * fontSize * 1.3) / 2
          : card.rect.top + padTop + fontSize;

        const tspans = lines
          .map((line, i) => {
            const weight = i === 0 ? ' font-weight="600"' : ' font-weight="400" opacity="0.82"';
            const size = i === 0 ? fontSize : Math.max(13, Math.round(fontSize * 0.72));
            const dy = i === 0 ? 0 : Math.round(size * 1.45);
            return `<tspan x="${textX.toFixed(1)}" dy="${dy}" font-size="${size}"${weight}>${escapeXml(line)}</tspan>`;
          })
          .join('');

        cardParts.push(
          `<g clip-path="url(#${clipId})">` +
            `<text x="${textX.toFixed(1)}" y="${startY.toFixed(1)}"${anchorAttr} fill="${escapeXml(card.style.textColorHex)}" font-family="${escapeXml(fontSpec.headingFamily)}">${tspans}</text>` +
            `</g>`
        );
      }
    }

    layers.push(`<g id="${px}${card.slotId}">${cardParts.join('')}</g>`);
  }

  if (grainEnabled) {
    defs.push(
      `<filter id="${px}mosaika-grain"><feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>`
    );
    layers.push(
      `<rect x="0" y="0" width="${w}" height="${h}" filter="url(#${px}mosaika-grain)" opacity="${isDarkBg ? '0.06' : '0.045'}"/>`
    );
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">`,
    `  <defs>${defs.join('')}</defs>`,
    `  ${layers.join('\n  ')}`,
    `</svg>`,
  ].join('\n');
}

export interface ResponsiveGridSpan {
  cardId: string;
  slotId: string;
  colStart: number; // 1..12
  colSpan: number; // 1..12
  rowStart: number; // 1..12
  rowSpan: number; // 1..12
}

/**
 * Wave 4 (#13): Maps bounded artboard rectangles onto a clean 12-column × 6-row
 * responsive CSS Grid so desktop keeps Swiss proportions while mobile (<768px) stacks cleanly.
 */
export function computeResponsiveGridSpans(snapshot: StudioSnapshot): ResponsiveGridSpan[] {
  const { cards, canvasWidth, canvasHeight, canvasPadding } = snapshot;
  if (cards.length === 0) return [];

  const contentLeft = canvasPadding;
  const contentTop = canvasPadding;
  const contentW = Math.max(1, canvasWidth - canvasPadding * 2);
  const contentH = Math.max(1, canvasHeight - canvasPadding * 2);
  const totalCols = 12;
  const totalRows = 6;

  return cards.map((card) => {
    const x1 = Math.max(0, Math.min(1, (card.rect.left - contentLeft) / contentW));
    const x2 = Math.max(0, Math.min(1, (card.rect.left + card.rect.width - contentLeft) / contentW));
    const y1 = Math.max(0, Math.min(1, (card.rect.top - contentTop) / contentH));
    const y2 = Math.max(0, Math.min(1, (card.rect.top + card.rect.height - contentTop) / contentH));

    const colStart = Math.max(1, Math.min(totalCols, Math.round(x1 * totalCols) + 1));
    const colEnd = Math.max(colStart + 1, Math.min(totalCols + 1, Math.round(x2 * totalCols) + 1));
    const rowStart = Math.max(1, Math.min(totalRows, Math.round(y1 * totalRows) + 1));
    const rowEnd = Math.max(rowStart + 1, Math.min(totalRows + 1, Math.round(y2 * totalRows) + 1));

    return {
      cardId: card.id,
      slotId: card.slotId,
      colStart,
      colSpan: Math.max(1, colEnd - colStart),
      rowStart,
      rowSpan: Math.max(1, rowEnd - rowStart),
    };
  });
}

function escapeTsxString(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Generates clean, responsive HTML + Tailwind CSS markup ready to paste into any web project.
 * Keeps exact Swiss proportions on desktop and auto-stacks gracefully below 768px.
 */
export function exportToHtmlTailwind(snapshot: StudioSnapshot): string {
  const { canvasWidth: w, canvasHeight: h, canvasBgHex, cards, activeAnimation, backdrop } = snapshot;
  const isDarkBg = canvasBgHex.toLowerCase() === '#0d0f0f' || canvasBgHex.toLowerCase() === '#090a0d';
  const palette = computeBackdropPalette(snapshot.brandAccentHex, isDarkBg);
  const fontSpec = getFontPairing(snapshot.fontPairing);
  const hasMotion = Boolean(activeAnimation && activeAnimation.preset !== 'none');
  const hoverClass =
    snapshot.hoverMode === 'lift'
      ? ' transition-transform duration-200 hover:-translate-y-1'
      : snapshot.hoverMode === 'tilt'
        ? ' transition-transform duration-200 hover:scale-[1.015] hover:-translate-y-0.5'
        : snapshot.hoverMode === 'spotlight'
          ? ' transition-shadow duration-200 hover:shadow-xl'
          : '';

  const sectionBgCss =
    backdrop === 'aurora'
      ? `background: radial-gradient(circle at 18% 18%, ${palette.blobA}77 0%, transparent 55%), radial-gradient(circle at 84% 24%, ${palette.blobB}70 0%, transparent 52%), radial-gradient(circle at 55% 88%, ${palette.blobC}66 0%, transparent 55%), ${palette.baseBg};`
      : backdrop === 'dusk'
        ? `background: linear-gradient(135deg, ${isDarkBg ? '#0B0F1A, #131826, #1C1628' : '#FDFBF7, #F3F4F8, #EBF0F9'});`
        : backdrop === 'dots'
          ? `background-color: ${canvasBgHex}; background-image: radial-gradient(${palette.dotColor} 1.4px, transparent 1.4px); background-size: 24px 24px;`
          : `background-color: ${canvasBgHex};`;

  const cardBlocks = cards.map((card: StudioCard) => {
    const leftPct = ((card.rect.left / w) * 100).toFixed(3);
    const topPct = ((card.rect.top / h) * 100).toFixed(3);
    const widthPct = ((card.rect.width / w) * 100).toFixed(3);
    const heightPct = ((card.rect.height / h) * 100).toFixed(3);
    const radiusPx = Math.round(card.cornerAdjustment * Math.min(card.rect.width, card.rect.height));

    const bgStyle = buildCardCssBackground(card.style.fillHex, card.surfaceTreatment, isDarkBg);
    const borderStyle =
      card.surfaceTreatment === 'glass'
        ? `border: 1px solid ${isDarkBg ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.88)'};`
        : card.style.borderColorHex && card.style.borderWeightPt > 0
          ? `border: ${card.style.borderWeightPt}px ${card.style.borderDashed ? 'dashed' : 'solid'} ${hexToRgba(card.style.borderColorHex, card.style.borderTransparency)};`
          : '';
    const shadowClass = card.style.shadow ? ' shadow-lg' : '';
    const radiusStyle =
      card.shapeKind === 'circle'
        ? 'border-radius: 9999px;'
        : card.shapeKind === 'pill'
          ? 'border-radius: 9999px;'
          : `border-radius: ${radiusPx}px;`;

    const align = card.shapeKind === 'circle' ? 'center' : (card.textAlign ?? 'tl');
    const alignClass =
      align === 'center'
        ? 'items-center justify-center text-center'
        : align === 'bl'
          ? 'justify-end'
          : align === 'split'
            ? 'justify-between'
            : 'justify-start';

    const orderIdx = activeAnimation ? activeAnimation.orderedSlotIds.indexOf(card.slotId) : -1;
    const motionStyle =
      hasMotion && activeAnimation && orderIdx >= 0
        ? ` animation: mosaika-enter ${activeAnimation.durationSec}s cubic-bezier(0.22, 1, 0.36, 1) ${(orderIdx * activeAnimation.staggerSec).toFixed(2)}s both;`
        : '';

    const kickerLine = card.kicker?.trim()
      ? `    <span class="text-[10px] font-semibold uppercase tracking-widest opacity-70 mb-1.5">${escapeXml(card.kicker.trim())}</span>`
      : null;

    let innerHtml: string[];
    if (card.blockType === 'kpi') {
      const kpi = parseKpiBlock(card.text.trim() || card.contentHint || '');
      innerHtml = [
        kickerLine,
        `    <div class="flex items-center gap-2">`,
        `      <span class="text-4xl font-bold tracking-tight tabular-nums">${escapeXml(kpi.value)}</span>`,
        kpi.delta
          ? `      <span class="text-xs font-semibold px-2 py-0.5 rounded-full border border-current opacity-85">${escapeXml(kpi.delta)}</span>`
          : null,
        `    </div>`,
        kpi.label ? `    <p class="mt-2 text-xs font-medium opacity-80">${escapeXml(kpi.label)}</p>` : null,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'checklist') {
      const list = parseChecklistBlock(card.text.trim() || card.contentHint || '');
      innerHtml = [
        kickerLine,
        `    <h3 class="text-sm font-semibold leading-tight">${escapeXml(list.title)}</h3>`,
        `    <ul class="mt-2 space-y-1 text-xs opacity-85">`,
        ...list.items.map((item) => `      <li>✓ ${escapeXml(item)}</li>`),
        `    </ul>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'chart') {
      const chart = parseChartBlock(card.text.trim());
      const variant = resolveChartVariant(card.widgetVariant);
      innerHtml = [
        kickerLine,
        `    <div class="flex items-baseline justify-between gap-2">`,
        `      <h3 class="text-sm font-semibold">${escapeXml(chart.title)}</h3>`,
        chart.delta ? `      <span class="text-xs font-semibold opacity-75">${escapeXml(chart.delta)}</span>` : null,
        `    </div>`,
        `    ${buildInlineChartSvg(chart.values, variant, snapshot.brandAccentHex, false)}`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'code') {
      const code = parseCodeBlock(card.text.trim());
      innerHtml = [
        kickerLine,
        `    <h3 class="text-sm font-semibold">${escapeXml(code.title)}</h3>`,
        `    <pre class="mt-2 rounded-xl bg-zinc-950 text-zinc-100 p-3 text-xs font-mono overflow-x-auto"><code>${escapeXml(code.lines.join('\n'))}</code></pre>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'quote') {
      const q = parseQuoteBlock(card.text.trim());
      innerHtml = [
        kickerLine,
        `    <blockquote class="text-lg italic leading-snug">“${escapeXml(q.quote)}”</blockquote>`,
        q.author ? `    <p class="mt-2 text-xs font-semibold opacity-70">— ${escapeXml(q.author)}</p>` : null,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'proof') {
      const proof = parseProofBlock(card.text.trim());
      innerHtml = [
        kickerLine,
        `    <div class="text-amber-500 text-xs font-semibold">★★★★★ <span class="opacity-80 text-current">${escapeXml(proof.rating)}</span></div>`,
        `    <h3 class="mt-2 text-base font-semibold">${escapeXml(proof.headline)}</h3>`,
        `    <p class="mt-1 text-xs opacity-75">${escapeXml(proof.caption)}</p>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'qr') {
      const qr = parseQrBlock(card.text.trim());
      innerHtml = [
        kickerLine,
        `    <div class="flex items-center gap-3">`,
        `      ${buildInlineQrSvg(qr.url, false)}`,
        `      <div>`,
        `        <h3 class="text-sm font-semibold">${escapeXml(qr.caption)}</h3>`,
        `        <p class="mt-1 text-xs font-mono opacity-70 break-all">${escapeXml(qr.url)}</p>`,
        `      </div>`,
        `    </div>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'compare') {
      const cmp = parseCompareBlock(card.text.trim());
      const maxVal = Math.max(1, ...cmp.rows.map((r) => r.value));
      innerHtml = [
        kickerLine,
        `    <h3 class="text-sm font-semibold">${escapeXml(cmp.title)}</h3>`,
        `    <div class="mt-3 space-y-2.5 w-full">`,
        ...cmp.rows.map((r, i) => {
          const pct = Math.max(6, Math.min(100, Math.round((r.value / maxVal) * 100)));
          return [
            `      <div>`,
            `        <div class="flex justify-between text-xs mb-1"><span>${escapeXml(r.label)}</span><span class="font-mono opacity-80">${escapeXml(r.display)}</span></div>`,
            `        <div class="w-full h-2 rounded-full bg-current/15 overflow-hidden"><div class="h-full rounded-full" style="width: ${pct}%; background-color: ${i === 0 ? snapshot.brandAccentHex : 'currentColor'}; opacity: ${i === 0 ? 1 : 0.35};"></div></div>`,
            `      </div>`,
          ].join('\n');
        }),
        `    </div>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'tags') {
      const parsed = parseTagsBlock(card.text.trim());
      innerHtml = [
        kickerLine,
        `    <h3 class="text-sm font-semibold">${escapeXml(parsed.title)}</h3>`,
        `    <div class="mt-3 flex flex-wrap gap-1.5">`,
        ...parsed.tags.map((t, i) =>
          i === 0
            ? `      <span class="px-2.5 py-1 rounded-full text-xs font-medium text-white" style="background-color: ${snapshot.brandAccentHex};">${escapeXml(t)}</span>`
            : `      <span class="px-2.5 py-1 rounded-full text-xs font-medium bg-current/10">${escapeXml(t)}</span>`
        ),
        `    </div>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'mockup') {
      const device = resolveMockupDevice(card.widgetVariant);
      const mLines = (card.text.trim() || 'Product Preview').split(/\r?\n/);
      const title = escapeXml(mLines[0] ?? 'Product Preview');
      const subtitle = mLines.slice(1).map(escapeXml).join(' ');
      const bezelClass =
        device === 'iphone'
          ? 'mx-auto w-3/4 rounded-t-[26px] border-4 border-zinc-900 bg-zinc-900 pt-3 px-1.5 pb-0'
          : device === 'macbook'
            ? 'mx-auto w-11/12 rounded-t-xl border-4 border-zinc-900 bg-zinc-900 p-1.5'
            : 'mx-auto w-full rounded-t-xl border border-zinc-800 bg-zinc-900 pt-2 px-1.5 pb-0';
      innerHtml = [
        kickerLine,
        `    <h3 class="text-sm font-semibold leading-tight">${title}</h3>`,
        subtitle ? `    <p class="mt-1 text-xs opacity-75">${subtitle}</p>` : null,
        `    <div class="mt-3 ${bezelClass}" data-device="${device}">`,
        device === 'browser'
          ? `      <div class="flex items-center gap-1 px-2 pb-1.5"><span class="w-2 h-2 rounded-full bg-rose-400"></span><span class="w-2 h-2 rounded-full bg-amber-400"></span><span class="w-2 h-2 rounded-full bg-emerald-400"></span></div>`
          : device === 'iphone'
            ? `      <div class="w-12 h-1.5 rounded-full bg-zinc-700 mx-auto mb-2"></div>`
            : null,
        `      <div class="h-28 rounded-t-lg bg-white/95 dark:bg-zinc-950 flex items-center justify-center text-[11px] font-mono text-zinc-400">${device.toUpperCase()} PREVIEW</div>`,
        `    </div>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'palette') {
      const pLines = card.text.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const title = pLines[0] ?? 'Color System';
      const swatches = pLines.slice(1).map((ln) => {
        const [lbl, rawHex] = ln.split('|').map((s) => s.trim());
        const m = (rawHex || ln).match(/#[0-9a-fA-F]{6}/);
        return { label: lbl || (m ? m[0] : 'Color'), hex: m ? m[0].toUpperCase() : snapshot.brandAccentHex };
      }).slice(0, 5);
      innerHtml = [
        kickerLine,
        `    <h3 class="text-sm font-semibold">${escapeXml(title)}</h3>`,
        `    <div class="mt-2.5 grid gap-2 flex-1" style="grid-template-columns: repeat(${Math.max(1, swatches.length)}, minmax(0, 1fr));">`,
        ...swatches.map(
          (sw) =>
            `      <div class="flex flex-col gap-1"><div class="flex-1 min-h-[48px] rounded-lg border border-black/10" style="background:${sw.hex};"></div><span class="text-[10px] font-semibold">${escapeXml(sw.label)}</span><span class="text-[9px] font-mono opacity-65">${sw.hex}</span></div>`
        ),
        `    </div>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'typography') {
      const tLines = card.text.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      innerHtml = [
        kickerLine,
        `    <div class="flex items-baseline justify-between"><h3 class="text-sm font-semibold">${escapeXml(tLines[0] ?? 'Typography')}</h3><span class="text-[10px] font-mono opacity-65">${escapeXml(tLines[1] ?? fontSpec.label)}</span></div>`,
        `    <div class="my-2 text-5xl font-bold tracking-tight" style="font-family:${escapeXml(fontSpec.headingFamily)};color:${snapshot.brandAccentHex};">${escapeXml(tLines[2] ?? 'Aa Bb Cc')}</div>`,
        `    <p class="text-[11px] font-mono opacity-70">${escapeXml(tLines[3] ?? 'Display 48 · Headline 24 · Body 15')}</p>`,
      ].filter((v): v is string => Boolean(v));
    } else if (card.blockType === 'logo') {
      const lLines = card.text.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const title = lLines[0] ?? 'Brand Mark';
      innerHtml = [
        kickerLine,
        `    <div class="flex-1 min-h-[72px] rounded-xl border border-dashed border-current/30 flex items-center justify-center p-4">`,
        card.imageDataUrl
          ? `      <img src="${escapeXml(card.imageDataUrl)}" alt="${escapeXml(title)}" class="max-h-16 max-w-full object-contain" />`
          : `      <span class="text-lg font-bold tracking-tight">${escapeXml(title)}</span>`,
        `    </div>`,
        `    <div class="mt-2 flex items-center justify-between text-[11px] opacity-75"><strong>${escapeXml(title)}</strong><span class="font-mono text-[10px]">${escapeXml(lLines[1] ?? '1× Clear-Space')}</span></div>`,
      ].filter((v): v is string => Boolean(v));
    } else {
      const lines = (card.text.trim() || card.contentHint || card.shapeName).split(/\r?\n/);
      const title = escapeXml(lines[0] ?? '');
      const body = lines.slice(1).map(escapeXml).join('<br />');
      const titleClass = card.role === 'hero' ? 'text-xl font-semibold' : 'text-sm font-semibold';
      innerHtml = [
        kickerLine,
        `    <h3 class="${titleClass} leading-tight" style="font-family: ${escapeXml(fontSpec.headingFamily)};">${title}</h3>`,
        body ? `    <p class="mt-1.5 text-xs opacity-80 leading-relaxed">${body}</p>` : null,
      ].filter((v): v is string => Boolean(v));
    }

    const cardImages =
      card.images && card.images.length > 0
        ? card.images
        : card.imageDataUrl
          ? [card.imageDataUrl]
          : [];
    const slideshowHtml =
      cardImages.length >= 2 && card.blockType !== 'mockup'
        ? [
            `    <div class="mosaika-slideshow absolute inset-0" data-interval="${Math.round((card.slideshowIntervalSec ?? 3.2) * 1000)}">`,
            ...cardImages.map(
              (imgSrc, si) =>
                `      <img src="${escapeXml(imgSrc)}" alt="Slide ${si + 1}" class="absolute inset-0 w-full h-full object-cover transition-opacity duration-700" style="opacity: ${si === 0 ? 1 : 0};" />`
            ),
            `      <div class="absolute inset-0 bg-gradient-to-b from-black/10 via-black/25 to-black/70"></div>`,
            `    </div>`,
          ]
        : [];

    return [
      `  <!-- ${card.slotId} (${card.role}) -->`,
      `  <div`,
      `    class="mosaika-tile absolute overflow-hidden p-5 flex flex-col ${alignClass}${shadowClass}${hoverClass}"`,
      `    style="left: ${leftPct}%; top: ${topPct}%; width: ${widthPct}%; height: ${heightPct}%; ${bgStyle} ${borderStyle} ${radiusStyle} color: ${card.style.textColorHex}; font-family: ${escapeXml(fontSpec.bodyFamily)};${motionStyle}"`,
      `  >`,
      ...slideshowHtml,
      ...(slideshowHtml.length > 0 ? [`    <div class="relative z-10 flex flex-col w-full h-full justify-end">`] : []),
      ...innerHtml,
      ...(slideshowHtml.length > 0 ? [`    </div>`] : []),
      `  </div>`,
    ].join('\n');
  });

  const responsiveRules = [
    `  @media (max-width: 767px) {`,
    `    .mosaika-bento { aspect-ratio: auto !important; display: grid !important; grid-template-columns: 1fr; gap: 14px; padding: 16px; }`,
    `    .mosaika-tile { position: relative !important; left: auto !important; top: auto !important; width: 100% !important; height: auto !important; min-height: 150px; }`,
    `  }`,
  ];

  const keyframesBlock =
    hasMotion && activeAnimation
      ? [
          `  @keyframes mosaika-enter {`,
          activeAnimation.preset === 'rise-stagger'
            ? `    from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); }`
            : activeAnimation.preset === 'zoom-pop'
              ? `    from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: scale(1); }`
              : activeAnimation.preset === 'wipe-editorial'
                ? `    from { opacity: 0; clip-path: inset(0 100% 0 0); } to { opacity: 1; clip-path: inset(0 0 0 0); }`
                : `    from { opacity: 0; } to { opacity: 1; }`,
          `  }`,
        ]
      : [];

  const hasSlideshowCard = snapshot.cards.some(
    (c) => (c.images?.length ?? 0) >= 2 && c.blockType !== 'mockup'
  );
  const slideshowScript = hasSlideshowCard
    ? [
        `<script>`,
        `  document.querySelectorAll('.mosaika-slideshow').forEach((el) => {`,
        `    const imgs = el.querySelectorAll('img');`,
        `    if (imgs.length < 2) return;`,
        `    let idx = 0;`,
        `    setInterval(() => {`,
        `      imgs[idx].style.opacity = '0';`,
        `      idx = (idx + 1) % imgs.length;`,
        `      imgs[idx].style.opacity = '1';`,
        `    }, Number(el.getAttribute('data-interval')) || 3200);`,
        `  });`,
        `</script>`,
      ]
    : [];

  return [
    `<!-- Generated by Mosaika Studio (${w}×${h}) · Responsive Desktop + Mobile -->`,
    `<style>`,
    ...responsiveRules,
    ...keyframesBlock,
    `</style>`,
    `<section`,
    `  class="mosaika-bento relative w-full mx-auto overflow-hidden"`,
    `  style="max-width: ${w}px; aspect-ratio: ${w} / ${h}; ${sectionBgCss}"`,
    `>`,
    ...cardBlocks,
    `</section>`,
    ...slideshowScript,
  ].join('\n');
}

/**
 * Wave 4 (#14): Drop-in React + TypeScript + Framer Motion component exporter.
 * Uses a responsive 12-column CSS Grid (grid-cols-1 md:grid-cols-12) with staggered spring motion
 * and hover micro-interactions matching the Studio's active Hover FX setting.
 */
export function exportToReactFramerMotion(snapshot: StudioSnapshot): string {
  const { canvasWidth: w, canvasHeight: h, canvasBgHex, cards, backdrop, hoverMode } = snapshot;
  const isDarkBg = canvasBgHex.toLowerCase() === '#0d0f0f' || canvasBgHex.toLowerCase() === '#090a0d';
  const palette = computeBackdropPalette(snapshot.brandAccentHex, isDarkBg);
  const fontSpec = getFontPairing(snapshot.fontPairing);
  const spans = computeResponsiveGridSpans(snapshot);
  const spanMap = new Map(spans.map((s) => [s.cardId, s]));

  const containerBg =
    backdrop === 'aurora'
      ? `radial-gradient(circle at 18% 18%, ${palette.blobA}77 0%, transparent 55%), radial-gradient(circle at 84% 24%, ${palette.blobB}70 0%, transparent 52%), radial-gradient(circle at 55% 88%, ${palette.blobC}66 0%, transparent 55%), ${palette.baseBg}`
      : backdrop === 'dusk'
        ? `linear-gradient(135deg, ${isDarkBg ? '#0B0F1A, #131826, #1C1628' : '#FDFBF7, #F3F4F8, #EBF0F9'})`
        : canvasBgHex;

  const hoverProp =
    hoverMode === 'lift'
      ? `whileHover={{ y: -5, transition: { duration: 0.2 } }}`
      : hoverMode === 'tilt'
        ? `whileHover={{ scale: 1.015, rotate: -0.4, transition: { duration: 0.2 } }}`
        : hoverMode === 'spotlight'
          ? `whileHover={{ scale: 1.01, boxShadow: '0 20px 44px rgba(15,23,42,0.14)' }}`
          : '';

  const jsxCards = cards.map((card, idx) => {
    const sp = spanMap.get(card.id);
    const colSpan = sp ? Math.min(12, Math.max(1, sp.colSpan)) : 6;
    const rowSpan = sp ? Math.min(6, Math.max(1, sp.rowSpan)) : 2;
    const radiusPx = Math.round(card.cornerAdjustment * Math.min(card.rect.width, card.rect.height));
    const isGlass = card.surfaceTreatment === 'glass';
    const cardBg = isGlass
      ? isDarkBg
        ? 'rgba(20, 22, 29, 0.48)'
        : 'rgba(255, 255, 255, 0.62)'
      : card.style.fillHex ?? '#FFFFFF';

    let bodyJsx: string;
    if (card.blockType === 'kpi') {
      const kpi = parseKpiBlock(card.text.trim() || card.contentHint || '');
      bodyJsx = [
        `          <div className="flex items-center gap-2">`,
        `            <span className="text-4xl font-bold tracking-tight tabular-nums">${escapeXml(kpi.value)}</span>`,
        kpi.delta
          ? `            <span className="text-xs font-semibold px-2 py-0.5 rounded-full border border-current opacity-85">${escapeXml(kpi.delta)}</span>`
          : '',
        `          </div>`,
        kpi.label ? `          <p className="mt-2 text-xs font-medium opacity-80">${escapeXml(kpi.label)}</p>` : '',
      ]
        .filter(Boolean)
        .join('\n');
    } else if (card.blockType === 'checklist') {
      const list = parseChecklistBlock(card.text.trim());
      bodyJsx = [
        `          <h3 className="text-sm font-semibold">${escapeXml(list.title)}</h3>`,
        `          <ul className="mt-2 space-y-1 text-xs opacity-85">`,
        ...list.items.map((item) => `            <li>✓ ${escapeXml(item)}</li>`),
        `          </ul>`,
      ].join('\n');
    } else if (card.blockType === 'code') {
      const code = parseCodeBlock(card.text.trim());
      bodyJsx = [
        `          <h3 className="text-sm font-semibold">${escapeXml(code.title)}</h3>`,
        `          <pre className="mt-2 rounded-xl bg-zinc-950 text-zinc-100 p-3 text-xs font-mono overflow-x-auto">`,
        `            <code>{"${escapeTsxString(code.lines.join('\n'))}"}</code>`,
        `          </pre>`,
      ].join('\n');
    } else if (card.blockType === 'chart') {
      const ch = parseChartBlock(card.text.trim());
      const variant = resolveChartVariant(card.widgetVariant);
      bodyJsx = [
        `          <div className="flex items-baseline justify-between gap-2">`,
        `            <h3 className="text-sm font-semibold">${escapeXml(ch.title)}</h3>`,
        ch.delta ? `            <span className="text-xs font-semibold opacity-75">${escapeXml(ch.delta)}</span>` : '',
        `          </div>`,
        `          ${buildInlineChartSvg(ch.values, variant, snapshot.brandAccentHex, true)}`,
      ]
        .filter(Boolean)
        .join('\n');
    } else if (card.blockType === 'quote') {
      const q = parseQuoteBlock(card.text.trim());
      bodyJsx = [
        `          <blockquote className="text-lg italic leading-snug">“${escapeXml(q.quote)}”</blockquote>`,
        q.author ? `          <p className="mt-2 text-xs font-semibold opacity-70">— ${escapeXml(q.author)}</p>` : '',
      ]
        .filter(Boolean)
        .join('\n');
    } else if (card.blockType === 'proof') {
      const proof = parseProofBlock(card.text.trim());
      bodyJsx = [
        `          <div className="text-amber-500 text-xs font-semibold">★★★★★ <span className="opacity-80 text-current">${escapeXml(proof.rating)}</span></div>`,
        `          <h3 className="mt-2 text-base font-semibold">${escapeXml(proof.headline)}</h3>`,
        `          <p className="mt-1 text-xs opacity-75">${escapeXml(proof.caption)}</p>`,
      ].join('\n');
    } else if (card.blockType === 'qr') {
      const qr = parseQrBlock(card.text.trim());
      bodyJsx = [
        `          <div className="flex items-center gap-3">`,
        `            ${buildInlineQrSvg(qr.url, true)}`,
        `            <div>`,
        `              <h3 className="text-sm font-semibold">${escapeXml(qr.caption)}</h3>`,
        `              <p className="mt-1 text-xs font-mono opacity-70 break-all">${escapeXml(qr.url)}</p>`,
        `            </div>`,
        `          </div>`,
      ].join('\n');
    } else if (card.blockType === 'compare') {
      const cmp = parseCompareBlock(card.text.trim());
      const maxVal = Math.max(1, ...cmp.rows.map((r) => r.value));
      bodyJsx = [
        `          <h3 className="text-sm font-semibold">${escapeXml(cmp.title)}</h3>`,
        `          <div className="mt-3 space-y-2.5 w-full">`,
        ...cmp.rows.map((r, i) => {
          const pct = Math.max(6, Math.min(100, Math.round((r.value / maxVal) * 100)));
          return `            <div><div className="flex justify-between text-xs mb-1"><span>${escapeXml(r.label)}</span><span className="font-mono opacity-80">${escapeXml(r.display)}</span></div><div className="w-full h-2 rounded-full bg-current/15 overflow-hidden"><div className="h-full rounded-full" style={{ width: "${pct}%", backgroundColor: "${i === 0 ? snapshot.brandAccentHex : 'currentColor'}", opacity: ${i === 0 ? 1 : 0.35} }} /></div></div>`;
        }),
        `          </div>`,
      ].join('\n');
    } else if (card.blockType === 'tags') {
      const parsed = parseTagsBlock(card.text.trim());
      bodyJsx = [
        `          <h3 className="text-sm font-semibold">${escapeXml(parsed.title)}</h3>`,
        `          <div className="mt-3 flex flex-wrap gap-1.5">`,
        ...parsed.tags.map((t, i) =>
          i === 0
            ? `            <span className="px-2.5 py-1 rounded-full text-xs font-medium text-white" style={{ backgroundColor: "${snapshot.brandAccentHex}" }}>${escapeXml(t)}</span>`
            : `            <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-current/10">${escapeXml(t)}</span>`
        ),
        `          </div>`,
      ].join('\n');
    } else if (card.blockType === 'mockup') {
      const device = resolveMockupDevice(card.widgetVariant);
      const mLines = (card.text.trim() || 'Product Preview').split(/\r?\n/);
      const title = escapeXml(mLines[0] ?? 'Product Preview');
      const subtitle = mLines.slice(1).map(escapeXml).join(' ');
      const bezelClass =
        device === 'iphone'
          ? 'mx-auto w-3/4 rounded-t-[26px] border-4 border-zinc-900 bg-zinc-900 pt-3 px-1.5'
          : device === 'macbook'
            ? 'mx-auto w-11/12 rounded-t-xl border-4 border-zinc-900 bg-zinc-900 p-1.5'
            : 'mx-auto w-full rounded-t-xl border border-zinc-800 bg-zinc-900 pt-2 px-1.5';
      bodyJsx = [
        `          <h3 className="text-sm font-semibold leading-tight">${title}</h3>`,
        subtitle ? `          <p className="mt-1 text-xs opacity-75">${subtitle}</p>` : '',
        `          <div className="mt-3 ${bezelClass}" data-device="${device}">`,
        `            <div className="h-28 rounded-t-lg bg-white/95 flex items-center justify-center text-[11px] font-mono text-zinc-400">${device.toUpperCase()} PREVIEW</div>`,
        `          </div>`,
      ]
        .filter(Boolean)
        .join('\n');
    } else if (card.blockType === 'palette') {
      const pLines = card.text.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const title = escapeXml(pLines[0] ?? 'Color System');
      const swatches = pLines.slice(1).map((ln) => {
        const [lbl, rawHex] = ln.split('|').map((s) => s.trim());
        const m = (rawHex || ln).match(/#[0-9a-fA-F]{6}/);
        return { label: escapeXml(lbl || (m ? m[0] : 'Color')), hex: m ? m[0].toUpperCase() : snapshot.brandAccentHex };
      }).slice(0, 5);
      bodyJsx = [
        `          <h3 className="text-sm font-semibold">${title}</h3>`,
        `          <div className="mt-3 grid gap-2 flex-1" style={{ gridTemplateColumns: "repeat(${Math.max(1, swatches.length)}, minmax(0, 1fr))" }}>`,
        ...swatches.map(
          (sw) =>
            `            <div className="flex flex-col gap-1"><div className="flex-1 min-h-[48px] rounded-lg border border-black/10" style={{ backgroundColor: "${sw.hex}" }} /><span className="text-[10px] font-semibold">${sw.label}</span><span className="text-[9px] font-mono opacity-65">${sw.hex}</span></div>`
        ),
        `          </div>`,
      ].join('\n');
    } else if (card.blockType === 'typography') {
      const tLines = card.text.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      bodyJsx = [
        `          <div className="flex items-baseline justify-between"><h3 className="text-sm font-semibold">${escapeXml(tLines[0] ?? 'Typography')}</h3><span className="text-[10px] font-mono opacity-65">${escapeXml(tLines[1] ?? fontSpec.label)}</span></div>`,
        `          <div className="my-2 text-5xl font-bold tracking-tight" style={{ color: "${snapshot.brandAccentHex}" }}>${escapeXml(tLines[2] ?? 'Aa Bb Cc')}</div>`,
        `          <p className="text-[11px] font-mono opacity-70">${escapeXml(tLines[3] ?? 'Display 48 · Headline 24 · Body 15')}</p>`,
      ].join('\n');
    } else if (card.blockType === 'logo') {
      const lLines = card.text.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const title = escapeXml(lLines[0] ?? 'Brand Mark');
      bodyJsx = [
        `          <div className="flex-1 min-h-[72px] rounded-xl border border-dashed border-current/30 flex items-center justify-center p-4">`,
        `            <span className="text-lg font-bold tracking-tight">${title}</span>`,
        `          </div>`,
        `          <div className="mt-2 flex items-center justify-between text-[11px] opacity-75"><strong>${title}</strong><span className="font-mono text-[10px]">${escapeXml(lLines[1] ?? '1× Clear-Space')}</span></div>`,
      ].join('\n');
    } else {
      const lines = (card.text.trim() || card.shapeName).split(/\r?\n/);
      const title = escapeXml(lines[0] ?? '');
      const body = lines.slice(1).map(escapeXml).join(' ');
      bodyJsx = [
        `          <h3 className="${card.role === 'hero' ? 'text-2xl' : 'text-base'} font-semibold tracking-tight leading-tight">${title}</h3>`,
        body ? `          <p className="mt-2 text-xs opacity-80 leading-relaxed">${body}</p>` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    const kickerJsx = card.kicker?.trim()
      ? `          <span className="text-[10px] font-semibold uppercase tracking-widest opacity-70 mb-1.5">${escapeXml(card.kicker.trim())}</span>\n`
      : '';

    const gridPlacementStyle = sp
      ? `gridColumn: 'span ${colSpan} / span ${colSpan}', gridRow: 'span ${rowSpan} / span ${rowSpan}', `
      : '';

    // Emit Stage keyframe initial/animate props when card has Stage keyframes!
    let motionPropsLines: string[];
    if (snapshot.studioMode === 'stage' && card.keyframes && card.keyframes.length >= 2) {
      const sortedKf = [...card.keyframes].sort((a, b) => a.timeSec - b.timeSec);
      const k0 = sortedKf[0]!;
      const k1 = sortedKf[1]!;
      const dx = Math.round(k0.x - k1.x);
      const dy = Math.round(k0.y - k1.y);
      const delay = Math.max(0, Number(k0.timeSec.toFixed(2)));
      const dur = Math.max(0.25, Number((k1.timeSec - k0.timeSec).toFixed(2)));
      const easeProp =
        k1.easing === 'linear'
          ? `"linear"`
          : k1.easing === 'ease-in'
            ? `"easeIn"`
            : k1.easing === 'ease-in-out'
              ? `"easeInOut"`
              : k1.easing === 'spring'
                ? `[0.34, 1.56, 0.64, 1]`
                : `[0.22, 1, 0.36, 1]`;
      motionPropsLines = [
        `          initial={{ x: ${dx}, y: ${dy}, opacity: ${k0.opacity}, scale: ${k0.scale} }}`,
        `          animate={{ x: 0, y: 0, opacity: ${k1.opacity}, scale: ${k1.scale} }}`,
        `          transition={{ delay: ${delay}, duration: ${dur}, ease: ${easeProp} }}`,
      ];
    } else {
      motionPropsLines = [
        `          variants={itemVariants}`,
        `          custom={${idx}}`,
      ];
    }

    return [
      `        <motion.div`,
      `          key="${card.slotId}"`,
      ...motionPropsLines,
      hoverProp ? `          ${hoverProp}` : null,
      `          className="col-span-1 md:col-span-${colSpan} md:row-span-${rowSpan} relative overflow-hidden p-6 flex flex-col justify-between${isGlass ? ' backdrop-blur-xl' : ''}"`,
      `          style={{`,
      `            ${gridPlacementStyle}background: "${cardBg}",`,
      `            color: "${card.style.textColorHex}",`,
      `            borderRadius: ${radiusPx},`,
      `            border: "1px solid ${isGlass ? (isDarkBg ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.88)') : 'rgba(15,23,42,0.08)'}",`,
      `          }}`,
      `        >`,
      `${kickerJsx}${bodyJsx}`,
      `        </motion.div>`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');
  });

  return [
    `import { motion } from 'framer-motion';`,
    ``,
    `const itemVariants = {`,
    `  hidden: { opacity: 0, y: 20, scale: 0.98 },`,
    `  visible: (i: number) => ({`,
    `    opacity: 1,`,
    `    y: 0,`,
    `    scale: 1,`,
    `    transition: {`,
    `      delay: i * 0.08,`,
    `      duration: 0.45,`,
    `      ease: [0.22, 1, 0.36, 1],`,
    `    },`,
    `  }),`,
    `};`,
    ``,
    `/**`,
    ` * Generated by Mosaika Studio (${w}×${h})`,
    ` * Responsive 12-column Bento Grid with Framer Motion entrance & Hover FX.`,
    ` */`,
    `export function MosaikaBento() {`,
    `  return (`,
    `    <section`,
    `      className="w-full mx-auto p-6 md:p-10 rounded-3xl overflow-hidden"`,
    `      style={{`,
    `        maxWidth: ${w},`,
    `        background: "${containerBg}",`,
    `        fontFamily: "${escapeTsxString(fontSpec.bodyFamily)}",`,
    `      }}`,
    `    >`,
    `      <motion.div`,
    `        initial="hidden"`,
    `        whileInView="visible"`,
    `        viewport={{ once: true, amount: 0.2 }}`,
    `        className="grid grid-cols-1 md:grid-cols-12 auto-rows-[minmax(140px,auto)] gap-4"`,
    `      >`,
    ...jsxCards,
    `      </motion.div>`,
    `    </section>`,
    `  );`,
    `}`,
  ].join('\n');
}

/**
 * Wave 4 (#12): Generates a print-ready multi-page HTML document for Multi-Slide Carousel PDF export.
 */
export function exportDeckToPrintHtml(snapshots: readonly StudioSnapshot[]): string {
  const first = snapshots[0];
  const w = first?.canvasWidth ?? 1440;
  const h = first?.canvasHeight ?? 900;
  const pages = snapshots.map(
    (snap, idx) =>
      `  <section class="slide-page" aria-label="Slide ${idx + 1}">\n${exportToSvg(snap)}\n  </section>`
  );

  return [
    `<!DOCTYPE html>`,
    `<html lang="en">`,
    `<head>`,
    `  <meta charset="utf-8" />`,
    `  <title>Mosaika Deck (${snapshots.length} Slides)</title>`,
    `  <style>`,
    `    @page { size: ${w}px ${h}px; margin: 0; }`,
    `    * { box-sizing: border-box; margin: 0; padding: 0; }`,
    `    body { background: #111; }`,
    `    .slide-page { width: ${w}px; height: ${h}px; page-break-after: always; break-after: page; overflow: hidden; }`,
    `    .slide-page:last-child { page-break-after: auto; break-after: auto; }`,
    `    .slide-page svg { display: block; width: 100%; height: 100%; }`,
    `  </style>`,
    `</head>`,
    `<body>`,
    ...pages,
    `</body>`,
    `</html>`,
  ].join('\n');
}

/**
 * Renders the standalone SVG to a crisp 1x/2x/3x Retina PNG Blob in the browser.
 */
export async function exportToPngBlob(snapshot: StudioSnapshot, scale = 2): Promise<Blob> {
  const svgString = exportToSvg(snapshot);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize SVG to PNG.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(snapshot.canvasWidth * scale);
    canvas.height = Math.round(snapshot.canvasHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, snapshot.canvasWidth, snapshot.canvasHeight);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    );
    if (!pngBlob) throw new Error('Failed to encode PNG.');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * UTF-8 safe base64url encoding/decoding for zero-backend shareable URLs (#mosaika=...).
 */
export function encodeSharePayload(payload: ShareableStudioPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeSharePayload(encoded: string): ShareableStudioPayload | null {
  try {
    const clean = encoded.replace(/^#?mosaika=/, '').trim();
    if (!clean) return null;
    const padLen = (4 - (clean.length % 4)) % 4;
    const base64 = clean.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<ShareableStudioPayload>;
    if (!parsed.state || typeof parsed.w !== 'number' || typeof parsed.h !== 'number') {
      return null;
    }
    return parsed as ShareableStudioPayload;
  } catch {
    return null;
  }
}

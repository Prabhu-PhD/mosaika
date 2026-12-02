import { Film, ImagePlus, Layers, Upload } from 'lucide-react';
import { parseChecklistBlock, parseKpiBlock } from '../cardBlocks.js';
import type { StudioCard } from '../studioHost.js';
import type { FontPairingSpec } from '../visualCraft.js';
import {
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
} from '../widgets.js';

export interface CardWidgetContentProps {
  card: StudioCard;
  brandAccentHex: string;
  headlineSize: number;
  align: 'tl' | 'bl' | 'center' | 'split';
  fontSpec: FontPairingSpec;
  morphPulse?: number;
  onPickMedia?: (kind: 'image' | 'video') => void;
}

export function CardWidgetContent({
  card,
  brandAccentHex,
  headlineSize,
  align,
  fontSpec,
  morphPulse = 0,
  onPickMedia,
}: CardWidgetContentProps) {
  const trimmed = card.text.trim();
  const blockType = card.blockType ?? 'text';
  const accentColor = card.role === 'hero' ? card.style.textColorHex : brandAccentHex;

  if (blockType === 'image') {
    const hasImg = Boolean(card.imageDataUrl || (card.images && card.images.length > 0));
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    const title = lines[0] ?? 'Image Placeholder';
    const sub = lines.slice(1).join(' ');
    if (!hasImg) {
      return (
        <div className="flex flex-col justify-between flex-1 w-full h-full gap-2">
          <button
            type="button"
            data-testid={`placeholder-pick-image-${card.slotId}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onPickMedia?.('image');
            }}
            className="flex-1 w-full rounded-xl flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer transition-colors hover:bg-black/5"
            style={{
              border: `1.5px dashed ${card.role === 'hero' ? 'rgba(255,255,255,0.42)' : 'rgba(128,128,128,0.38)'}`,
              backgroundColor: card.role === 'hero' ? 'rgba(255,255,255,0.08)' : 'rgba(128,128,128,0.04)',
            }}
          >
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: card.role === 'hero' ? 'rgba(255,255,255,0.18)' : `${brandAccentHex}18`,
                color: accentColor,
              }}
            >
              <ImagePlus className="w-5 h-5" />
            </span>
            <span className="text-[13px] font-semibold">Click to add image</span>
            <span className="text-[10.5px] opacity-60">PNG, JPG, WebP, or SVG · Drag &amp; drop</span>
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-col justify-end flex-1 w-full">
        {title && title !== 'Visual Highlight' && (
          <div
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${Math.max(15, Math.round(headlineSize * 0.85))}px`,
              fontWeight: fontSpec.headingWeight,
              textShadow: '0 2px 10px rgba(0,0,0,0.4)',
            }}
          >
            {title}
          </div>
        )}
        {sub && !sub.startsWith('Click to add') && (
          <div
            style={{
              marginTop: '3px',
              fontSize: `${Math.max(11, Math.round(headlineSize * 0.5))}px`,
              opacity: 0.85,
              textShadow: '0 1px 6px rgba(0,0,0,0.4)',
            }}
          >
            {sub}
          </div>
        )}
      </div>
    );
  }

  if (blockType === 'video') {
    const hasVideo = Boolean(card.videoUrl);
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    const title = lines[0] ?? 'Video Placeholder';
    const sub = lines.slice(1).join(' ');
    if (!hasVideo) {
      return (
        <div className="flex flex-col justify-between flex-1 w-full h-full gap-2">
          <button
            type="button"
            data-testid={`placeholder-pick-video-${card.slotId}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onPickMedia?.('video');
            }}
            className="flex-1 w-full rounded-xl flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer transition-colors hover:bg-black/5"
            style={{
              border: `1.5px dashed ${card.role === 'hero' ? 'rgba(255,255,255,0.42)' : 'rgba(128,128,128,0.38)'}`,
              backgroundColor: card.role === 'hero' ? 'rgba(255,255,255,0.08)' : 'rgba(128,128,128,0.04)',
            }}
          >
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: card.role === 'hero' ? 'rgba(255,255,255,0.18)' : `${brandAccentHex}18`,
                color: accentColor,
              }}
            >
              <Film className="w-5 h-5" />
            </span>
            <span className="text-[13px] font-semibold">Click to add video</span>
            <span className="text-[10.5px] opacity-60">Looping MP4, WebM, or MOV · Drag &amp; drop</span>
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-col justify-end flex-1 w-full">
        {title && title !== 'Motion Clip' && (
          <div
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${Math.max(15, Math.round(headlineSize * 0.85))}px`,
              fontWeight: fontSpec.headingWeight,
              textShadow: '0 2px 10px rgba(0,0,0,0.45)',
            }}
          >
            {title}
          </div>
        )}
        {sub && !sub.startsWith('Click to add') && (
          <div
            style={{
              marginTop: '3px',
              fontSize: `${Math.max(11, Math.round(headlineSize * 0.5))}px`,
              opacity: 0.85,
              textShadow: '0 1px 6px rgba(0,0,0,0.45)',
            }}
          >
            {sub}
          </div>
        )}
      </div>
    );
  }

  if (blockType === 'kpi' && trimmed.length > 0) {
    const kpi = parseKpiBlock(trimmed);
    const metricPx = Math.max(30, Math.min(64, Math.round(card.rect.width * 0.14)));
    return (
      <div className="flex flex-col justify-between flex-1 w-full">
        <div
          className={`flex items-center gap-2.5 flex-wrap ${
            align === 'center' ? 'justify-center' : 'justify-start'
          }`}
        >
          <span
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${metricPx}px`,
              lineHeight: 1.02,
              fontWeight: 700,
              letterSpacing: '-0.035em',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {kpi.value}
          </span>
          {kpi.delta && (
            <span
              style={{
                fontSize: `${Math.max(11, Math.round(headlineSize * 0.58))}px`,
                fontWeight: 600,
                padding: '3px 9px',
                borderRadius: '9999px',
                border: '1px solid currentColor',
                opacity: 0.85,
              }}
            >
              {kpi.delta}
            </span>
          )}
        </div>
        {kpi.label && (
          <div
            style={{
              marginTop: '10px',
              fontSize: `${Math.max(13, Math.round(headlineSize * 0.72))}px`,
              fontWeight: 500,
              opacity: 0.78,
            }}
          >
            {kpi.label}
          </div>
        )}
      </div>
    );
  }

  if (blockType === 'checklist' && trimmed.length > 0) {
    const list = parseChecklistBlock(trimmed);
    const itemPx = Math.max(12, Math.round(headlineSize * 0.64));
    return (
      <div className="flex flex-col w-full">
        <div
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${headlineSize}px`,
            lineHeight: 1.18,
            fontWeight: fontSpec.headingWeight,
            letterSpacing: fontSpec.letterSpacing,
          }}
        >
          {list.title}
        </div>
        <ul
          style={{
            marginTop: `${Math.max(8, Math.round(headlineSize * 0.42))}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            listStyle: 'none',
            padding: 0,
          }}
        >
          {list.items.map((item, idx) => (
            <li
              key={idx}
              style={{
                fontSize: `${itemPx}px`,
                lineHeight: 1.35,
                opacity: 0.84,
                display: 'flex',
                alignItems: 'baseline',
                gap: '8px',
              }}
            >
              <span style={{ fontWeight: 700, color: accentColor }}>✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (blockType === 'chart') {
    const chart = parseChartBlock(trimmed);
    const variant = resolveChartVariant(card.widgetVariant);
    const chartW = 260;
    const chartH = 92;

    if (variant === 'ring') {
      const rawPct = chart.values[chart.values.length - 1] ?? 78;
      const pct = Math.max(0, Math.min(100, rawPct));
      const radius = 36;
      const circ = 2 * Math.PI * radius;
      const dashOffset = circ * (1 - pct / 100);

      return (
        <div className="flex flex-col justify-between flex-1 w-full">
          <div className="flex items-center justify-between gap-2 w-full">
            <span
              style={{
                fontFamily: fontSpec.headingFamily,
                fontSize: `${headlineSize}px`,
                fontWeight: fontSpec.headingWeight,
                letterSpacing: fontSpec.letterSpacing,
              }}
            >
              {chart.title}
            </span>
            {chart.delta && (
              <span
                style={{
                  fontSize: `${Math.max(10, Math.round(headlineSize * 0.54))}px`,
                  fontWeight: 600,
                  opacity: 0.75,
                }}
              >
                {chart.delta}
              </span>
            )}
          </div>
          <div className="flex items-center justify-center flex-1 mt-2">
            <svg viewBox="0 0 96 96" className="w-24 h-24 max-h-full">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeWidth="9"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke={accentColor}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 48 48)"
              />
              <text
                x="48"
                y="53"
                textAnchor="middle"
                fill="currentColor"
                fontSize="20"
                fontWeight="700"
                fontFamily="Inter, sans-serif"
              >
                {Math.round(pct)}%
              </text>
            </svg>
          </div>
        </div>
      );
    }

    if (variant === 'bars') {
      const maxVal = Math.max(1, ...chart.values);
      const peakIdx = chart.values.indexOf(maxVal);
      const barGap = 8;
      const barW = Math.max(8, (chartW - barGap * (chart.values.length - 1)) / chart.values.length);

      return (
        <div className="flex flex-col justify-between flex-1 w-full">
          <div className="flex items-baseline justify-between gap-2 w-full">
            <span
              style={{
                fontFamily: fontSpec.headingFamily,
                fontSize: `${headlineSize}px`,
                fontWeight: fontSpec.headingWeight,
                letterSpacing: fontSpec.letterSpacing,
              }}
            >
              {chart.title}
            </span>
            {chart.delta && (
              <span
                style={{
                  fontSize: `${Math.max(10, Math.round(headlineSize * 0.55))}px`,
                  fontWeight: 600,
                  color: accentColor,
                }}
              >
                {chart.delta}
              </span>
            )}
          </div>
          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full flex-1 mt-3" preserveAspectRatio="none">
            {chart.values.map((val, i) => {
              const h = Math.max(8, (val / maxVal) * (chartH - 8));
              const x = i * (barW + barGap);
              const y = chartH - h;
              const isPeak = i === peakIdx;
              return (
                <rect
                  key={i}
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={4}
                  fill={isPeak ? accentColor : 'currentColor'}
                  fillOpacity={isPeak ? 0.95 : 0.22}
                />
              );
            })}
          </svg>
        </div>
      );
    }

    // Default: Smooth Area Sparkline
    const { linePath, areaPath, points } = computeSparklineGeometry(chart.values, chartW, chartH);
    const lastPt = points[points.length - 1]!;
    const areaGradId = `spark-area-${card.id}`;

    return (
      <div className="flex flex-col justify-between flex-1 w-full">
        <div className="flex items-baseline justify-between gap-2 w-full">
          <span
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${headlineSize}px`,
              fontWeight: fontSpec.headingWeight,
              letterSpacing: fontSpec.letterSpacing,
            }}
          >
            {chart.title}
          </span>
          {chart.delta && (
            <span
              style={{
                fontSize: `${Math.max(10, Math.round(headlineSize * 0.55))}px`,
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(128,128,128,0.12)',
              }}
            >
              {chart.delta}
            </span>
          )}
        </div>
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full flex-1 mt-3 overflow-visible">
          <defs>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.34" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${areaGradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={accentColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={lastPt.x} cy={lastPt.y} r="5" fill={accentColor} stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      </div>
    );
  }

  if (blockType === 'mockup') {
    const device = resolveMockupDevice(card.widgetVariant);
    const lines = trimmed.split(/\r?\n/);
    const title = lines[0] || 'Product Preview';
    const sub = lines.slice(1).join(' ');

    const ScreenFallback = (
      <button
        type="button"
        data-testid={`placeholder-pick-mockup-${card.slotId}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onPickMedia?.('image');
        }}
        className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center cursor-pointer transition-colors hover:bg-black/5"
        style={{
          backgroundColor: 'rgba(128,128,128,0.04)',
          color: '#18181B',
        }}
      >
        <Upload className="w-4 h-4 opacity-70" style={{ color: brandAccentHex }} />
        <span className="text-[11px] font-semibold">Click to add screen</span>
      </button>
    );

    if (device === 'none') {
      return (
        <div className="flex flex-col justify-between flex-1 w-full h-full gap-2.5 overflow-hidden">
          {!card.imageDataUrl ? (
            <button
              type="button"
              data-testid={`placeholder-pick-mockup-${card.slotId}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onPickMedia?.('image');
              }}
              className="flex-1 w-full rounded-xl flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer transition-colors hover:bg-black/5"
              style={{
                border: `1.5px dashed ${card.role === 'hero' ? 'rgba(255,255,255,0.42)' : 'rgba(128,128,128,0.38)'}`,
                backgroundColor: card.role === 'hero' ? 'rgba(255,255,255,0.08)' : 'rgba(128,128,128,0.04)',
              }}
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: card.role === 'hero' ? 'rgba(255,255,255,0.18)' : `${brandAccentHex}18`,
                  color: accentColor,
                }}
              >
                <Layers className="w-5 h-5" />
              </span>
              <span className="text-[13px] font-semibold">Click to add mockup</span>
              <span className="text-[10.5px] opacity-60">
                Your own 3D render, PNG, SVG, or screenshot
              </span>
            </button>
          ) : (
            <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
              <img
                src={card.imageDataUrl}
                alt={title}
                className="max-w-full max-h-full rounded-lg"
                style={{
                  objectFit: card.mediaFit === 'cover' ? 'cover' : 'contain',
                  objectPosition: `${card.mediaFocalX ?? 50}% ${card.mediaFocalY ?? 50}%`,
                }}
              />
            </div>
          )}
          {title && title !== 'Product Showcase' && (
            <div
              className="shrink-0"
              style={{
                fontFamily: fontSpec.headingFamily,
                fontSize: `${Math.max(13, Math.round(headlineSize * 0.72))}px`,
                fontWeight: fontSpec.headingWeight,
              }}
            >
              {title}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col justify-between flex-1 w-full h-full overflow-hidden">
        <div>
          <div
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${headlineSize}px`,
              lineHeight: 1.15,
              fontWeight: fontSpec.headingWeight,
              letterSpacing: fontSpec.letterSpacing,
            }}
          >
            {title}
          </div>
          {sub && (
            <div
              style={{
                marginTop: '4px',
                fontSize: `${Math.max(11, Math.round(headlineSize * 0.55))}px`,
                opacity: 0.72,
                lineHeight: 1.35,
              }}
            >
              {sub}
            </div>
          )}
        </div>

        {/* Device Bezel bleeding gracefully off the bottom edge */}
        <div className="mt-3 flex-1 min-h-0 flex items-end justify-center w-full -mb-6">
          {device === 'iphone' ? (
            <div
              className="w-[74%] max-w-[240px] h-full min-h-[110px] rounded-t-[26px] p-[7px] pb-0 flex flex-col shadow-xl"
              style={{
                backgroundColor: '#18181B',
                border: '1px solid rgba(255,255,255,0.22)',
              }}
            >
              <div className="w-16 h-3.5 mx-auto mb-1.5 rounded-full bg-black" />
              <div className="flex-1 w-full rounded-t-[18px] overflow-hidden bg-white">
                {card.imageDataUrl ? (
                  <img
                    src={card.imageDataUrl}
                    alt=""
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  ScreenFallback
                )}
              </div>
            </div>
          ) : device === 'macbook' ? (
            <div className="w-[92%] h-full min-h-[100px] flex flex-col items-center">
              <div
                className="w-[92%] flex-1 rounded-t-xl p-1.5 pb-0 flex flex-col shadow-lg"
                style={{ backgroundColor: '#18181B', border: '1px solid rgba(255,255,255,0.2)' }}
              >
                <div className="flex-1 w-full rounded-t-md overflow-hidden bg-white">
                  {card.imageDataUrl ? (
                    <img
                      src={card.imageDataUrl}
                      alt=""
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    ScreenFallback
                  )}
                </div>
              </div>
              <div className="w-full h-3 rounded-b-lg bg-zinc-400/80 border-t border-white/40" />
            </div>
          ) : (
            <div
              className="w-full h-full min-h-[100px] rounded-t-xl overflow-hidden flex flex-col shadow-lg"
              style={{
                backgroundColor: '#18181B',
                border: '1px solid rgba(255,255,255,0.16)',
              }}
            >
              <div className="h-6 px-2.5 flex items-center gap-1.5 bg-zinc-900/95 shrink-0">
                <span className="w-2 h-2 rounded-full bg-rose-400/90" />
                <span className="w-2 h-2 rounded-full bg-amber-400/90" />
                <span className="w-2 h-2 rounded-full bg-emerald-400/90" />
                <span className="ml-2 h-3 flex-1 max-w-[140px] rounded-full bg-white/10" />
              </div>
              <div className="flex-1 w-full bg-white overflow-hidden">
                {card.imageDataUrl ? (
                  <img
                    src={card.imageDataUrl}
                    alt=""
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  ScreenFallback
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (blockType === 'code') {
    const code = parseCodeBlock(trimmed);
    const codePx = Math.max(11, Math.min(15, Math.round(headlineSize * 0.62)));
    return (
      <div className="flex flex-col justify-between flex-1 w-full h-full">
        <div
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${headlineSize}px`,
            fontWeight: fontSpec.headingWeight,
            letterSpacing: fontSpec.letterSpacing,
          }}
        >
          {code.title}
        </div>
        <div
          className="mt-2.5 flex-1 rounded-xl p-3 flex flex-col gap-1.5 overflow-hidden"
          style={{
            backgroundColor: '#0D0F14',
            color: '#E4E4E7',
            border: '1px solid rgba(255,255,255,0.1)',
            fontFamily: "'JetBrains Mono', ui-monospace, monospace",
            fontSize: `${codePx}px`,
          }}
        >
          <div className="flex items-center gap-1.5 mb-1 opacity-80">
            <span className="w-2 h-2 rounded-full bg-rose-400" />
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
          {code.lines.map((line, i) => {
            const isComment = line.trim().startsWith('//') || line.trim().startsWith('#');
            return (
              <div
                key={i}
                className="truncate leading-snug"
                style={{ color: isComment ? '#71717A' : '#E4E4E7' }}
              >
                {!isComment && <span style={{ color: '#60A5FA', marginRight: '6px' }}>$</span>}
                <span>{line}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (blockType === 'quote') {
    const q = parseQuoteBlock(trimmed);
    const qPx = Math.max(14, Math.min(26, Math.round(headlineSize * 0.92)));
    return (
      <div className="flex flex-col justify-between flex-1 w-full">
        <div
          style={{
            fontFamily: "'Instrument Serif', Georgia, serif",
            fontSize: `${Math.round(qPx * 2.1)}px`,
            lineHeight: 0.7,
            color: accentColor,
            opacity: 0.65,
          }}
        >
          “
        </div>
        <blockquote
          style={{
            fontFamily: "'Instrument Serif', Georgia, serif",
            fontSize: `${qPx}px`,
            lineHeight: 1.3,
            margin: '6px 0',
          }}
        >
          {q.quote}
        </blockquote>
        {q.author && (
          <div
            style={{
              marginTop: '6px',
              fontSize: `${Math.max(11, Math.round(headlineSize * 0.54))}px`,
              fontWeight: 600,
              opacity: 0.72,
            }}
          >
            — {q.author}
          </div>
        )}
      </div>
    );
  }

  if (blockType === 'proof') {
    const proof = parseProofBlock(trimmed);
    const avatarColors = ['#18181B', brandAccentHex, '#059669', '#D97706', '#52525B'];
    return (
      <div className="flex flex-col justify-between flex-1 w-full">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center -space-x-2.5">
            {proof.initials.map((init, idx) => (
              <span
                key={idx}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold text-white border-2 border-white shadow-sm"
                style={{ backgroundColor: avatarColors[idx % avatarColors.length] }}
              >
                {init}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-[12px] font-semibold">
            <span style={{ color: '#F59E0B', letterSpacing: '1px' }}>★★★★★</span>
            <span className="opacity-80">{proof.rating}</span>
          </div>
        </div>
        <div className="mt-3">
          <div
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${headlineSize}px`,
              lineHeight: 1.15,
              fontWeight: fontSpec.headingWeight,
              letterSpacing: fontSpec.letterSpacing,
            }}
          >
            {proof.headline}
          </div>
          <div
            style={{
              marginTop: '4px',
              fontSize: `${Math.max(11, Math.round(headlineSize * 0.56))}px`,
              opacity: 0.76,
            }}
          >
            {proof.caption}
          </div>
        </div>
      </div>
    );
  }

  if (blockType === 'qr') {
    const qr = parseQrBlock(trimmed);
    const matrix = buildQrMatrix(qr.url);
    const n = matrix.length;
    const isWide = card.rect.width > card.rect.height * 1.25;

    return (
      <div
        className={`flex flex-1 w-full h-full gap-4 items-center ${
          isWide ? 'flex-row justify-between' : 'flex-col justify-center text-center'
        }`}
      >
        <div className="bg-white p-2.5 rounded-xl shadow-sm shrink-0 border border-black/5">
          <svg
            viewBox={`0 0 ${n} ${n}`}
            style={{
              width: `${Math.max(72, Math.min(132, Math.round(Math.min(card.rect.width, card.rect.height) * 0.48)))}px`,
              height: `${Math.max(72, Math.min(132, Math.round(Math.min(card.rect.width, card.rect.height) * 0.48)))}px`,
            }}
            shapeRendering="crispEdges"
          >
            {matrix.map((row, r) =>
              row.map((dark, c) =>
                dark ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111216" /> : null
              )
            )}
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <div
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${Math.max(14, Math.round(headlineSize * 0.85))}px`,
              fontWeight: fontSpec.headingWeight,
              lineHeight: 1.2,
            }}
          >
            {qr.caption}
          </div>
          <div
            className="mt-1 font-mono truncate opacity-65"
            style={{ fontSize: `${Math.max(10, Math.round(headlineSize * 0.46))}px` }}
          >
            {qr.url.replace(/^https?:\/\//, '')}
          </div>
        </div>
      </div>
    );
  }

  if (blockType === 'compare') {
    const cmp = parseCompareBlock(trimmed);
    const maxVal = Math.max(1, ...cmp.rows.map((r) => r.value));
    const labelPx = Math.max(11, Math.round(headlineSize * 0.56));
    return (
      <div className="flex flex-col justify-between flex-1 w-full gap-3">
        <div
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${headlineSize}px`,
            lineHeight: 1.15,
            fontWeight: fontSpec.headingWeight,
            letterSpacing: fontSpec.letterSpacing,
          }}
        >
          {cmp.title}
        </div>
        <div className="flex flex-col gap-2.5 w-full">
          {cmp.rows.map((row, idx) => {
            const pct = Math.max(6, Math.min(100, Math.round((row.value / maxVal) * 100)));
            const isLead = idx === 0;
            return (
              <div key={idx} className="w-full space-y-1">
                <div
                  className="flex items-baseline justify-between gap-2"
                  style={{ fontSize: `${labelPx}px`, fontWeight: isLead ? 650 : 500 }}
                >
                  <span className="truncate">{row.label}</span>
                  <span className="font-mono tabular-nums opacity-85 shrink-0">{row.display}</span>
                </div>
                <div
                  className="w-full rounded-full overflow-hidden"
                  style={{
                    height: `${Math.max(7, Math.round(headlineSize * 0.36))}px`,
                    backgroundColor: 'rgba(128,128,128,0.16)',
                  }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(6, Math.min(100, Math.round(pct * (morphPulse > 0 ? 0.72 + 0.28 * morphPulse : 1))))}%`,
                      backgroundColor: isLead ? accentColor : 'currentColor',
                      opacity: isLead ? 0.96 : 0.34,
                      transition: 'width 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (blockType === 'tags') {
    const parsed = parseTagsBlock(trimmed);
    const pillPx = Math.max(10, Math.min(13, Math.round(headlineSize * 0.48)));
    return (
      <div className="flex flex-col justify-between flex-1 w-full gap-2 overflow-hidden">
        <div
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${Math.min(headlineSize, 26)}px`,
            lineHeight: 1.14,
            fontWeight: fontSpec.headingWeight,
            letterSpacing: fontSpec.letterSpacing,
          }}
        >
          {parsed.title}
        </div>
        <div
          className={`flex flex-wrap gap-1 ${
            align === 'center' ? 'justify-center' : 'justify-start'
          }`}
        >
          {parsed.tags.map((tag, idx) => (
            <span
              key={idx}
              style={{
                fontSize: `${pillPx}px`,
                fontWeight: 550,
                padding: '3px 8px',
                borderRadius: '9999px',
                backgroundColor: idx === 0 ? accentColor : 'rgba(128,128,128,0.16)',
                color: idx === 0 ? '#FFFFFF' : 'inherit',
                border: idx === 0 ? 'none' : '1px solid rgba(128,128,128,0.20)',
                lineHeight: 1.25,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
        {parsed.caption && (
          <div style={{ fontSize: `${Math.max(10, Math.round(headlineSize * 0.48))}px`, opacity: 0.72 }}>
            {parsed.caption}
          </div>
        )}
      </div>
    );
  }

  if (blockType === 'slideshow') {
    const mediaCount = card.images?.length ?? (card.imageDataUrl ? 1 : 0);
    const lines = card.text.split(/\r?\n/);
    const title = lines[0] ?? 'Photo Slideshow';
    const sub = lines.slice(1).join(' ');
    if (mediaCount === 0) {
      return (
        <div className="flex flex-col items-center justify-center flex-1 w-full text-center gap-1.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'rgba(128,128,128,0.16)',
              border: '1px dashed currentColor',
            }}
          >
            <span className="text-[16px] leading-none opacity-85">+</span>
          </div>
          <div
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${Math.max(13, Math.round(headlineSize * 0.78))}px`,
              fontWeight: fontSpec.headingWeight,
              lineHeight: 1.15,
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: `${Math.max(10.5, Math.round(headlineSize * 0.48))}px`, opacity: 0.76, lineHeight: 1.3 }}>
            {sub || 'Upload 2+ photos in the Card panel for a seamless slideshow'}
          </div>
        </div>
      );
    }
    return (
      <div className="flex flex-col justify-end flex-1 w-full">
        <div
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${Math.max(15, Math.round(headlineSize * 0.88))}px`,
            fontWeight: fontSpec.headingWeight,
            lineHeight: 1.18,
            textShadow: '0 2px 10px rgba(0,0,0,0.45)',
          }}
        >
          {title}
        </div>
        {sub && (
          <div
            style={{
              marginTop: '4px',
              fontSize: `${Math.max(11, Math.round(headlineSize * 0.52))}px`,
              opacity: 0.86,
              textShadow: '0 1px 6px rgba(0,0,0,0.45)',
            }}
          >
            {sub}
          </div>
        )}
      </div>
    );
  }

  if (blockType === 'palette') {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const title = lines[0] ?? 'Color System';
    const swatches = lines
      .slice(1)
      .map((line) => {
        const [rawLabel, rawHex] = line.split('|').map((s) => s.trim());
        const hexMatch = (rawHex || line).match(/#[0-9a-fA-F]{6}/);
        const hex = hexMatch ? hexMatch[0].toUpperCase() : brandAccentHex;
        return { label: rawLabel || hex, hex };
      })
      .slice(0, 5);
    const displaySwatches =
      swatches.length > 0
        ? swatches
        : [
            { label: 'Primary', hex: brandAccentHex },
            { label: 'Surface', hex: '#F4F5F8' },
            { label: 'Ink', hex: '#111827' },
          ];
    return (
      <div className="flex flex-col justify-between flex-1 w-full h-full gap-2.5">
        <div
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${Math.max(15, Math.round(headlineSize * 0.85))}px`,
            fontWeight: fontSpec.headingWeight,
            letterSpacing: fontSpec.letterSpacing,
          }}
        >
          {title}
        </div>
        <div
          className="grid gap-2 flex-1 min-h-[78px]"
          style={{ gridTemplateColumns: `repeat(${displaySwatches.length}, minmax(0, 1fr))` }}
        >
          {displaySwatches.map((sw, idx) => (
            <div key={idx} className="flex flex-col gap-1 min-w-0">
              <div
                className="flex-1 rounded-xl shadow-inner min-h-[48px]"
                style={{
                  backgroundColor: sw.hex,
                  border: '1px solid rgba(128,128,128,0.22)',
                }}
              />
              <div className="text-[10px] font-semibold truncate">{sw.label}</div>
              <div className="text-[9.5px] font-mono opacity-65 truncate">{sw.hex}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (blockType === 'typography') {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const title = lines[0] ?? 'Typography';
    const fontName = lines[1] ?? fontSpec.label;
    const specimen = lines[2] ?? 'Aa Bb Cc';
    const scaleLine = lines[3] ?? 'Display 48 · Headline 24 · Body 15';
    return (
      <div className="flex flex-col justify-between flex-1 w-full h-full">
        <div className="flex items-baseline justify-between gap-2">
          <span
            style={{
              fontFamily: fontSpec.headingFamily,
              fontSize: `${Math.max(14, Math.round(headlineSize * 0.78))}px`,
              fontWeight: fontSpec.headingWeight,
            }}
          >
            {title}
          </span>
          <span className="text-[10px] font-mono opacity-65 truncate">{fontName}</span>
        </div>
        <div
          className="my-1 truncate"
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${Math.max(32, Math.min(64, Math.round(headlineSize * 2.1)))}px`,
            fontWeight: fontSpec.headingWeight,
            letterSpacing: fontSpec.letterSpacing,
            lineHeight: 1.05,
            color: accentColor,
          }}
        >
          {specimen}
        </div>
        <div className="space-y-1">
          <div className="text-[11px] font-mono opacity-70 truncate">{scaleLine}</div>
          <div className="text-[10px] opacity-55 tracking-wide truncate">
            ABCDEFGHIJKLMNOPQRSTUVWXYZ · 0123456789
          </div>
        </div>
      </div>
    );
  }

  if (blockType === 'logo') {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const brandTitle = lines[0] ?? 'Brand Mark';
    const subLine = lines[1] ?? 'Clear-Space 1× Grid';
    const monogram = brandTitle
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    return (
      <div className="flex flex-col justify-between flex-1 w-full h-full gap-2">
        <div
          onPointerDown={(e) => {
            if (!card.imageDataUrl && onPickMedia) e.stopPropagation();
          }}
          onClick={(e) => {
            if (!card.imageDataUrl && onPickMedia) {
              e.stopPropagation();
              onPickMedia('image');
            }
          }}
          className={`flex-1 rounded-xl relative flex items-center justify-center p-4 overflow-hidden min-h-[84px] ${
            !card.imageDataUrl && onPickMedia ? 'cursor-pointer hover:opacity-90' : ''
          }`}
          style={{
            border: '1.5px dashed rgba(128,128,128,0.34)',
            backgroundImage:
              'linear-gradient(to right, rgba(128,128,128,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,128,128,0.08) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          title={!card.imageDataUrl && onPickMedia ? 'Click to upload your logo PNG or SVG' : undefined}
        >
          <span className="absolute top-1.5 left-2 text-[9px] font-mono opacity-55">1×</span>
          <span className="absolute bottom-1.5 right-2 text-[9px] font-mono opacity-55">1×</span>
          {card.imageDataUrl ? (
            <img
              src={card.imageDataUrl}
              alt={brandTitle}
              className="max-w-[78%] max-h-[78%] object-contain"
            />
          ) : (
            <div className="flex items-center gap-2.5">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-[18px] shadow-md shrink-0"
                style={{ backgroundColor: brandAccentHex, color: '#FFFFFF' }}
              >
                {monogram || 'M'}
              </div>
              <span
                style={{
                  fontFamily: fontSpec.headingFamily,
                  fontSize: `${Math.max(16, Math.round(headlineSize * 0.9))}px`,
                  fontWeight: fontSpec.headingWeight,
                  letterSpacing: fontSpec.letterSpacing,
                }}
              >
                {brandTitle}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-[10.5px] opacity-75">
          <span className="font-semibold truncate">{brandTitle}</span>
          <span className="font-mono text-[9.5px] opacity-80 truncate">{subLine}</span>
        </div>
      </div>
    );
  }

  // Default: Text Block
  if (trimmed.length > 0) {
    const lines = card.text.split(/\r?\n/);
    const firstLine = lines[0] ?? '';
    const restLines = lines.slice(1).join('\n');
    return (
      <div className="w-full">
        <div
          style={{
            fontFamily: fontSpec.headingFamily,
            fontSize: `${headlineSize}px`,
            lineHeight: 1.15,
            fontWeight: fontSpec.headingWeight,
            letterSpacing: fontSpec.letterSpacing,
          }}
        >
          {firstLine}
        </div>
        {restLines && (
          <div
            style={{
              marginTop: `${Math.max(8, Math.round(headlineSize * 0.34))}px`,
              fontSize: `${Math.max(13, Math.round(headlineSize * 0.56))}px`,
              lineHeight: 1.5,
              opacity: 0.8,
              whiteSpace: 'pre-wrap',
            }}
          >
            {restLines}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="uppercase tracking-wider font-mono"
      style={{
        fontSize: `${Math.max(10, Math.round(headlineSize * 0.45))}px`,
        opacity: 0.38,
      }}
    >
      {card.contentHint ?? card.shapeName}
    </div>
  );
}

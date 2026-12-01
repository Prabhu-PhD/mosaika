import { ImagePlus } from 'lucide-react';
import type { StudioCard } from '../studioHost.js';

export interface StructuredWidgetEditorProps {
  card: StudioCard;
  isDarkTheme: boolean;
  onChangeText: (nextText: string) => void;
  onRequestPhotoUpload: () => void;
}

function splitLines(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split('\n');
}

function joinCleanLines(lines: string[]): string {
  // Trim trailing empty strings so clean lines serialize neatly, while preserving middle placeholders
  const out = [...lines];
  while (out.length > 1 && out[out.length - 1] === '') {
    out.pop();
  }
  return out.join('\n');
}

/**
 * Usability Polish: Replaces raw "magic line-number" text editing with
 * plain-English labeled form fields tailored to each of the 9 Bento widget types.
 */
export function StructuredWidgetEditor({
  card,
  isDarkTheme,
  onChangeText,
  onRequestPhotoUpload,
}: StructuredWidgetEditorProps) {
  const well = isDarkTheme ? '#181A20' : '#F6F7F9';
  const border = isDarkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  const fg = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';

  const inputStyle = {
    backgroundColor: well,
    color: fg,
    border: `1px solid ${border}`,
  };

  const blockType = card.blockType ?? 'text';
  const lines = splitLines(card.text);

  if (blockType === 'kpi') {
    const val = lines[0] ?? '';
    const delta = lines[1] ?? '';
    const label = lines.slice(2).join(' ');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-kpi">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor="w-kpi-value" className="text-[11px] font-medium" style={{ color: muted }}>
              Big Number
            </label>
            <input
              id="w-kpi-value"
              data-testid="input-kpi-value"
              type="text"
              value={val}
              onChange={(e) => onChangeText(joinCleanLines([e.target.value, delta, label]))}
              placeholder="$4.8M"
              className="w-full h-8 px-2.5 rounded-lg text-[12px] font-semibold outline-none"
              style={inputStyle}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="w-kpi-delta" className="text-[11px] font-medium" style={{ color: muted }}>
              Trend Badge
            </label>
            <input
              id="w-kpi-delta"
              data-testid="input-kpi-delta"
              type="text"
              value={delta}
              onChange={(e) => onChangeText(joinCleanLines([val, e.target.value, label]))}
              placeholder="+164% YoY"
              className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
              style={inputStyle}
            />
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="w-kpi-label" className="text-[11px] font-medium" style={{ color: muted }}>
            Caption
          </label>
          <input
            id="w-kpi-label"
            data-testid="input-kpi-label"
            type="text"
            value={label}
            onChange={(e) => onChangeText(joinCleanLines([val, delta, e.target.value]))}
            placeholder="Annual Recurring Revenue"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'chart') {
    const title = lines[0] ?? '';
    const hasExplicitDelta = lines.length >= 3;
    const delta = hasExplicitDelta ? (lines[1] ?? '') : '';
    const series = hasExplicitDelta ? (lines[2] ?? '') : (lines[1] ?? '');
    const isRing = card.widgetVariant === 'ring';

    return (
      <div className="space-y-2.5" data-testid="structured-editor-chart">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor="w-chart-title" className="text-[11px] font-medium" style={{ color: muted }}>
              Chart Title
            </label>
            <input
              id="w-chart-title"
              data-testid="input-chart-title"
              type="text"
              value={title}
              onChange={(e) => onChangeText(joinCleanLines([e.target.value, delta, series]))}
              placeholder="Weekly Growth"
              className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
              style={inputStyle}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="w-chart-delta" className="text-[11px] font-medium" style={{ color: muted }}>
              Change Badge
            </label>
            <input
              id="w-chart-delta"
              data-testid="input-chart-delta"
              type="text"
              value={delta}
              onChange={(e) => onChangeText(joinCleanLines([title, e.target.value, series]))}
              placeholder="+42% MoM"
              className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
              style={inputStyle}
            />
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="w-chart-values" className="text-[11px] font-medium" style={{ color: muted }}>
            {isRing ? 'Percentage (0–100)' : 'Numbers (separated by commas)'}
          </label>
          <input
            id="w-chart-values"
            data-testid="input-chart-values"
            type="text"
            value={series}
            onChange={(e) => onChangeText(joinCleanLines([title, delta, e.target.value]))}
            placeholder={isRing ? '94' : '18, 29, 36, 54, 78, 94'}
            className="w-full h-8 px-2.5 rounded-lg text-[12px] font-mono outline-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'qr') {
    // Support either Line 1 = Caption / Line 2 = URL or URL-only
    const firstIsUrl = /^https?:\/\//i.test((lines[0] ?? '').trim());
    const caption = firstIsUrl ? 'Scan to Open' : (lines[0] ?? '');
    const url = firstIsUrl ? (lines[0] ?? '') : (lines[1] ?? '');

    return (
      <div className="space-y-2.5" data-testid="structured-editor-qr">
        <div className="space-y-1">
          <label htmlFor="w-qr-url" className="text-[11px] font-medium" style={{ color: muted }}>
            Website Link (QR Destination)
          </label>
          <input
            id="w-qr-url"
            data-testid="input-qr-url"
            type="url"
            value={url}
            onChange={(e) => onChangeText(joinCleanLines([caption || 'Scan to Open', e.target.value]))}
            placeholder="https://your-website.com"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] font-mono outline-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-qr-caption" className="text-[11px] font-medium" style={{ color: muted }}>
            Label
          </label>
          <input
            id="w-qr-caption"
            data-testid="input-qr-caption"
            type="text"
            value={caption}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, url]))}
            placeholder="Scan to Open"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'checklist') {
    const title = lines[0] ?? '';
    const itemsText = lines.slice(1).join('\n');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-checklist">
        <div className="space-y-1">
          <label htmlFor="w-list-title" className="text-[11px] font-medium" style={{ color: muted }}>
            List Title
          </label>
          <input
            id="w-list-title"
            data-testid="input-list-title"
            type="text"
            value={title}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, ...splitLines(itemsText)]))}
            placeholder="Launch Checklist"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-list-items" className="text-[11px] font-medium" style={{ color: muted }}>
            Items (one per line)
          </label>
          <textarea
            id="w-list-items"
            data-testid="input-list-items"
            rows={4}
            value={itemsText}
            onChange={(e) => onChangeText(joinCleanLines([title, ...splitLines(e.target.value)]))}
            placeholder={'Editable .pptx export\nVector SVG & 2x PNG\nShareable link'}
            className="w-full p-2.5 rounded-lg text-[12px] leading-relaxed outline-none resize-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'code') {
    const title = lines[0] ?? '';
    const snippet = lines.slice(1).join('\n');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-code">
        <div className="space-y-1">
          <label htmlFor="w-code-title" className="text-[11px] font-medium" style={{ color: muted }}>
            Window Title
          </label>
          <input
            id="w-code-title"
            data-testid="input-code-title"
            type="text"
            value={title}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, ...splitLines(snippet)]))}
            placeholder="Quick Install"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-code-body" className="text-[11px] font-medium" style={{ color: muted }}>
            Commands or Code
          </label>
          <textarea
            id="w-code-body"
            data-testid="input-code-body"
            rows={3}
            value={snippet}
            onChange={(e) => onChangeText(joinCleanLines([title, ...splitLines(e.target.value)]))}
            placeholder={'pnpm create mosaika\ncd studio && pnpm dev'}
            className="w-full p-2.5 rounded-lg text-[11.5px] font-mono leading-relaxed outline-none resize-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'quote') {
    const quote = lines[0] ?? '';
    const author = lines.slice(1).join(' ');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-quote">
        <div className="space-y-1">
          <label htmlFor="w-quote-body" className="text-[11px] font-medium" style={{ color: muted }}>
            Quote
          </label>
          <textarea
            id="w-quote-body"
            data-testid="input-quote-body"
            rows={3}
            value={quote}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, author]))}
            placeholder="Mosaika cut our weekly deck prep from 3 hours to 15 minutes."
            className="w-full p-2.5 rounded-lg text-[12px] leading-relaxed outline-none resize-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-quote-author" className="text-[11px] font-medium" style={{ color: muted }}>
            Author &amp; Role
          </label>
          <input
            id="w-quote-author"
            data-testid="input-quote-author"
            type="text"
            value={author}
            onChange={(e) => onChangeText(joinCleanLines([quote, e.target.value]))}
            placeholder="Sarah Patel, COO"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'proof') {
    const headline = lines[0] ?? '';
    const rating = lines[1] ?? '';
    const caption = lines.slice(2).join(' ');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-proof">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor="w-proof-head" className="text-[11px] font-medium" style={{ color: muted }}>
              Headline
            </label>
            <input
              id="w-proof-head"
              data-testid="input-proof-headline"
              type="text"
              value={headline}
              onChange={(e) => onChangeText(joinCleanLines([e.target.value, rating, caption]))}
              placeholder="2,400+ Teams"
              className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
              style={inputStyle}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="w-proof-rating" className="text-[11px] font-medium" style={{ color: muted }}>
              Star Rating
            </label>
            <input
              id="w-proof-rating"
              data-testid="input-proof-rating"
              type="text"
              value={rating}
              onChange={(e) => onChangeText(joinCleanLines([headline, e.target.value, caption]))}
              placeholder="4.9 / 5"
              className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
              style={inputStyle}
            />
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="w-proof-caption" className="text-[11px] font-medium" style={{ color: muted }}>
            Supporting Note
          </label>
          <input
            id="w-proof-caption"
            data-testid="input-proof-caption"
            type="text"
            value={caption}
            onChange={(e) => onChangeText(joinCleanLines([headline, rating, e.target.value]))}
            placeholder="Designers shipping weekly launches"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'mockup') {
    const heading = lines[0] ?? '';
    const subtitle = lines.slice(1).join(' ');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-mockup">
        <div className="space-y-1">
          <label htmlFor="w-mock-title" className="text-[11px] font-medium" style={{ color: muted }}>
            Headline
          </label>
          <input
            id="w-mock-title"
            data-testid="input-mockup-title"
            type="text"
            value={heading}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, subtitle]))}
            placeholder="Mobile Companion"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-mock-sub" className="text-[11px] font-medium" style={{ color: muted }}>
            Subtitle
          </label>
          <input
            id="w-mock-sub"
            data-testid="input-mockup-subtitle"
            type="text"
            value={subtitle}
            onChange={(e) => onChangeText(joinCleanLines([heading, e.target.value]))}
            placeholder="Drop any screenshot inside the device frame"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <button
          type="button"
          onClick={onRequestPhotoUpload}
          className="w-full h-8 px-3 rounded-lg text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
          style={inputStyle}
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>{card.imageDataUrl ? 'Replace Screen Image' : 'Upload Screen Image'}</span>
        </button>
      </div>
    );
  }

  if (blockType === 'slideshow') {
    const title = lines[0] ?? '';
    const caption = lines.slice(1).join(' ');
    const count = card.images?.length ?? (card.imageDataUrl ? 1 : 0);
    return (
      <div className="space-y-2.5" data-testid="structured-editor-slideshow">
        <div className="space-y-1">
          <label htmlFor="w-slide-title" className="text-[11px] font-medium" style={{ color: muted }}>
            Overlay Title (optional)
          </label>
          <input
            id="w-slide-title"
            data-testid="input-slideshow-title"
            type="text"
            value={title}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, caption]))}
            placeholder="Gallery Showcase"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-slide-caption" className="text-[11px] font-medium" style={{ color: muted }}>
            Subtitle
          </label>
          <input
            id="w-slide-caption"
            data-testid="input-slideshow-caption"
            type="text"
            value={caption}
            onChange={(e) => onChangeText(joinCleanLines([title, e.target.value]))}
            placeholder="Seamless multi-photo reel"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <button
          type="button"
          data-testid="btn-slideshow-add-photos"
          onClick={onRequestPhotoUpload}
          className="w-full h-8 px-3 rounded-lg text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
          style={inputStyle}
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>{count > 0 ? `Add More Photos (${count} loaded)` : 'Add Photos (select multiple)'}</span>
        </button>
      </div>
    );
  }

  if (blockType === 'compare') {
    const title = lines[0] ?? '';
    const rowsText = lines.slice(1).join('\n');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-compare">
        <div className="space-y-1">
          <label htmlFor="w-cmp-title" className="text-[11px] font-medium" style={{ color: muted }}>
            Chart Heading
          </label>
          <input
            id="w-cmp-title"
            data-testid="input-compare-title"
            type="text"
            value={title}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, ...splitLines(rowsText)]))}
            placeholder="Performance Benchmark"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-cmp-rows" className="text-[11px] font-medium" style={{ color: muted }}>
            Bars (Label | Value, one per line)
          </label>
          <textarea
            id="w-cmp-rows"
            data-testid="input-compare-rows"
            rows={4}
            value={rowsText}
            onChange={(e) => onChangeText(joinCleanLines([title, ...splitLines(e.target.value)]))}
            placeholder={'Mosaika Studio | 94\nLegacy Decks | 52\nManual Grid | 28'}
            className="w-full p-2.5 rounded-lg text-[12px] font-mono leading-relaxed outline-none resize-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  if (blockType === 'tags') {
    const title = lines[0] ?? '';
    const tags = lines[1] ?? '';
    const note = lines.slice(2).join(' ');
    return (
      <div className="space-y-2.5" data-testid="structured-editor-tags">
        <div className="space-y-1">
          <label htmlFor="w-tags-title" className="text-[11px] font-medium" style={{ color: muted }}>
            Section Heading
          </label>
          <input
            id="w-tags-title"
            data-testid="input-tags-title"
            type="text"
            value={title}
            onChange={(e) => onChangeText(joinCleanLines([e.target.value, tags, note]))}
            placeholder="Studio Highlights"
            className="w-full h-8 px-2.5 rounded-lg text-[12px] outline-none"
            style={inputStyle}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="w-tags-list" className="text-[11px] font-medium" style={{ color: muted }}>
            Feature Pills (comma-separated)
          </label>
          <textarea
            id="w-tags-list"
            data-testid="input-tags-list"
            rows={2}
            value={tags}
            onChange={(e) => onChangeText(joinCleanLines([title, e.target.value, note]))}
            placeholder="Infinite Canvas, Slideshow, 60fps Video, Smart Nodes"
            className="w-full p-2.5 rounded-lg text-[12px] leading-relaxed outline-none resize-none"
            style={inputStyle}
          />
        </div>
      </div>
    );
  }

  // Default: Plain Text Card (Heading + Description)
  const heading = lines[0] ?? '';
  const body = lines.slice(1).join('\n');
  return (
    <div className="space-y-2.5" data-testid="structured-editor-text">
      <div className="space-y-1">
        <label htmlFor="w-text-heading" className="text-[11px] font-medium" style={{ color: muted }}>
          Heading
        </label>
        <input
          id="w-text-heading"
          data-testid="input-text-heading"
          type="text"
          value={heading}
          onChange={(e) => onChangeText(joinCleanLines([e.target.value, ...splitLines(body)]))}
          placeholder="Card Title"
          className="w-full h-8 px-2.5 rounded-lg text-[12px] font-medium outline-none"
          style={inputStyle}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="w-text-body" className="text-[11px] font-medium" style={{ color: muted }}>
          Description
        </label>
        <textarea
          id="w-text-body"
          data-testid="input-text-body"
          rows={3}
          value={body}
          onChange={(e) => onChangeText(joinCleanLines([heading, ...splitLines(e.target.value)]))}
          placeholder="Add a clear, concise description..."
          className="w-full p-2.5 rounded-lg text-[12px] leading-relaxed outline-none resize-none"
          style={inputStyle}
        />
      </div>
    </div>
  );
}

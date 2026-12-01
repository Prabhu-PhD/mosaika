import type { LayoutIntent } from '@bento/contract';

export interface ParsedSlideNoteCard {
  headline: string;
  body: string;
  fullText: string;
}

export interface ParsedSlideNotesPlan {
  intent: LayoutIntent;
  cards: ParsedSlideNoteCard[];
}

export const SLIDE_NOTE_STARTERS: ReadonlyArray<{
  id: string;
  label: string;
  notes: string;
}> = [
  {
    id: 'q4-brief',
    label: 'Q4 Executive Brief',
    notes: `# Q4 Growth Summary
Strong enterprise momentum across North America and EMEA.

## $12.4M (+185% YoY)
Annual Recurring Revenue

## 98.4%
Net Dollar Retention

## Launch Milestones
- Shipped Mosaika PowerPoint add-in
- Cut deck creation time by 70%
- Expanded design system to 120 layouts

## Next Quarter Priority
Focus on self-serve team onboarding and Morph decks.`,
  },
  {
    id: 'product-launch',
    label: 'Product Launch',
    notes: `# Meet Mosaika 2.0
Bounded Swiss Bento grids built natively for PowerPoint.

## Zero Overlap
Every split divider resizes in lockstep with razor-sharp gutters.

## 120 Curated Layouts
Switch between Executive Briefs, KPI Dashboards, and Editorial Stories in 1 click.

## Native Morph Slides
Generate 3-slide proportion morph sequences ready for PowerPoint Morph transitions.

## 10x Faster
From raw meeting notes to boardroom-ready slides in under a minute.`,
  },
  {
    id: 'pricing',
    label: 'Key Highlights',
    notes: `# Why Teams Switch
Designed for clarity, speed, and consistent brand polish.

## Automated Contrast
Every fill and label passes WCAG readability checks automatically.

## Brand Kit Ready
Drop your company logo to tint hero cards instantly.

## 100% Editable Shapes
Every tile remains a native PowerPoint shape you can edit anytime.`,
  },
];

/**
 * Parses pasted Markdown headings, bullet lists, or paragraphs into structured
 * slide cards + the optimal Bento LayoutIntent.
 */
export function parseSlideNotes(rawText: string): ParsedSlideNotesPlan {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return { intent: 'executive-brief', cards: [] };
  }

  // Split by markdown headings or blank lines
  const rawChunks: string[] = [];
  const lines = cleaned.split('\n');
  let current: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{1,3}\s+/.test(trimmed)) {
      if (current.length > 0) {
        rawChunks.push(current.join('\n').trim());
        current = [];
      }
      current.push(trimmed.replace(/^#{1,3}\s+/, ''));
    } else if (trimmed === '') {
      if (current.length > 0) {
        rawChunks.push(current.join('\n').trim());
        current = [];
      }
    } else {
      current.push(trimmed);
    }
  }
  if (current.length > 0) {
    rawChunks.push(current.join('\n').trim());
  }

  // If user pasted a single block of bullets, split each bullet into a card
  const normalizedChunks =
    rawChunks.length === 1 && rawChunks[0]!.split('\n').length >= 3
      ? rawChunks[0]!
          .split('\n')
          .map((l) => l.replace(/^[-•*]\s+/, '').trim())
          .filter(Boolean)
      : rawChunks;

  const cards: ParsedSlideNoteCard[] = normalizedChunks.slice(0, 8).map((chunk) => {
    const chunkLines = chunk
      .split('\n')
      .map((l) => l.replace(/^[-•*]\s+/, '• ').trim())
      .filter(Boolean);
    const headline = chunkLines[0] ?? 'Key Point';
    const body = chunkLines.slice(1).join('\n');
    return {
      headline,
      body,
      fullText: body ? `${headline}\n${body}` : headline,
    };
  });

  // Choose the smartest LayoutIntent based on content shape
  const kpiCount = cards.filter((c) => /[$€£%]|\d+[xX+]|\d+\.\d+/.test(c.headline)).length;
  let intent: LayoutIntent = 'executive-brief';
  if (kpiCount >= 2) {
    intent = 'kpi-dashboard';
  } else if (cards.length === 2 || cards.length === 3) {
    intent = 'editorial-story';
  } else if (cards.length >= 6) {
    intent = 'matrix-grid';
  }

  return { intent, cards };
}

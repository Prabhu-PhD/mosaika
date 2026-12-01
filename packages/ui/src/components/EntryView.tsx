import { useMemo, useState } from 'react';
import type {
  BentoTemplate,
  LayoutIntent,
  SavedBentoBlueprint,
  SelectionContext,
} from '@bento/contract';
import { computeAutoFitRect, getIntentDefinition } from '@bento/core';
import { FileText, Sparkles } from 'lucide-react';
import { parseSlideNotes, SLIDE_NOTE_STARTERS } from '../notesHelper.js';
import { IntentGrid } from './IntentPicker.js';
import { LibraryView } from './LibraryView.js';

export interface EntryViewProps {
  selection: SelectionContext | null;
  selectedIntent: LayoutIntent;
  supportsMosaikafy: boolean;
  savedBlueprints: readonly SavedBentoBlueprint[];
  isBusy: boolean;
  onSelectIntent: (intent: LayoutIntent) => void;
  onCreateInSelected: () => void;
  onMosaikafySelected: () => void;
  onAutoFitSlide: () => void;
  onBuildFromNotes: (rawNotes: string) => void;
  onInsertTemplate: (template: BentoTemplate) => void;
  onInsertSavedBlueprint: (blueprint: SavedBentoBlueprint) => void;
  onDeleteSavedBlueprint: (id: string) => void;
}

export function EntryView({
  selection,
  selectedIntent,
  supportsMosaikafy,
  savedBlueprints,
  isBusy,
  onSelectIntent,
  onCreateInSelected,
  onMosaikafySelected,
  onAutoFitSlide,
  onBuildFromNotes,
  onInsertTemplate,
  onInsertSavedBlueprint,
  onDeleteSavedBlueprint,
}: EntryViewProps) {
  const [activeTab, setActiveTab] = useState<'layouts' | 'notes' | 'library'>('layouts');
  const [notesDraft, setNotesDraft] = useState<string>(SLIDE_NOTE_STARTERS[0]!.notes);

  const parsedNotes = useMemo(() => parseSlideNotes(notesDraft), [notesDraft]);
  const parsedIntentDef = getIntentDefinition(parsedNotes.intent);

  const hasSingleShape =
    selection !== null &&
    selection.selectedShapeCount === 1 &&
    selection.selectedShapeBounds !== undefined;

  const canMosaikafy =
    supportsMosaikafy &&
    selection !== null &&
    selection.selectedShapeCount >= 2 &&
    (selection.selectedShapes?.length ?? 0) >= 2;

  const autoRect = computeAutoFitRect(
    selection?.slideBounds ?? { left: 0, top: 0, width: 960, height: 540 }
  );

  const dimsLabel =
    hasSingleShape && selection?.selectedShapeBounds
      ? `Selected · ${Math.round(selection.selectedShapeBounds.width)} × ${Math.round(selection.selectedShapeBounds.height)} pt`
      : canMosaikafy && selection
        ? `${selection.selectedShapeCount} shapes · Ready to Mosaika-fy`
        : `Slide Area · ${Math.round(autoRect.width)} × ${Math.round(autoRect.height)} pt`;

  const intentDef = getIntentDefinition(selectedIntent);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Pinned Target Bounds + Calm 3-Tab Switcher (Layouts | Notes | Library) */}
      <div className="shrink-0">
        <div className="flex items-center justify-between border-b border-[var(--bento-border)] bg-[var(--bento-well)] px-3 py-1.5">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--bento-fg-muted)]">
            Target
          </span>
          <span
            data-testid="selection-dims"
            className="font-mono text-[10.5px] font-medium tabular-nums text-[var(--bento-fg)]"
          >
            {dimsLabel}
          </span>
        </div>

        <div className="border-b border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
          <div
            className="bento-segmented grid-cols-3"
            role="tablist"
            aria-label="Creation mode"
            data-testid="entry-mode-tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'layouts'}
              data-testid="tab-entry-intents"
              onClick={() => setActiveTab('layouts')}
              className={`bento-seg-btn text-[11.5px] ${activeTab === 'layouts' ? 'is-active' : ''}`}
              data-active={activeTab === 'layouts'}
            >
              Layouts
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notes'}
              data-testid="tab-entry-notes"
              onClick={() => setActiveTab('notes')}
              className={`bento-seg-btn text-[11.5px] ${activeTab === 'notes' ? 'is-active' : ''}`}
              data-active={activeTab === 'notes'}
            >
              Notes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'library'}
              data-testid="tab-entry-library"
              onClick={() => setActiveTab('library')}
              className={`bento-seg-btn text-[11.5px] ${activeTab === 'library' ? 'is-active' : ''}`}
              data-active={activeTab === 'library'}
            >
              Library
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'library' ? (
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <LibraryView
            mode="insert"
            selectionBounds={hasSingleShape ? selection?.selectedShapeBounds : undefined}
            savedBlueprints={savedBlueprints}
            isBusy={isBusy}
            onSelectTemplate={onInsertTemplate}
            onSelectSavedBlueprint={onInsertSavedBlueprint}
            onDeleteSavedBlueprint={onDeleteSavedBlueprint}
          />
        </div>
      ) : activeTab === 'notes' ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-2.5 space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-medium text-[var(--bento-fg)]">
                  Paste notes or bullet points
                </span>
                <span className="font-mono text-[10px] text-[var(--bento-fg-muted)]">
                  {parsedNotes.cards.length} {parsedNotes.cards.length === 1 ? 'card' : 'cards'}
                </span>
              </div>
              <p className="text-[10.5px] leading-snug text-[var(--bento-fg-muted)]">
                Separate cards with blank lines or headings. Mosaika auto-builds native editable PowerPoint shapes.
              </p>
            </div>

            {/* 1-Click Starter Examples */}
            <div className="flex flex-wrap gap-1">
              {SLIDE_NOTE_STARTERS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`notes-starter-${st.id}`}
                  onClick={() => setNotesDraft(st.notes)}
                  className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-well)] px-2 py-1 text-[10.5px] font-medium text-[var(--bento-fg)] hover:border-[var(--bento-border-strong)] cursor-pointer"
                >
                  {st.label}
                </button>
              ))}
            </div>

            <textarea
              data-testid="input-slide-notes"
              rows={9}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder={'# Slide Headline\nSupporting detail...\n\n## $4.2M (+24%)\nKey Metric'}
              className="w-full rounded-md border border-[var(--bento-border-strong)] bg-[var(--bento-well)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--bento-fg)] outline-none resize-none focus:border-[var(--bento-fg)]"
            />

            {parsedNotes.cards.length > 0 && (
              <div className="flex items-center justify-between rounded-md border border-[var(--bento-border)] bg-[var(--bento-well)] px-2.5 py-1.5 text-[10.5px]">
                <span className="text-[var(--bento-fg-muted)]">Detected layout</span>
                <span className="font-semibold text-[var(--bento-fg)]">
                  {parsedIntentDef.label} · {parsedNotes.cards.length} cards
                </span>
              </div>
            )}
          </div>

          <footer className="sticky bottom-0 z-10 shrink-0 border-t border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2.5">
            <button
              type="button"
              data-testid="btn-build-from-notes"
              disabled={isBusy || parsedNotes.cards.length === 0}
              onClick={() => onBuildFromNotes(notesDraft)}
              className="flex h-[34px] w-full items-center justify-center gap-1.5 rounded-md bg-[var(--bento-fg)] px-3 text-[12px] font-semibold text-[var(--bento-accent-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Build Slide from Notes</span>
            </button>
          </footer>
        </>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            {/* Question-Driven Layout Gallery */}
            <div className="space-y-2 px-3 py-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[11.5px] font-medium text-[var(--bento-fg-muted)]">
                  What do you want to show?
                </span>
              </div>

              <IntentGrid value={selectedIntent} variant="gallery" onChange={onSelectIntent} />

              <p className="pt-0.5 text-[11px] leading-snug text-[var(--bento-fg-muted)]">
                {intentDef.description}
              </p>
            </div>
          </div>

          {/* Single Clean Primary Footer (only shows secondary Auto-Fit when a single shape is selected!) */}
          <footer className="sticky bottom-0 z-10 flex shrink-0 flex-col gap-1.5 border-t border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2.5">
            {canMosaikafy && selection ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={onMosaikafySelected}
                data-testid="btn-mosaikafy-selected"
                className="flex h-[34px] w-full items-center justify-center gap-1.5 rounded-md bg-[var(--bento-fg)] px-3 text-[12px] font-semibold text-[var(--bento-accent-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Mosaika-fy {selection.selectedShapeCount} Selected Shapes</span>
              </button>
            ) : hasSingleShape ? (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onCreateInSelected}
                  data-testid="btn-create-bento"
                  className="flex h-[34px] w-full items-center justify-center rounded-md bg-[var(--bento-fg)] px-3 text-[12px] font-semibold text-[var(--bento-accent-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Fit {intentDef.label} to Selection
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onAutoFitSlide}
                  data-testid="btn-autofit-slide"
                  className="flex h-[30px] w-full items-center justify-center rounded-md border border-[var(--bento-border-strong)] bg-[var(--bento-bg)] px-3 text-[11.5px] font-medium text-[var(--bento-fg)] transition-colors hover:bg-[var(--bento-well)] disabled:opacity-40 cursor-pointer"
                >
                  Fill Whole Slide Instead
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={onAutoFitSlide}
                data-testid="btn-create-bento"
                className="flex h-[34px] w-full items-center justify-center rounded-md bg-[var(--bento-fg)] px-3 text-[12px] font-semibold text-[var(--bento-accent-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Create {intentDef.label} Slide
              </button>
            )}
          </footer>
        </>
      )}
    </div>
  );
}

import type { SavedDesign } from '../../../../shared/designs';
import { CubeMiniNet } from '../cube/CubeMiniNet';
import { Button } from '../ui/Button';

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return `${date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

interface DesignLibraryProps<T extends SavedDesign = SavedDesign> {
  designs: readonly T[];
  limit: number;
  loading: boolean;
  onNewDesign?: () => void;
  onOpen: (design: T) => void;
  onRename: (design: T) => void;
  onDelete: (design: T) => void;
  ariaLabel?: string;
  eyebrow?: string;
  heading?: string;
  description?: string;
  newLabel?: string;
  emptyText?: string;
}

/**
 * Saved-configuration library: view, open, rename and delete entries.
 * Own Design and saved Random Scrambles share this component with their own
 * wording.
 */
export function DesignLibrary<T extends SavedDesign = SavedDesign>({
  designs,
  limit,
  loading,
  onNewDesign,
  onOpen,
  onRename,
  onDelete,
  ariaLabel = 'Saved designs',
  eyebrow = 'Saved design library',
  heading = 'Your saved designs',
  description,
  newLabel = 'New design',
  emptyText = 'No saved designs yet. Open the Design editor, finish a valid cube, name it and choose Save design.',
}: DesignLibraryProps<T>) {
  const full = designs.length >= limit;

  return (
    <section className="design-library-panel" aria-label={ariaLabel}>
      <div className="design-library__head">
        <div>
          <p className="design-controls__label">{eyebrow}</p>
          <h2 className="design-library__title">{heading}</h2>
          <p className="design-hint">
            {description ??
              `${designs.length} of ${limit} saved designs used. The library holds complete, valid designs only; unfinished work is kept separately in the editor.`}
          </p>
        </div>
        {onNewDesign && (
          <Button variant="primary" onClick={onNewDesign}>
            {newLabel}
          </Button>
        )}
      </div>

      {full && (
        <p className="design-warning" role="status">
          Library full ({designs.length} of {limit}). Delete a saved item before saving a new one.
          Nothing was deleted automatically.
        </p>
      )}

      {loading ? (
        <p className="design-hint" role="status">
          Loading saved items…
        </p>
      ) : designs.length === 0 ? (
        <p className="design-empty">{emptyText}</p>
      ) : (
        <ul className="design-library">
          {designs.map((design) => (
            <li key={design.id} className="design-card">
              <div className="design-card__preview">
                <CubeMiniNet facelets={design.facelets} />
              </div>
              <div className="design-card__body">
                <h3 className="design-card__name">{design.name}</h3>
                <p className="design-card__meta">Updated {formatUpdatedAt(design.updatedAt)}</p>
                <div className="design-card__actions">
                  <Button variant="secondary" onClick={() => onOpen(design)}>
                    Open
                  </Button>
                  <Button variant="ghost" onClick={() => onRename(design)}>
                    Rename
                  </Button>
                  <Button variant="ghost" onClick={() => onDelete(design)}>
                    Delete
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

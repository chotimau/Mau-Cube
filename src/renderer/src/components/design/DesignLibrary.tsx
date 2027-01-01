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

interface DesignLibraryProps {
  designs: readonly SavedDesign[];
  limit: number;
  loading: boolean;
  onNewDesign: () => void;
  onOpen: (design: SavedDesign) => void;
  onRename: (design: SavedDesign) => void;
  onDelete: (design: SavedDesign) => void;
}

/** Saved design library: view, open, rename and delete entries. */
export function DesignLibrary({
  designs,
  limit,
  loading,
  onNewDesign,
  onOpen,
  onRename,
  onDelete,
}: DesignLibraryProps) {
  const full = designs.length >= limit;

  return (
    <section className="design-library-panel" aria-label="Saved designs">
      <div className="design-library__head">
        <div>
          <p className="design-controls__label">Saved design library</p>
          <h2 className="design-library__title">Your saved designs</h2>
          <p className="design-hint">
            {designs.length} of {limit} saved designs used. The library holds complete, valid
            designs only; unfinished work is kept separately in the editor.
          </p>
        </div>
        <Button variant="primary" onClick={onNewDesign}>
          New design
        </Button>
      </div>

      {full && (
        <p className="design-warning" role="status">
          Library full ({designs.length} of {limit}). Delete a saved design before saving a new one.
          Nothing was deleted automatically.
        </p>
      )}

      {loading ? (
        <p className="design-hint" role="status">
          Loading saved designs…
        </p>
      ) : designs.length === 0 ? (
        <p className="design-empty">
          No saved designs yet. Open the Design editor, finish a valid cube, name it and choose Save
          design.
        </p>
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

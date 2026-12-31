import { FACE_COLOURS, type FaceLetter } from '../../../../engine';
import { DESIGN_FACE_ORDER, type SavedDesign } from '../../../../shared/designs';
import { NET_POSITION_BY_FACE } from '../../features/design/designDraft';
import { Button } from '../ui/Button';

interface DesignMiniNetProps {
  facelets: string;
}

/** Small read-only net preview of a saved design. */
export function DesignMiniNet({ facelets }: DesignMiniNetProps) {
  const stickers = [...facelets] as FaceLetter[];
  return (
    <div className="design-mini-net" aria-hidden="true">
      {DESIGN_FACE_ORDER.map((face) => {
        const start = DESIGN_FACE_ORDER.indexOf(face) * 9;
        return (
          <div
            key={face}
            className={`design-mini-net__face design-mini-net__face--${NET_POSITION_BY_FACE[face]}`}
          >
            {Array.from({ length: 9 }, (_, offset) => {
              const sticker = stickers[start + offset];
              return (
                <span
                  key={offset}
                  className={`design-mini-net__sticker sticker--${
                    sticker ? FACE_COLOURS[sticker] : 'empty'
                  }`}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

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
                <DesignMiniNet facelets={design.facelets} />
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

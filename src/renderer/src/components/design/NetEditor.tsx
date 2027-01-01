import { FACE_COLOURS, FACE_ORDER, type FaceLetter } from '../../../../engine';
import type { DesignDraft } from '../../../../shared/designs';
import { FACE_NAMES, NET_POSITION_BY_FACE } from '../../features/design/designDraft';
import { FaceStickerGrid } from './StickerButton';

interface NetEditorProps {
  draft: DesignDraft;
  highlightStickers: ReadonlySet<number>;
  onAssign: (index: number) => void;
}

/** Entry method B: all six faces in the unfolded cube-net arrangement. */
export function NetEditor({ draft, highlightStickers, onAssign }: NetEditorProps) {
  return (
    <div className="net-editor">
      <p className="design-controls__label">Unfolded cube net</p>
      <div className="design-net" role="group" aria-label="Unfolded cube net">
        {FACE_ORDER.map((face: FaceLetter) => (
          <div
            key={face}
            className={`design-net__face design-net__face--${NET_POSITION_BY_FACE[face]}`}
          >
            <div className="design-net__face-head">
              <span
                className={`design-net__dot sticker--${FACE_COLOURS[face]}`}
                aria-hidden="true"
              />
              <span className="design-net__face-letter">{face}</span>
              <span className="design-net__face-name">{FACE_NAMES[face]}</span>
            </div>
            <FaceStickerGrid
              face={face}
              stickers={draft.stickers}
              highlightStickers={highlightStickers}
              onAssign={onAssign}
            />
          </div>
        ))}
      </div>
      <p className="design-controls__hint">
        Top row: Up above Front. Middle row: Left, Front, Right and Back. Bottom row: Down below
        Front. Centres are fixed; click any other sticker to paint it.
      </p>
    </div>
  );
}

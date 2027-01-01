import { FACE_COLOURS, FACE_ORDER, type FaceLetter } from '../../../../engine';
import type { DesignDraft } from '../../../../shared/designs';
import { FACE_NAMES, colourNameForFace, isCentreSticker } from '../../features/design/designDraft';
import { Button } from '../ui/Button';
import { FaceStickerGrid } from './StickerButton';

interface FaceEditorProps {
  draft: DesignDraft;
  highlightStickers: ReadonlySet<number>;
  onSelectFace: (face: FaceLetter) => void;
  onAssign: (index: number) => void;
  onClearFace: (face: FaceLetter) => void;
}

/** Entry method A: edit one 3×3 face at a time with face tabs. */
export function FaceEditor({
  draft,
  highlightStickers,
  onSelectFace,
  onAssign,
  onClearFace,
}: FaceEditorProps) {
  const activeFace = draft.activeFace;
  const faceStart = FACE_ORDER.indexOf(activeFace) * 9;
  const faceHasStickers = Array.from({ length: 9 }, (_, offset) => faceStart + offset).some(
    (index) => !isCentreSticker(index) && draft.stickers[index] !== null,
  );

  return (
    <div className="face-editor">
      <div className="face-tabs" role="group" aria-label="Choose a face to edit">
        {FACE_ORDER.map((face) => {
          const active = face === activeFace;
          return (
            <button
              key={face}
              type="button"
              className={`face-tab${active ? ' is-active' : ''}`}
              aria-label={`${FACE_NAMES[face]} face (${face})`}
              aria-pressed={active}
              onClick={() => onSelectFace(face)}
            >
              <span className="face-tab__letter">{face}</span>
              <span className="face-tab__name">{FACE_NAMES[face]}</span>
              <span className={`face-tab__dot sticker--${FACE_COLOURS[face]}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div className="face-editor__head">
        <div>
          <p className="design-controls__label">Editing face</p>
          <h3 className="face-editor__title">
            {FACE_NAMES[activeFace]} face ({activeFace})
          </h3>
        </div>
        <Button variant="ghost" disabled={!faceHasStickers} onClick={() => onClearFace(activeFace)}>
          Clear this face
        </Button>
      </div>

      <div className="face-editor__stage">
        <FaceStickerGrid
          face={activeFace}
          stickers={draft.stickers}
          highlightStickers={highlightStickers}
          onAssign={onAssign}
        />
      </div>

      <p className="design-controls__hint">
        The centre sticker is fixed to {colourNameForFace(activeFace).toLowerCase()}. The other
        eight stickers on this face are yours to colour.
      </p>
    </div>
  );
}

import { FACE_COLOURS, type FaceLetter } from '../../../../engine';
import { DESIGN_FACE_ORDER } from '../../../../shared/designs';
import { NET_POSITION_BY_FACE } from '../../features/design/designDraft';

interface CubeMiniNetProps {
  /** 54-character facelet string in U, R, F, D, L, B order. */
  facelets: string;
}

/**
 * Small read-only unfolded-net preview of a cube configuration. Reused for
 * saved designs and predefined puzzle previews.
 */
export function CubeMiniNet({ facelets }: CubeMiniNetProps) {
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

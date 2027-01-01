import { FACE_COLOURS, FACE_ORDER, type FaceLetter } from '../../../../engine';
import type { DraftSticker } from '../../../../shared/designs';
import { FACE_NAMES, isCentreSticker, stickerAriaLabel } from '../../features/design/designDraft';

interface StickerButtonProps {
  index: number;
  sticker: DraftSticker;
  highlighted: boolean;
  onAssign: (index: number) => void;
}

/** One selectable design sticker. Centres are fixed and cannot be changed. */
export function StickerButton({ index, sticker, highlighted, onAssign }: StickerButtonProps) {
  const centre = isCentreSticker(index);
  const colourClass = sticker ? `sticker--${FACE_COLOURS[sticker]}` : 'sticker--empty';
  const label = `${stickerAriaLabel(index, sticker)}${centre ? ' (fixed centre)' : ''}`;
  const className = [
    'design-sticker',
    colourClass,
    centre ? 'is-centre' : '',
    highlighted ? 'is-issue' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={className}
      data-facelet-index={index}
      data-sticker={sticker ?? 'empty'}
      aria-label={label}
      disabled={centre}
      onClick={() => onAssign(index)}
    />
  );
}

interface FaceStickerGridProps {
  face: FaceLetter;
  stickers: readonly DraftSticker[];
  highlightStickers: ReadonlySet<number>;
  onAssign: (index: number) => void;
}

/** 3×3 grid of sticker buttons for one face. */
export function FaceStickerGrid({
  face,
  stickers,
  highlightStickers,
  onAssign,
}: FaceStickerGridProps) {
  const start = FACE_ORDER.indexOf(face) * 9;
  return (
    <div className="design-face-grid" role="group" aria-label={`${FACE_NAMES[face]} face stickers`}>
      {Array.from({ length: 9 }, (_, offset) => {
        const index = start + offset;
        return (
          <StickerButton
            key={index}
            index={index}
            sticker={stickers[index] ?? null}
            highlighted={highlightStickers.has(index)}
            onAssign={onAssign}
          />
        );
      })}
    </div>
  );
}

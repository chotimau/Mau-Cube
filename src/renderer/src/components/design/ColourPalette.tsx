import type { FaceLetter } from '../../../../engine';
import { COLOUR_OPTIONS } from '../../features/design/designDraft';

interface ColourPaletteProps {
  selectedColour: FaceLetter;
  onSelect: (colour: FaceLetter) => void;
  disabled?: boolean;
}

/** Colour selector for the six existing Mau Cube sticker colours. */
export function ColourPalette({ selectedColour, onSelect, disabled = false }: ColourPaletteProps) {
  const selectedLabel =
    COLOUR_OPTIONS.find((option) => option.face === selectedColour)?.label ?? 'White';

  return (
    <section className="colour-palette" aria-label="Colour selection">
      <div className="design-controls__head">
        <p className="design-controls__label">Selected colour</p>
        <p className="colour-palette__selected" role="status">
          {selectedLabel}
        </p>
      </div>
      <div className="colour-palette__options" role="group" aria-label="Sticker colours">
        {COLOUR_OPTIONS.map((option) => {
          const selected = option.face === selectedColour;
          return (
            <button
              key={option.face}
              type="button"
              className={`colour-swatch${selected ? ' is-selected' : ''}`}
              aria-label={option.label}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onSelect(option.face)}
            >
              <span
                className={`colour-swatch__chip sticker--${option.colour}`}
                aria-hidden="true"
              />
              <span className="colour-swatch__name">{option.label}</span>
              <span className="colour-swatch__face" aria-hidden="true">
                {option.face}
              </span>
            </button>
          );
        })}
      </div>
      <p className="design-controls__hint">
        Pick a colour, then click a sticker to paint it. Clicking a sticker again with another
        colour corrects it.
      </p>
    </section>
  );
}

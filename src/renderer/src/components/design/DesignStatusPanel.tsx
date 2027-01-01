import {
  DESIGN_LIBRARY_LIMIT,
  DESIGN_NAME_MAX_LENGTH,
  DESIGN_MOVABLE_STICKER_COUNT,
} from '../../../../shared/designs';
import type { DesignDraft } from '../../../../shared/designs';
import { COLOUR_OPTIONS } from '../../features/design/designDraft';
import type { DesignValidation } from '../../features/design/designValidation';
import { Button } from '../ui/Button';

export interface DesignMessage {
  tone: 'info' | 'success' | 'error';
  text: string;
}

interface DesignStatusPanelProps {
  draft: DesignDraft;
  validation: DesignValidation;
  libraryCount: number;
  libraryLimit: number;
  saving: boolean;
  message: DesignMessage | null;
  onNameChange: (name: string) => void;
  onSave: () => void;
  onContinue: () => void;
  onDiscard: () => void;
}

/** Live validation summary, colour counts, save controls and continue action. */
export function DesignStatusPanel({
  draft,
  validation,
  libraryCount,
  libraryLimit,
  saving,
  message,
  onNameChange,
  onSave,
  onContinue,
  onDiscard,
}: DesignStatusPanelProps) {
  const valid = validation.status === 'valid';
  const name = draft.name.trim();
  const editingSaved = draft.designId !== null;
  const libraryFull = !editingSaved && libraryCount >= libraryLimit;
  const saveDisabled = !valid || name.length === 0 || saving || libraryFull;
  const limit = libraryLimit || DESIGN_LIBRARY_LIMIT;

  return (
    <section className="design-status-panel" aria-label="Design validation and actions">
      <div className="design-counts" aria-label="Colour counts">
        <p className="design-controls__label">Colour counts</p>
        <ul className="design-counts__list">
          {COLOUR_OPTIONS.map((option) => {
            const count = validation.counts[option.face];
            const wrongWhenComplete = validation.status === 'invalid' && count !== 9;
            const className = [
              'design-count',
              count === 9 ? 'is-complete' : '',
              wrongWhenComplete && count > 9 ? 'is-over' : '',
              wrongWhenComplete && count < 9 ? 'is-under' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <li
                key={option.face}
                className={className}
                aria-label={`${option.label}: ${count} of 9`}
              >
                <span
                  className={`design-count__chip sticker--${option.colour}`}
                  aria-hidden="true"
                />
                <span className="design-count__name">{option.label}</span>
                <span className="design-count__value">{count} / 9</span>
              </li>
            );
          })}
        </ul>
      </div>

      {validation.status === 'incomplete' && (
        <div className="design-status design-status--incomplete" role="status">
          <span className="badge">Incomplete</span>
          <h3 className="design-status__title">Design is incomplete</h3>
          <p className="design-status__text">
            {validation.missing} of {DESIGN_MOVABLE_STICKER_COUNT} stickers still need a colour.{' '}
            {validation.assigned} of {DESIGN_MOVABLE_STICKER_COUNT} are coloured. Assign every
            sticker before the cube can be checked or solved.
          </p>
        </div>
      )}

      {validation.status === 'valid' && (
        <div className="design-status design-status--valid" role="status">
          <span className="badge badge--valid">Valid cube</span>
          <h3 className="design-status__title">This design is a legal cube</h3>
          <p className="design-status__text">
            Every piece, orientation and parity check passed. Continue to the cube to turn it
            yourself or ask for an automatic solution.
          </p>
        </div>
      )}

      {validation.status === 'invalid' && (
        <div className="design-status design-status--invalid" role="status">
          <span className="badge badge--danger">Cannot be solved</span>
          <h3 className="design-status__title">This design cannot be a real cube</h3>
          <p className="design-status__text">
            All stickers have a colour, but this layout is physically impossible. Your design was
            not changed. Correct the points below and check again.
          </p>
          <ul className="design-issues">
            {validation.issues.map((issue, index) => (
              <li key={`${issue.code}-${index}`} className="design-issue">
                <strong className="design-issue__title">{issue.title}</strong>
                <p className="design-issue__text">{issue.description}</p>
                <p className="design-issue__hint">{issue.hint}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="design-actions">
        <div className="design-field">
          <label className="design-field__label" htmlFor="design-name">
            Design name
          </label>
          <input
            id="design-name"
            className="design-field__input"
            type="text"
            value={draft.name}
            maxLength={DESIGN_NAME_MAX_LENGTH}
            placeholder="For example: My checker pattern"
            autoComplete="off"
            onChange={(event) => onNameChange(event.target.value)}
          />
        </div>

        {editingSaved && (
          <p className="design-hint">
            Editing a saved design. Saving replaces this entry; it does not create a duplicate.
          </p>
        )}
        {libraryFull && (
          <p className="design-warning" role="status">
            The saved design library is full ({libraryCount} of {limit}). Delete a saved design
            before saving a new one. No design was overwritten.
          </p>
        )}
        {!editingSaved && !libraryFull && (
          <p className="design-hint">
            {libraryCount} of {limit} saved designs used. A new design is saved as its own entry.
          </p>
        )}

        <div className="design-actions__row">
          <Button variant="primary" disabled={!valid} onClick={onContinue}>
            Continue to cube
          </Button>
          <Button variant="secondary" disabled={saveDisabled} onClick={onSave}>
            {saving ? 'Saving…' : editingSaved ? 'Save changes' : 'Save design'}
          </Button>
          <Button variant="ghost" onClick={onDiscard}>
            Discard draft
          </Button>
        </div>

        {message && (
          <p className={`design-message design-message--${message.tone}`} role="status">
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}

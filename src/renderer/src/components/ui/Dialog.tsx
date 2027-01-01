import { useEffect, useId, useRef, type ReactNode } from 'react';

import { Icon } from '../icons/Icon';

interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

function openNativeDialog(dialog: HTMLDialogElement): void {
  if (dialog.open) {
    return;
  }
  try {
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
      return;
    }
  } catch {
    // Some test environments have no showModal implementation.
  }
  dialog.setAttribute('open', '');
}

function closeNativeDialog(dialog: HTMLDialogElement): void {
  try {
    if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    }
  } catch {
    // Fall through to removing the attribute.
  }
  dialog.removeAttribute('open');
}

/**
 * Accessible modal dialog built on the native <dialog> element.
 * Escape, the close button and a click on the backdrop all call `onClose`.
 */
export function Dialog({ open, title, onClose, children, footer, className }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      openNativeDialog(dialog);
    } else {
      closeNativeDialog(dialog);
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={className ? `dialog ${className}` : 'dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      {open && (
        <div className="dialog__panel">
          <div className="dialog__header">
            <h2 id={titleId} className="dialog__title">
              {title}
            </h2>
            <button
              type="button"
              className="dialog__close"
              aria-label="Close dialog"
              onClick={onClose}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="dialog__body">{children}</div>
          {footer && <div className="dialog__footer">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useEffect, useRef } from 'react';

import { Button } from './button';

/**
 * A question that stops the owner before something is lost, on Base UI's Alert
 * Dialog. Escape and the main button stay; only `confirmLabel`, and
 * `otherAction` when there are two ways to go on, do something else. Render
 * it inside the panel it interrupts, so one Escape closes only the question.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  focusAfterConfirm,
  otherAction,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** The element that takes the focus when it goes on and the page stays. */
  focusAfterConfirm?: () => HTMLElement | null;
  /** A third button, before the main one. The page stays, and so does its focus. */
  otherAction?: { label: string; onClick: () => void };
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const confirmed = useRef(false);
  useEffect(() => {
    if (open) {
      confirmed.current = false;
    }
  }, [open]);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
    >
      <AlertDialog.Portal>
        {/* Over the panel too, which already has a scrim under it. */}
        <AlertDialog.Backdrop className="side-panel__scrim" forceRender />
        <AlertDialog.Viewport className="dialog-viewport">
          <AlertDialog.Popup
            className="sillar dialog"
            initialFocus={cancel}
            // Without focusAfterConfirm, what had the focus is leaving with the
            // confirmation.
            finalFocus={() =>
              confirmed.current ? (focusAfterConfirm?.() ?? false) : true
            }
          >
            <AlertDialog.Title className="dialog__title">
              {title}
            </AlertDialog.Title>
            <AlertDialog.Description className="dialog__message">
              {message}
            </AlertDialog.Description>
            <div className="dialog__foot">
              <Button
                onClick={() => {
                  confirmed.current = true;
                  onConfirm();
                }}
              >
                {confirmLabel}
              </Button>
              {otherAction ? (
                <Button onClick={otherAction.onClick}>
                  {otherAction.label}
                </Button>
              ) : null}
              <Button ref={cancel} variant="primary" onClick={onCancel}>
                {cancelLabel}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

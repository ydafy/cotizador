import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';

import { Icon } from './icon';

/**
 * A modal panel at the right of the page, on Base UI's Dialog: it traps the
 * focus, and Escape, a press outside and the close button ask to close it.
 * The head stays while the body scrolls.
 */
export function SidePanel({
  open,
  onClose,
  title,
  titleId,
  description,
  closeLabel,
  returnFocus,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Set it to move the focus to the title. */
  titleId?: string;
  /** The line under the title. */
  description?: string | undefined;
  /** The accessible name of the close button. */
  closeLabel: string;
  /** The element that takes the focus after it closes. */
  returnFocus: () => HTMLElement | null;
  children: ReactNode;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="side-panel__scrim" />
        <Dialog.Popup className="side-panel" finalFocus={returnFocus}>
          <div className="side-panel__head">
            <div className="side-panel__heading">
              <Dialog.Title
                id={titleId}
                className="side-panel__title"
                tabIndex={-1}
              >
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="side-panel__description">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close className="icon-button" aria-label={closeLabel}>
              <Icon name="x" />
            </Dialog.Close>
          </div>
          <div className="side-panel__body">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

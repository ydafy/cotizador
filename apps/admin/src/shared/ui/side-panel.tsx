import { Dialog } from '@base-ui/react/dialog';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

import { Icon } from './icon';
import { LinkButton } from './link-button';

/**
 * A modal panel at the right of the page, on Base UI's Dialog: it traps the
 * focus, and Escape, a press outside and the close button ask to close it.
 * The head and the foot stay while the body scrolls.
 */
export function SidePanel({
  open,
  onClose,
  title,
  titleId,
  description,
  closeLabel,
  returnFocus,
  contentKey,
  back,
  status,
  footer,
  initialFocus,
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
  /** Changes when other content takes its place while it stays open. */
  contentKey: string;
  /** A link over the title to what the panel showed before. */
  back?: { label: string; onClick: () => void } | undefined;
  /** News under the head, announced when it changes. It takes no focus. */
  status?: ReactNode;
  /** The actions of a form, always in sight. */
  footer?: ReactNode;
  /** The element that takes the focus when it opens, instead of the first control. */
  initialFocus?: () => HTMLElement | null;
  children: ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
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
        <Dialog.Popup
          className="side-panel"
          initialFocus={initialFocus}
          finalFocus={returnFocus}
        >
          <div className="side-panel__head">
            <div className="side-panel__heading">
              <FocusOnTitleFirst key={contentKey} titleRef={titleRef} />
              {back ? (
                <LinkButton icon={<Icon name="back" />} onClick={back.onClick}>
                  {back.label}
                </LinkButton>
              ) : null}
              <Dialog.Title
                ref={titleRef}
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
          {/* Always here: a screen reader announces only what changes inside. */}
          {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- `output` cannot hold the paragraphs of a notice */}
          <div className="side-panel__status" role="status">
            {status}
          </div>
          <div className="side-panel__body">{children}</div>
          {footer ? <div className="side-panel__foot">{footer}</div> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * Moves the focus to the title before the content that has it goes away. Base
 * UI gives a focus lost with its element to the whole panel one frame later,
 * which would take it from where the new content puts it. First in the panel,
 * because React removes the old content in that order.
 */
function FocusOnTitleFirst({
  titleRef,
}: {
  titleRef: RefObject<HTMLHeadingElement | null>;
}) {
  // A layout effect cleans up before the content leaves the page.
  useLayoutEffect(
    () => () => {
      const title = titleRef.current;
      if (title?.closest('[role="dialog"]')?.contains(document.activeElement)) {
        title.focus();
      }
    },
    [titleRef],
  );
  return null;
}

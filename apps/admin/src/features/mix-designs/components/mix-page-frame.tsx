import { Link } from '@tanstack/react-router';
import {
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';
import { Notice } from '@/shared/ui/notice';

/** The page's heading, which takes the focus when what held it is gone. */
export const MIX_DESIGN_TITLE_ID = 'mix-design-title';

/** The way back, the name and the actions, above each state of a page of Mezclas. */
export function MixPageFrame({
  title,
  archived = false,
  caption,
  busy = false,
  notices,
  actions,
  backTo = null,
  onBack,
  editor = false,
  children,
}: {
  title: string;
  archived?: boolean;
  caption?: ReactNode;
  busy?: boolean;
  notices?: ReactNode;
  actions?: ReactNode;
  /** The mix design that the link goes back to. Null is the list. */
  backTo?: { id: string; name: string } | null;
  /** Goes back in place of the link. Without it, the link opens its page. */
  onBack: (() => void) | undefined;
  /** As tall as the main area, for the bar of a form at its end. */
  editor?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const page = useRef<HTMLDivElement>(null);
  // It opens at its start, wherever the page before it was.
  useLayoutEffect(() => {
    const area = page.current?.closest('main');
    if (area) {
      area.scrollTop = 0;
    }
  }, []);
  const back = {
    className: 'link-button',
    onClick:
      onBack &&
      ((event: MouseEvent) => {
        if (opensHere(event)) {
          event.preventDefault();
          onBack();
        }
      }),
  };
  return (
    <div
      ref={page}
      className={editor ? 'mix mix--editor' : 'mix'}
      aria-busy={busy || undefined}
    >
      {notices}
      <div className="mix__head">
        <div className="mix__heading">
          {backTo ? (
            <Link {...back} to="/mezclas/$id" params={{ id: backTo.id }}>
              <Icon name="back" />
              {backTo.name}
            </Link>
          ) : (
            <Link {...back} to="/mezclas">
              <Icon name="back" />
              {t('mixDesigns.title')}
            </Link>
          )}
          <div className="mix__title">
            <h1 id={MIX_DESIGN_TITLE_ID} className="page__title" tabIndex={-1}>
              {title}
            </h1>
            {archived ? (
              <span className="pill pill--inverse">
                {t('mixDesigns.detail.archivedLabel')}
              </span>
            ) : null}
          </div>
          {caption}
        </div>
        {actions ? <div className="mix__actions">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

/** A plain click, and not one that asks for another tab. */
const opensHere = (event: MouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

/** The address names a mix design that the company does not have. */
export function MixDesignNotFound() {
  const { t } = useTranslation();
  return (
    <Notice
      tone="info"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- `output` cannot hold the paragraphs of a notice
      role="status"
      title={t('costs.mixDesigns.errors.notFound')}
    />
  );
}

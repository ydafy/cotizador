import {
  mixDesignLines,
  type MixDesign,
  type MixDesignLineItem,
} from '@cotizador/costs/mix-design-rows';
import { Link } from '@tanstack/react-router';
import {
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Icon } from '@/shared/ui/icon';
import { LinkButton } from '@/shared/ui/link-button';
import { Notice } from '@/shared/ui/notice';

import { useMixDesignLabels } from '../hooks/use-mix-design-labels';
import type { MixDesignsRead } from '../hooks/use-mix-designs';
import type { MixDesignNews } from '../logic/mix-design-news';
import { ReadFailure } from './read-failure';

/** The page's heading, which takes the focus when what held it is gone. */
export const MIX_DESIGN_TITLE_ID = 'mix-design-title';
const ARCHIVE_ID = 'mix-design-archive';
/** **Agregar precio** of a line, which takes the focus when its form closes. */
export const addPriceId = (materialId: string) => `add-price-${materialId}`;

/**
 * One mix design in each state (09-mezclas-lista-y-detalle.html, frames 3 to
 * 6 and 12): f'c, slump and TMA, and its lines in the unit of each material.
 * It shows what the list already read. No cost (S9).
 */
export function MixDesignDetail({
  read,
  mixDesignId,
  news,
  archiving,
  onArchive,
  onAddPrice,
  onBack,
}: {
  read: MixDesignsRead;
  /** Null when the address has no id. */
  mixDesignId: string | null;
  /** What the owner just did here. */
  news: MixDesignNews | null;
  /** An archive or a restore is on its way. */
  archiving: boolean;
  onArchive: (archive: boolean) => void;
  onAddPrice: (materialId: string) => void;
  /** Goes back to the list that opened it. Without it, the link opens the list. */
  onBack: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const { data, error, today } = read;
  const mix = data?.value.mixes.find(({ id }) => id === mixDesignId);
  const missing = mixDesignId === null || (data !== null && !mix);

  if (missing || !data || !mix) {
    return (
      <DetailFrame
        onBack={onBack}
        title={t('mixDesigns.detail.title')}
        busy={!missing && !error}
        caption={
          missing || error ? null : (
            <output className="home__caption">
              {t('mixDesigns.detail.loading')}
            </output>
          )
        }
      >
        {missing ? (
          <Notice
            tone="info"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- `output` cannot hold the paragraphs of a notice
            role="status"
            title={t('costs.mixDesigns.errors.notFound')}
          />
        ) : error ? (
          <ReadFailure read={read} nextFocusId={MIX_DESIGN_TITLE_ID} />
        ) : (
          <DetailSkeleton />
        )}
      </DetailFrame>
    );
  }

  const { lines, materials, prices } = data.value;
  return (
    <DetailFrame
      onBack={onBack}
      title={mix.name}
      archived={mix.archivedAt !== null}
      notices={
        <>
          <News news={news} name={mix.name} />
          <ReadFailure read={read} nextFocusId={MIX_DESIGN_TITLE_ID} />
        </>
      }
      actions={
        <ArchiveButton
          key={mix.id}
          mix={mix}
          busy={archiving}
          onArchive={onArchive}
        />
      }
    >
      <Facts mix={mix} />
      <Lines
        name={mix.name}
        items={mixDesignLines(
          lines.filter((line) => line.mixDesignId === mix.id),
          materials,
          prices,
          today,
        )}
        onAddPrice={onAddPrice}
      />
    </DetailFrame>
  );
}

/** The way back, the name and the actions, above each state. */
function DetailFrame({
  title,
  archived = false,
  caption,
  busy = false,
  notices,
  actions,
  onBack,
  children,
}: {
  title: string;
  archived?: boolean;
  caption?: ReactNode;
  busy?: boolean;
  notices?: ReactNode;
  actions?: ReactNode;
  onBack: (() => void) | undefined;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const page = useRef<HTMLDivElement>(null);
  // It opens at its start, wherever the list was.
  useLayoutEffect(() => {
    const area = page.current?.closest('main');
    if (area) {
      area.scrollTop = 0;
    }
  }, []);
  return (
    <div ref={page} className="mix" aria-busy={busy || undefined}>
      {notices}
      <div className="mix__head">
        <div className="mix__heading">
          <Link
            className="link-button"
            to="/mezclas"
            onClick={
              onBack &&
              ((event) => {
                if (opensHere(event)) {
                  event.preventDefault();
                  onBack();
                }
              })
            }
          >
            <Icon name="back" />
            {t('mixDesigns.title')}
          </Link>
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

/** What just happened, or why it did not. */
function News({ news, name }: { news: MixDesignNews | null; name: string }) {
  const { t } = useTranslation();
  const failed = news?.kind === 'failed' ? news.error : null;
  const done = ((): string | null => {
    switch (news?.kind) {
      case 'archived':
        return t('mixDesigns.archive.archived', { name });
      case 'restored':
        return t('mixDesigns.archive.restored', { name });
      case 'priceSaved':
        return t('materials.priceSaved', { name: news.material });
      case 'failed':
      case undefined:
        return null;
      default: {
        const unhandled: never = news;
        return unhandled;
      }
    }
  })();
  return (
    <>
      {/* Always here: a screen reader announces only what changes inside. */}
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- `output` cannot hold the paragraphs of a notice */}
      <div className="mix__news" role="status">
        {done ? <Notice tone="success" title={done} /> : null}
      </div>
      {failed ? (
        <Notice
          tone="danger"
          role="alert"
          title={
            failed === 'unconfirmed'
              ? t('mixDesigns.archive.unconfirmed.title')
              : t('mixDesigns.archive.failed')
          }
        >
          <p className="notice__text">
            {failed === 'unconfirmed'
              ? t('mixDesigns.archive.unconfirmed.message')
              : t(`costs.mixDesigns.errors.${failed}`)}
          </p>
        </Notice>
      ) : null}
    </>
  );
}

/** **Archivar** or **Restaurar**, which ask first (frame 5), as in the mobile app. */
function ArchiveButton({
  mix,
  busy,
  onArchive,
}: {
  mix: MixDesign;
  busy: boolean;
  onArchive: (archive: boolean) => void;
}) {
  const { t } = useTranslation();
  const archives = mix.archivedAt === null;
  const [question, setQuestion] = useState({ open: false, archive: archives });
  const close = () => {
    setQuestion((asked) => ({ ...asked, open: false }));
  };
  const words = question.archive ? 'confirmArchive' : 'confirmRestore';
  return (
    <>
      <Button
        id={ARCHIVE_ID}
        disabled={busy}
        focusableWhenDisabled
        onClick={() => {
          setQuestion({ open: true, archive: archives });
        }}
      >
        {busy
          ? t('mixDesigns.archive.saving')
          : archives
            ? t('mixDesigns.archive.archive')
            : t('mixDesigns.archive.restore')}
      </Button>
      <ConfirmDialog
        open={question.open}
        title={t(`mixDesigns.archive.${words}.title`)}
        message={t(`mixDesigns.archive.${words}.message`, { name: mix.name })}
        confirmLabel={t(`mixDesigns.archive.${words}.confirm`)}
        cancelLabel={t('mixDesigns.archive.cancel')}
        focusAfterConfirm={() => document.getElementById(ARCHIVE_ID)}
        onConfirm={() => {
          close();
          onArchive(question.archive);
        }}
        onCancel={close}
      />
    </>
  );
}

function Facts({ mix }: { mix: MixDesign }) {
  const { t } = useTranslation();
  const labels = useMixDesignLabels();
  return (
    <dl className="sillar mix-facts">
      {(['strength', 'slump', 'maxAggregateSize'] as const).map((fact) => (
        <div key={fact}>
          <dt>{t(`mixDesigns.facts.${fact}`)}</dt>
          <dd>{labels[fact](mix)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The recipe. A material with no price today offers its form right there. */
function Lines({
  name,
  items,
  onAddPrice,
}: {
  name: string;
  items: readonly MixDesignLineItem[];
  onAddPrice: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const labels = useMixDesignLabels();
  return (
    <section className="home-group" aria-labelledby="mix-design-lines">
      <div className="mix__group-head">
        <h2 id="mix-design-lines" className="home-group__title">
          {t('mixDesigns.detail.lines')}
        </h2>
        <p className="home__caption">
          {items.length === 1
            ? t('mixDesigns.detail.lineCountOne')
            : t('mixDesigns.detail.lineCountMany', { count: items.length })}
        </p>
      </div>
      <div className="sillar home-panel">
        <table className="mix-table mix-table--lines">
          <caption className="mix-table__caption">
            {t('mixDesigns.detail.caption', { name })}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t('mixDesigns.detail.columnMaterial')}</th>
              <th scope="col">{t('mixDesigns.detail.columnKind')}</th>
              <th scope="col" className="mix-table__number">
                {t('mixDesigns.detail.columnQuantity')}
              </th>
              <th scope="col" className="mix-table__notices">
                {t('mixDesigns.table.notices')}
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const { line, material, hasPrice } = item;
              return (
                <tr key={line.id}>
                  <th scope="row">{material.name}</th>
                  <td className="mix-table__kind">
                    {t(`costs.materials.kinds.${material.kind}`)}
                  </td>
                  <td className="mix-table__number mix-table__number--main">
                    {labels.quantity(item)}
                  </td>
                  <td className="mix-table__notices">
                    {hasPrice ? null : (
                      <div className="mix-table__no-price">
                        <span className="pill pill--warning">
                          <Icon name="warn" />
                          {t('costs.mixDesigns.noPrice')}
                        </span>
                        <LinkButton
                          id={addPriceId(material.id)}
                          aria-label={t('mixDesigns.detail.addPriceFor', {
                            name: material.name,
                          })}
                          onClick={() => {
                            onAddPrice(material.id);
                          }}
                        >
                          {t('mixDesigns.detail.addPrice')}
                        </LinkButton>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** The shape of the facts and the recipe, still and hidden from a screen reader. */
function DetailSkeleton() {
  return (
    <>
      <div className="sillar mix-facts" aria-hidden="true">
        {['strength', 'slump', 'size'].map((fact) => (
          <div key={fact}>
            <span className="skeleton-line skeleton-line--short" />
            <span className="skeleton-line skeleton-line--figure" />
          </div>
        ))}
      </div>
      <div className="sillar home-panel" aria-hidden="true">
        {['a', 'b', 'c', 'd'].map((row) => (
          <div key={row} className="mix-skeleton-row">
            {['name', 'kind', 'quantity'].map((cell) => (
              <span
                key={cell}
                className="skeleton-line skeleton-line--medium"
              />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

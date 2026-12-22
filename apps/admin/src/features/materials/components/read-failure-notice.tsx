import { useTranslation } from 'react-i18next';

import { Notice } from '@/shared/ui/notice';

import { useMaterialLabels } from '../hooks/use-material-labels';
import type { MaterialsRead } from './materials-view';
import { RetryButton } from './retry-button';

/**
 * A failed read with its **Reintentar**: the first one, or a refresh that
 * keeps the rows and says from when they are. Nothing without a failure.
 */
export function ReadFailureNotice({
  read: { data, error, failures, loading, today, retry },
  nextFocusId,
  role,
}: {
  read: MaterialsRead;
  /** The id of the element that takes the focus when the retry works. */
  nextFocusId: string;
  /** None inside a live region, which already announces it. */
  role?: 'alert' | 'status';
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  if (!error) {
    return null;
  }
  const reason = t(`costs.materials.errors.${error}`);
  return (
    <Notice
      tone="danger"
      role={role}
      title={data ? t('materials.refreshFailed') : t('materials.loadFailed')}
      action={
        <RetryButton
          retry={retry}
          loading={loading}
          nextFocusId={nextFocusId}
        />
      }
    >
      {/* A new element for each failure, so the same words are announced
          again, and the button beside them keeps the focus. */}
      <p key={failures} className="notice__text">
        {data ? `${reason} ${labels.stale(data.loadedAt, today)}` : reason}
      </p>
    </Notice>
  );
}

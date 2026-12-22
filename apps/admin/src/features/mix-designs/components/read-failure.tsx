import { useTranslation } from 'react-i18next';

import { ReadFailureNotice } from '@/shared/ui/read-failure-notice';

import type { MixDesignsRead } from '../hooks/use-mix-designs';

/** The failed read of the mix designs, the first one or a refresh. Nothing without a failure. */
export function ReadFailure({
  read,
  nextFocusId,
}: {
  read: MixDesignsRead;
  /** The id of the element that takes the focus when the retry works. */
  nextFocusId: string;
}) {
  const { t } = useTranslation();
  if (!read.error) {
    return null;
  }
  return (
    <ReadFailureNotice
      read={read}
      title={
        read.data ? t('mixDesigns.refreshFailed') : t('mixDesigns.loadFailed')
      }
      reason={t(`costs.mixDesigns.errors.${read.error}`)}
      nextFocusId={nextFocusId}
      role={read.data ? 'status' : 'alert'}
    />
  );
}

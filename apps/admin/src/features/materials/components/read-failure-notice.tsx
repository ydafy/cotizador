import { useTranslation } from 'react-i18next';

import { ReadFailureNotice as SharedReadFailureNotice } from '@/shared/ui/read-failure-notice';

import type { MaterialsRead } from './materials-view';

/** The failed read of the materials. Nothing without a failure. */
export function ReadFailureNotice({
  read,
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
  if (!read.error) {
    return null;
  }
  return (
    <SharedReadFailureNotice
      read={read}
      title={
        read.data ? t('materials.refreshFailed') : t('materials.loadFailed')
      }
      reason={t(`costs.materials.errors.${read.error}`)}
      nextFocusId={nextFocusId}
      role={role}
    />
  );
}

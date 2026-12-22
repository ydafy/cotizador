import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from './confirm-dialog';

/** The question of a form with changes that somebody is leaving (use-leave-form.ts). */
export function LeaveQuestion({
  asking,
  answer,
}: {
  asking: boolean;
  answer: (leave: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open={asking}
      title={t('materials.leave.title')}
      message={t('materials.leave.message')}
      confirmLabel={t('materials.leave.discard')}
      cancelLabel={t('materials.leave.keep')}
      onConfirm={() => {
        answer(true);
      }}
      onCancel={() => {
        answer(false);
      }}
    />
  );
}

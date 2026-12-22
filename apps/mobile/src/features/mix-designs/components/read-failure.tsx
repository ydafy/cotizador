import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';
import { useTranslation } from 'react-i18next';

import { Notice } from '@/shared/ui/notice';

/**
 * A read that failed, with a retry (none for a mix design that is not there).
 */
export function ReadFailure({
  error,
  onRetry,
}: {
  error: MixDesignErrorKey;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Notice
      title={t(`costs.mixDesigns.errors.${error}`)}
      actionLabel={error === 'notFound' ? undefined : t('mixDesigns.retry')}
      onAction={onRetry}
    />
  );
}

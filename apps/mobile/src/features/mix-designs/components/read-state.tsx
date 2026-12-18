import { useTranslation } from 'react-i18next';

import { Text } from '@/shared/theme/theme';
import { Notice } from '@/shared/ui/notice';

import type { MixDesignErrorKey } from '../logic/mix-design-error';

/**
 * What a screen shows while its read has no answer: the failure with a retry
 * (none for a mix design that is not there), or that it is loading.
 */
export function ReadState({
  error,
  loadingLabel,
  onRetry,
}: {
  error: MixDesignErrorKey | null;
  loadingLabel: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  if (!error) {
    return <Text variant="body">{loadingLabel}</Text>;
  }
  return (
    <Notice
      title={t(`mixDesigns.errors.${error}`)}
      actionLabel={error === 'notFound' ? undefined : t('mixDesigns.retry')}
      onAction={onRetry}
    />
  );
}

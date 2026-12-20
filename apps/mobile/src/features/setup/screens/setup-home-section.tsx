import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { Notice } from '@/shared/ui/notice';

import { SetupCard } from '../components/setup-card';
import { SetupSummaryCard } from '../components/setup-summary-card';
import { useSetup } from '../hooks/use-setup';

/**
 * The owner's part of the home (S12): while the setup is not complete, the
 * "Configura tu planta" card that opens the wizard at the step the data is
 * at; once there is a material, the summary of what was entered. It reads on
 * focus, so it is current when the owner comes back from the wizard.
 */
export function SetupHomeSection({
  companyId,
  onOpenSetup,
}: {
  companyId: string;
  onOpenSetup: () => void;
}) {
  const { t } = useTranslation();
  const { setup, error, refresh } = useSetup(companyId);
  return (
    <Box gap="m">
      {error ? (
        <Notice
          title={t('setup.loadFailed')}
          message={t(`setup.errors.${error}`)}
          actionLabel={t('setup.retry')}
          onAction={refresh}
        />
      ) : null}
      {setup === null && !error ? (
        <Text variant="caption">{t('setup.loading')}</Text>
      ) : null}
      {setup && setup.progress !== 'complete' ? (
        <SetupCard
          step={setup.progress}
          summary={setup.summary}
          onOpen={onOpenSetup}
        />
      ) : null}
      {setup && setup.summary.materialCount > 0 ? (
        <SetupSummaryCard summary={setup.summary} />
      ) : null}
    </Box>
  );
}

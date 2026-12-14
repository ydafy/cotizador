import { useTranslation } from 'react-i18next';

import type { EnvVariable } from '../env';
import { Text } from '../theme/theme';
import { MessageScreen } from './message-screen';

/**
 * Shown instead of the app when the build's variables are invalid (S12). It
 * names the variables, never their values, and renders no route, so the app
 * stops here instead of crashing in a loop.
 */
export function ConfigErrorScreen({
  invalidVariables,
}: {
  invalidVariables: EnvVariable[];
}) {
  const { t } = useTranslation();
  return (
    <MessageScreen
      title={t('configError.title')}
      message={t('configError.message')}
    >
      <Text variant="caption">
        {t('configError.variables', { variables: invalidVariables.join(', ') })}
      </Text>
    </MessageScreen>
  );
}

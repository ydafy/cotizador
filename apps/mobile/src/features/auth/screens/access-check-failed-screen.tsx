import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { MessageScreen } from '@/shared/ui/message-screen';

import { useSession } from '../hooks/session-provider';

/** The membership could not be read, for example offline. The user retries or signs out. */
export function AccessCheckFailedScreen() {
  const { t } = useTranslation();
  const { state, retry, signOut } = useSession();
  const reason = state.status === 'failed' ? state.error : 'unknown';
  return (
    <MessageScreen
      title={t('auth.checkFailed.title')}
      message={t(`auth.errors.${reason}`)}
    >
      <Box gap="s">
        <Button label={t('auth.checkFailed.retry')} onPress={retry} />
        <Button
          variant="secondary"
          label={t('auth.signOut')}
          onPress={signOut}
        />
      </Box>
    </MessageScreen>
  );
}

import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { MessageScreen } from '@/shared/ui/message-screen';

import { useSession } from '../hooks/session-provider';
import { waitsForNetwork } from '../logic/auto-retry';

/**
 * The membership could not be read. The user retries or signs out. Offline, the
 * app also keeps trying, so it says the same as the loading screen before it.
 */
export function AccessCheckFailedScreen() {
  const { t } = useTranslation();
  const { state, retry, signOut } = useSession();
  const reason = state.status === 'failed' ? state.error : 'unknown';
  const waiting = waitsForNetwork({ kind: 'failed', error: reason });
  return (
    <MessageScreen
      title={t(waiting ? 'waitingForNetwork.title' : 'auth.checkFailed.title')}
      message={t(
        waiting ? 'waitingForNetwork.message' : `auth.errors.${reason}`,
      )}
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

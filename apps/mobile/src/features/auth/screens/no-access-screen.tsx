import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { MessageScreen } from '@/shared/ui/message-screen';

import { useSession } from '../hooks/session-provider';

/** A signed-in user without a membership or a pending invitation (S3, S4). */
export function NoAccessScreen() {
  const { t } = useTranslation();
  const { signOut } = useSession();
  return (
    <MessageScreen
      title={t('auth.noAccess.title')}
      message={t('auth.noAccess.message')}
    >
      <Button label={t('auth.signOut')} onPress={signOut} />
    </MessageScreen>
  );
}

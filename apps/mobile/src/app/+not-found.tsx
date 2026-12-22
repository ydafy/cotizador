import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/features/auth/hooks/session-provider';
import { Button } from '@/shared/ui/button';
import { MessageScreen } from '@/shared/ui/message-screen';

/**
 * An unknown link. Signed out, the home route is guarded and the router ignores
 * it, so the button goes to the sign-in screen.
 */
export default function NotFound() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state } = useSession();
  return (
    <MessageScreen title={t('notFound.title')} message={t('notFound.message')}>
      <Button
        label={t('notFound.home')}
        onPress={() => {
          router.replace(state.status === 'signed-out' ? '/sign-in' : '/');
        }}
      />
    </MessageScreen>
  );
}

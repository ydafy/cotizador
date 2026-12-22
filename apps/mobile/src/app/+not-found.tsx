import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { MessageScreen } from '@/shared/ui/message-screen';

/** An unknown link. The home route sends each user to their own start, or to sign in. */
export default function NotFound() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <MessageScreen title={t('notFound.title')} message={t('notFound.message')}>
      <Button
        label={t('notFound.home')}
        onPress={() => {
          router.replace('/');
        }}
      />
    </MessageScreen>
  );
}

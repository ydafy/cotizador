import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { Icon } from '@/shared/ui/icon';
import { Notice } from '@/shared/ui/notice';

import { useSession } from '../hooks/session-provider';

/** **Cerrar sesión** on a sign-in card. */
export function SignOutButton() {
  const { t } = useTranslation();
  const { signOut } = useSession();
  return (
    <div>
      <Button icon={<Icon name="out" />} onClick={signOut}>
        {t('auth.signOut')}
      </Button>
    </div>
  );
}

/** Shown after a sign-out failed: the session is still open in this browser. */
export function SignOutFailedNotice() {
  const { t } = useTranslation();
  const { signOutFailed } = useSession();
  if (!signOutFailed) {
    return null;
  }
  return (
    <Notice tone="danger" role="alert" title={t('auth.signOutFailed.title')}>
      <p className="sign-in__notice-text">{t('auth.signOutFailed.message')}</p>
    </Notice>
  );
}

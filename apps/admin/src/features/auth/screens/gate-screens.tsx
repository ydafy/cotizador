import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';
import { Icon } from '@/shared/ui/icon';
import { Notice } from '@/shared/ui/notice';

import { AuthLead } from '../components/auth-layout';
import {
  SignOutButton,
  SignOutFailedNotice,
} from '../components/sign-out-button';
import { useSession } from '../hooks/session-provider';

/**
 * State 4 of design/admin-desktop/01-entrar.html: a seller signed in. The
 * session exists, so the only action is to close it (S1).
 */
export function SellerGateScreen({ companyName }: { companyName: string }) {
  const { t } = useTranslation();
  return (
    <section className="sign-in__card" aria-labelledby="seller-gate-title">
      <Icon name="lock" />
      <AuthLead titleId="seller-gate-title" title={t('ownerGate.title')}>
        {t('ownerGate.message', { company: companyName })}
      </AuthLead>
      <SignOutFailedNotice />
      <SignOutButton />
    </section>
  );
}

/** State 5: a signed-in user without a membership or a pending invitation. */
export function NoAccessScreen() {
  const { t } = useTranslation();
  return (
    <section className="sign-in__card" aria-labelledby="no-access-title">
      <AuthLead titleId="no-access-title" title={t('auth.noAccess.title')}>
        {t('auth.noAccess.message')}
      </AuthLead>
      <SignOutFailedNotice />
      <SignOutButton />
    </section>
  );
}

/** State 5, the failed check: the membership could not be read, for example offline. */
export function CheckFailedScreen() {
  const { t } = useTranslation();
  const { state, retry } = useSession();
  const reason = state.status === 'failed' ? state.error : 'unknown';
  return (
    <section className="sign-in__card" aria-label={t('auth.checkFailed.title')}>
      <Notice tone="danger" role="alert" title={t('auth.checkFailed.title')}>
        <p className="sign-in__notice-text">{t(`auth.errors.${reason}`)}</p>
        <div>
          <Button onClick={retry}>{t('auth.checkFailed.retry')}</Button>
        </div>
      </Notice>
      <SignOutFailedNotice />
      <SignOutButton />
    </section>
  );
}

/** While the stored session or the membership is being read. */
export function SessionLoadingScreen() {
  const { t } = useTranslation();
  return <output className="sign-in__caption">{t('auth.loading')}</output>;
}

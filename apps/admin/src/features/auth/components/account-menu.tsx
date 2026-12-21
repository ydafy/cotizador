import { Button as BaseButton } from '@base-ui/react/button';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/shared/ui/icon';

import { useSession } from '../hooks/session-provider';

/** The owner's name and **Cerrar sesión**, at the right of the top bar. */
export function AccountMenu() {
  const { t } = useTranslation();
  const { state, signOut } = useSession();
  if (state.status !== 'member') {
    return null;
  }
  return (
    <div className="account">
      <span className="account__name">{state.member.displayName}</span>
      <BaseButton type="button" className="header-action" onClick={signOut}>
        <Icon name="out" />
        {t('auth.signOut')}
      </BaseButton>
    </div>
  );
}

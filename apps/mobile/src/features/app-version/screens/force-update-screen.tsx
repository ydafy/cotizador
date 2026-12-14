import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { MessageScreen } from '@/shared/ui/message-screen';

import { selectStoreUrl } from '../logic/select-store-url';

/** Blocks the app when the installed version is below the minimum supported one (S13). */
export function ForceUpdateScreen() {
  const { t } = useTranslation();
  const storeUrl = selectStoreUrl(Constants.expoConfig?.extra, Platform.OS);
  return (
    <MessageScreen
      title={t('forceUpdate.title')}
      message={t('forceUpdate.message')}
    >
      {storeUrl ? (
        <Button
          label={t('forceUpdate.action')}
          onPress={() => {
            void Linking.openURL(storeUrl);
          }}
        />
      ) : (
        <Text variant="caption">{t('forceUpdate.noStoreLink')}</Text>
      )}
    </MessageScreen>
  );
}

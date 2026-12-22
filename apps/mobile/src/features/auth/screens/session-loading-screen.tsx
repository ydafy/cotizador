import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator } from 'react-native';

import { Box, useAppTheme } from '@/shared/theme/theme';
import { MessageScreen } from '@/shared/ui/message-screen';

// A normal start ends well before this.
const WAITING_AFTER_MS = 5_000;

/**
 * While the stored session or the membership is being read. When it takes long,
 * it says that the app cannot connect and keeps trying. There is no retry
 * button, because the app is already retrying.
 */
export function SessionLoadingScreen() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [waiting, setWaiting] = useState(false);
  const title = t('waitingForNetwork.title');
  const message = t('waitingForNetwork.message');

  useEffect(() => {
    const timer = setTimeout(() => {
      setWaiting(true);
    }, WAITING_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (waiting) {
      AccessibilityInfo.announceForAccessibility(`${title}. ${message}`);
    }
  }, [waiting, title, message]);

  const spinner = (
    <ActivityIndicator
      size="large"
      color={theme.colors.accent}
      accessibilityLabel={t('auth.loading')}
    />
  );
  if (waiting) {
    return (
      <MessageScreen title={title} message={message}>
        {spinner}
      </MessageScreen>
    );
  }
  return (
    <Box
      flex={1}
      backgroundColor="background"
      alignItems="center"
      justifyContent="center"
    >
      {spinner}
    </Box>
  );
}

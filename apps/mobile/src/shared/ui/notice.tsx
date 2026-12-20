import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

import { Icon } from './icon';
import { LinkButton } from './link-button';

/**
 * How a notice reads: `danger` is what failed (the artboard's
 * `.notice.danger`), `success` confirms what just happened (the artboard's
 * `.toast`, such as "Archivaste …").
 */
export type NoticeTone = 'danger' | 'success';

/**
 * A notice above the content: the title in bold, what to do below, and an
 * optional text action such as "Reintentar". Screen readers hear it as soon
 * as it appears: TalkBack through the live region, and VoiceOver, which has
 * no live region, through an announcement of the title and the message.
 */
export function Notice({
  title,
  message,
  actionLabel,
  onAction,
  tone = 'danger',
}: {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: NoticeTone;
}) {
  const success = tone === 'success';
  useEffect(() => {
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(
        message ? `${title}. ${message}` : title,
      );
    }
  }, [title, message]);
  return (
    <Sillar
      chamfer="m"
      borderWidth="strong"
      edge={success ? 'inverse' : 'danger'}
      fill={success ? 'inverse' : 'surface'}
      padding="m"
      flexDirection="row"
      gap="s"
      alignItems="flex-start"
      accessibilityLiveRegion="polite"
      accessibilityRole={success ? 'text' : 'alert'}
    >
      <Icon
        name={success ? 'check' : 'error'}
        color={success ? 'onInverse' : 'danger'}
        size={20}
      />
      <Box flex={1} minWidth={0} gap="xs">
        <Text
          variant="body"
          fontWeight="700"
          color={success ? 'onInverse' : 'danger'}
        >
          {title}
        </Text>
        {message ? (
          success ? (
            <Text variant="caption" color="onInverseMuted">
              {message}
            </Text>
          ) : (
            <Text variant="caption">{message}</Text>
          )
        ) : null}
        {actionLabel && onAction ? (
          <LinkButton label={actionLabel} onPress={onAction} />
        ) : null}
      </Box>
    </Sillar>
  );
}

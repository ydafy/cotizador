import { Box, Text } from '@/shared/theme/theme';
import { Icon } from '@/shared/ui/icon';
import { Sillar } from '@/shared/ui/sillar';

/**
 * A warning inside a section (the artboard's `.notice`), such as no mix
 * designs yet. A failure uses the shared `Notice`, which has no warning tone.
 */
export function QuoteNotice({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <Sillar
      chamfer="m"
      borderWidth="strong"
      edge="warning"
      fill="surface"
      padding="m"
      flexDirection="row"
      gap="s"
      alignItems="flex-start"
      accessibilityLiveRegion="polite"
    >
      <Icon name="warning" color="warning" size={20} />
      <Box flex={1} gap="xs">
        <Text variant="body" fontWeight="700" color="warning">
          {title}
        </Text>
        <Text variant="body">{message}</Text>
      </Box>
    </Sillar>
  );
}

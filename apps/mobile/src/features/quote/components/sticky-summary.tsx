import { typography } from '@cotizador/design-tokens';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Icon } from '@/shared/ui/icon';
import { ReadyMark } from '@/shared/ui/illustrations/ready-mark';
import { Sillar } from '@/shared/ui/sillar';

/** Touch targets of ADR 0008. */
const MIN_TOUCH = 44;

/** What the top line of the summary says. */
export type SummaryGuide =
  | { kind: 'missing'; text: string; goLabel: string; goHint: string }
  | { kind: 'ready'; text: string }
  | { kind: 'blocked'; text: string };

/**
 * The summary fixed at the bottom of the quote (the artboard's `.q-sum`), a
 * dark inverse block. Its top line names the next missing item and jumps to
 * it, or says the quote is ready. Below, what was chosen and the price, which
 * says "Precio pendiente" until a tariff exists (S3). Tapping it opens the
 * customer summary. Screen readers hear it change, as a status.
 */
export function StickySummary({
  guide,
  onGo,
  headline,
  details,
  priceText,
  priceHint,
  openLabel,
  onOpen,
}: {
  guide: SummaryGuide;
  onGo: () => void;
  headline: string;
  details: string;
  priceText: string;
  priceHint: string;
  openLabel: string;
  /** Undefined when the summary cannot open, such as with no mix designs. */
  onOpen?: () => void;
}) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Box
      backgroundColor="inverse"
      paddingHorizontal="l"
      paddingTop="s"
      style={{ paddingBottom: insets.bottom + theme.spacing.l }}
      role="status"
      accessibilityLiveRegion="polite"
    >
      {guide.kind === 'missing' ? (
        <Pressable
          onPress={onGo}
          accessibilityRole="button"
          accessibilityLabel={guide.text}
          accessibilityHint={guide.goHint}
        >
          <Sillar
            chamfer="s"
            edge="onInverseMuted"
            fill="inverse"
            minHeight={MIN_TOUCH}
            paddingHorizontal="m"
            flexDirection="row"
            alignItems="center"
            gap="s"
          >
            <Box flex={1}>
              <Text variant="body" fontWeight="600" color="onInverse">
                {guide.text}
              </Text>
            </Box>
            <Text
              variant="label"
              color="onInverse"
              textDecorationLine="underline"
            >
              {guide.goLabel}
            </Text>
            <Icon name="chevron" color="onInverse" size={14} />
          </Sillar>
        </Pressable>
      ) : (
        <Box
          minHeight={MIN_TOUCH}
          flexDirection="row"
          alignItems="center"
          gap="s"
        >
          {/* The mark goes on this line only, never next to the total (T5). */}
          {guide.kind === 'ready' ? <ReadyMark /> : null}
          <Text variant="body" fontWeight="600" color="onInverse">
            {guide.text}
          </Text>
        </Box>
      )}
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${headline}. ${details}. ${priceText}. ${priceHint}`}
        accessibilityHint={onOpen ? openLabel : undefined}
        accessibilityState={{ disabled: !onOpen }}
        style={{ minHeight: MIN_TOUCH, paddingTop: theme.spacing.s }}
      >
        <Box gap="xs">
          <Text variant="label" color="onInverse">
            {headline}
          </Text>
          <Text variant="caption" color="onInverseMuted">
            {details}
          </Text>
          <Box
            flexDirection="row"
            alignItems="baseline"
            justifyContent="space-between"
            gap="s"
            marginTop="xs"
          >
            <Text
              variant="display"
              fontSize={typography.total.fontSize}
              lineHeight={typography.total.lineHeight}
              color="onInverseEmphasis"
            >
              {priceText}
            </Text>
            {onOpen ? (
              <Box flexDirection="row" alignItems="center">
                <Text
                  variant="label"
                  color="onInverse"
                  textDecorationLine="underline"
                >
                  {openLabel}
                </Text>
                <Icon name="chevron" color="onInverse" size={14} />
              </Box>
            ) : null}
          </Box>
          <Text variant="caption" color="onInverseMuted">
            {priceHint}
          </Text>
        </Box>
      </Pressable>
    </Box>
  );
}

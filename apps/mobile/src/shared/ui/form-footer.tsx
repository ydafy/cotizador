import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, useAppTheme } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';

/**
 * The bar under a form (the artboard's `.actions`): cancel on the left and
 * the main action, twice as wide, on the right. It sits above the home
 * indicator. `busy` disables both while the form saves.
 */
export function FormFooter({
  cancelLabel,
  submitLabel,
  onCancel,
  onSubmit,
  busy = false,
}: {
  cancelLabel: string;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: () => void;
  busy?: boolean;
}) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Box
      flexDirection="row"
      gap="s"
      backgroundColor="surface"
      borderTopColor="divider"
      paddingHorizontal="l"
      paddingTop="m"
      style={{
        borderTopWidth: theme.borderWidths.default,
        paddingBottom: insets.bottom + theme.spacing.l,
      }}
    >
      <Box flex={1}>
        <Button
          variant="secondary"
          label={cancelLabel}
          onPress={onCancel}
          disabled={busy}
        />
      </Box>
      <Box flex={2}>
        <Button label={submitLabel} onPress={onSubmit} disabled={busy} />
      </Box>
    </Box>
  );
}

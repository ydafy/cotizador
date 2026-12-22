import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, useAppTheme } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';

/**
 * The dock under a form (the artboard's `.actions`, S11): cancel on the left
 * and the main action, twice as wide, on the right, on the screen background
 * with a divider on its top edge, so the buttons float rather than sit on a
 * white block. Forms hide the tab bar, so the dock ends the screen above the
 * home indicator. `busy` disables both while the form saves; `submitDisabled`
 * only the main action, such as a wizard's "Siguiente" before its step is
 * ready.
 */
export function FormFooter({
  cancelLabel,
  submitLabel,
  onCancel,
  onSubmit,
  busy = false,
  submitDisabled = false,
  cancelTestID,
  submitTestID,
}: {
  cancelLabel: string;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: () => void;
  busy?: boolean;
  submitDisabled?: boolean;
  /** The ids Maestro flows select the two buttons by. */
  cancelTestID?: string;
  submitTestID?: string;
}) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Box
      flexDirection="row"
      gap="s"
      backgroundColor="background"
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
          testID={cancelTestID}
        />
      </Box>
      <Box flex={2}>
        <Button
          label={submitLabel}
          onPress={onSubmit}
          disabled={busy || submitDisabled}
          testID={submitTestID}
        />
      </Box>
    </Box>
  );
}

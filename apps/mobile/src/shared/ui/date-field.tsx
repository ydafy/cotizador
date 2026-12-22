import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { Platform, Pressable, useColorScheme } from 'react-native';

import { Box, Text, useAppTheme } from '../theme/theme';

import { Icon } from './icon';

/** The artboard's input height; at least the 44 px touch target of ADR 0008. */
const MIN_TOUCH_HEIGHT = 44;

/**
 * A labeled date field that opens the platform date picker (S12): on iOS the
 * compact native picker beside the label, which opens its calendar inline;
 * on Android a field like TextField that opens the calendar dialog. The
 * caller converts the picked Date to its own value on the device's calendar
 * (`localIsoDate`), never through UTC. An error paints the edge danger and
 * shows the message below.
 */
export function DateField({
  label,
  value,
  valueLabel,
  onChange,
  error,
  disabled = false,
  testID,
}: {
  label: string;
  /** The date the picker shows. */
  value: Date;
  /** The date in words, such as "20 dic 2026", for the Android field. */
  valueLabel: string;
  onChange: (date: Date) => void;
  error?: string | null;
  disabled?: boolean;
  testID?: string;
}) {
  const theme = useAppTheme();
  const scheme = useColorScheme();
  const errorLine = error ? (
    <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
      {error}
    </Text>
  ) : null;

  if (Platform.OS === 'ios') {
    return (
      <Box gap="xs">
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          gap="s"
          minHeight={MIN_TOUCH_HEIGHT}
        >
          <Text variant="label">{label}</Text>
          <DateTimePicker
            mode="date"
            display="compact"
            value={value}
            onValueChange={(_event, date) => {
              onChange(date);
            }}
            accentColor={theme.colors.accent}
            themeVariant={scheme === 'dark' ? 'dark' : 'light'}
            locale="es-MX"
            disabled={disabled}
            accessibilityLabel={label}
            testID={testID}
          />
        </Box>
        {errorLine}
      </Box>
    );
  }

  const open = () => {
    DateTimePickerAndroid.open({
      mode: 'date',
      value,
      onValueChange: (_event, date) => {
        onChange(date);
      },
    });
  };
  return (
    <Box gap="xs">
      <Text variant="label">{label}</Text>
      <Pressable
        onPress={open}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${valueLabel}`}
        accessibilityState={{ disabled }}
        testID={testID}
      >
        <Box
          flexDirection="row"
          alignItems="center"
          gap="s"
          backgroundColor="surface"
          borderColor={error ? 'danger' : 'border'}
          paddingHorizontal="m"
          minHeight={MIN_TOUCH_HEIGHT}
          style={{
            borderWidth: theme.borderWidths.default,
            opacity: disabled ? 0.5 : 1,
          }}
        >
          <Box flex={1}>
            <Text variant="input">{valueLabel}</Text>
          </Box>
          <Icon name="chevron" color="textSecondary" />
        </Box>
      </Pressable>
      {errorLine}
    </Box>
  );
}

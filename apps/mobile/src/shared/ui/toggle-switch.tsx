import { Pressable } from 'react-native';

import { Box } from '../theme/theme';

import { Sillar } from './sillar';

/** The artboard's `.sw`: 52 × 32 px, inside a row of at least 44 px. */
const TRACK_WIDTH = 52;
const TRACK_HEIGHT = 32;
const KNOB = 20;
const KNOB_INSET = 6;
/** Extends the touch area of the 32 px track to the 44 px of ADR 0008. */
const HIT_SLOP = 6;

/**
 * An on/off switch drawn as Sillar blocks (DESIGN.md: switches are `s`
 * blocks). Off: a muted track with the knob left. On: the accent track with
 * the knob right. It reads as a switch with its label and state.
 */
export function ToggleSwitch({
  label,
  value,
  onValueChange,
  disabled = false,
  testID,
}: {
  /** What the switch turns on, for screen readers. */
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={() => {
        onValueChange(!value);
      }}
      disabled={disabled}
      hitSlop={HIT_SLOP}
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
    >
      <Sillar
        chamfer="s"
        borderWidth="strong"
        edge={value ? 'accentBorder' : 'border'}
        fill={value ? 'accent' : 'surfaceMuted'}
        width={TRACK_WIDTH}
        height={TRACK_HEIGHT}
        justifyContent="center"
      >
        <Box
          width={KNOB}
          height={KNOB}
          backgroundColor={value ? 'onAccent' : 'border'}
          style={{
            marginLeft: value ? TRACK_WIDTH - KNOB - KNOB_INSET : KNOB_INSET,
          }}
        />
      </Sillar>
    </Pressable>
  );
}

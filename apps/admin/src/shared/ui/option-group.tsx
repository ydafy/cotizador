import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';

import { Icon, type IconName } from './icon';

export interface Option<Value extends string> {
  value: Value;
  label: string;
  /** Before the label, in the notice color until it is chosen. */
  icon?: IconName;
}

/**
 * One choice among a few, as chamfered chips on Base UI's RadioGroup: Tab
 * enters the group and the arrow keys move and choose.
 */
export function OptionGroup<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  /** The group's accessible name. */
  label: string;
  value: Value;
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
}) {
  return (
    <RadioGroup<Value>
      className="options"
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        onChange(next);
      }}
    >
      {options.map((option) => (
        <Radio.Root<Value>
          key={option.value}
          value={option.value}
          className="sillar option"
        >
          {option.icon ? <Icon name={option.icon} /> : null}
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}

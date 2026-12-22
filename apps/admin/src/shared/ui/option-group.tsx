import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';

import type { Ref } from 'react';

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
  labelledBy,
  describedBy,
  invalid = false,
  readOnly = false,
  ref,
  value,
  options,
  onChange,
}: {
  /** '' while nothing is chosen. */
  value: Value | '';
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
  describedBy?: string | undefined;
  invalid?: boolean;
  readOnly?: boolean;
  ref?: Ref<HTMLDivElement>;
} & (
  | {
      /** The group's accessible name, when no text on the page has it. */
      label: string;
      labelledBy?: never;
    }
  | {
      label?: never;
      /** The id of the text that names the group. */
      labelledBy: string;
    }
)) {
  return (
    <RadioGroup<Value | ''>
      ref={ref}
      className="options"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      readOnly={readOnly}
      value={value}
      onValueChange={(next) => {
        if (next !== '') {
          onChange(next);
        }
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

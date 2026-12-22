import { useImperativeHandle, useRef, type Ref } from 'react';

import { Icon } from './icon';
import { OptionGroup, type Option } from './option-group';

/**
 * A choice inside a form: the label, the chips, the hint and the error, like
 * a TextField. `ref` moves the focus to the chosen chip, or to the first one.
 */
export function ChoiceField<Value extends string>({
  id,
  label,
  hint,
  error,
  value,
  options,
  onChange,
  readOnly,
  ref,
}: {
  id: string;
  label: string;
  hint?: string | undefined;
  /** Marks the choice invalid and is announced as an alert. */
  error?: string | undefined;
  /** '' while nothing is chosen. */
  value: Value | '';
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
  readOnly?: boolean;
  ref?: Ref<{ focus: () => void }>;
}) {
  const group = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    focus: () => {
      group.current
        ?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')
        ?.focus();
    },
  }));
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <span id={labelId} className="field__label">
        {label}
      </span>
      <OptionGroup
        ref={group}
        labelledBy={labelId}
        describedBy={
          [hint ? hintId : null, error ? errorId : null]
            .filter(Boolean)
            .join(' ') || undefined
        }
        invalid={Boolean(error)}
        readOnly={readOnly ?? false}
        value={value}
        options={options}
        onChange={onChange}
      />
      {hint ? (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <div id={errorId} className="field__error" role="alert">
          <Icon name="err" />
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  );
}

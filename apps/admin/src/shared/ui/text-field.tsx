import { Field } from '@base-ui/react/field';
import { useId, type ComponentProps, type ReactNode } from 'react';

import { Icon } from './icon';

export interface TextFieldProps extends Omit<
  ComponentProps<'input'>,
  'className' | 'prefix'
> {
  label: ReactNode;
  /** The label is only for a screen reader: the page already says it, such as a table row. */
  hiddenLabel?: boolean;
  /** Help below the field, read as its description. */
  hint?: ReactNode;
  /** Marks the field invalid and is announced as an alert. */
  error?: ReactNode;
  /** An icon or a symbol at the start of the field, such as the phone. */
  prefix?: ReactNode;
  /** The text at its end, such as the unit, read as part of its description. */
  suffix?: ReactNode;
}

/**
 * A square text field on Base UI's Field: the label, the input, the hint and
 * the error. The input points to the hint and the error with
 * `aria-describedby`, and an error sets `aria-invalid`.
 */
export function TextField({
  id,
  label,
  hiddenLabel = false,
  hint,
  error,
  prefix,
  suffix,
  ...inputProps
}: TextFieldProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const suffixId = `${inputId}-suffix`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  // An empty string is no error, like null, undefined and false.
  const invalid =
    error !== undefined && error !== null && error !== false && error !== '';
  const describedBy =
    [suffix ? suffixId : null, hint ? hintId : null, invalid ? errorId : null]
      .filter(Boolean)
      .join(' ') || undefined;
  return (
    <Field.Root className="field" invalid={invalid}>
      <Field.Label className={hiddenLabel ? 'visually-hidden' : 'field__label'}>
        {label}
      </Field.Label>
      <div
        className={invalid ? 'field__box field__box--invalid' : 'field__box'}
      >
        {prefix ? (
          <span className="field__prefix" aria-hidden="true">
            {prefix}
          </span>
        ) : null}
        <Field.Control
          {...inputProps}
          id={inputId}
          className="field__input"
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy}
        />
        {suffix ? (
          <span id={suffixId} className="field__suffix">
            {suffix}
          </span>
        ) : null}
      </div>
      {hint ? (
        <Field.Description id={hintId} className="field__hint">
          {hint}
        </Field.Description>
      ) : null}
      {invalid ? (
        <Field.Error id={errorId} className="field__error" match role="alert">
          <Icon name="err" />
          <span>{error}</span>
        </Field.Error>
      ) : null}
    </Field.Root>
  );
}

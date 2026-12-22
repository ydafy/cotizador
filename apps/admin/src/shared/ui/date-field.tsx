import { TextField, type TextFieldProps } from './text-field';

export interface DateFieldProps extends Omit<
  TextFieldProps,
  'type' | 'prefix' | 'suffix' | 'value' | 'onChange'
> {
  /** YYYY-MM-DD, or '' with no whole date. */
  value: string;
  onChange: (value: string) => void;
  /** The chosen date in the panel's language. */
  words: string | undefined;
}

/**
 * One calendar date, on the browser's own date field. Its value is always the
 * text YYYY-MM-DD, so no time zone is involved. The browser writes the date
 * in its own language and order, so `words` says it again inside the field.
 * The only file to change when the panel gets its own date picker (ADR 0008).
 */
export function DateField({ words, onChange, ...props }: DateFieldProps) {
  return (
    <TextField
      {...props}
      type="date"
      // Without a limit the browser takes years of six digits.
      max="9999-12-31"
      suffix={words}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

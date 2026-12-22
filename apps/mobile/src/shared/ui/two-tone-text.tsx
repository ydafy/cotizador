import { Text } from '../theme/theme';

/**
 * A long text read in two tones (S3): its key phrase, `lead`, in bold primary
 * text, and the rest in muted text, as one paragraph that wraps as one. A
 * screen reader reads it as one line.
 */
export function TwoToneText({
  lead,
  rest,
  testID,
}: {
  lead: string;
  rest: string;
  testID?: string;
}) {
  return (
    <Text variant="body" testID={testID}>
      <Text variant="body" fontWeight="700" color="textPrimary">
        {lead}
      </Text>{' '}
      <Text variant="body" color="textMuted">
        {rest}
      </Text>
    </Text>
  );
}

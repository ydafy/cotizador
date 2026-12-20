import { Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { Sillar } from '@/shared/ui/sillar';

/** An empty list: what goes here, why it is empty, and the first action. */
export function EmptyState({
  title,
  message,
  caption,
  actionLabel,
  onAction,
  actionTestID,
}: {
  title: string;
  message: string;
  caption?: string;
  actionLabel: string;
  onAction: () => void;
  /** The id Maestro flows select the action by. */
  actionTestID?: string;
}) {
  return (
    <Sillar chamfer="xl" edge="divider" fill="surface" padding="m" gap="s">
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body">{message}</Text>
      {caption ? <Text variant="caption">{caption}</Text> : null}
      <Button label={actionLabel} onPress={onAction} testID={actionTestID} />
    </Sillar>
  );
}

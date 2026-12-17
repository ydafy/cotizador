import type { ReactNode } from 'react';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

/** One member or invitation: a name, its details, and its actions below. */
export function TeamCard({
  title,
  lines,
  children,
}: {
  title: string;
  lines: string[];
  children?: ReactNode;
}) {
  return (
    <Sillar chamfer="xl" edge="divider" fill="surface" padding="m" gap="s">
      <Box gap="xs">
        <Text variant="body" fontWeight="700">
          {title}
        </Text>
        {lines.map((line) => (
          <Text key={line} variant="caption">
            {line}
          </Text>
        ))}
      </Box>
      {children}
    </Sillar>
  );
}

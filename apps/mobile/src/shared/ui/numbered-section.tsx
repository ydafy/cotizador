import type { ReactNode } from 'react';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

/** The artboard's `.q-n` badge: 28 px. */
const BADGE = 28;

/**
 * A numbered section of a form, as the seller quote's (the artboard's
 * `.q-sec` in design/seller-quote/03-una-pantalla-guiada.html): the number in
 * a chamfered badge, the title beside it, and the section's fields below.
 * Screen readers hear the number and the title as one header.
 */
export function NumberedSection({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <Box gap="s">
      <Box
        flexDirection="row"
        alignItems="center"
        gap="s"
        minHeight={BADGE}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${number}. ${title}`}
      >
        <Sillar
          chamfer="s"
          borderWidth="strong"
          edge="border"
          fill="surface"
          width={BADGE}
          height={BADGE}
          alignItems="center"
          justifyContent="center"
        >
          <Text variant="label" fontWeight="700" color="textSecondary">
            {number}
          </Text>
        </Sillar>
        <Box flex={1}>
          <Text variant="title">{title}</Text>
        </Box>
      </Box>
      {children}
    </Box>
  );
}

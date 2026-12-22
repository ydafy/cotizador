import { typography } from '@cotizador/design-tokens';

import { Text } from '../theme/theme';

import { Sillar } from './sillar';

/** Each size's side, chamfer and text, from the artboards' `.avatar` and `.initials`. */
const SIZES = {
  // The header button's block (02-accion-primero `.avatar`): an outline on the header.
  header: { side: 32, chamfer: 's', edge: 'onHeader' },
  // The profile card's block (01-tarjeta-de-perfil `.initials`).
  profile: { side: 56, chamfer: 'l', edge: 'header' },
} as const;

/**
 * A member's initials in a chamfered block in the header colors (S2), in the
 * slab face. Decorative: whoever shows it says the name.
 */
export function InitialsBlock({
  initials,
  size,
}: {
  initials: string;
  size: keyof typeof SIZES;
}) {
  const look = SIZES[size];
  return (
    <Sillar
      chamfer={look.chamfer}
      edge={look.edge}
      fill="header"
      width={look.side}
      height={look.side}
      alignItems="center"
      justifyContent="center"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {size === 'profile' ? (
        // The theme has no heading variant; display in the heading token's size.
        <Text
          variant="display"
          color="onHeader"
          fontSize={typography.heading.fontSize}
          lineHeight={typography.heading.lineHeight}
        >
          {initials}
        </Text>
      ) : (
        <Text variant="label" fontWeight="700" color="onHeader">
          {initials}
        </Text>
      )}
    </Sillar>
  );
}

import { useTranslation } from 'react-i18next';

import { initials } from '@/shared/initials';
import { Box, Text } from '@/shared/theme/theme';
import { InitialsBlock } from '@/shared/ui/initials-block';
import { Pill } from '@/shared/ui/pill';
import { Sillar } from '@/shared/ui/sillar';

/**
 * Who is signed in (S2, the artboard's `.profile`): the initials in a
 * chamfered block in the header colors, the name, the company and the role.
 * A screen reader hears it as one line.
 */
export function ProfileCard({
  displayName,
  companyName,
  roleLabel,
}: {
  displayName: string;
  companyName: string;
  roleLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <Sillar
      chamfer="xl"
      edge="divider"
      fill="surface"
      padding="l"
      flexDirection="row"
      alignItems="center"
      gap="l"
      accessible
      accessibilityLabel={t('account.profileLabel', {
        name: displayName,
        company: companyName,
        role: roleLabel,
      })}
      testID="account-profile"
    >
      <InitialsBlock initials={initials(displayName)} size="profile" />
      <Box flex={1} minWidth={0} gap="xs">
        <Text variant="title" testID="account-name">
          {displayName}
        </Text>
        <Text variant="caption" color="textMuted" testID="account-company">
          {companyName}
        </Text>
        <Box flexDirection="row">
          <Pill label={roleLabel} />
        </Box>
      </Box>
    </Sillar>
  );
}

import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { FormFooter } from '@/shared/ui/form-footer';
import {
  FormSkeleton,
  SkeletonBlock,
  SkeletonField,
} from '@/shared/ui/skeleton';

const UNIT_ROWS = ['first', 'second'] as const;
const UNIT_COLUMNS = ['left', 'center', 'right'] as const;

/**
 * The price form while its material loads (S13): the material's line, the
 * price, the purchase units in rows of three, the date with its hint, and the
 * note, over the form's dock. The dock's secondary button has no test id
 * until the form is there, so a Maestro flow waits for the material.
 */
export function PriceFormSkeleton({
  cancelLabel,
  onCancel,
}: {
  /** As PriceForm: "Cancelar" unless the screen says otherwise. */
  cancelLabel?: string;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FormSkeleton
      testID="price-form-loading"
      dock=<FormFooter
        cancelLabel={cancelLabel ?? t('materials.priceForm.cancel')}
        submitLabel={t('materials.priceForm.submit')}
        onCancel={onCancel}
        onSubmit={() => undefined}
        submitDisabled
      />
    >
      <SkeletonBlock height="caption" width="70%" />
      <SkeletonField labelWidth="35%" />
      <Box gap="s">
        <SkeletonBlock height="caption" width="40%" />
        {UNIT_ROWS.map((row) => (
          <Box key={row} flexDirection="row" gap="s">
            {UNIT_COLUMNS.map((column) => (
              <Box key={column} flex={1}>
                {/* Five units: the last cell stays empty. */}
                {row === 'second' && column === 'right' ? null : (
                  <SkeletonBlock height="field" />
                )}
              </Box>
            ))}
          </Box>
        ))}
      </Box>
      <Box gap="s">
        <SkeletonField labelWidth="30%" />
        <SkeletonBlock height="caption" width="80%" />
      </Box>
      <SkeletonBlock height="caption" width="90%" />
    </FormSkeleton>
  );
}

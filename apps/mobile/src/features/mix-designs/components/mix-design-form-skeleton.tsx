import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { FormFooter } from '@/shared/ui/form-footer';
import {
  FormSkeleton,
  SkeletonBlock,
  SkeletonCard,
  SkeletonField,
} from '@/shared/ui/skeleton';

const NUMBERS = ['strength', 'slump', 'maxAggregateSize'] as const;
const LINES = ['first', 'second'] as const;

/** The number badge and the title of a section (NumberedSection). */
function SectionTitleShape() {
  return (
    <Box flexDirection="row" alignItems="center" gap="s">
      <SkeletonBlock height="figure" width={28} />
      <SkeletonBlock height="title" width="30%" />
    </Box>
  );
}

/**
 * The mix design form while it loads (S13): the name and the three numbers,
 * then the lines and the button that adds one, over the form's dock. A saved
 * mix design has a card per line (`withLines`); a new one, only the text that
 * says it has none. A copy names its source above the fields (`withContext`).
 */
export function MixDesignFormSkeleton({
  withLines = false,
  withContext = false,
  onCancel,
}: {
  withLines?: boolean;
  withContext?: boolean;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FormSkeleton
      testID="mix-design-form-loading"
      dock=<FormFooter
        cancelLabel={t('mixDesigns.form.cancel')}
        submitLabel={t('mixDesigns.form.submit')}
        onCancel={onCancel}
        onSubmit={() => undefined}
        submitDisabled
      />
    >
      {withContext ? <SkeletonBlock height="caption" width="80%" /> : null}
      <Box gap="s">
        <SectionTitleShape />
        <SkeletonField labelWidth="20%" />
        <Box flexDirection="row" gap="s">
          {NUMBERS.map((number) => (
            <Box key={number} flex={1}>
              <SkeletonField labelWidth="50%" />
            </Box>
          ))}
        </Box>
        <SkeletonBlock height="caption" width="95%" />
        <SkeletonBlock height="caption" width="60%" />
      </Box>
      <Box gap="s">
        <SectionTitleShape />
        <SkeletonBlock height="caption" width="75%" />
        {withLines ? (
          LINES.map((line) => (
            <SkeletonCard key={line}>
              <SkeletonBlock on="surface" height="caption" width="25%" />
              <SkeletonBlock on="surface" height="title" width="50%" />
              <SkeletonField on="surface" labelWidth="45%" />
            </SkeletonCard>
          ))
        ) : (
          <>
            <SkeletonBlock width="95%" />
            <SkeletonBlock width="40%" />
          </>
        )}
        <SkeletonBlock height="button" chamfer="m" />
      </Box>
    </FormSkeleton>
  );
}

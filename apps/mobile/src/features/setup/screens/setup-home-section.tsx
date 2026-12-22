import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { Notice } from '@/shared/ui/notice';

import { AttentionList } from '../components/attention-list';
import { PlantFigures } from '../components/plant-figures';
import { SetupCard } from '../components/setup-card';
import { useSetup } from '../hooks/use-setup';
import { inSetupMode, type SetupMode } from '../logic/setup-progress';

/** The owner's parts of the home, for the layout `children` renders. */
export interface OwnerHomeParts {
  /**
   * While the owner sets up the plant, or before the first answer: the only
   * content of the home (S4). Undefined once the plant is set up.
   */
  setup?: ReactNode;
  /** Before the first answer: the home shows only its neutral skeleton (S13). */
  loading?: boolean;
  /** Once set up, or when the first read failed: what goes below "Nueva cotización" (S1). */
  sections?: ReactNode;
}

/**
 * The owner's part of the home. While the company has no active mix design,
 * only the "Configura tu planta" card, which opens the wizard at the step the
 * data is at (S4); after that, "Necesita tu atención" and "Tu planta" (S1,
 * S5). It reads on focus, so it is current when the owner comes back from a
 * fix, and reports the setup mode to `onModeChange` each time it changes.
 * `children` lays the parts out.
 */
export function SetupHomeSection({
  companyId,
  onOpenSetup,
  onOpenMaterial,
  onOpenMaterials,
  onOpenMixDesign,
  onOpenMixDesigns,
  onModeChange,
  children,
}: {
  companyId: string;
  onOpenSetup: () => void;
  /** Opens the fix of the only material without a current price. */
  onOpenMaterial: (id: string) => void;
  onOpenMaterials: () => void;
  onOpenMixDesign: (id: string) => void;
  onOpenMixDesigns: () => void;
  onModeChange?: (mode: SetupMode) => void;
  children: (parts: OwnerHomeParts) => ReactNode;
}) {
  const { t } = useTranslation();
  const { setup, mode, error, refresh } = useSetup(companyId);
  useEffect(() => {
    onModeChange?.(mode);
  }, [mode, onModeChange]);

  const notice = error ? (
    <Notice
      title={t('setup.loadFailed')}
      message={t(`setup.errors.${error}`)}
      actionLabel={t('setup.retry')}
      onAction={refresh}
    />
  ) : null;

  if (setup === null) {
    // Before the first answer the tab bar stays hidden, as in setup mode, and
    // the home's neutral shape shows (S13), since it is not known yet whether
    // the setup card or the set-up home follows; a first read that failed
    // shows the home with the error and the tabs.
    return error ? children({ sections: notice }) : children({ loading: true });
  }
  if (inSetupMode(setup.summary) && setup.progress !== 'complete') {
    return children({
      setup: (
        <Box gap="m">
          {notice}
          <SetupCard
            step={setup.progress}
            summary={setup.summary}
            onOpen={onOpenSetup}
          />
        </Box>
      ),
    });
  }
  return children({
    sections: (
      <Box gap="l">
        {notice}
        <AttentionList
          pending={setup.pending}
          onOpenMaterial={onOpenMaterial}
          onOpenMaterials={onOpenMaterials}
          onOpenMixDesign={onOpenMixDesign}
          onOpenMixDesigns={onOpenMixDesigns}
        />
        <PlantFigures summary={setup.summary} />
      </Box>
    ),
  });
}

import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { Notice } from '@/shared/ui/notice';
import { ScreenHeader } from '@/shared/ui/screen-header';

import { SetupDone } from '../components/setup-done';
import { SetupSkeleton } from '../components/setup-skeleton';
import { SetupStepView } from '../components/setup-step-view';
import { useSetup } from '../hooks/use-setup';
import {
  canAdvance,
  initialView,
  nextView,
  previousStep,
  type SetupStep,
  type SetupView,
} from '../logic/setup-progress';

/**
 * "Configura tu planta" (S12): three steps, insumos, precios and mezclas,
 * each the same list the owner uses later (`steps`, from the materials and
 * mix designs features). It opens at the step the data is at, never at saved
 * progress, so leaving at any time and coming back resumes there.
 * "Siguiente" stays disabled until the step has what the next one needs; a
 * material may stay without a price. Until the first answer it shows the shape
 * of a step (S13). After step 3, "Configuración lista".
 */
export function SetupScreen({
  companyId,
  steps,
  onExit,
  onOpenMaterials,
  onOpenMixDesigns,
}: {
  companyId: string;
  /** The list each step shows. */
  steps: Record<SetupStep, ReactNode>;
  onExit: () => void;
  onOpenMaterials: () => void;
  onOpenMixDesigns: () => void;
}) {
  const { t } = useTranslation();
  const { setup, error, refresh } = useSetup(companyId);
  const [view, setView] = useState<SetupView | null>(null);
  const derived = setup ? initialView(setup.progress) : null;

  // The first answer decides where the wizard opens; after that the owner
  // moves with "Siguiente" and "Atrás", and a later read only updates counts.
  if (view === null && derived !== null) {
    setView(derived);
  }
  const shown = view ?? derived;

  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScreenHeader title={t('setup.title')} onBack={onExit} />
      {error ? (
        <Box paddingHorizontal="l" paddingTop="l">
          <Notice
            title={t('setup.loadFailed')}
            message={t(`setup.errors.${error}`)}
            actionLabel={t('setup.retry')}
            onAction={refresh}
          />
        </Box>
      ) : null}
      {setup === null || shown === null ? (
        error ? null : (
          <SetupSkeleton />
        )
      ) : shown === 'done' ? (
        <SetupDone
          summary={setup.summary}
          onAddPrices={() => {
            setView('prices');
          }}
          onOpenMaterials={onOpenMaterials}
          onOpenMixDesigns={onOpenMixDesigns}
          onHome={onExit}
        />
      ) : (
        <SetupStepView
          step={shown}
          intro={
            shown === 'prices'
              ? t('setup.intro.prices.message', {
                  priced:
                    setup.summary.materialCount -
                    setup.summary.withoutPriceCount,
                  total: setup.summary.materialCount,
                })
              : t(`setup.intro.${shown}.message`)
          }
          summary={setup.summary}
          list={steps[shown]}
          ready={canAdvance(shown, setup.summary)}
          onBack={() => {
            const previous = previousStep(shown);
            if (previous) {
              setView(previous);
            } else {
              onExit();
            }
          }}
          onNext={() => {
            setView(nextView(shown));
          }}
        />
      )}
    </Box>
  );
}

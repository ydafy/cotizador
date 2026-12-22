import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';
import {
  loadedMixDesign,
  mixDesignLines,
} from '@cotizador/costs/mix-design-rows';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView } from 'react-native';

import { Box, useAppTheme } from '@/shared/theme/theme';
import { useToast } from '@/shared/toast';
import { ActionMenu } from '@/shared/ui/action-menu';
import { Button } from '@/shared/ui/button';
import { FactGrid } from '@/shared/ui/fact-grid';
import { Notice } from '@/shared/ui/notice';
import { ScreenHeader, ScreenHeaderButton } from '@/shared/ui/screen-header';
import { StatusLabel } from '@/shared/ui/status-label';

import { MixDesignSkeleton } from '../components/mix-design-skeleton';
import { MixLines } from '../components/mix-lines';
import { ReadState } from '../components/read-state';
import { useMixDesignLabels } from '../hooks/use-mix-design-labels';
import { useMixDesign, useMixDesignActions } from '../hooks/use-mix-designs';

/**
 * One mix design (S5): f'c, slump and TMA, and its lines with the quantity
 * per m³ in each material's unit. A material without a price today offers
 * its price form (S12). The "⋯" menu duplicates it, and archives or restores
 * it after a confirmation, which a toast confirms (S14); a failure stays as a
 * notice. Its shape shows until the first answer (S13). No cost (S8).
 */
export function MixDesignScreen({
  companyId,
  mixDesignId,
  onBack,
  onEdit,
  onDuplicate,
  onAddPrice,
}: {
  companyId: string;
  mixDesignId: string;
  onBack: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onAddPrice: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const labels = useMixDesignLabels();
  const { data, error, refreshing, refresh } = useMixDesign(
    companyId,
    mixDesignId,
  );
  const actions = useMixDesignActions(companyId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MixDesignErrorKey | null>(null);
  const toast = useToast();
  // A route that changes in place keeps the previous answer until the new
  // read arrives; the menu must never archive that mix design.
  const loaded = loadedMixDesign(data?.value, mixDesignId);
  const mix = loaded?.mix;
  const lines =
    loaded && data
      ? mixDesignLines(
          loaded.lines,
          loaded.materials,
          loaded.prices,
          data.today,
        )
      : [];
  const archived = mix ? mix.archivedAt !== null : false;

  const setArchived = async (archive: boolean) => {
    if (!mix || busy) {
      return;
    }
    setBusy(true);
    setFailure(null);
    const result = await actions.setArchived(mix.id, archive);
    setBusy(false);
    if (result.ok) {
      toast.show({
        message: t(
          archive ? 'mixDesigns.detail.archived' : 'mixDesigns.detail.restored',
          { name: mix.name },
        ),
        tone: 'success',
      });
    } else {
      setFailure(result.error);
    }
    refresh();
  };

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={refresh}
      colors={[theme.colors.accent]}
      progressBackgroundColor={theme.colors.surface}
      tintColor={theme.colors.accent}
    />
  );

  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader
        title={mix?.name ?? ''}
        onBack={onBack}
        right={
          mix ? (
            <ScreenHeaderButton
              icon="more"
              label={t('mixDesigns.detail.more')}
              onPress={() => {
                setMenuOpen(true);
              }}
            />
          ) : null
        }
      />
      <ScrollView refreshControl={refreshControl}>
        <Box padding="l" gap="l">
          {failure ? (
            <Notice
              title={t('mixDesigns.detail.archiveFailed')}
              message={t(`costs.mixDesigns.errors.${failure}`)}
            />
          ) : null}
          {error && mix ? (
            <Notice
              title={t(`costs.mixDesigns.errors.${error}`)}
              actionLabel={t('mixDesigns.retry')}
              onAction={refresh}
            />
          ) : null}
          {mix ? (
            <>
              {archived ? (
                <Box gap="xs">
                  <StatusLabel
                    label={t('mixDesigns.detail.archivedLabel')}
                    tone="strong"
                  />
                </Box>
              ) : null}
              <FactGrid
                facts={[
                  {
                    label: t('mixDesigns.detail.strength'),
                    value: labels.strength(mix),
                  },
                  {
                    label: t('mixDesigns.detail.slump'),
                    value: labels.slump(mix),
                  },
                  {
                    label: t('mixDesigns.detail.maxAggregateSize'),
                    value: labels.maxAggregateSize(mix),
                  },
                ]}
              />
              <MixLines items={lines} onAddPrice={onAddPrice} />
              <Button
                variant="secondary"
                label={t('mixDesigns.detail.edit')}
                onPress={onEdit}
              />
            </>
          ) : (
            <ReadState
              error={error}
              loadingLabel={t('mixDesigns.detail.loading')}
              skeleton=<MixDesignSkeleton />
              onRetry={refresh}
            />
          )}
        </Box>
      </ScrollView>
      {mix ? (
        <ActionMenu
          visible={menuOpen}
          title={mix.name}
          cancelLabel={t('mixDesigns.detail.cancel')}
          onClose={() => {
            setMenuOpen(false);
          }}
          items={[
            {
              key: 'duplicate',
              label: t('mixDesigns.detail.duplicate'),
              onPress: onDuplicate,
            },
            archived
              ? {
                  key: 'restore',
                  label: t('mixDesigns.detail.restore'),
                  confirm: {
                    title: t('mixDesigns.confirmRestore.title'),
                    message: t('mixDesigns.confirmRestore.message', {
                      name: mix.name,
                    }),
                    confirmLabel: t('mixDesigns.confirmRestore.confirm'),
                  },
                  onPress: () => {
                    void setArchived(false);
                  },
                }
              : {
                  key: 'archive',
                  label: t('mixDesigns.detail.archive'),
                  tone: 'danger',
                  confirm: {
                    title: t('mixDesigns.confirmArchive.title'),
                    message: t('mixDesigns.confirmArchive.message', {
                      name: mix.name,
                    }),
                    confirmLabel: t('mixDesigns.confirmArchive.confirm'),
                  },
                  onPress: () => {
                    void setArchived(true);
                  },
                },
          ]}
        />
      ) : null}
    </Box>
  );
}

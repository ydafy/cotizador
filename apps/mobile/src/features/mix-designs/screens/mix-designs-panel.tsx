import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView } from 'react-native';

import { useJustSaved } from '@/shared/just-saved';
import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Notice } from '@/shared/ui/notice';

import { MixDesignList } from '../components/mix-design-list';
import { useMixDesigns } from '../hooks/use-mix-designs';
import { mixDesignListItems } from '../logic/mix-design-rows';

/**
 * The owner's mix designs list without its header (S5, S12), so the mix
 * designs screen and step 3 of "Configura tu planta" show the same list: the
 * active ones, each with its facts and the materials without a price; the
 * archived ones behind "Ver archivadas". An empty list says what goes in it.
 * A failed refresh keeps the last list and offers to retry. No cost per m³
 * (S8). It reads on focus. Back from a new mix design, a notice names it and
 * its row says "Nueva" (S9).
 */
export function MixDesignsPanel({
  companyId,
  onAdd,
  onOpen,
}: {
  companyId: string;
  onAdd: () => void;
  onOpen: (mixDesignId: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { data, error, refreshing, refresh } = useMixDesigns(companyId);
  const saved = useJustSaved('mixDesign');
  const [showArchived, setShowArchived] = useState(false);
  const items = data
    ? mixDesignListItems(
        data.value.mixes,
        data.value.lines,
        data.value.materials,
        data.value.prices,
        data.today,
      )
    : null;
  const none =
    items !== null && items.active.length === 0 && items.archived.length === 0;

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
    <ScrollView refreshControl={refreshControl}>
      <Box padding="l" gap="m">
        {saved ? (
          <Notice
            tone="success"
            title={t('mixDesigns.saved', { name: saved.name })}
          />
        ) : null}
        {error ? (
          <Notice
            title={t('mixDesigns.loadFailed')}
            message={t(`mixDesigns.errors.${error}`)}
            actionLabel={t('mixDesigns.retry')}
            onAction={refresh}
          />
        ) : null}
        {items === null && !error ? (
          <Text variant="body">{t('mixDesigns.loading')}</Text>
        ) : null}
        {none ? (
          <EmptyState
            title={t('mixDesigns.empty.title')}
            message={t('mixDesigns.empty.message')}
            caption={t('mixDesigns.empty.caption')}
            actionLabel={t('mixDesigns.add')}
            onAction={onAdd}
          />
        ) : null}
        {items && !none ? (
          <>
            <Text variant="caption">
              {items.active.length === 1
                ? t('mixDesigns.activeOne')
                : t('mixDesigns.activeMany', { count: items.active.length })}
            </Text>
            <Button label={t('mixDesigns.add')} onPress={onAdd} />
            {items.active.length === 0 ? (
              <Text variant="body">{t('mixDesigns.noActive')}</Text>
            ) : (
              <MixDesignList
                items={items.active}
                newId={saved?.id ?? null}
                onOpen={onOpen}
              />
            )}
            {items.archived.length > 0 ? (
              <Box gap="s">
                <Button
                  variant="secondary"
                  label={
                    showArchived
                      ? t('mixDesigns.hideArchived')
                      : t('mixDesigns.showArchived', {
                          count: items.archived.length,
                        })
                  }
                  onPress={() => {
                    setShowArchived((shown) => !shown);
                  }}
                />
                {showArchived ? (
                  <>
                    <Text variant="title" accessibilityRole="header">
                      {t('mixDesigns.archivedTitle')}
                    </Text>
                    <MixDesignList items={items.archived} onOpen={onOpen} />
                  </>
                ) : null}
              </Box>
            ) : null}
            <Text variant="caption">{t('mixDesigns.pullToRefresh')}</Text>
          </>
        ) : null}
      </Box>
    </ScrollView>
  );
}

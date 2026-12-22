import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { ChoiceGroup } from '@/shared/ui/choice-group';
import { ScreenHeader } from '@/shared/ui/screen-header';

import {
  CATALOG_SECTIONS,
  INITIAL_CATALOG_SECTION,
  type CatalogSection,
} from '../logic/catalog-sections';

/**
 * The Catálogo tab (S7): a "Mezclas | Insumos" selector at the top that opens
 * on Mezclas, over the list the route passes for the chosen section. The
 * choice stays while the owner opens a mix design or a material and comes back.
 */
export function CatalogScreen({
  sections,
}: {
  sections: Readonly<Record<CatalogSection, ReactNode>>;
}) {
  const { t } = useTranslation();
  const [section, setSection] = useState<CatalogSection>(
    INITIAL_CATALOG_SECTION,
  );
  const choices = CATALOG_SECTIONS.map((value) => ({
    value,
    label: t(`catalog.sections.${value}`),
  }));
  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScreenHeader title={t('catalog.title')} />
      <Box paddingHorizontal="l" paddingTop="l">
        <ChoiceGroup
          label={t('catalog.sectionLabel')}
          labelHidden
          choices={choices}
          value={section}
          onChange={setSection}
          columns={CATALOG_SECTIONS.length}
          testID="catalog-section"
        />
      </Box>
      <Box flex={1}>{sections[section]}</Box>
    </Box>
  );
}

import { typography } from '@cotizador/design-tokens';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  ScrollView,
  TextInput,
  type HostInstance,
  type ScrollViewInstance,
  type TextInputInstance,
} from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { AppHeader } from '@/shared/ui/app-header';
import { Button } from '@/shared/ui/button';
import {
  CatalogErrorIllustration,
  EmptyCatalogIllustration,
} from '@/shared/ui/illustrations/catalog-illustrations';
import { DistanceIcon } from '@/shared/ui/illustrations/service-icons';
import { Notice } from '@/shared/ui/notice';
import { Skeleton, SkeletonRows } from '@/shared/ui/skeleton';
import { Sillar } from '@/shared/ui/sillar';

import {
  AffixField,
  MIN_TOUCH_HEIGHT as DISTANCE_INPUT_HEIGHT,
} from '../components/affix-field';
import { CustomerSummarySheet } from '../components/customer-summary-sheet';
import { MixDesignButton } from '../components/mix-design-button';
import { MixDesignPicker } from '../components/mix-design-picker';
import { OptionGroup, type Option } from '../components/option-group';
import { QuoteNotice } from '../components/quote-notice';
import { QuoteSection, type SectionState } from '../components/quote-section';
import { ServiceIcon } from '../components/service-icon';
import { SlabCalculator } from '../components/slab-calculator';
import { StickySummary, type SummaryGuide } from '../components/sticky-summary';
import { SwitchRow } from '../components/switch-row';
import { useKeyboardVisible } from '../hooks/use-keyboard-visible';
import { useMixDesignCatalog } from '../hooks/use-mix-design-catalog';
import type { MixDesignCatalog } from '../lib/mix-design-catalog';
import {
  reachableOffset,
  revealFromDockOffset,
  revealOffset,
} from '../logic/keyboard-scroll';
import { filterMixDesigns } from '../logic/mix-design';
import {
  EMPTY_QUOTE_FORM,
  quoteFormReducer,
  quoteProgress,
  readDistance,
  readVolume,
  SERVICES,
  type QuoteSection as QuoteSectionKey,
  type RequiredSection,
  type VolumeMode,
} from '../logic/quote-form';
import {
  missingLine,
  mixDesignCaption,
  recapRows,
  slabErrorLine,
  summaryDetails,
  summaryHeadline,
} from '../logic/quote-text';
import type { SlabField } from '../logic/volume';

const SLAB_FIELDS: readonly SlabField[] = ['lengthM', 'widthM', 'thicknessCm'];
const SLAB_UNITS = { lengthM: 'm', widthM: 'm', thicknessCm: 'cm' } as const;

/** The step a slab offers when there is only one to quote. */
type StepChoice = 'below' | 'above' | 'only';

/**
 * The seller's new quote (S8, artboard 03): one scrolling screen with four
 * numbered sections and a summary fixed at the bottom that names the next
 * missing item and jumps to it. The total says "Precio pendiente" (S2, S3);
 * nothing is saved, because quotes have no table yet. The mix designs come
 * from the catalog the route passes (S1.4). `onBack` shows "Volver al
 * inicio", for an owner who opened it from the home; a seller's Cotizar tab
 * opens on it, with nowhere to go back to (L7).
 */
export function NewQuoteScreen({
  catalog,
  onBack,
}: {
  /** Pass a stable catalog: a new one reads the mix designs again. */
  catalog: MixDesignCatalog;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const mixDesigns = useMixDesignCatalog(catalog);
  const [form, dispatch] = useReducer(quoteFormReducer, EMPTY_QUOTE_FORM);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [target, setTarget] = useState<RequiredSection | null>(null);
  const keyboardVisible = useKeyboardVisible();
  // How far the top of the floating summary sits from the bottom of the screen.
  const [dockClearance, setDockClearance] = useState(0);
  const dockSpace = keyboardVisible ? 0 : dockClearance;
  // The screen's height, which ends at the tab bar when there is one.
  const [screenHeight, setScreenHeight] = useState(0);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<HostInstance>(null);
  const scrollY = useRef(0);
  // The content's height without the space it leaves for the floating summary.
  const contentHeight = useRef(0);
  const viewportHeight = useRef(0);
  const viewportBottom = useRef(0);
  const sectionY = useRef<Partial<Record<QuoteSectionKey, number>>>({});
  const mixButtonRef = useRef<HostInstance>(null);
  const directRef = useRef<TextInputInstance>(null);
  const distanceRef = useRef<TextInputInstance>(null);
  const slabRefs = {
    lengthM: useRef<TextInputInstance>(null),
    widthM: useRef<TextInputInstance>(null),
    thicknessCm: useRef<TextInputInstance>(null),
  };

  const progress = quoteProgress(form);
  const volume = readVolume(form);
  const distance = readDistance(form.distanceKm);
  const catalogEmpty =
    mixDesigns.state.status === 'ready' &&
    mixDesigns.state.designs.length === 0;

  const sectionState = (section: QuoteSectionKey): SectionState => {
    if (progress.done[section]) {
      return 'done';
    }
    return section === 'services' ? 'optional' : 'pending';
  };
  const stateLabel = (state: SectionState) => t(`quote.status.${state}`);
  const trackY = (section: QuoteSectionKey) => ({
    onLayout: (event: { nativeEvent: { layout: { y: number } } }) => {
      sectionY.current[section] = event.nativeEvent.layout.y;
    },
  });

  /**
   * Scrolls the focused field into the visible part of the scroll view. While
   * the keyboard is open, that part ends at the keyboard (T3); otherwise it
   * ends at the floating summary (T6).
   */
  const revealFocusedField = (
    offsetFor = revealOffset,
    dock = { dockSpace, screenHeight },
  ) => {
    const input = TextInput.State.currentlyFocusedInput();
    const content = contentRef.current;
    if (!input || !content) {
      return;
    }
    input.measureLayout(
      content,
      (_left, top, _width, height) => {
        const y = offsetFor(
          { top, bottom: top + height },
          {
            scrollY: scrollY.current,
            contentHeight: contentHeight.current,
            viewportHeight: viewportHeight.current,
            viewportBottom: viewportBottom.current,
            ...dock,
          },
          theme.spacing.l,
        );
        if (y !== null) {
          scrollY.current = y;
          scrollRef.current?.scrollTo({ y, animated: true });
        }
      },
      // A field outside this screen, such as the picker's search.
      () => {},
    );
  };

  // The summary can come back, or grow, over the focused field after the scroll
  // view got its size, and the screen's height arrives after both.
  const revealFromDock = useEffectEvent(
    (dock: { dockSpace: number; screenHeight: number }) => {
      revealFocusedField(revealFromDockOffset, dock);
    },
  );
  useEffect(() => {
    revealFromDock({ dockSpace, screenHeight });
  }, [dockSpace, screenHeight]);

  const jumpToMissing = () => {
    const [next] = progress.missing;
    if (next === undefined) {
      return;
    }
    setTarget(next);
    const y = reachableOffset((sectionY.current[next] ?? 0) - theme.spacing.s, {
      contentHeight: contentHeight.current,
      dockSpace,
      viewportHeight: viewportHeight.current,
    });
    // The field's focus below reveals it from where the jump lands.
    scrollY.current = y;
    scrollRef.current?.scrollTo({ y, animated: true });
    if (next === 'mixDesign') {
      if (mixButtonRef.current) {
        AccessibilityInfo.sendAccessibilityEvent(mixButtonRef.current, 'focus');
      }
    } else if (next === 'distance') {
      distanceRef.current?.focus();
    } else if (form.volumeMode === 'direct') {
      directRef.current?.focus();
    } else {
      const errors = volume.status === 'missing' ? volume.slabErrors : {};
      const field =
        SLAB_FIELDS.find(
          (key) => form.slab[key].trim() === '' || errors[key] !== undefined,
        ) ?? 'lengthM';
      slabRefs[field].current?.focus();
    }
  };

  const highlighted = (section: RequiredSection) =>
    target === section && !progress.done[section];

  // Volume mode and slab steps.
  const modeOptions: Option<VolumeMode>[] = [
    { value: 'direct', label: t('quote.volume.direct') },
    { value: 'slab', label: t('quote.volume.slab') },
  ];
  const slab = volume.status === 'ready' ? volume.slab : null;
  let stepOptions: Option<StepChoice>[] | null = null;
  let chosenStep: StepChoice | null = null;
  if (slab) {
    const labels = slab.options.map((option) =>
      t('quote.volume.value', { m3: option.m3 }),
    );
    const [belowLabel = '', aboveLabel = ''] = labels;
    stepOptions =
      slab.options.length > 1
        ? [
            { value: 'below', label: belowLabel },
            { value: 'above', label: aboveLabel },
          ]
        : [{ value: 'only', label: belowLabel }];
    chosenStep = slab.options.length > 1 ? form.slabStep : 'only';
  }

  // The mix design section's content follows the catalog.
  const mixDesignContent = () => {
    switch (mixDesigns.state.status) {
      case 'loading':
        // The shape of the button that opens the picker.
        return (
          <Skeleton testID="quote-mix-design-loading">
            <SkeletonRows count={1} />
          </Skeleton>
        );
      case 'failed':
        return (
          <Box gap="m">
            <Box alignItems="center">
              <CatalogErrorIllustration />
            </Box>
            <Notice
              title={t('quote.mixDesign.failedTitle')}
              message={t('quote.mixDesign.failedMessage')}
              actionLabel={t('quote.mixDesign.retry')}
              onAction={mixDesigns.retry}
            />
          </Box>
        );
      case 'ready':
        if (mixDesigns.state.designs.length === 0) {
          return (
            <Box gap="m">
              <Box alignItems="center">
                <EmptyCatalogIllustration />
              </Box>
              <QuoteNotice
                title={t('quote.mixDesign.emptyTitle')}
                message={t('quote.mixDesign.emptyMessage')}
              />
            </Box>
          );
        }
        return (
          <MixDesignButton
            buttonRef={mixButtonRef}
            title={form.mixDesign?.name ?? t('quote.mixDesign.choose')}
            caption={
              form.mixDesign
                ? mixDesignCaption(t, form.mixDesign)
                : t('quote.mixDesign.chooseHint')
            }
            accessibilityLabel={
              form.mixDesign
                ? `${t('quote.sections.mixDesign')}: ${form.mixDesign.name}, ${mixDesignCaption(t, form.mixDesign)}`
                : t('quote.mixDesign.choose')
            }
            onPress={() => {
              setQuery('');
              setPickerOpen(true);
            }}
          />
        );
      default: {
        const unknown: never = mixDesigns.state;
        return unknown;
      }
    }
  };

  const designs =
    mixDesigns.state.status === 'ready' ? mixDesigns.state.designs : [];
  const missing = missingLine(t, progress.missing);
  let guide: SummaryGuide;
  if (catalogEmpty) {
    guide = { kind: 'blocked', text: t('quote.summary.blocked') };
  } else if (missing) {
    guide = {
      kind: 'missing',
      text: missing,
      goLabel: t('quote.summary.go'),
      goHint: t('quote.summary.goHint'),
    };
  } else {
    guide = { kind: 'ready', text: t('quote.summary.ready') };
  }

  return (
    // Expo apps are edge-to-edge, so Android no longer resizes the window for
    // the keyboard: padding on both platforms leaves the screen the part above it.
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      onLayout={(event) => {
        setScreenHeight(event.nativeEvent.layout.height);
      }}
    >
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        // The last field and "Volver" scroll fully above the floating summary.
        contentContainerStyle={{ paddingBottom: dockSpace }}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event) => {
          // The keyboard opening shrinks the scroll view and hides the summary.
          const { y, height } = event.nativeEvent.layout;
          viewportHeight.current = height;
          viewportBottom.current = y + height;
          revealFocusedField();
        }}
      >
        <Box
          ref={contentRef}
          padding="l"
          gap="xl"
          onLayout={(event) => {
            contentHeight.current = event.nativeEvent.layout.height;
          }}
        >
          <Text
            variant="display"
            fontSize={typography.heading.fontSize}
            lineHeight={typography.heading.lineHeight}
            accessibilityRole="header"
          >
            {t('quote.title')}
          </Text>

          <QuoteSection
            number={1}
            title={t('quote.sections.mixDesign')}
            state={sectionState('mixDesign')}
            stateLabel={stateLabel(sectionState('mixDesign'))}
            highlighted={highlighted('mixDesign')}
            {...trackY('mixDesign')}
          >
            {mixDesignContent()}
          </QuoteSection>

          <QuoteSection
            number={2}
            title={t('quote.sections.volume')}
            state={sectionState('volume')}
            stateLabel={stateLabel(sectionState('volume'))}
            highlighted={highlighted('volume')}
            {...trackY('volume')}
          >
            <OptionGroup
              label={t('quote.volume.modeLabel')}
              options={modeOptions}
              value={form.volumeMode}
              onChange={(mode) => {
                dispatch({ type: 'setVolumeMode', mode });
              }}
            />
            {form.volumeMode === 'direct' ? (
              <AffixField
                label={t('quote.volume.directLabel')}
                labelHidden
                affix={t('quote.units.m3')}
                value={form.directVolume}
                onChangeText={(text) => {
                  dispatch({ type: 'setDirectVolume', text });
                }}
                placeholder={t('quote.volume.directPlaceholder')}
                hint={t('quote.volume.directHint')}
                error={
                  volume.status === 'missing' && volume.directError
                    ? t(`quote.volume.directErrors.${volume.directError}`)
                    : null
                }
                inputRef={directRef}
                onFocus={() => {
                  revealFocusedField();
                }}
              />
            ) : (
              <SlabCalculator
                diagram={{
                  lengthLabel: t('quote.volume.lengthM'),
                  widthLabel: t('quote.volume.widthM'),
                  thicknessLabel: t('quote.volume.thicknessCm'),
                  label: t('quote.volume.slabDiagram'),
                }}
                fields={SLAB_FIELDS.map((field) => ({
                  label: t(`quote.volume.${field}`),
                  affix: t(`quote.units.${SLAB_UNITS[field]}`),
                  value: form.slab[field],
                  invalid:
                    volume.status === 'missing' &&
                    volume.slabErrors[field] !== undefined,
                  onChangeText: (text: string) => {
                    dispatch({ type: 'setSlabField', field, text });
                  },
                  inputRef: slabRefs[field],
                  onFocus: () => {
                    revealFocusedField();
                  },
                }))}
                errorLine={
                  volume.status === 'missing'
                    ? slabErrorLine(t, volume.slabErrors)
                    : null
                }
                exactLabel={t('quote.volume.exact')}
                exactValue={
                  slab ? t('quote.volume.value', { m3: slab.exact.m3 }) : null
                }
                stepLabel={t('quote.volume.stepLabel')}
                steps={stepOptions}
                chosenStep={chosenStep}
                onChooseStep={(step) => {
                  if (step !== 'only') {
                    dispatch({ type: 'chooseSlabStep', step });
                  }
                }}
                stepHint={
                  slab ? t(`quote.volume.stepHints.${slab.hint}`) : null
                }
              />
            )}
          </QuoteSection>

          <QuoteSection
            number={3}
            title={t('quote.sections.services')}
            state={sectionState('services')}
            stateLabel={stateLabel(sectionState('services'))}
            {...trackY('services')}
          >
            <Sillar chamfer="xl" edge="divider" fill="surface">
              {SERVICES.map((service, index) => (
                <SwitchRow
                  key={service}
                  label={t(`quote.services.${service}`)}
                  icon=<ServiceIcon service={service} />
                  value={form.services[service]}
                  onValueChange={(on) => {
                    dispatch({ type: 'setService', service, on });
                  }}
                  last={index === SERVICES.length - 1}
                />
              ))}
            </Sillar>
          </QuoteSection>

          <QuoteSection
            number={4}
            title={t('quote.sections.distance')}
            state={sectionState('distance')}
            stateLabel={stateLabel(sectionState('distance'))}
            highlighted={highlighted('distance')}
            {...trackY('distance')}
          >
            {/* The icon goes before the field, centered on the input, not on its message (T8). */}
            <Box flexDirection="row" alignItems="flex-start" gap="m">
              <Box height={DISTANCE_INPUT_HEIGHT} justifyContent="center">
                <DistanceIcon />
              </Box>
              <Box flex={1} minWidth={0}>
                <AffixField
                  label={t('quote.sections.distance')}
                  labelHidden
                  affix={t('quote.units.km')}
                  value={form.distanceKm}
                  onChangeText={(text) => {
                    dispatch({ type: 'setDistance', text });
                  }}
                  placeholder={t('quote.distance.placeholder')}
                  keyboardType="number-pad"
                  error={
                    distance.status === 'missing' && distance.error
                      ? t(`quote.distance.errors.${distance.error}`)
                      : null
                  }
                  inputRef={distanceRef}
                  onFocus={() => {
                    revealFocusedField();
                  }}
                />
              </Box>
            </Box>
          </QuoteSection>

          {onBack ? (
            <Button
              variant="secondary"
              label={t('quote.back')}
              onPress={onBack}
            />
          ) : null}
        </Box>
      </ScrollView>

      {/* Before the screen's height is known, the summary would appear over the
          safe area and then drop to the tab bar. */}
      {keyboardVisible || screenHeight === 0 ? null : (
        <StickySummary
          guide={guide}
          onGo={jumpToMissing}
          headline={summaryHeadline(t, form)}
          details={summaryDetails(t, form)}
          priceText={t('quote.summary.pricePending')}
          priceHint={t('quote.summary.pricePendingHint')}
          openLabel={t('quote.summary.open')}
          screenHeight={screenHeight}
          onClearanceChange={setDockClearance}
          onOpen={
            catalogEmpty
              ? undefined
              : () => {
                  setSummaryOpen(true);
                }
          }
        />
      )}

      <MixDesignPicker
        visible={pickerOpen}
        title={t('quote.mixDesign.pickerTitle')}
        closeLabel={t('quote.mixDesign.close')}
        onClose={() => {
          setPickerOpen(false);
        }}
        searchLabel={t('quote.mixDesign.search')}
        searchPlaceholder={t('quote.mixDesign.searchPlaceholder')}
        query={query}
        onQueryChange={setQuery}
        items={filterMixDesigns(designs, query).map((design) => ({
          id: design.id,
          title: design.name,
          caption: mixDesignCaption(t, design),
        }))}
        selectedId={form.mixDesign?.id ?? null}
        onSelect={(id) => {
          const mixDesign = designs.find((design) => design.id === id);
          if (mixDesign) {
            dispatch({ type: 'chooseMixDesign', mixDesign });
          }
          setPickerOpen(false);
        }}
        emptyText={t('quote.mixDesign.noMatches')}
      />

      <CustomerSummarySheet
        visible={summaryOpen}
        title={t('quote.recap.title')}
        closeLabel={t('quote.recap.close')}
        onClose={() => {
          setSummaryOpen(false);
        }}
        rows={recapRows(t, form)}
        missingLabel={t('quote.recap.missing')}
        totalLabel={t('quote.recap.total')}
        priceText={t('quote.summary.pricePending')}
        priceHint={t('quote.summary.pricePendingHint')}
        keepEditingLabel={t('quote.recap.keepEditing')}
      />
    </KeyboardAvoidingView>
  );
}

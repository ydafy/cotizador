import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, type DimensionValue } from 'react-native';

import { skeletonPulse } from '@/shared/motion';
import { Box, type ChamferKey } from '@/shared/theme/theme';
import { useReduceMotion } from '@/shared/use-reduce-motion';

import { Sillar } from './sillar';

/** The heights of the text lines and controls a skeleton stands in for. */
const HEIGHTS = {
  caption: 12,
  body: 14,
  title: 18,
  figure: 26,
  field: 44,
  button: 48,
} as const;

export type SkeletonHeight = keyof typeof HEIGHTS;

/**
 * The shape of a screen's content while it loads (S13): chamfered blocks
 * where its text and cards will be, with one soft pulse that stops when the
 * system asks to reduce motion. A screen reader hears it as one "Cargando"
 * and skips the blocks.
 */
export function Skeleton({
  children,
  testID,
}: {
  children: ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  const pulse = skeletonPulse(useReduceMotion());
  const [opacity] = useState(() => new Animated.Value(1));
  const minOpacity = pulse?.minOpacity;
  const halfCycleMs = pulse?.halfCycleMs;

  useEffect(() => {
    if (minOpacity === undefined || halfCycleMs === undefined) {
      opacity.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: minOpacity,
          duration: halfCycleMs,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: halfCycleMs,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [opacity, minOpacity, halfCycleMs]);

  return (
    <Box
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('skeleton.loading')}
      testID={testID}
    >
      <Animated.View
        style={{ opacity }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Box gap="m">{children}</Box>
      </Animated.View>
    </Box>
  );
}

/**
 * One block: a text line or a control. `on` is what it sits on, so it stays
 * visible: `divider` on the screen background, `surfaceMuted` in a card.
 */
export function SkeletonBlock({
  height = 'body',
  width = '100%',
  on = 'background',
  chamfer = 's',
}: {
  height?: SkeletonHeight;
  width?: DimensionValue;
  on?: 'background' | 'surface';
  chamfer?: ChamferKey;
}) {
  const fill = on === 'surface' ? 'surfaceMuted' : 'divider';
  return (
    <Sillar
      chamfer={chamfer}
      edge={fill}
      fill={fill}
      height={HEIGHTS[height]}
      width={width}
    />
  );
}

/** A card, as the real cards: a surface with a divider edge, its blocks inside. */
export function SkeletonCard({
  children,
  minHeight,
}: {
  children: ReactNode;
  minHeight?: number;
}) {
  return (
    <Sillar
      chamfer="xl"
      edge="divider"
      fill="surface"
      padding="m"
      gap="s"
      minHeight={minHeight}
    >
      {children}
    </Sillar>
  );
}

/** A labeled field of a form (TextField, UnitField, DateField). */
export function SkeletonField({
  labelWidth,
  on = 'background',
}: {
  labelWidth: DimensionValue;
  on?: 'background' | 'surface';
}) {
  return (
    <Box gap="s">
      <SkeletonBlock on={on} height="caption" width={labelWidth} />
      <SkeletonBlock on={on} height="field" />
    </Box>
  );
}

/**
 * A screen with a dock while it loads: the shape of its fields above the
 * `dock`, which stays in its place. Fields that do not fit are cut at the
 * dock.
 */
export function FormSkeleton({
  children,
  dock,
  testID,
}: {
  children: ReactNode;
  dock: ReactNode;
  testID?: string;
}) {
  return (
    <Box flex={1}>
      <Box flex={1} padding="l" overflow="hidden">
        <Skeleton testID={testID}>
          <Box gap="l">{children}</Box>
        </Skeleton>
      </Box>
      {dock}
    </Box>
  );
}

/** The artboard's `.item` min-height, as ListRow. */
const ROW_MIN_HEIGHT = 64;

/** Rows of a list (ListRow): a bold title and a caption each. */
export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <Box gap="s">
      {Array.from({ length: count }, (_, index) => (
        <SkeletonCard key={index} minHeight={ROW_MIN_HEIGHT}>
          <SkeletonBlock on="surface" width="55%" />
          <SkeletonBlock on="surface" height="caption" width="35%" />
        </SkeletonCard>
      ))}
    </Box>
  );
}

/**
 * A list with its count line, its add button, and a few rows, as the
 * materials and mix designs lists.
 */
export function ListShape() {
  return (
    <Box gap="m">
      <SkeletonBlock height="caption" width="25%" />
      <SkeletonBlock height="button" chamfer="m" />
      <SkeletonRows />
    </Box>
  );
}

/** A list screen while it loads. */
export function ListSkeleton({ testID }: { testID?: string }) {
  return (
    <Skeleton testID={testID}>
      <ListShape />
    </Skeleton>
  );
}

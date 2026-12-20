import type { ReactNode } from 'react';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';

export interface HistoryRow {
  key: string;
  date: string;
  value: string;
  status: ReactNode;
}

const COLUMNS = { date: 3, value: 4, status: 3 } as const;

/**
 * A dated history, newest first (the artboard's `.tbl`): the date, a value
 * aligned right, and its status. Each row is read as one line.
 */
export function HistoryTable({
  dateHeader,
  valueHeader,
  statusHeader,
  rows,
}: {
  dateHeader: string;
  valueHeader: string;
  statusHeader: string;
  rows: readonly HistoryRow[];
}) {
  const theme = useAppTheme();
  const rule = theme.borderWidths.default;
  return (
    <Box>
      <Box
        flexDirection="row"
        gap="s"
        paddingVertical="s"
        borderBottomColor="border"
        borderBottomWidth={rule}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Box flex={COLUMNS.date}>
          <Text variant="label">{dateHeader}</Text>
        </Box>
        <Box flex={COLUMNS.value} alignItems="flex-end">
          <Text variant="label">{valueHeader}</Text>
        </Box>
        <Box flex={COLUMNS.status}>
          <Text variant="label">{statusHeader}</Text>
        </Box>
      </Box>
      {rows.map((row, index) => (
        <Box
          key={row.key}
          flexDirection="row"
          gap="s"
          paddingVertical="s"
          alignItems="center"
          borderBottomColor="divider"
          borderBottomWidth={index === rows.length - 1 ? 0 : rule}
          accessible
        >
          <Box flex={COLUMNS.date}>
            <Text variant="body">{row.date}</Text>
          </Box>
          <Box flex={COLUMNS.value} alignItems="flex-end">
            <Text variant="body" fontWeight="700" textAlign="right">
              {row.value}
            </Text>
          </Box>
          <Box flex={COLUMNS.status}>{row.status}</Box>
        </Box>
      ))}
    </Box>
  );
}

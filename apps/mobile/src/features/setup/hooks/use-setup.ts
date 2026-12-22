import { useCallback } from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';
import { useFocusedRead } from '@/shared/use-focused-read';

import { loadSetupFacts } from '../lib/setup-api';
import { reportSetupFailure } from '../lib/report-setup-failure';
import type { SetupErrorKey } from '../logic/setup-error';
import {
  pendingItems,
  setupMode,
  setupProgress,
  setupSummary,
  type PendingItems,
  type SetupMode,
  type SetupProgress,
  type SetupSummary,
} from '../logic/setup-progress';

/**
 * The owner's setup as of the device's local date, read on focus: the home
 * summary and the step the data is at (S12), the setup mode (S4), and the
 * home's pending items (S5). `setup` is null until the first answer; a failed
 * refresh keeps the last one.
 */
export function useSetup(companyId: string): {
  setup: {
    summary: SetupSummary;
    progress: SetupProgress;
    pending: PendingItems;
  } | null;
  mode: SetupMode;
  error: SetupErrorKey | null;
  refresh: () => void;
} {
  const client = useSupabase();
  const read = useCallback(
    () => loadSetupFacts(client, companyId),
    [client, companyId],
  );
  const { data, error, refresh } = useFocusedRead(read, reportSetupFailure);
  const summary = data ? setupSummary(data.value.facts, data.today) : null;
  return {
    setup:
      data && summary
        ? {
            summary,
            progress: setupProgress(summary),
            pending: pendingItems(data.value.facts, data.today),
          }
        : null,
    mode: setupMode(summary, error !== null),
    error,
    refresh,
  };
}

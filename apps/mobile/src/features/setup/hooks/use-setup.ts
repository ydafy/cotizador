import { useCallback } from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';
import { useFocusedRead } from '@/shared/use-focused-read';

import { loadSetupFacts } from '../lib/setup-api';
import { reportSetupFailure } from '../lib/report-setup-failure';
import type { SetupErrorKey } from '../logic/setup-error';
import {
  setupMode,
  setupProgress,
  setupSummary,
  type SetupMode,
  type SetupProgress,
  type SetupSummary,
} from '../logic/setup-progress';

/**
 * The owner's setup as of the device's local date, read on focus: the home
 * summary and the step the data is at (S12), and the setup mode (S4). `setup`
 * is null until the first answer; a failed refresh keeps the last one.
 */
export function useSetup(companyId: string): {
  setup: { summary: SetupSummary; progress: SetupProgress } | null;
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
    setup: summary ? { summary, progress: setupProgress(summary) } : null,
    mode: setupMode(summary, error !== null),
    error,
    refresh,
  };
}

import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import type { MaterialFailure } from '../lib/materials-api';
import { reportMaterialsFailure } from '../lib/report-materials-failure';
import { localIsoDate } from '../logic/local-date';
import type { MaterialErrorKey } from '../logic/material-error';

export interface FocusedRead<T> {
  /** The last answer that worked, kept while a later read fails. */
  data: { value: T; today: string } | null;
  error: MaterialErrorKey | null;
  refreshing: boolean;
  refresh: () => void;
}

/**
 * Reads when the screen gets focus, also when the owner comes back from a
 * form, and on pull to refresh. Only the newest read's answer is shown, and
 * none after the screen lost focus. `today` is the device's local date when
 * the answer arrived, for the current price (S4). `read` must be stable.
 */
export function useFocusedRead<T>(
  read: () => Promise<({ ok: true } & T) | MaterialFailure>,
): FocusedRead<T> {
  const [data, setData] = useState<FocusedRead<T>['data']>(null);
  const [error, setError] = useState<MaterialErrorKey | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const latestRead = useRef(0);

  const reload = useCallback(() => {
    latestRead.current += 1;
    const current = latestRead.current;
    void read().then((result) => {
      if (current !== latestRead.current) {
        return;
      }
      if (result.ok) {
        setData({ value: result, today: localIsoDate(new Date()) });
        setError(null);
      } else {
        reportMaterialsFailure(result.report);
        setError(result.error);
      }
      setRefreshing(false);
    });
  }, [read]);

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        latestRead.current += 1;
        setRefreshing(false);
      };
    }, [reload]),
  );

  const refresh = useCallback(() => {
    setRefreshing(true);
    reload();
  }, [reload]);

  return { data, error, refreshing, refresh };
}

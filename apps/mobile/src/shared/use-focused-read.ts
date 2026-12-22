import {
  localIsoDate,
  msUntilNextLocalMidnight,
} from '@cotizador/costs/local-date';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** What a read returns: its rows, or the message key and what to report. */
type ReadResult = { ok: true } | { ok: false; error: string; report?: unknown };

type Success<Result> = Extract<Result, { ok: true }>;
type Failure<Result> = Extract<Result, { ok: false }>;

export interface FocusedRead<Result extends ReadResult> {
  /** The last answer that worked, kept while a later read fails. */
  data: { value: Success<Result>; today: string } | null;
  error: Failure<Result>['error'] | null;
  refreshing: boolean;
  refresh: () => void;
}

/**
 * Reads when the screen gets focus, also when the user comes back from a
 * form, and on pull to refresh. Only the newest read's answer is shown, and
 * none after the screen lost focus. `today` is the device's local date, for
 * the current price (S4): set when an answer arrives, at the next local
 * midnight while the screen stays open, and when the app becomes active
 * again (timers do not run in the background). The rows hold every price
 * date, so a new day needs no read. A failure's report goes to `onFailure`.
 * `read` and `onFailure` must be stable.
 */
export function useFocusedRead<Result extends ReadResult>(
  read: () => Promise<Result>,
  onFailure: (report: Failure<Result>['report']) => void,
): FocusedRead<Result> {
  const [value, setValue] = useState<Success<Result> | null>(null);
  const [today, setToday] = useState(() => localIsoDate(new Date()));
  const [error, setError] = useState<FocusedRead<Result>['error']>(null);
  const [refreshing, setRefreshing] = useState(false);
  const latestRead = useRef(0);

  const reload = useCallback(() => {
    latestRead.current += 1;
    const current = latestRead.current;
    void read().then((result) => {
      if (current !== latestRead.current) {
        return;
      }
      if (isSuccess(result)) {
        setValue(result);
        setToday(localIsoDate(new Date()));
        setError(null);
      } else if (isFailure(result)) {
        onFailure(result.report);
        setError(result.error);
      }
      setRefreshing(false);
    });
  }, [read, onFailure]);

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

  useEffect(() => {
    const update = () => {
      setToday(localIsoDate(new Date()));
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Armed again on each firing, so a timer that fires early tries again.
    const schedule = () => {
      timer = setTimeout(() => {
        update();
        schedule();
      }, msUntilNextLocalMidnight(new Date()));
    };
    schedule();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        update();
      }
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return {
    data: value ? { value, today } : null,
    error,
    refreshing,
    refresh,
  };
}

const isSuccess = <Result extends ReadResult>(
  result: Result,
): result is Success<Result> => result.ok;

const isFailure = <Result extends ReadResult>(
  result: Result,
): result is Failure<Result> => !result.ok;

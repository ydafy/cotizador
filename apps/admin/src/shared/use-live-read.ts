import {
  localIsoDate,
  msUntilNextLocalMidnight,
} from '@cotizador/costs/local-date';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import {
  initialLiveRead,
  liveReadReducer,
  type LiveReadEvent,
  type LiveReadState,
} from './live-read';

type Failure<ReadError, Report> = {
  ok: false;
  error: ReadError;
  report?: Report;
};

export interface LiveRead<Value, ReadError> extends Omit<
  LiveReadState<Value, ReadError>,
  'request'
> {
  /** The browser's local date, YYYY-MM-DD, for the current price and its age. */
  today: string;
  retry: () => void;
}

/**
 * Reads when the screen opens, when the owner comes back to the browser tab
 * (odd/tasks/admin-costs-screens.md, S10) and on `retry`. The web version of
 * the mobile app's hook (apps/mobile/src/shared/use-focused-read.ts). Only
 * the newest request's answer counts. `today` moves when the tab is shown and
 * at local midnight; the rows hold every price date, so a new day needs no
 * read. A failure's report goes to `onFailure`. `read` and `onFailure` must
 * be stable, and a screen that changes company must remount.
 */
export function useLiveRead<Value extends { ok: true }, ReadError, Report>(
  read: () => Promise<Value | Failure<ReadError, Report>>,
  onFailure: (report: Report | undefined) => void,
): LiveRead<Value, ReadError> {
  const [{ data, error, loading, failures }, dispatch] = useReducer<
    LiveReadState<Value, ReadError>,
    [LiveReadEvent<Value, ReadError>]
  >(liveReadReducer, initialLiveRead);
  const [today, setToday] = useState(() => localIsoDate(new Date()));
  const newestRequest = useRef(0);

  const reload = useCallback(() => {
    newestRequest.current += 1;
    const request = newestRequest.current;
    dispatch({ type: 'started', request });
    void read().then((result) => {
      if (request !== newestRequest.current) {
        return;
      }
      if (result.ok) {
        dispatch({ type: 'answered', request, value: result, at: new Date() });
      } else {
        onFailure(result.report);
        dispatch({ type: 'failed', request, error: result.error });
      }
    });
  }, [read, onFailure]);

  useEffect(() => {
    reload();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setToday(localIsoDate(new Date()));
        reload();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      // An answer that arrives after the screen closed is ignored.
      newestRequest.current += 1;
    };
  }, [reload]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Armed again on each firing, so a timer that fires early tries again.
    const schedule = () => {
      timer = setTimeout(() => {
        setToday(localIsoDate(new Date()));
        schedule();
      }, msUntilNextLocalMidnight(new Date()));
    };
    schedule();
    return () => {
      clearTimeout(timer);
    };
  }, []);

  return { data, error, loading, failures, today, retry: reload };
}

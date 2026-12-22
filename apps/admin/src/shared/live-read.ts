/**
 * What a screen that reads from the server holds (use-live-read.ts): the last
 * good answer with the time it arrived, and the error of the newest request.
 */
export interface LiveReadState<Value, ReadError> {
  /** The newest request sent. An answer to an older one is ignored. */
  request: number;
  /** The last answer that worked, kept while a later request fails. */
  data: { value: Value; loadedAt: Date } | null;
  error: ReadError | null;
  loading: boolean;
}

export type LiveReadEvent<Value, ReadError> =
  | { type: 'started'; request: number }
  | { type: 'answered'; request: number; value: Value; at: Date }
  | { type: 'failed'; request: number; error: ReadError };

/** Before the first request: the screen shows that it is loading. */
export const initialLiveRead: LiveReadState<never, never> = {
  request: 0,
  data: null,
  error: null,
  loading: true,
};

export const liveReadReducer = <Value, ReadError>(
  state: LiveReadState<Value, ReadError>,
  event: LiveReadEvent<Value, ReadError>,
): LiveReadState<Value, ReadError> => {
  if (event.type === 'started') {
    return {
      ...state,
      request: event.request,
      // With data on screen the notice of the failure stays until the answer.
      error: state.data ? state.error : null,
      loading: true,
    };
  }
  if (event.request !== state.request) {
    return state;
  }
  return event.type === 'answered'
    ? {
        ...state,
        data: { value: event.value, loadedAt: event.at },
        error: null,
        loading: false,
      }
    : { ...state, error: event.error, loading: false };
};

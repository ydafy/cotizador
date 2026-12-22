import { describe, expect, test } from 'bun:test';

import {
  initialLiveRead,
  liveReadReducer,
  type LiveReadEvent,
  type LiveReadState,
} from './live-read';

type Value = { ok: true; rows: string[] };
type State = LiveReadState<Value, 'network' | 'unknown'>;
type Event = LiveReadEvent<Value, 'network' | 'unknown'>;

const EARLY = new Date('2026-12-20T09:32:00');
const LATE = new Date('2026-12-20T10:05:00');

const answered = (request: number, rows: string[], at: Date): Event => ({
  type: 'answered',
  request,
  value: { ok: true, rows },
  at,
});
const failed = (request: number): Event => ({
  type: 'failed',
  request,
  error: 'network',
});
const started = (request: number): Event => ({ type: 'started', request });

const after = (...events: Event[]): State => {
  let state: State = initialLiveRead;
  for (const event of events) {
    state = liveReadReducer(state, event);
  }
  return state;
};

describe('liveReadReducer', () => {
  test('loads until the first answer', () => {
    expect(after()).toMatchObject({ data: null, error: null, loading: true });
    expect(after(started(1), answered(1, ['a'], EARLY))).toMatchObject({
      data: { value: { rows: ['a'] }, loadedAt: EARLY },
      error: null,
      loading: false,
    });
  });

  test('a first failure has no data and stays while a retry runs, so its button keeps the focus', () => {
    const failure = after(started(1), failed(1));
    expect(failure).toMatchObject({
      data: null,
      error: 'network',
      loading: false,
    });
    expect(liveReadReducer(failure, started(2))).toMatchObject({
      data: null,
      error: 'network',
      loading: true,
    });
  });

  test('a failed refresh keeps the last good answer and the time of that answer', () => {
    const state = after(
      started(1),
      answered(1, ['a'], EARLY),
      started(2),
      failed(2),
    );
    expect(state).toMatchObject({
      data: { value: { rows: ['a'] }, loadedAt: EARLY },
      error: 'network',
      loading: false,
    });
    // The notice stays while a retry runs, so it does not flicker.
    expect(liveReadReducer(state, started(3))).toMatchObject({
      error: 'network',
      loading: true,
    });
  });

  test('each failure counts, so a second one with the same error is announced again', () => {
    const first = after(started(1), failed(1));
    expect(first).toMatchObject({ error: 'network', failures: 1 });
    // Starting a retry announces nothing.
    const retrying = liveReadReducer(first, started(2));
    expect(retrying).toMatchObject({ error: 'network', failures: 1 });
    expect(liveReadReducer(retrying, failed(2))).toMatchObject({
      error: 'network',
      failures: 2,
    });
    expect(liveReadReducer(retrying, answered(2, ['a'], EARLY))).toMatchObject({
      error: null,
      failures: 1,
    });
  });

  test('a good refresh replaces the data and clears the error', () => {
    expect(
      after(
        started(1),
        answered(1, ['a'], EARLY),
        started(2),
        failed(2),
        started(3),
        answered(3, ['b'], LATE),
      ),
    ).toMatchObject({
      data: { value: { rows: ['b'] }, loadedAt: LATE },
      error: null,
      loading: false,
    });
  });

  test('ignores an answer or a failure that arrives after a newer request', () => {
    const waiting = after(started(1), started(2));
    expect(liveReadReducer(waiting, answered(1, ['old'], EARLY))).toBe(waiting);
    expect(liveReadReducer(waiting, failed(1))).toBe(waiting);
    const done = after(started(1), started(2), answered(2, ['new'], LATE));
    expect(liveReadReducer(done, answered(1, ['old'], EARLY))).toBe(done);
  });
});

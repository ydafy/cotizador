import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';

import {
  initialSession,
  sessionReducer,
  type MemberResult,
  type SessionEvent,
  type SessionModel,
} from '@cotizador/auth/session-state';

import { checkSchedule, waitsForNetwork } from './auto-retry';

const member: MemberResult = {
  kind: 'member',
  member: {
    id: 'membership',
    companyId: 'company',
    userId: 'user',
    role: 'seller',
    displayName: 'Vendedor',
    companyName: 'Concretos de Prueba',
  },
};

describe('waitsForNetwork', () => {
  test('no network and a timeout say that the app waits for the network', () => {
    expect(waitsForNetwork({ kind: 'failed', error: 'network' })).toBe(true);
    expect(waitsForNetwork({ kind: 'failed', error: 'timeout' })).toBe(true);
  });

  test('any other failure keeps its own text', () => {
    expect(waitsForNetwork({ kind: 'failed', error: 'unknown' })).toBe(false);
  });

  test('an answer that is missing or good does not', () => {
    for (const resolved of [null, member, { kind: 'no-membership' } as const]) {
      expect(waitsForNetwork(resolved)).toBe(false);
    }
  });
});

const offline: MemberResult = { kind: 'failed', error: 'network' };
const refused: MemberResult = { kind: 'failed', error: 'unknown' };

/**
 * The provider's wiring over the real reducer: every new attempt cancels the
 * planned check and starts one, and only the newest answer counts.
 */
const app = (random = 0) => {
  let model: SessionModel = initialSession;
  const checks: ((result: MemberResult) => void)[] = [];
  const send = (event: SessionEvent) => {
    const before = model;
    model = sessionReducer(model, event);
    const { generation, attempt } = model;
    if (before.generation === generation && before.attempt === attempt) {
      return;
    }
    schedule.cancel();
    if (!model.userId) {
      schedule.restart();
      return;
    }
    checks.push((result) => {
      if (model.generation === generation && model.attempt === attempt) {
        schedule.answered(model.resolved, result);
        send({ type: 'resolved', generation, attempt, result });
      }
    });
  };
  const schedule = checkSchedule(
    () => {
      send({ type: 'recheck' });
    },
    () => random,
  );
  const answer = (result: MemberResult, check = checks.length - 1) =>
    checks[check]?.(result);
  const signIn = () => {
    send({ type: 'session', userId: 'user' });
  };
  signIn();
  return {
    answer,
    checks,
    signIn,
    signOut: () => {
      send({ type: 'session', userId: null });
    },
    refreshed: () => {
      send({ type: 'recheck' });
    },
    returned: () => {
      schedule.restart();
      send({ type: 'recheck' });
    },
    retry: () => {
      schedule.restart();
      send({ type: 'retry' });
    },
    /** Expects the next check exactly `ms` from now. */
    nextAfter: (ms: number) => {
      const before = checks.length;
      jest.advanceTimersByTime(ms - 1);
      expect(checks).toHaveLength(before);
      jest.advanceTimersByTime(1);
      expect(checks).toHaveLength(before + 1);
    },
    /** Expects no check until something else asks for one. */
    nothingPlanned: () => {
      const before = checks.length;
      jest.advanceTimersByTime(600_000);
      expect(checks).toHaveLength(before);
    },
  };
};

describe('checkSchedule', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('on the access screen the pause doubles from 5 s to 60 s, whatever the error', () => {
    const { answer, nextAfter } = app();
    for (const [index, seconds] of [5, 10, 20, 40, 60, 60].entries()) {
      answer(index % 2 === 0 ? refused : offline);
      nextAfter(seconds * 1_000);
    }
  });

  test('the random variation shortens a pause by up to 20 %', () => {
    const { answer, nextAfter } = app(1);
    for (const seconds of [4, 8, 16, 32, 48, 48]) {
      answer(offline);
      nextAfter(seconds * 1_000);
    }
  });

  test('a return, Reintentar and a new session start again at 5 s; a token refresh does not', () => {
    for (const [event, seconds] of [
      ['returned', 5],
      ['retry', 5],
      ['refreshed', 20],
    ] as const) {
      const screen = app();
      screen.answer(offline);
      screen.nextAfter(5_000);
      screen.answer(offline);
      screen[event]();
      screen.answer(offline);
      screen.nextAfter(seconds * 1_000);
    }
    const screen = app();
    screen.answer(offline);
    screen.nextAfter(5_000);
    screen.answer(offline);
    screen.signOut();
    screen.nothingPlanned();
    screen.signIn();
    screen.answer(offline);
    screen.nextAfter(5_000);
  });

  // On Android a pause that ended in the background fires right on return.
  test('a return drops the planned check at once, before its own check starts', () => {
    let asked = 0;
    const schedule = checkSchedule(() => {
      asked += 1;
    });
    schedule.answered(null, offline);
    schedule.restart();
    jest.advanceTimersByTime(60_000);
    expect(asked).toBe(0);
  });

  test('a check that succeeds ends the retries', () => {
    for (const result of [member, { kind: 'no-membership' } as const]) {
      const { answer, nextAfter, nothingPlanned } = app();
      answer(offline);
      nextAfter(5_000);
      answer(result);
      nothingPlanned();
    }
  });

  test('a running check is never replaced, and its failure plans the next one', () => {
    const { answer, nextAfter, nothingPlanned, returned } = app();
    answer(offline);
    jest.advanceTimersByTime(4_999);
    returned();
    // Slower than every pause.
    nothingPlanned();
    answer(offline);
    nextAfter(5_000);
  });

  test('an older check still running does not stop the next one', () => {
    const { answer, checks, nextAfter, returned } = app();
    answer(offline);
    nextAfter(5_000);
    const older = checks.length - 1;
    returned();
    answer(offline);
    nextAfter(5_000);
    answer(offline);
    // Its late answer neither plans another check nor moves the planned one.
    jest.advanceTimersByTime(4_000);
    answer(offline, older);
    nextAfter(6_000);
  });

  test('a failed silent check of a member is repeated once, 15 s later', () => {
    const { answer, nextAfter, nothingPlanned, refreshed, returned } = app();
    answer(member);
    nothingPlanned();
    for (const event of [returned, refreshed]) {
      event();
      answer(refused);
      nextAfter(15_000);
      answer(refused);
      nothingPlanned();
    }
    returned();
    answer(offline);
    nextAfter(15_000);
    answer(member);
    nothingPlanned();
  });

  test('a return or a refresh around the repeat gets its own repeat', () => {
    const { answer, nextAfter, nothingPlanned, refreshed, returned } = app();
    answer(member);
    returned();
    answer(offline);
    jest.advanceTimersByTime(10_000);
    refreshed();
    answer(offline);
    nextAfter(15_000);
    returned();
    answer(offline);
    nextAfter(15_000);
    answer(offline);
    nothingPlanned();
  });

  test('a failed check on the no-access screen is not repeated', () => {
    const { answer, nothingPlanned, returned } = app();
    answer({ kind: 'no-membership' });
    returned();
    answer(offline);
    nothingPlanned();
  });
});

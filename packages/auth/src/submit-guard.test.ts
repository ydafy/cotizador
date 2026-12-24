import { describe, expect, test } from 'bun:test';

import {
  createCodeAutoSubmit,
  createSubmitGuard,
  verifyOutcome,
} from './submit-guard';

// A verify that records the codes it got and answers with `outcome`.
const recorder = (outcome: 'done' | 'retry' = 'done') => {
  const codes: string[] = [];
  return {
    codes,
    verify: async (code: string) => {
      codes.push(code);
      return outcome;
    },
  };
};

describe('createCodeAutoSubmit', () => {
  test('verifies a full code, and nothing shorter', async () => {
    const auto = createCodeAutoSubmit(createSubmitGuard());
    const { codes, verify } = recorder();
    await auto.onChange('11111', verify);
    await auto.onChange('111111', verify);
    expect(codes).toEqual(['111111']);
  });

  test('autofill reporting the same code twice verifies it once', async () => {
    const auto = createCodeAutoSubmit(createSubmitGuard());
    const { codes, verify } = recorder();
    await Promise.all([
      auto.onChange('111111', verify),
      auto.onChange('111111', verify),
    ]);
    await auto.onChange('111111', verify);
    expect(codes).toEqual(['111111']);
  });

  test('a code verified with an answer is not verified again until a new entry', async () => {
    const auto = createCodeAutoSubmit(createSubmitGuard());
    const { codes, verify } = recorder('done');
    await auto.onChange('123456', verify);
    await auto.onChange('123456', verify);
    await auto.onChange('12345', verify);
    await auto.onChange('123456', verify);
    await auto.onChange('654321', verify);
    expect(codes).toEqual(['123456', '123456', '654321']);
  });

  test('a code the guard dropped submits again on the next change', async () => {
    const guard = createSubmitGuard();
    const auto = createCodeAutoSubmit(guard);
    const { codes, verify } = recorder();
    const { promise, resolve } = Promise.withResolvers<void>();
    // A resend is in flight when the code arrives.
    const resend = guard.run(() => promise);
    await auto.onChange('111111', verify);
    expect(codes).toEqual([]);
    resolve();
    await resend;
    await auto.onChange('111111', verify);
    expect(codes).toEqual(['111111']);
  });

  test('a code edited while its verify runs is not marked submitted', async () => {
    const auto = createCodeAutoSubmit(createSubmitGuard());
    const codes: string[] = [];
    const { promise, resolve } = Promise.withResolvers<'done'>();
    const verify = (code: string) => {
      codes.push(code);
      return promise;
    };
    const first = auto.onChange('111111', verify);
    // The user deletes a digit while the first verify is in flight.
    await auto.onChange('11111', verify);
    resolve('done');
    await first;
    // Typing it again is a new entry.
    await auto.onChange('111111', verify);
    expect(codes).toEqual(['111111', '111111']);
  });

  test('after reset (a new code was sent) the same code submits again', async () => {
    const auto = createCodeAutoSubmit(createSubmitGuard());
    const { codes, verify } = recorder('done');
    await auto.onChange('111111', verify);
    await auto.onChange('111111', verify);
    expect(codes).toEqual(['111111']);
    auto.reset();
    await auto.onChange('111111', verify);
    expect(codes).toEqual(['111111', '111111']);
  });

  test('a code whose verify got no answer submits again', async () => {
    const auto = createCodeAutoSubmit(createSubmitGuard());
    const { codes, verify } = recorder('retry');
    await auto.onChange('111111', verify);
    await auto.onChange('111111', verify);
    expect(codes).toEqual(['111111', '111111']);
  });
});

describe('verifyOutcome', () => {
  test('a verify with no answer may be submitted again with the same code', () => {
    expect(verifyOutcome('timeout')).toBe('retry');
    expect(verifyOutcome('network')).toBe('retry');
  });

  test('a verify that Auth answered is done', () => {
    for (const error of [
      'invalidCode',
      'notInvited',
      'rateLimited',
      'unknown',
    ] as const) {
      expect(verifyOutcome(error)).toBe('done');
    }
  });
});

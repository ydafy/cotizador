import { describe, expect, test } from 'bun:test';

import { createCodeAutoSubmit, createSubmitGuard } from './submit-guard';

describe('createSubmitGuard', () => {
  test('runs one task at a time and drops the calls made meanwhile', async () => {
    const guard = createSubmitGuard();
    let calls = 0;
    const { promise, resolve } = Promise.withResolvers<string>();
    const task = () => {
      calls += 1;
      return promise;
    };
    // The button and Enter fire together.
    const first = guard.run(task);
    const second = guard.run(task);
    expect(await second).toEqual({ ran: false });
    expect(calls).toBe(1);
    resolve('sent');
    expect(await first).toEqual({ ran: true, value: 'sent' });
  });

  test('runs again once the task has finished, even after a failure', async () => {
    const guard = createSubmitGuard();
    const failed: unknown = await guard
      .run(() => Promise.reject(new Error('offline')))
      .catch((caught: unknown) => caught);
    expect(failed).toMatchObject({ message: 'offline' });
    expect(await guard.run(async () => 1)).toEqual({ ran: true, value: 1 });
  });
});

describe('createCodeAutoSubmit', () => {
  test('submits a typed or filled code once', () => {
    const auto = createCodeAutoSubmit();
    expect(auto.next('11111')).toBeNull();
    expect(auto.next('111111')).toBe('111111');
    // Autofill fires onChangeText again with the same code.
    expect(auto.next('111111')).toBeNull();
  });

  test('a new entry submits again, even the same code', () => {
    const auto = createCodeAutoSubmit();
    expect(auto.next('123456')).toBe('123456');
    expect(auto.next('12345')).toBeNull();
    expect(auto.next('123456')).toBe('123456');
    expect(auto.next('654321')).toBe('654321');
  });
});

import { describe, expect, test } from 'bun:test';

import {
  createSubmitGuard,
  leavingFirst,
  presentWhileFocused,
} from './submit-guard';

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

  test('says when the screen left while a save was running', async () => {
    const guard = createSubmitGuard();
    guard.enter();
    const { promise, resolve } = Promise.withResolvers<string>();
    const saving = guard.run(() => promise);
    expect(guard.present()).toBe(true);
    // The owner taps Back before the save answers.
    guard.leave();
    resolve('saved');
    expect(await saving).toEqual({ ran: true, value: 'saved' });
    expect(guard.present()).toBe(false);
    // React mounts a screen again in development (Strict Mode).
    guard.enter();
    expect(guard.present()).toBe(true);
  });

  test('is present only while its screen has focus', async () => {
    const guard = createSubmitGuard();
    const focus = presentWhileFocused(guard);
    expect(guard.present()).toBe(false);
    const blur = focus();
    expect(guard.present()).toBe(true);
    const { promise, resolve } = Promise.withResolvers<string>();
    const saving = guard.run(() => promise);
    // The header Back takes the focus while the screen is still mounted
    // for its transition.
    blur();
    expect(guard.present()).toBe(false);
    resolve('saved');
    await saving;
    expect(guard.present()).toBe(false);
    // Back from a screen pushed on top gives the focus back.
    focus();
    expect(guard.present()).toBe(true);
  });

  test('is not present after leave, even before blur', async () => {
    const guard = createSubmitGuard();
    const focus = presentWhileFocused(guard);
    const blur = focus();
    const { promise, resolve } = Promise.withResolvers<string>();
    const saving = guard.run(() => promise);
    // The header Back queues its navigation; the save may answer before the
    // screen loses focus.
    const presentWhenGoing: boolean[] = [];
    const back = leavingFirst(guard, () => {
      presentWhenGoing.push(guard.present());
    });
    back();
    expect(presentWhenGoing).toEqual([false]);
    resolve('saved');
    await saving;
    expect(guard.present()).toBe(false);
    blur();
    expect(guard.present()).toBe(false);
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

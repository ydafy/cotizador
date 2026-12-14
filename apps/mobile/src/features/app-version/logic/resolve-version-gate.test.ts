import { describe, expect, test } from 'bun:test';

import { resolveVersionGate } from './resolve-version-gate';

describe('resolveVersionGate', () => {
  test('is supported when no minimum is configured', async () => {
    expect(await resolveVersionGate('1.0.0', async () => null)).toEqual({
      status: 'supported',
    });
  });

  test('is supported at or above the minimum', async () => {
    expect(await resolveVersionGate('1.2.0', async () => '1.2.0')).toEqual({
      status: 'supported',
    });
  });

  test('requires an update below the minimum', async () => {
    expect(await resolveVersionGate('1.1.9', async () => '1.2.0')).toEqual({
      status: 'update-required',
    });
  });

  test('stays open and returns the error when the fetcher fails', async () => {
    const failure = new Error('offline');
    expect(
      await resolveVersionGate('1.0.0', async () => {
        throw failure;
      }),
    ).toEqual({ status: 'supported', error: failure });
  });

  test('stays open and returns the error when a version is invalid', async () => {
    const result = await resolveVersionGate('1.0.0', async () => 'latest');
    expect(result.status).toBe('supported');
    expect(result.error).toBeInstanceOf(RangeError);
  });

  test('stays open and returns the error when the app has no version', async () => {
    const result = await resolveVersionGate(undefined, async () => '1.0.0');
    expect(result.status).toBe('supported');
    expect(result.error).toBeInstanceOf(RangeError);
  });
});

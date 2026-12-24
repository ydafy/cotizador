import { describe, expect, test } from 'bun:test';

import { REQUEST_TIMEOUT_MESSAGE } from '@cotizador/auth/request-timeout';

import { describeMaterialFailure, materialErrorKey } from './material-error';

const uniqueViolation = {
  code: '23505',
  details: 'Key (company_id, name)=(…, Cemento) already exists.',
  hint: null,
  message:
    'duplicate key value violates unique constraint "materials_company_id_name_key"',
};

describe('materialErrorKey', () => {
  test('a second material with the same name is duplicateName', () => {
    expect(materialErrorKey('addMaterial', uniqueViolation, 409)).toBe(
      'duplicateName',
    );
  });

  test('a second price for the same material and day is duplicateDate', () => {
    expect(
      materialErrorKey(
        'addPrice',
        {
          ...uniqueViolation,
          message:
            'duplicate key value violates unique constraint "material_prices_company_id_material_id_valid_from_key"',
        },
        409,
      ),
    ).toBe('duplicateDate');
  });

  test('an RLS refusal or a missing grant is notAllowed', () => {
    expect(
      materialErrorKey(
        'addMaterial',
        {
          code: '42501',
          message:
            'new row violates row-level security policy for table "materials"',
        },
        403,
      ),
    ).toBe('notAllowed');
    expect(
      materialErrorKey(
        'load',
        { code: '42501', message: 'permission denied for table materials' },
        401,
      ),
    ).toBe('notAllowed');
  });

  test('a failed connection is network, a request the app gave up on is timeout', () => {
    expect(
      materialErrorKey(
        'load',
        { name: 'TypeError', message: 'Network request failed' },
        undefined,
      ),
    ).toBe('network');
    expect(
      materialErrorKey('addPrice', { message: 'TypeError: fetch failed' }, 0),
    ).toBe('network');
    expect(
      materialErrorKey(
        'addMaterial',
        { message: `AbortError: ${REQUEST_TIMEOUT_MESSAGE}` },
        0,
      ),
    ).toBe('timeout');
  });

  // postgrest-js gives status 0 and the browser's own words (S11 of
  // odd/tasks/admin-costs-screens.md): Chrome, Firefox and Safari.
  test.each([
    'TypeError: Failed to fetch',
    'TypeError: NetworkError when attempting to fetch resource.',
    'TypeError: Load failed',
  ])('a failed connection in a browser is network: %s', (message) => {
    expect(materialErrorKey('addPrice', { code: '', message }, 0)).toBe(
      'network',
    );
  });

  // A gateway answers for a server that may have done the work.
  test.each([502, 503, 504, 520, 524])(
    'a save that ends in a gateway error %p is unclear, and a read is not',
    (status) => {
      // The body is a page of the gateway, or anything else.
      for (const error of [{ message: '<html>Bad gateway</html>' }, 'text']) {
        expect(materialErrorKey('addMaterial', error, status)).toBe('unclear');
        expect(materialErrorKey('addPrice', error, status)).toBe('unclear');
        expect(materialErrorKey('load', error, status)).toBe('unknown');
        expect(materialErrorKey('loadOne', error, status)).toBe('unknown');
      }
    },
  );

  test('a save that the server refused is not unclear', () => {
    for (const status of [400, 429, 500, 501]) {
      expect(materialErrorKey('addPrice', { message: 'no' }, status)).toBe(
        'unknown',
      );
    }
  });

  test('anything else is unknown', () => {
    expect(
      materialErrorKey('load', { code: 'XX000', message: 'boom' }, 500),
    ).toBe('unknown');
    expect(materialErrorKey('load', 'not an error object')).toBe('unknown');
    // A unique violation on a load cannot happen; it is not a duplicate name.
    expect(materialErrorKey('load', uniqueViolation, 409)).toBe('unknown');
  });
});

describe('describeMaterialFailure', () => {
  test('keeps the step, the status and the code, never the message or details', () => {
    expect(
      describeMaterialFailure('addMaterial', uniqueViolation, 409),
    ).toEqual({ step: 'addMaterial', status: 409, code: '23505' });
    expect(describeMaterialFailure('load', 'nope')).toEqual({ step: 'load' });
  });
});

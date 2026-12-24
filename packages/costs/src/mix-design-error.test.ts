import { describe, expect, test } from 'bun:test';

import { REQUEST_TIMEOUT_MESSAGE } from '@cotizador/auth/request-timeout';

import {
  describeMixDesignFailure,
  mixDesignErrorKey,
} from './mix-design-error';

// The refusals of supabase/schemas/30_costs_mix_designs.sql, as PostgREST sends them.
const nameTaken = {
  code: '23505',
  details: 'Key (company_id, lower(name))=(…, mezcla) already exists.',
  hint: null,
  message:
    'duplicate key value violates unique constraint "mix_designs_company_id_lower_name_key"',
};
const nameSpaced = {
  code: '23514',
  details: null,
  hint: null,
  message:
    'new row for relation "mix_designs" violates check constraint "mix_designs_name_trimmed"',
};

describe('mixDesignErrorKey', () => {
  test('a name the company already has, in any case or with spaces, is duplicateName', () => {
    expect(mixDesignErrorKey('save', nameTaken, 409)).toBe('duplicateName');
    expect(mixDesignErrorKey('save', nameSpaced, 400)).toBe('duplicateName');
  });

  test('another unique or check violation is not a duplicate name', () => {
    expect(
      mixDesignErrorKey(
        'save',
        {
          code: '23514',
          message:
            'new row for relation "mix_design_lines" violates check constraint "mix_design_lines_quantity_per_m3_check"',
        },
        400,
      ),
    ).toBe('unknown');
    expect(mixDesignErrorKey('archive', nameTaken, 409)).toBe('unknown');
  });

  test('a material twice is duplicateMaterial', () => {
    expect(
      mixDesignErrorKey(
        'save',
        { code: '22023', message: 'mix_design_duplicate_material' },
        400,
      ),
    ).toBe('duplicateMaterial');
  });

  test('a line whose material no longer takes its unit is unitMismatch, only on save', () => {
    const mismatch = {
      code: '22023',
      message: 'mix_design_line_unit_mismatch',
    };
    expect(mixDesignErrorKey('save', mismatch, 400)).toBe('unitMismatch');
    expect(mixDesignErrorKey('load', mismatch, 400)).toBe('unknown');
    expect(
      mixDesignErrorKey(
        'save',
        { code: '22023', message: 'mix_design_line_invalid' },
        400,
      ),
    ).toBe('unknown');
  });

  test('a mix design the caller cannot see is notFound', () => {
    expect(
      mixDesignErrorKey(
        'save',
        { code: 'P0002', message: 'mix_design_not_found' },
        404,
      ),
    ).toBe('notFound');
  });

  test('an RLS refusal or a missing grant is notAllowed', () => {
    expect(
      mixDesignErrorKey(
        'save',
        {
          code: '42501',
          message:
            'new row violates row-level security policy for table "mix_designs"',
        },
        403,
      ),
    ).toBe('notAllowed');
    expect(
      mixDesignErrorKey(
        'load',
        {
          code: '42501',
          message: 'permission denied for function save_mix_design',
        },
        401,
      ),
    ).toBe('notAllowed');
  });

  test('a failed connection is network, a request the app gave up on is timeout', () => {
    expect(
      mixDesignErrorKey('load', {
        name: 'TypeError',
        message: 'Network request failed',
      }),
    ).toBe('network');
    expect(
      mixDesignErrorKey('save', { message: 'TypeError: fetch failed' }, 0),
    ).toBe('network');
    expect(
      mixDesignErrorKey(
        'save',
        { message: `AbortError: ${REQUEST_TIMEOUT_MESSAGE}` },
        0,
      ),
    ).toBe('timeout');
  });

  // A gateway answers for a server that may have done the work.
  test.each([502, 503, 504, 520, 524])(
    'a save or an archive that ends in a gateway error %p is unclear, and a read is not',
    (status) => {
      for (const error of [{ message: '<html>Bad gateway</html>' }, 'text']) {
        expect(mixDesignErrorKey('save', error, status)).toBe('unclear');
        expect(mixDesignErrorKey('archive', error, status)).toBe('unclear');
        expect(mixDesignErrorKey('load', error, status)).toBe('unknown');
        expect(mixDesignErrorKey('loadOne', error, status)).toBe('unknown');
      }
    },
  );

  test('a save that the server refused is not unclear', () => {
    for (const status of [400, 429, 500, 501]) {
      expect(mixDesignErrorKey('save', { message: 'no' }, status)).toBe(
        'unknown',
      );
    }
  });

  test('anything else is unknown', () => {
    expect(
      mixDesignErrorKey('load', { code: 'XX000', message: 'boom' }, 500),
    ).toBe('unknown');
    expect(mixDesignErrorKey('load', 'not an error object')).toBe('unknown');
  });
});

describe('describeMixDesignFailure', () => {
  test('keeps the step, the status and the code, never the message or details', () => {
    expect(describeMixDesignFailure('save', nameTaken, 409)).toEqual({
      step: 'save',
      status: 409,
      code: '23505',
    });
    expect(describeMixDesignFailure('load', 'nope')).toEqual({ step: 'load' });
  });
});

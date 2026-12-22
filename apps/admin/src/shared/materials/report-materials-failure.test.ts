import { expect, mock, test } from 'bun:test';

import { createMaterialsFailureReport } from './report-materials-failure';

test('sends only the safe report of an unexpected failure', () => {
  const capture = mock();
  createMaterialsFailureReport(capture)({ step: 'load', status: 500 });
  expect(capture.mock.calls).toEqual([
    [
      'Materials step load failed',
      {
        level: 'warning',
        tags: { materialsStep: 'load' },
        extra: { step: 'load', status: 500 },
      },
    ],
  ]);
});

test('sends nothing for an expected failure, and never throws', () => {
  const capture = mock();
  createMaterialsFailureReport(capture)(undefined);
  expect(capture).not.toHaveBeenCalled();
  const broken = createMaterialsFailureReport(() => {
    throw new Error('sdk');
  });
  expect(() => {
    broken({ step: 'load' });
  }).not.toThrow();
});

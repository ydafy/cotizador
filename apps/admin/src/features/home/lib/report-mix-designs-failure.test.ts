import { expect, mock, test } from 'bun:test';

import { createMixDesignsFailureReport } from './report-mix-designs-failure';

test('sends only the safe report of an unexpected failure', () => {
  const capture = mock();
  createMixDesignsFailureReport(capture)({ step: 'load', status: 500 });
  expect(capture.mock.calls).toEqual([
    [
      'Mix designs step load failed',
      {
        level: 'warning',
        tags: { mixDesignsStep: 'load' },
        extra: { step: 'load', status: 500 },
      },
    ],
  ]);
});

test('sends nothing for an expected failure, and never throws', () => {
  const capture = mock();
  createMixDesignsFailureReport(capture)(undefined);
  expect(capture).not.toHaveBeenCalled();
  const broken = createMixDesignsFailureReport(() => {
    throw new Error('sdk');
  });
  expect(() => {
    broken({ step: 'load' });
  }).not.toThrow();
});

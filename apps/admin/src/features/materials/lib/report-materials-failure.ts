import { captureMessage } from '@sentry/react';

import type { MaterialFailureReport } from '@cotizador/costs/material-error';

/** The capture is injected so a test runs it without the SDK. */
export const createMaterialsFailureReport =
  (
    capture: (
      message: string,
      context: {
        level: 'warning';
        tags: { materialsStep: MaterialFailureReport['step'] };
        extra: Record<string, unknown>;
      },
    ) => unknown,
  ) =>
  (report: MaterialFailureReport | undefined): void => {
    if (!report) {
      return;
    }
    try {
      capture(`Materials step ${report.step} failed`, {
        level: 'warning',
        tags: { materialsStep: report.step },
        extra: { ...report },
      });
    } catch {
      // Reporting must never break the panel.
    }
  };

/**
 * Sends an unexpected materials failure to Sentry, when the build reports
 * (src/shared/sentry/sentry-init.ts), as the mobile app does. The report
 * holds the step, the HTTP status and the error code only
 * (describeMaterialFailure). Never throws.
 */
export const reportMaterialsFailure =
  createMaterialsFailureReport(captureMessage);

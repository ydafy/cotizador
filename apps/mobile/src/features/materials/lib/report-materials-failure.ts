import type { MaterialFailureReport } from '@cotizador/costs/material-error';
import * as Sentry from '@sentry/react-native';

/**
 * Sends an unexpected materials failure to Sentry, when the build reports
 * (src/shared/sentry/sentry-init.ts). The report holds the step, the HTTP
 * status and the error code only (describeMaterialFailure). Never throws.
 */
export function reportMaterialsFailure(
  report: MaterialFailureReport | undefined,
): void {
  if (!report) {
    return;
  }
  try {
    Sentry.captureMessage(`Materials step ${report.step} failed`, {
      level: 'warning',
      tags: { materialsStep: report.step },
      extra: { ...report },
    });
  } catch {
    // Reporting must never break the app.
  }
}

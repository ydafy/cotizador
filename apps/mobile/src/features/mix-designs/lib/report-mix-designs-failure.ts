import type { MixDesignFailureReport } from '@cotizador/costs/mix-design-error';
import * as Sentry from '@sentry/react-native';

/**
 * Sends an unexpected mix designs failure to Sentry, when the build reports
 * (src/shared/sentry/sentry-init.ts). The report holds the step, the HTTP
 * status and the error code only (describeMixDesignFailure). Never throws.
 */
export function reportMixDesignsFailure(
  report: MixDesignFailureReport | undefined,
): void {
  if (!report) {
    return;
  }
  try {
    Sentry.captureMessage(`Mix designs step ${report.step} failed`, {
      level: 'warning',
      tags: { mixDesignsStep: report.step },
      extra: { ...report },
    });
  } catch {
    // Reporting must never break the app.
  }
}

import * as Sentry from '@sentry/react-native';

import type { SetupFailureReport } from '../logic/setup-error';

/**
 * Sends an unexpected setup failure to Sentry, when the build reports
 * (src/shared/sentry/sentry-init.ts). The report holds the step, the HTTP
 * status and the error code only (describeSetupFailure). Never throws.
 */
export function reportSetupFailure(
  report: SetupFailureReport | undefined,
): void {
  if (!report) {
    return;
  }
  try {
    Sentry.captureMessage(`Setup step ${report.step} failed`, {
      level: 'warning',
      tags: { setupStep: report.step },
      extra: { ...report },
    });
  } catch {
    // Reporting must never break the app.
  }
}

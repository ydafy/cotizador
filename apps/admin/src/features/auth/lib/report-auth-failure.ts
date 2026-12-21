import { captureMessage } from '@sentry/react';

import type { FailureReport } from '@cotizador/auth/failure-report';

/**
 * Sends an unexpected sign-in failure to Sentry, when the build reports
 * (src/shared/sentry/sentry-init.ts), as the mobile app does. The report holds
 * no phone number or token (describeFailure). Never throws: reporting must not
 * break sign-in.
 */
export function reportAuthFailure(report: FailureReport | undefined): void {
  if (!report) {
    return;
  }
  try {
    captureMessage(`Sign-in step ${report.step} failed`, {
      level: 'warning',
      tags: { authStep: report.step },
      extra: { ...report },
    });
  } catch {
    // Reporting must never break the panel.
  }
}

import * as Sentry from '@sentry/react-native';

import {
  failureEvent,
  type FailureReport,
} from '@cotizador/auth/failure-report';

/**
 * Sends an unexpected sign-in failure to Sentry, when the build reports
 * (src/shared/sentry/sentry-init.ts). The report holds no phone number or
 * token (describeFailure). Never throws: reporting must not break sign-in.
 */
export function reportAuthFailure(report: FailureReport | undefined): void {
  if (!report) {
    return;
  }
  try {
    const { message, context } = failureEvent(report);
    Sentry.captureMessage(message, context);
  } catch {
    // Reporting must never break the app.
  }
}

import * as Sentry from '@sentry/react-native';

import type { TeamFailureReport } from '../logic/team-error';

/**
 * Sends an unexpected team failure to Sentry, when the build reports
 * (src/shared/sentry/sentry-init.ts). The report holds the step, the HTTP
 * status and the error code only (describeTeamFailure). Never throws.
 */
export function reportTeamFailure(report: TeamFailureReport | undefined): void {
  if (!report) {
    return;
  }
  try {
    Sentry.captureMessage(`Team step ${report.step} failed`, {
      level: 'warning',
      tags: { teamStep: report.step },
      extra: { ...report },
    });
  } catch {
    // Reporting must never break the app.
  }
}

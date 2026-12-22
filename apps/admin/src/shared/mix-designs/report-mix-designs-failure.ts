import type { MixDesignFailureReport } from '@cotizador/costs/mix-design-error';
import { captureMessage } from '@sentry/react';

/** The capture is injected so a test runs it without the SDK. */
export const createMixDesignsFailureReport =
  (
    capture: (
      message: string,
      context: {
        level: 'warning';
        tags: { mixDesignsStep: MixDesignFailureReport['step'] };
        extra: Record<string, unknown>;
      },
    ) => unknown,
  ) =>
  (report: MixDesignFailureReport | undefined): void => {
    if (!report) {
      return;
    }
    try {
      capture(`Mix designs step ${report.step} failed`, {
        level: 'warning',
        tags: { mixDesignsStep: report.step },
        extra: { ...report },
      });
    } catch {
      // Reporting must never break the panel.
    }
  };

/**
 * Sends an unexpected mix designs failure to Sentry, when the build reports,
 * as the mobile app does. The report holds the step, the HTTP status and the
 * error code only (describeMixDesignFailure). Never throws.
 */
export const reportMixDesignsFailure =
  createMixDesignsFailureReport(captureMessage);

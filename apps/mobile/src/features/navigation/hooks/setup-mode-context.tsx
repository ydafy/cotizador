import { createContext, use, type ReactNode } from 'react';

import type { ReportedSetupMode } from '../logic/tab-rules';

const ReportSetupMode = createContext<(mode: ReportedSetupMode) => void>(
  () => {},
);

/**
 * Lets the owner's home tell the tabs layout where the setup stands, so the
 * layout hides the tab bar in setup mode (S4).
 */
export function SetupModeReporter({
  report,
  children,
}: {
  report: (mode: ReportedSetupMode) => void;
  children: ReactNode;
}) {
  return <ReportSetupMode value={report}>{children}</ReportSetupMode>;
}

export const useReportSetupMode = () => use(ReportSetupMode);

import { createContext, use, type ReactNode } from 'react';

import type { ReportedSetupMode } from '../logic/tab-rules';

const ReportSetupMode = createContext<(mode: ReportedSetupMode) => void>(
  () => {},
);
const CurrentSetupMode = createContext<ReportedSetupMode>('checking');

/**
 * Lets the owner's home tell the tabs layout where the setup stands, so the
 * layout hides the tab bar in setup mode (S4), and lets another tab read it,
 * so the account offers a way back while there is no tab bar.
 */
export function SetupModeReporter({
  report,
  mode,
  children,
}: {
  report: (mode: ReportedSetupMode) => void;
  mode: ReportedSetupMode;
  children: ReactNode;
}) {
  return (
    <ReportSetupMode value={report}>
      <CurrentSetupMode value={mode}>{children}</CurrentSetupMode>
    </ReportSetupMode>
  );
}

export const useReportSetupMode = () => use(ReportSetupMode);

/** The setup mode the owner's home last reported. */
export const useSetupMode = () => use(CurrentSetupMode);

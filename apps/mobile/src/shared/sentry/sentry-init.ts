// Side-effect module. `src/app/_layout.tsx` imports it first, so Sentry starts
// before the other modules load and an error while they load is reported.
import * as Sentry from '@sentry/react-native';

import { envResult } from '../env';
import { createSentryReporting } from './sentry';

// With an invalid environment the app shows the configuration error screen
// instead, and a DSN that failed validation is not trusted.
if (envResult.ok) {
  createSentryReporting(Sentry).init({
    dsn: envResult.env.sentryDsn,
    appEnv: envResult.env.appEnv,
  });
}

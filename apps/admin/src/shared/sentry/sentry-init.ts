// Side-effect module. src/main.tsx imports it first, so Sentry starts before
// the other modules load and an error while they load is reported.
// Named imports, not the namespace: passing `import * as Sentry` as a value
// keeps every export (replay, feedback, ...) in the bundle.
import { browserTracingIntegration, init } from '@sentry/react';

import { envResult } from '../env';
import { createSentryReporting } from './sentry';

// With an invalid environment the panel shows the configuration error screen
// instead, and a DSN that failed validation is not trusted.
if (envResult.ok) {
  createSentryReporting({ init, browserTracingIntegration }).init({
    dsn: envResult.env.sentryDsn,
    appEnv: envResult.env.appEnv,
  });
}

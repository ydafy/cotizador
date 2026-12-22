// First import: starts Sentry before every other module loads.
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/sentry/sentry-init';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/i18n/i18n';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/theme/fonts';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@cotizador/design-tokens/tokens.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/theme/global.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/ui/primitives.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/ui/page-blocks.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/shared/materials/material-card.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/app/shell/shell.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/features/auth/auth.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/features/materials/materials.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/features/home/home.css';
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import '@/features/mix-designs/mix-designs.css';

import { reactErrorHandler } from '@sentry/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from '@/app/app';

const container = document.getElementById('root');
if (!container) {
  throw new Error('index.html has no #root element');
}

// React 19 error hooks: uncaught and recovered render errors go to Sentry
// (a no-op while Sentry is off).
createRoot(container, {
  onUncaughtError: reactErrorHandler(),
  onCaughtError: reactErrorHandler(),
  onRecoverableError: reactErrorHandler(),
}).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

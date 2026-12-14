// Side-effect module: Barlow served from the bundle, never from a font CDN.
// Per-weight imports: the package index would bundle every weight.
/* oxlint-disable import/no-unassigned-import -- each import registers a @font-face */
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';

// Side-effect module: Roboto Slab served from the bundle, never from a font CDN.
// Headings and numbers use it, always at 700 (the typography tokens of
// @cotizador/design-tokens); body text uses the system sans and loads nothing.
// oxlint-disable-next-line import/no-unassigned-import -- registers a @font-face
import '@fontsource/roboto-slab/700.css';

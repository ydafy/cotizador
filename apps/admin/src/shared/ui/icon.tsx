/**
 * Interface icons of design/admin-desktop, drawn in the text color. They are
 * decorative: the text or the accessible name next to them says what they mean.
 */
const PATHS = {
  home: (
    <>
      <path
        d="M3 9.5 10 3l7 6.5V17H3z"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M8 17v-5h4v5" strokeWidth="1.8" />
    </>
  ),
  box: (
    <>
      <path
        d="M3 6.5 10 3l7 3.5v7L10 17l-7-3.5z"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M3 6.5 10 10l7-3.5M10 10v7" strokeWidth="1.8" />
    </>
  ),
  mix: (
    <>
      <path
        d="M8 3v5L3.5 16.5h13L12 8V3"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M6.5 3h7M6 12.5h8" strokeWidth="1.8" />
    </>
  ),
  back: <path d="M13 4l-6 6 6 6" strokeWidth="2" />,
  err: (
    <>
      <path d="M6 2h8l4 4v8l-4 4H6l-4-4V6z" strokeWidth="2" />
      <path d="M10 6v5M10 13.2v1.6" strokeWidth="2" />
    </>
  ),
  info: (
    <>
      <path d="M6 2h8l4 4v8l-4 4H6l-4-4V6z" strokeWidth="1.8" />
      <path d="M10 9v5.5M10 5.6v1.6" strokeWidth="2" />
    </>
  ),
  phone: (
    <>
      <path d="M6 2h8v16H6z" strokeWidth="1.8" />
      <path d="M9 15h2" strokeWidth="1.8" />
    </>
  ),
  out: <path d="M8 3H3v14h5M12 6l4 4-4 4M16 10H7" strokeWidth="1.8" />,
  warn: (
    <>
      <path d="M10 2.5 18.5 17.5H1.5Z" strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 8v4.5M10 14.5v1.6" strokeWidth="2" />
    </>
  ),
  clock: (
    <>
      <circle cx="10" cy="10" r="7" strokeWidth="1.8" />
      <path d="M10 6v4.5l3 2" strokeWidth="1.8" />
    </>
  ),
  cal: <path d="M3 5h14v12H3zM3 8.5h14M7 3v4M13 3v4" strokeWidth="1.6" />,
  plus: <path d="M10 3v14M3 10h14" strokeWidth="2" />,
  x: <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" strokeWidth="2" />,
  check: <path d="M3 10.5l4.5 4.5L17 5" strokeWidth="2" />,
  hist: (
    <>
      <path d="M4 10a6 6 0 1 0 1.8-4.3" strokeWidth="1.8" />
      <path d="M3.5 3v4h4" strokeWidth="1.8" />
    </>
  ),
  up: <path d="M10 16V4M5 9l5-5 5 5" strokeWidth="2" />,
  down: <path d="M10 4v12M5 11l5 5 5-5" strokeWidth="2" />,
  chev: <path d="M7 4l6 6-6 6" strokeWidth="2" />,
  chevDown: <path d="M4 7l6 6 6-6" strokeWidth="2" />,
  chevUp: <path d="M4 13l6-6 6 6" strokeWidth="2" />,
  lock: <path d="M4 9h12v8H4zM7 9V6a3 3 0 0 1 6 0v3" strokeWidth="1.8" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

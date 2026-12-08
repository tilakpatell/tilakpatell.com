// The Tiffin House's own pictures for its HUD, line-drawn on a 24 grid in
// the manner of the Remix icons the site uses (react-icons/ri): its six
// stations and the order window, a dosa's three folds and the three things
// a dish is served on. In the text's colour; a label names each for a
// screen reader where it stands alone.
//
// <StationIcon kind /> · <FoldIcon id /> · <BaseIcon id />

const Svg = ({ children, title, className = '' }) => (
  <svg
    className={`tf-ic ${className}`.trim()}
    viewBox="0 0 24 24"
    width="1em"
    height="1em"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    role={title ? 'img' : undefined}
    aria-label={title || undefined}
    aria-hidden={title ? undefined : 'true'}
    focusable="false"
  >
    {children}
  </svg>
);

const STATIONS = {
  // a counter bell
  window: (
    <>
      <path d="M4 17h16" />
      <path d="M6 17a6 6 0 0 1 12 0" />
      <path d="M12 9V7.5M10.5 7.5h3" />
      <path d="M3 20h18" />
    </>
  ),
  // a flat iron tawa with its handle, a dosa on it
  tawa: (
    <>
      <ellipse cx="10" cy="14" rx="8" ry="3.6" />
      <path d="M17.5 12.6 22 10.5" />
      <path d="M6.5 13.8c1.6-1.4 4.6-1.6 6.8-.5" />
    </>
  ),
  // the idli steamer: a pot of stacked plates, steam over it
  steamer: (
    <>
      <path d="M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
      <path d="M5 15h14" />
      <path d="M4 11h16" />
      <path d="M9 4c-1 1 1 2 0 3.5M13 3.5c-1 1 1 2 0 3.5" />
    </>
  ),
  // a kadai of oil, bubbling
  fryer: (
    <>
      <path d="M3 11h18a9 7 0 0 1-18 0z" />
      <path d="M3 11 1.5 9.5M21 11l1.5-1.5" />
      <circle cx="9" cy="8" r="1" />
      <circle cx="13.5" cy="6.5" r="1.2" />
      <circle cx="15" cy="9" r=".8" />
    </>
  ),
  // a pot on a flame
  stove: (
    <>
      <path d="M5 6h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" />
      <path d="M3.5 6h17" />
      <path d="M12 22c-2.2 0-3.2-1.6-2.6-3.2.4-1 1.4-1.6 1.6-2.8 1.6.9 3.6 2.6 3.6 4.1 0 1.1-1.1 1.9-2.6 1.9z" />
    </>
  ),
  // a plate with a katori on it
  plating: (
    <>
      <ellipse cx="12" cy="14" rx="9.5" ry="5" />
      <ellipse cx="12" cy="14" rx="6" ry="2.8" />
      <path d="M15 10.5h4.5v1.7a2.2 1 0 0 1-4.5 0z" />
    </>
  ),
  // a tumbler standing in its davara
  coffee: (
    <>
      <path d="M8 4h8l-1.2 13H9.2z" />
      <path d="M3.5 17h17l-1.5 3H5z" />
      <path d="M9 3c-.6-1 .6-1.4 0-2.4M14 3c-.6-1 .6-1.4 0-2.4" />
    </>
  ),
};

const FOLDS = {
  roll: (
    <>
      <rect x="2.5" y="9" width="19" height="6" rx="3" />
      <ellipse cx="5.5" cy="12" rx="1.2" ry="3" />
    </>
  ),
  triangle: <path d="M3 19 12 4l9 15z" />,
  half: <path d="M3 15a9 9 0 0 1 18 0z" />,
};

const BASES = {
  plate: (
    <>
      <ellipse cx="12" cy="13" rx="9.5" ry="5.5" />
      <ellipse cx="12" cy="13" rx="6" ry="3" />
    </>
  ),
  leaf: (
    <>
      <path d="M2 14c4-6 14-8 20-6-3 6-13 9-20 6z" />
      <path d="M4 13.6 20 8.6" />
    </>
  ),
  tumbler: STATIONS.coffee,
};

export const StationIcon = ({ kind, title, className }) => (
  <Svg title={title} className={className}>
    {STATIONS[kind] ?? STATIONS.plating}
  </Svg>
);
export const FoldIcon = ({ id, title, className }) =>
  FOLDS[id] ? (
    <Svg title={title} className={className}>
      {FOLDS[id]}
    </Svg>
  ) : null;
export const BaseIcon = ({ id, title, className }) =>
  BASES[id] ? (
    <Svg title={title} className={className}>
      {BASES[id]}
    </Svg>
  ) : null;

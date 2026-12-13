// Each planet power's mark (arms.js's PLANET_POWERS), drawn in its tile's
// own colour, as powerIcons.jsx's are: the power bar's third tile.
export const PLANET_ICONS = {
  // a world lifted: the ball, and the Force's rings under it
  lift: (
    <>
      <circle cx="12" cy="8.5" r="4.6" />
      <path d="M5 17.5c2 1.4 4.3 2 7 2s5-.6 7-2" opacity="0.8" />
      <path d="M7.5 14.8c1.3.8 2.8 1.2 4.5 1.2s3.2-.4 4.5-1.2" opacity="0.55" />
    </>
  ),
  // the payload falling onto a world, and its blast
  payload: (
    <>
      <path d="M3.5 20.5a9 9 0 0 1 17 0" />
      <path d="M12 3v7m0 0l-2-2m2 2l2-2" />
      <path d="M7.5 13.5l-1.5-1.5M16.5 13.5l1.5-1.5M12 15.5v-1" opacity="0.7" />
    </>
  ),
  // a beam into a world, and the world coming apart
  vaporiser: (
    <>
      <path d="M2.5 21.5l8-8" strokeWidth="2.4" />
      <circle cx="15" cy="9" r="5" strokeDasharray="3 2" />
      <path d="M20.5 3.5l-1 1M21.5 8h-1.4M17 2.5l-.4 1.3" opacity="0.7" />
    </>
  ),
  // a horseshoe magnet and a world held off its poles
  magnet: (
    <>
      <path d="M4 3.5v7a5 5 0 0 0 10 0v-7" />
      <path d="M4 6.5h3M11 6.5h3" />
      <circle cx="18.5" cy="16.5" r="3.2" />
      <path d="M14.5 13.5l1.2 1M13 16.8h1.8" opacity="0.7" />
    </>
  ),
};

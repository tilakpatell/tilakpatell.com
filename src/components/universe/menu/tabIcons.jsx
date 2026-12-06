// The flight menu's tabs as pictures (dress.js has their words): a phone's
// tab bar draws one over each word, so all of them fit along the bottom and
// each is a thumb wide (the kit's PauseMenu, its tabs' `icon`). One drawing
// a tab, the same in the air and on the ground; line art in the tab's ink.
//
//   withIcons(tabs) → the same tabs, each with its `icon`

// (a drawing's frame, a plain function: this file gives out drawings, no component)
const drawn = (lines) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {lines}
  </svg>
);

export const TAB_ICONS = {
  // (a ship, nose up: its hull, its wings and its engine's flame)
  ship: drawn(
    <>
      <path d="M12 3c2.6 2.4 3.8 5.6 3.8 9.4V16H8.2V12.4C8.2 8.6 9.4 5.4 12 3z" />
      <path d="M8.2 12.5 5 15.5V18l3.2-1.2M15.8 12.5 19 15.5V18l-3.2-1.2M10.5 19v2M13.5 19v2" />
      <circle cx="12" cy="9.5" r="1.4" />
    </>,
  ),
  // (a crate, its lid's seam and its strap)
  cargo: drawn(
    <>
      <path d="M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10M8 5l8 4v3.2" />
    </>,
  ),
  // (a compass)
  map: drawn(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8z" />
    </>,
  ),
  // (two pilots, one behind the other's shoulder)
  online: drawn(
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 19.5c0-3.4 2.7-5.8 6-5.8s6 2.4 6 5.8M15.2 5.6a3.2 3.2 0 0 1 0 5.8M17.4 13.9c2.2.8 3.6 2.8 3.6 5.6" />
    </>,
  ),
  // (three sliders)
  settings: drawn(
    <>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>,
  ),
  help: drawn(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 2M12 16.8v.1" />
    </>,
  ),
  // (the site's pages, four of them)
  site: drawn(
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>,
  ),
  // (your crew: a figure, and a hanger for what they wear)
  crew: drawn(
    <>
      <circle cx="12" cy="6.5" r="3" />
      <path d="M6 20.5c0-3.6 2.7-6.3 6-6.3s6 2.7 6 6.3" />
      <path d="M12 14.2v2.2" />
    </>,
  ),
  // (a world: its globe, its equator and a meridian)
  world: drawn(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5S9.4 5.9 12 3.5z" />
    </>,
  ),
};

export const withIcons = (tabs) => tabs.map((t) => (TAB_ICONS[t.id] ? { ...t, icon: TAB_ICONS[t.id] } : t));

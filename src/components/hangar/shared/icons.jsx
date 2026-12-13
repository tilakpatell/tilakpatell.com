// The marks for a ship's three gun lines, its core systems and the skill
// tree's four branches, each drawn in a 24 px box, stroked in currentColor:
// one drawing each, for the Hangar's Arms, Systems and Skills pages and the
// flight menu's Ship tab (universe/menu/ShipTab.jsx), which reaches them
// here, in the Hangar's shared folder; and the two marks a card's state
// takes (a lock, a tick).
//
//   LINE_ICONS   by line: primary, secondary, ordnance
//   SYSTEM_ICONS by system (ships/sheet.js's LIVE): engines, pulse,
//                hyperdrive, shields, scanner, hold, reactor
//   BRANCH_ICONS by branch (skills/tree.js's BRANCHES): flight, guns,
//                ground, powers
//   STATE_ICONS  lock, tick

export const LINE_ICONS = {
  primary: <path d="M3 9h12M3 12h17M3 15h12" />,
  secondary: (
    <g>
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="7" r="1.5" />
      <circle cx="13" cy="12" r="1.5" />
      <circle cx="12" cy="17" r="1.5" />
      <circle cx="19" cy="4.5" r="1.2" />
      <circle cx="20" cy="12" r="1.2" />
      <circle cx="19" cy="19.5" r="1.2" />
    </g>
  ),
  ordnance: <path d="M5 17 15 7c1.6-1.6 3.6-2.2 4.3-1.5s.1 2.7-1.5 4.3L8 19.8zM6.5 15.5l-3 .6 2.4 3M9 18l-.6 3 3-2.4" />,
};

export const SYSTEM_ICONS = {
  engines: <path d="M12 3c3.5 4.5 6 8 6 12a6 6 0 0 1-12 0c0-2.6 1.3-4.4 2.6-6 .4 2.6 1.7 3.5 2.6 3.5-.9-3.5 0-7 .8-9.5z" />,
  pulse: <path d="M3 12h4l2-5 4 10 2-5h6" />,
  hyperdrive: <path d="M3 12h7M5 7.5l6 2.5M5 16.5l6-2.5M13 12h8M17.5 8l3.5 4-3.5 4" />,
  shields: <path d="M12 3 5 6v6c0 4.6 3 7.8 7 9 4-1.2 7-4.4 7-9V6z" />,
  scanner: (
    <g>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5a4.5 4.5 0 1 0 4.5 4.5M12 12l6-6" />
      <circle cx="12" cy="12" r="0.9" />
    </g>
  ),
  hold: <path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4zM4 7.5l8 4 8-4M12 11.5v9" />,
  reactor: (
    <g>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2" />
    </g>
  ),
};

export const BRANCH_ICONS = {
  flight: <path d="M2.5 13.5 21 4l-5.5 16.5-4-6.5zM11.5 14 21 4" />,
  guns: (
    <g>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="1.2" />
      <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" />
    </g>
  ),
  ground: (
    <g>
      <circle cx="12" cy="4.8" r="2.1" />
      <path d="M12 8v6.5M7 10.5l5-1.5 5 1.5M12 14.5 8.5 21M12 14.5l3.5 6.5" />
    </g>
  ),
  powers: <path d="M13.5 2.5 5 13.5h6.5l-1 8 8.5-11h-6.5z" />,
};

export const STATE_ICONS = {
  lock: <path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9.5h-13z" />,
  tick: <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />,
};

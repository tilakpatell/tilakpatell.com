// The home system's places for the screen (the arriving design, J3, comment 7800143205 on #3001): at the start the
// stations were specks 40 to 60 px wide with no names, and nothing said a station was a place to go. Pure: the scene
// hands it the six and a projection, and whoever draws the marks reads the list. Each place is
// { id, name, x, y, inFrame, edge, bearing, picked, aimed, docks }: x and y are in the frame's own coordinates
// (-1 to 1, up positive), held inside EDGE when the place is out of the frame or behind you, with `edge` the side
// it is at and `bearing` its direction from the frame's middle in degrees, clockwise from up. `aimed` is the one
// nearest the frame's middle inside AIM_R (never the one the ship is parked at): `E` flies there (flyOffer).

export const EDGE = 0.92; // (the edge's inset: a mark and its name stay on the screen)
export const AIM_R = 0.12; // (how near the frame's middle a name must be to be aimed at, the frame's half-width a unit)

// the six, in the owner's order (universes.js's CORE), named as the site names them
export const homePlaces = (universes) => universes.filter((u) => u.kind === 'core').map((u) => ({ id: u.id, name: u.label }));

const sideOf = (x, y) => (Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'top' : 'bottom');

// places: [{ id, name, at: [x, y, z] }]; project(at) → { x, y, behind }; picked: the place the ship is going to
export function homeMarks(places, { project, picked = null, at = null, docks = () => true }) {
  let aimed = null;
  let best = AIM_R;
  const marks = places.map((p) => {
    const s = project(p.at);
    let { x, y } = s;
    const inFrame = !s.behind && Math.abs(x) <= 1 && Math.abs(y) <= 1;
    let edge = null;
    if (!inFrame) {
      if (s.behind) {
        // (behind the camera the projection turns over: its direction is the other way, and it goes to the edge)
        x = -x;
        y = -y;
        if (x === 0 && y === 0) y = -1;
      }
      const k = EDGE / Math.max(Math.abs(x), Math.abs(y));
      x *= k;
      y *= k;
      edge = sideOf(x, y);
    }
    const bearing = (((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360;
    const d = Math.hypot(x, y);
    if (inFrame && p.id !== at && d < best) {
      best = d;
      aimed = p.id;
    }
    return { id: p.id, name: p.name, x, y, inFrame, edge, bearing, picked: p.id === picked, aimed: false, docks: Boolean(docks(p.id)) };
  });
  for (const m of marks) m.aimed = m.id === aimed;
  return marks;
}

// the one prompt's place in flight at home, “E Fly to <name>”: the name aimed at; else, at the start (no trip made
// this visit, not parked), Home, the first of the owner's order; else none
export function flyOffer(marks, { at, tripped }) {
  const aimed = marks.find((m) => m.aimed);
  if (aimed && aimed.id !== at) return aimed.id;
  return !tripped && !at ? 'home' : null;
}

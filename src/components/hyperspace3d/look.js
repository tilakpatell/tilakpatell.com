// The jump to lightspeed’s look (components/worlds/looks.js): its own. A
// field of stars drawn as streaks in a shader, over a deep blue-black, every
// colour written as it should show: no tone mapper and no bloom, so the
// streaks’ white is the screen’s white and the tunnel’s blue is the one
// chosen (./scene.js, ./timeline.js). A ride’s ship is the map’s own,
// copied, lit by the tunnel’s colours (./rideShip.js). Through a great
// portal (./crossing.js) its pictures write their colours as final too, and
// the ship and the ships coming out are lit and tone-mapped as the map’s are.

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: false,
  why: {
    art: 'stars as streaks in a shader; a ride’s ship the map’s own, lit by the tunnel (through a great portal, by the map’s lights)',
    tone: 'colours as final: the streaks’ white, the tunnel’s blue and a crossing’s picture are written as they should show (a crossing’s ships alone tone-mapped, as the map’s)',
  },
};

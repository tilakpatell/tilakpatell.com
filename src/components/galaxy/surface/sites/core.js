// The core worlds, from the ground: Naboo, Kamino and Geonosis (Coruscant
// is coruscant.js's).
// (sites/index.js has what a site is.)

import { ownMap } from './ownMap';

// a skybridge from a to b, its ends just inside the platforms there (ra,
// rb: how far from each middle its edge is, along the way)
export const span = (a, b, ra, rb, w = 6, style = 'coruscant', y = 0) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L = Math.hypot(dx, dz);
  const s = ra - 1.2;
  const e = L - (rb - 1.2);
  const mid = (s + e) / 2;
  return { kind: 'skybridge', at: [a[0] + (dx / L) * mid, a[1] + (dz / L) * mid], yaw: Math.atan2(dx, dz), abs: true, y, opts: { len: e - s, w, style } };
};
// a walkway that climbs: `n` flights of skybridge from a to b (each [x, z]),
// their decks from y0 at a up toward y1 at b, each flight and the step off
// the last one rise a walker takes (walker.js's WALK.step, 0.55 m); `y` on a
// skybridge is 0.3 m under its deck (props/core.js)
export const flights = (a, b, y0, y1, n, w = 5, style = 'kamino') => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L = Math.hypot(dx, dz);
  const each = L / n;
  return Array.from({ length: n }, (_, i) => {
    const mid = (i + 0.5) * each;
    return { kind: 'skybridge', at: [a[0] + (dx / L) * mid, a[1] + (dz / L) * mid], yaw: Math.atan2(dx, dz), abs: true, y: y0 + ((y1 - y0) * i) / n - 0.3, opts: { len: each + 0.4, w, style } };
  });
};
// a tower of the city, standing on its floor far below
export const tower = (at, style, h, w = 26) => ({ kind: 'skyscraper', at, abs: true, y: -330, yaw: (at[0] * 0.013 + at[1] * 0.007) % 3, solid: false, opts: { style, h, w, seed: Math.abs(at[0] + at[1]) } });

export const SITES = {
  naboo: {
    // (not lit as the game lights its level: src/data/bf2017/light/naboo.json's
    // dusk, wired here with the level's placed lights on, turned the plaza to
    // white fog, its mean luminance twice the site's own light's (0.62
    // against 0.31, lane E2's hand-off), past the 15 % the plan allows, so
    // the record stays unwired and Naboo keeps its own sky)
    // drawn from the game's level (lane E2: /models/galaxy/bf2017/levels/naboo/level.json,
    // `node scripts/bf2017-level.mjs levels/mp/naboo_01 --world naboo --spot
    // 689 -96 --subs Naboo_01,Art_Exterior,Dusk --weather dusk --share low=0.5`: the landing on
    // the palace's plaza, its doors 48 m south, Theed's canals running north
    // from it. The game's spawn is 800 m south, on the gorge floor, so the spot
    // is the plaza's; the site's places stand on the plateau round the city)
    level: 'naboo',
    // the game's other maps of Naboo: Theed's hangar, and its market street
    // as the Clone Wars' Capital Supremacy has it (lane E2)
    districts: [
      {
        // (/models/galaxy/bf2017/levels/naboo/hangar/level.json, `node
        // scripts/bf2017-level.mjs levels/mp/naboo_02 --world naboo --district
        // hangar --spawn --share low=0.5`)
        id: 'hangar',
        name: 'The Theed Royal Hangar',
        level: 'naboo/hangar',
        // (the game's spawn is on the canyon floor, 319 m under the hangar,
        // which is cut into the cliff: the landing is on the hangar's own
        // floor, a flat at its height for the ship to set down on)
        land: { at: [10, 50], yaw: 0 },
        line: 'Bravo Squadron’s hangar in the cliff under the palace, its doors open on the canyon.',
        ground: { flats: [{ at: [10, 50], r: 12, edge: 6, h: 319 }] },
        // (Naboo_02's own ground, lower than Theed's canals round the
        // hangar: no water of its own, so the canyon isn't drowned)
        site: { water: null },
        door: { at: [10, 40], r: 2.4, prompt: 'Back out into Theed' },
      },
      {
        // (/models/galaxy/bf2017/levels/naboo/market/level.json, `node
        // scripts/bf2017-level.mjs s7_2/levels/naboo_03 --world naboo --district
        // market --spot 655 40 --subs Naboo_03,Art_Exterior,Dusk,FB_Art_MainStreet_StreamOut,Mode9
        // --weather dusk --share low=0.5`: Naboo_03 is Theed's market street,
        // not the plains its plan named; it has no team-one spawn)
        id: 'market',
        name: 'Theed’s market street',
        level: 'naboo/market',
        land: { at: [0, 0], yaw: Math.PI },
        line: 'The market under the bridges, its stalls left where the war found them.',
        door: { at: [0, 8], r: 2.4, prompt: 'Back to the palace plaza' },
      },
    ],
    place: 'Theed',
    line: 'Canals, domes and colonnades, and the palace over them, at dusk.',
    sky: {
      zenith: '#3f82cf',
      horizon: '#cfe4ef',
      haze: 0.7,
      hazeColor: '#e2eef0',
      suns: [{ az: -2.4, el: 0.62, color: '#fff4dc', size: 0.016, glow: 1.1 }],
      clouds: { cover: 0.34, color: '#ffffff', shade: '#c6d2dc', scale: 0.7, speed: 0.005 },
      bodies: [
        { az: 0.5, el: 0.34, size: 0.03, color: '#dfe6ea', color2: '#c4ccd2', bands: 0 },
        { az: 0.78, el: 0.46, size: 0.012, color: '#e4dccc' },
      ],
    },
    fog: { color: '#d3e3e6', density: 0.00075 },
    light: { sun: 3.0, sky: '#b8d4f0', ground: '#6e8a4a', ambient: 0.75 },
    ground: { detail: 'grass', detailLook: { color: 0.7, normal: 0.6 },
      seed: 21,
      wind: 0.3,
      // (the game's own ground: Naboo_01's heightmap, 0 at the plaza, the
      // plateau Theed stands on and the gorge 200 m under its south and east)
      layers: [{ type: 'image', pack: 'naboo' }],
      // (the flight's planet keeps a land of its own, drawn after the game's:
      // Theed's plateau under the city, the palace, the hangar and the sacred
      // place, and the lake in the gorge to the south)
      flight: [
        { type: 'swell', scale: 520, height: 6 },
        { type: 'hills', scale: 240, height: 14 },
        { type: 'island', at: [-150, 50], r: 450, height: 30, core: 0.9, ragged: 0.1 },
        { type: 'island', at: [100, -560], r: 300, height: -38, core: 0.5, ragged: 0.25 },
        { type: 'mountains', from: 800, to: 3200, height: 460, scale: 1200 },
      ],
      // (the Great Grass Plains as filmed: a warm, yellow-leaning green)
      palette: {
        low: '#5f7034',
        high: '#7f9440',
        rock: '#8a8270',
        accent: '#8f9a48',
        deep: '#4a5a2e',
        hLow: -8,
        hHigh: 18,
        rockAt: 0.3,
        accentCover: 0.3,
        ripple: { strength: 0.03, scale: 1.6, wind: 0.3 },
        grain: 0.7,
        wet: { level: -1.6, band: 2.5, color: '#6a6248' },
        // (Theed's paving: its warm stone)
        road: '#b3a385',
      },
    },
    // the palace's plaza, paved where you set down: at mid and high the
    // level's fit leaves the game's paving out, and the ground under it was
    // the meadow's green to the palace's steps (groundPaint.js)
    paving: [{ at: [0, 16], r: 52 }],
    // (at Theed's canals: the game's lilies float at 432.81 m, 2.06 m under
    // the plaza. One plane, so the gorge under the city is a lake brimful to
    // the canals, and the game's falls, 150 m down it, are under the water)
    water: { level: -2.06, color: '#3c7f88', deep: '#1f4a58', kind: 'sea', foam: 0.12 },
    // the meadow round you, yellow flowers in it here and there
    grass: { h: [0.22, 0.5], w: 0.05, root: '#55693a', mid: '#7a903e', tip: '#a9b656', dry: '#aaa45c', cover: 0.8, scale: 120, wind: 0.5 },
    // the kit's meadow over it (flora.js): clumps, clover and flowers, bushes,
    // and groves of broad trees where the Naboo trees aren't
    flora: { biome: 'plains', trees: true },
    weather: [{ kind: 'motes', count: 260, color: '#fffbe0' }],
    dust: '#a8b878',
    edge: 'Grass and gentle hills, all the way to the mountains. The gorge is that way, and the lake; Theed’s behind you.',
    lines: {
      out: {
        xwing: [['luke', 'Naboo. I never thought anywhere could be this green.'], ['r2', '(A happy, rising whistle: Artoo’s been here before.)']],
        falcon: [['han', 'Nice place. Too nice. Somebody’s got a blockade parked up there, mark my words.'], ['chewie', '(A contented rumble.)']],
        cruiser: [['morty', 'Wow, Rick. It’s like a screensaver.'], ['rick', 'It’s a monarchy with an elected teenage queen, Morty. Don’t get attached.']],
        rv: [['jesse', 'Yo, this is like the nicest place we’ve ever parked the RV.'], ['walt', 'Don’t get comfortable. Nice places have the worst neighbours.']],
      },
    },
    // (on the palace's plaza, its doors to the south)
    land: { at: [0, 0], yaw: Math.PI },
    places: [
      {
        id: 'plaza',
        name: 'The Palace Plaza',
        // (where you set down, before the palace's steps: its `flat` keeps
        // the meadow's grass and its cover off the paving, and on the game's
        // ground, which is level here, changes nothing)
        at: [0, 16],
        r: 30,
        flat: { r: 50, edge: 6, game: true },
        about: 'The great court before the palace, where the Queen’s parades end and the liberation of Naboo was sung, Gungans and Naboo together, with a globe of peace held up between them.',
        lines: {
          xwing: [['luke', 'A whole city of domes. And nobody shooting at us, Artoo.'], ['r2', '(A cautious, pleased whistle.)']],
          falcon: [['han', 'Parades. I can smell it. This is a parade kind of place.'], ['chewie', '(A dry huff.)']],
          cruiser: [['morty', 'Rick, it’s like a postcard.'], ['rick', 'It’s a plaza, Morty. Every civilisation gets one, right before the tanks roll in.']],
        },
        things: [],
      },
      {
        id: 'palace',
        name: 'The Royal Palace of Theed',
        // (the game's palace: its doors at [0, -48], the throne room behind them)
        at: [0, -124],
        yaw: 2.2,
        r: 75,
        about: 'Queen Amidala’s palace, high over the falls: green domes, colonnades and the throne room the Trade Federation took, and the Queen took back.',
        lines: {
          xwing: [['luke', 'The palace. Leia said our mother was a queen here, once.'], ['r2', '(A soft, knowing beep.)']],
          falcon: [['han', 'Fancy. I’ve been thrown out of less fancy places than this.']],
          cruiser: [['rick', 'Classical revival, Morty. A whole planet LARPing the Renaissance.'], ['morty', 'I think it’s pretty, Rick.']],
          rv: [['walt', 'An elected queen. Fourteen years old.'], ['jesse', 'Dude, at fourteen I couldn’t elect what to have for lunch.']],
        },
        // (the site's built palace is the flight's: the level draws the game's)
        things: [
          { kind: 'theedpalace', at: [0, 0], game: true },
          { kind: 'plaza', at: [0, 60], opts: { w: 72, d: 48, fountain: false }, game: true },
          // (robed statues along the plaza, in front of the palace's façade)
          { kind: 'statue', at: [-30, 52], scale: 0.32, game: true },
          { kind: 'statue', at: [-18, 52], scale: 0.32, game: true },
          { kind: 'statue', at: [18, 52], scale: 0.32, game: true },
          { kind: 'statue', at: [30, 52], scale: 0.32, game: true },
          { kind: 'lamp', at: [-14, 50], opts: { h: 5, light: '#ffe2a8' }, game: true },
          { kind: 'lamp', at: [14, 50], opts: { h: 5, light: '#ffe2a8' }, game: true },
          { kind: 'lamp', at: [-14, 56], opts: { h: 5, light: '#ffe2a8' }, game: true },
          { kind: 'lamp', at: [14, 56], opts: { h: 5, light: '#ffe2a8' }, game: true },
        ],
      },
      {
        id: 'falls',
        name: 'The falls of Theed',
        // (on the gorge's edge south-west of the palace, over the lake: the
        // game's falls are under it, so the site's built ones are the flight's)
        at: [-300, -250],
        r: 44,
        flat: { r: 28, edge: 5, game: true },
        about: 'Theed is built on the edge of a cliff, and the river falls out from under the city in sheets of white, a hundred metres down into the gorge.',
        lines: {
          xwing: [['luke', 'Look at that, Artoo. Water, just… falling off the edge. On Tatooine they’d have a war over this.'], ['r2', '(An awed whistle.)']],
          falcon: [['chewie', '(A long, happy howl at the falls.)'], ['han', 'Yeah, yeah. It’s not Kashyyyk, pal.']],
          cruiser: [['morty', 'It’s beautiful, Rick.'], ['rick', 'It’s erosion, Morty. With a tourism board.']],
        },
        things: [
          { kind: 'waterfall', at: [23.4, -12.4], yaw: 2.06, opts: { h: 46, w: 10, out: 13 }, game: true },
          { kind: 'waterfall', at: [26.5, 0], yaw: Math.PI / 2, opts: { h: 46, w: 14, out: 13 }, game: true },
          { kind: 'waterfall', at: [23.4, 12.4], yaw: 1.08, opts: { h: 46, w: 10, out: 13 }, game: true },
          { kind: 'theed', at: [-44, 2], yaw: Math.PI / 2, opts: { style: 'rotunda' }, game: true },
          { kind: 'lamp', at: [4, -18], opts: { h: 4.5, light: '#ffe2a8' }, game: true },
          { kind: 'lamp', at: [4, 20], opts: { h: 4.5, light: '#ffe2a8' }, game: true },
        ],
      },
      {
        id: 'hangar',
        name: 'The Theed Royal Hangar',
        // (on the plateau west of the palace; the game's own hangar is the
        // `hangar` district, through the door at its mouth)
        at: [-200, -60],
        yaw: 2.4,
        r: 55,
        flat: { r: 48 },
        about: 'Where the N-1 starfighters of Bravo Squadron wait, yellow and chrome. A boy hid in one of their cockpits, and flew it to the droid control ship.',
        lines: {
          xwing: [['luke', 'N-1s. Look at the lines on those, Artoo. Somebody built these to be beautiful.'], ['r2', '(A smug little trill. Artoo knows these.)']],
          falcon: [['han', 'Pretty. Chrome. Not much armour. I’d still take one for a spin.']],
          cruiser: [['morty', 'A kid flew one of these and blew up a whole space station, Rick.'], ['rick', 'Ugh, don’t tell me that, Morty. I hate it when the kid wins.']],
          rv: [['jesse', 'Yo, these are like the Lamborghinis of spaceships.'], ['walt', 'Hand-built. No two the same. Craftsmanship, Jesse.']],
        },
        things: [
          { kind: 'hangar', at: [0, -6] },
          { kind: 'n1fighter', at: [-14, -8], yaw: 0.1 },
          { kind: 'n1fighter', at: [0, -12], yaw: 0 },
          { kind: 'n1fighter', at: [14, -8], yaw: -0.1 },
          { kind: 'n1fighter', at: [-22, 30], yaw: 0.5 },
          { kind: 'n1fighter', at: [24, 32], yaw: -0.4 },
          // (Bravo Squadron's rows, further in: the hangar held at least twenty-seven)
          { kind: 'n1fighter', at: [-21, -18], yaw: 0 },
          { kind: 'n1fighter', at: [-7, -19], yaw: 0 },
          { kind: 'n1fighter', at: [7, -19], yaw: 0 },
          { kind: 'n1fighter', at: [21, -18], yaw: 0 },
          { kind: 'crates', at: [-26, 8] },
          { kind: 'crates', at: [27, 10] },
        ],
      },
      {
        id: 'paonga',
        name: 'Lake Paonga',
        // (the lake in the gorge under the city)
        at: [-100, -460],
        r: 60,
        about: 'Under the lake lies Otoh Gunga, the Gungans’ city of glowing bubbles. Go down in a bongo, and mind the opee sea killers. There’s always a bigger fish.',
        lines: {
          xwing: [['luke', 'There’s a whole city down there, Artoo. Under the water. Lights and everything.'], ['r2', '(A worried warble: Artoo doesn’t do lakes.)']],
          falcon: [['han', 'An underwater city. Nope. I like my air in a can, thanks.'], ['chewie', '(A rumbling laugh.)']],
          cruiser: [['rick', 'Hydrostatic bubble tech, Morty. Gungans. Can’t speak a sentence, but they can hold back a lake.'], ['morty', 'Is it okay to be impressed by Jar Jar, Rick?']],
          rv: [['jesse', 'Yo, there’s glowing bubbles in the lake. Like, actual lava lamps, Mr. White.'], ['walt', 'Bioluminescence. Or a containment field. Either way: don’t touch it.']],
        },
        things: [
          { kind: 'otohgunga', at: [0, -70], abs: true, y: -2.06, solid: false },
          { kind: 'bongo', at: [-6, 30], yaw: 2.8, abs: true, y: -2.96, float: { len: 13, beam: 6, draft: 0.9 } },
        ],
      },
      {
        id: 'varykino',
        name: 'Varykino',
        // (on the plateau's east edge, over the gorge's lake)
        at: [470, -30],
        yaw: -1.75,
        r: 40,
        flat: { r: 26, edge: 14 },
        about: 'A lake retreat in the Lake Country: terracotta roofs, a terrace over the water, an island Padmé used to swim to. Where she and Anakin were married, in secret.',
        lines: {
          xwing: [['luke', 'This is where they were married, Artoo? My mother and… him?'], ['r2', '(A long, quiet, sad whistle. Artoo was there.)']],
          falcon: [['han', 'Nice place for a honeymoon. Not that I’m thinking about that.'], ['chewie', '(A teasing growl.)'], ['han', 'Shut up.']],
          cruiser: [['morty', 'Rick, it’s so romantic.'], ['rick', 'It’s where a guy who hates sand married a senator in secret, Morty. Read the room.']],
        },
        things: [{ kind: 'varykino', at: [0, 0] }],
      },
      {
        id: 'sacred',
        name: 'The Gungan sacred place',
        at: [-450, 300],
        r: 50,
        flat: { r: 30, edge: 16 },
        about: 'Ruins in the swamp forest, great stone heads half sunk in the moss: where the Gungans hid from the droid army, and where the Queen knelt to ask Boss Nass for help.',
        lines: {
          xwing: [['luke', 'Ruins. Older than anything on Naboo, I’d say. Feel that, Artoo? It’s… still here.'], ['r2', '(A hushed, uncertain beep.)']],
          falcon: [['han', 'Big stone heads. Always a good sign.'], ['chewie', '(An uneasy groan.)']],
          cruiser: [['morty', 'Rick, those heads are kind of looking at us.'], ['rick', 'Every civilisation builds giant heads, Morty. It’s the cosmic equivalent of a phase.']],
          rv: [['jesse', 'This is like, Indiana Jones, yo.'], ['walt', 'Don’t take anything.']],
        },
        things: [
          { kind: 'stonehead', at: [8, -6], yaw: -0.4, sink: 1.0, roll: 0.12 },
          { kind: 'stonehead', at: [-14, 10], yaw: 0.7, sink: 1.4, scale: 1.4, roll: -0.18 },
          { kind: 'stonehead', at: [20, 18], yaw: -1.6, sink: 4, scale: 0.8, pitch: 0.4 },
          { kind: 'ruins', at: [0, 0], opts: { seed: 4 } },
          { kind: 'grove', at: [-36, -30], opts: { n: 14, r: 26, seed: 11 } },
          { kind: 'grove', at: [36, -26], opts: { n: 12, r: 22, seed: 12 } },
          { kind: 'grove', at: [-40, 34], opts: { n: 12, r: 24, seed: 13 } },
          { kind: 'grove', at: [30, 44], opts: { n: 10, r: 20, seed: 14 } },
          { kind: 'grove', at: [-80, -4], opts: { n: 14, r: 28, seed: 15 } },
          { kind: 'grove', at: [70, 6], opts: { n: 12, r: 24, seed: 16 } },
        ],
      },
      {
        id: 'battle',
        name: 'The Gungan shield',
        at: [380, 250],
        r: 70,
        flat: { r: 60, edge: 30 },
        about: 'The Great Grass Plains, where the Gungan Grand Army raised its shield and stood against the droid army, to buy the Queen time to take back her palace.',
        lines: {
          xwing: [['luke', 'The Gungans held the droids off right here. With slings and energy balls, Artoo.'], ['r2', '(An impressed, stuttering whistle.)']],
          falcon: [['han', 'Shields, catapults and big lizards. My kind of army.'], ['chewie', '(An approving roar.)']],
          cruiser: [['morty', 'Rick, they’re throwing glowing balls at robots!'], ['rick', 'Plasma boomas, Morty. Honestly? Better tech than the Republic’s.']],
          rv: [['jesse', 'Yo, the frog guys have a force field. A force field, Mr. White!'], ['walt', 'And the robots have tanks. Never bring a force field to a tank fight.']],
        },
        things: [
          { kind: 'shield', at: [0, 0], yaw: 2.4 },
          { kind: 'boomas', at: [26, -14] },
          { kind: 'boomas', at: [34, 4] },
          { kind: 'boomas', at: [18, 26] },
          { kind: 'boomas', at: [-6, 36] },
        ],
      },
      {
        id: 'droids',
        name: 'The droid army',
        at: [330, 430],
        r: 55,
        flat: { r: 50, edge: 30 },
        about: 'The Trade Federation’s army, marching on the Gungans in their thousands: tanks, transports and battle droids, all run from the control ship up in orbit. Until a boy blew it up.',
        lines: {
          xwing: [['luke', 'Battle droids. Hundreds of them. And all of them switched off from one ship up there.'], ['r2', '(A rude raspberry at the droids.)']],
          falcon: [['han', 'Ah, droids. They never know when to quit.'], ['chewie', '(A low, mean growl.)']],
          cruiser: [['rick', 'Roger, roger, Morty. Centrally controlled, no redundancy. That’s what you get for outsourcing.'], ['morty', 'It’s kind of sad when they all fall over, Rick.']],
          rv: [['jesse', 'Roger, roger. Ha! Mr. White, they all say roger roger.'], ['walt', 'One ship controls all of them. One point of failure. Amateurs.']],
        },
        things: [
          { kind: 'mtt', at: [20, 0], yaw: -2.3 },
          { kind: 'aat', at: [-14, 16], yaw: -2.4 },
          { kind: 'aat', at: [-24, -6], yaw: -2.2 },
          { kind: 'aat', at: [4, 30], yaw: -2.5 },
          { kind: 'droideka', at: [-30, 18], yaw: -2.3, opts: { shield: true } },
          { kind: 'droideka', at: [-26, 26], yaw: -2.4 },
          { kind: 'droideka', at: [-36, 8], yaw: -2.2 },
        ],
      },
    ],
    things: [
      // where you set down: a farm's cart and its cargo in the palace's
      // plaza, come up to Theed for market day
      { kind: 'speedertruck', at: [-24, 18], yaw: 2.3 },
      { kind: 'barrel', at: [-20, 22], yaw: 0.3 },
      { kind: 'barrel', at: [-19, 23.2], yaw: 1.1 },
      { kind: 'bevelcrate', at: [-21.5, 24], yaw: 0.6 },
      { kind: 'crates', at: [18, -10] },
      { kind: 'lamp', at: [-28, 14], opts: { h: 4.5, light: '#ffe2a8' } },
      // Theed's houses and halls as the site built them, round the palace as
      // they stood (the flight's: the level draws the game's city)
      { kind: 'theed', at: [-65, -174], yaw: 2.6, opts: { style: 'hall' }, game: true },
      { kind: 'theed', at: [-110, -124], yaw: 2.0, opts: { style: 'tower' }, game: true },
      { kind: 'theed', at: [55, -44], yaw: 2.6, opts: { style: 'tower' }, game: true },
      { kind: 'theed', at: [-15, -24], yaw: 2.4, opts: { style: 'rotunda' }, game: true },
      { kind: 'theed', at: [-115, -204], yaw: 2.2, opts: { style: 'rotunda' }, game: true },
      { kind: 'theed', at: [30, -209], yaw: 2.2, opts: { style: 'hall' }, game: true },
      { kind: 'theed', at: [-165, -74], yaw: 2.0, opts: { style: 'hall' }, game: true },
      { kind: 'theed', at: [-85, -4], yaw: 2.6, opts: { style: 'hall' }, game: true },
      { kind: 'theed', at: [-185, -164], yaw: 1.8, opts: { style: 'tower' }, game: true },
      { kind: 'theed', at: [-25, 46], yaw: 2.8, opts: { style: 'rotunda' }, game: true },
      { kind: 'theed', at: [75, 46], yaw: 2.8, opts: { style: 'hall' }, game: true },
      { kind: 'theed', at: [-235, -4], yaw: 2.2, opts: { style: 'hall' }, game: true },
      // the Royal Starship, on the apron before the hangar (east of the
      // canal: at [-250, 10] it lay in it, the game's ground 3.4 m down and
      // 1.3 m under the water there)
      { kind: 'royalship', at: [-185, 5], yaw: 2.6 },
      // the forest out past the sacred place, and along the plateau's edge
      { kind: 'grove', at: [-470, -120], opts: { n: 16, r: 34, seed: 21 } },
      { kind: 'grove', at: [-110, -300], opts: { n: 10, r: 24, seed: 24 } },
      { kind: 'grove', at: [480, 120], opts: { n: 12, r: 30, seed: 25 } },
      { kind: 'grove', at: [-560, 420], opts: { n: 14, r: 30, seed: 22 } },
      { kind: 'grove', at: [-330, 470], opts: { n: 12, r: 26, seed: 23 } },
    ],
    // the doors into the game's other maps of Naboo: the hangar's mouth, and
    // the market street where Naboo_03 has it, under the bridges north of the plaza
    zones: [
      { id: 'theedhangar', name: 'The Theed Royal Hangar', door: { at: [-200, -90], r: 2.4, prompt: 'Walk into the Royal Hangar' }, to: { district: 'hangar' } },
      { id: 'theedmarket', name: 'Theed’s market street', door: { at: [-29, 116], r: 2.4, prompt: 'Walk on into the market street' }, to: { district: 'market' } },
    ],
    scatter: [
      { kind: 'nabootree', n: 80, within: [50, 600], scale: [0.7, 1.4], flat: 0.9 },
      { kind: 'rock', n: 50, within: [40, 560], scale: [0.6, 2.4], opts: { color: '#8e8a78', sharp: 0.3 } },
    ],
    life: [
      { kind: 'gungan', n: 10, at: [370, 265], level: 3, spread: 40, roam: 14, speed: 1.1, name: 'Gungan soldier', says: ['Wesa ready to do are-sa part!', 'Da shield up! Da droids no getting in here!', 'Boomas! Get da boomas!', 'Yousa stay behind da shield, okeyday?'] },
      { kind: 'kaadu', n: 5, at: [350, 280], level: 3, spread: 30, roam: 18, speed: 1.4, r: 0.8 },
      // (the game's own: Theed's birds about the palace plaza, the pelikki on the canals' edge, runyips on the plains)
      // (`level`: the floor they are on, where the game's level has roofs
      // over it: with none, a person is stood on the highest thing there,
      // and the guards were on the palace's roof, 60 m up)
      { kind: 'birdtheed', n: 6, at: [0, -20], level: 5.5, spread: 16, roam: 10, speed: 0.6, r: 0.2, solid: false },
      { kind: 'pelikki', n: 3, at: [90, 190], spread: 8, roam: 0, speed: 0, r: 0.4, solid: false },
      { kind: 'runyip', n: 3, at: [300, 100], level: 4, spread: 30, roam: 16, speed: 0.7, r: 1 },
      // (the army's fambaas, which carried the shield generators)
      { kind: 'fambaa', n: 2, at: [392, 238], level: 3, spread: 30, roam: 10, speed: 0.5, r: 3.5 },
      { kind: 'gungan', n: 1, at: [30, 30], level: 3, roam: 20, speed: 1.2, name: 'Jar Jar Binks', says: ['Meesa Jar Jar Binks!', 'Exsqueeze me, but de mostest safest place would be Gunga City.', 'How wude!', 'Mesa day startin’ pretty okee-day, with a brisky morning munchy. Den BOOM!', 'Mesa called Jar Jar Binks. Mesa your humble servant.'] },
      { kind: 'gungan', n: 1, at: [-450, 292], still: true, scale: 1.35, r: 0.7, name: 'Boss Nass', says: ['Wesa no like da Naboo. Un dey no like uss-en.', 'Yousa tinkin’ yousa people ganna die?', 'Mesa like dis. Maybe wesa bein’ friends.'] },
      { kind: 'gungan', n: 4, at: [-452, 304], level: 6, spread: 14, roam: 8, speed: 0.9, name: 'Gungan', says: ['Dis a sacred place. Yousa be quiet, okeyday?', 'Da Naboo tink dey so smarty. Dey tink dey brainses so big.', 'Boss Nass say we hide here till da droids go.'] },
      { kind: 'battledroid', n: 9, path: [[290, 480], [350, 450], [380, 390], [320, 370], [270, 410]], level: 4, speed: 1.3, name: 'Battle droid', says: ['Roger, roger.', 'Halt! Who goes there?', 'Uh-oh.', 'Move along. Move along.'] },
      { kind: 'battledroid', n: 6, at: [310, 410], spread: 20, roam: 6, speed: 1, name: 'Battle droid', says: ['Roger, roger.', 'They’re still coming through! Er… roger, roger.'] },
      { kind: 'shaak', n: 7, at: [300, 120], level: 4, spread: 40, roam: 30, speed: 0.6, r: 1.1 },
      { kind: 'shaak', n: 3, at: [260, 40], level: 4, spread: 16, roam: 20, speed: 0.5, r: 1.1 },
      { kind: 'farmer', n: 2, at: [-20, 14], spread: 6, roam: 8, speed: 0.9, name: 'Naboo farmer', says: ['Shaak herd’s restless today. Something in the sky.', 'Theed’s up the road. Mind the Gungans in the long grass.', 'Milk, cheese, and more milk. That’s a shaak farm.'] },
      { kind: 'astromech', n: 1, at: [-16, 24], roam: 6, speed: 0.6, name: 'Astromech', says: ['(A cheerful whistle at the cart. It is in charge of the cart.)'] },
      { kind: 'shaak', n: 4, at: [-350, -20], level: 9, spread: 30, roam: 25, speed: 0.6, r: 1.1 },
      { kind: 'villager', n: 6, at: [20, 80], level: 3, spread: 40, roam: 24, speed: 1.0, name: 'Theed citizen', says: ['The Queen will speak from the palace steps at noon.', 'Have you seen the falls from the plaza? The whole city hums with them.', 'Our Senator Palpatine is from Theed, you know. Such a kind, patient man.', 'They say the Gungans and the Queen are friends now. Imagine that.'] },
      // (on the terrace before the palace's doors, 4.5 m over the plaza)
      { kind: 'rebel', n: 3, at: [-2, -20], level: 5.5, spread: 6, roam: 4, speed: 1.1, name: 'Palace guard', says: ['The palace is open to visitors today. Stay on the paths.', 'Royal Naboo Security Forces. Keep moving, please.'] },
      { kind: 'rebel', n: 1, at: [-192, -40], roam: 8, speed: 1.1, name: 'Captain Panaka', says: ['Your Highness, we have a problem: the Federation has landed its army.', 'We’ll take the hangar first. Then the throne room.', 'Our people are dying. We must act.'] },
      { kind: 'rebelpilot', n: 3, at: [-200, -52], spread: 14, roam: 10, speed: 1.2, name: 'Bravo Squadron pilot', says: ['We’re going after the droid control ship. Who’s with us?', 'Bravo Flight, fly with me!', 'There was a kid in one of the fighters. He blew the control ship from the inside!'] },
      { kind: 'droid', n: 1, at: [-196, -64], roam: 6, speed: 0.7, name: 'R2-D2', says: ['(A proud whistle. It was the only droid to get the Queen’s ship through the blockade.)', '(A cheeky beep, and a look at the N-1’s astromech socket.)'] },
      { kind: 'quigon', n: 1, at: [60, 120], level: 4, roam: 10, speed: 0.9, name: 'Qui-Gon Jinn', says: ['There’s always a bigger fish.', 'The ability to speak does not make you intelligent.', 'Feel, don’t think. Use your instincts.'] },
      // (on the lawn before the villa: where they were, the built villa's
      // floors stood them on the model's roof, 11 m up, out of reach of a word)
      { kind: 'villager', n: 1, at: [452, -6], level: 2, roam: 4, speed: 0.8, name: 'Padmé', says: ['When I was in the Legislative Youth Program, we came here for school retreat. We’d swim to that island every day.', 'I love the water. We’d lie on the sand and let the sun dry us.', 'It’s so peaceful here.'] },
      { kind: 'anakin', n: 1, at: [448, -12], level: 2, still: true, face: 0.6, name: 'Anakin', says: ['I don’t like sand. It’s coarse and rough and irritating, and it gets everywhere. Not like here.', 'Here, everything is soft and smooth.'] },
    ],
    rides: [
      { kind: 'kaadu', at: [334, 304], yaw: 2.2 },
      { kind: 'kaadu', at: [24, -10], yaw: 1.4 },
    ],
    flyovers: [
      { kind: 'n1', n: 3, metres: 11, alt: 90, speed: 120, every: 50 },
      { kind: 'nubian', n: 1, metres: 76, alt: 170, speed: 60, every: 90 },
      { kind: 'vulture', n: 2, metres: 7, alt: 70, speed: 140, every: 70 },
    ],
  },

  kamino: {
    // lit as the game lights its level (src/data/bf2017/light/kamino.json, gameLit.js)
    gameLight: 'kamino',
    // drawn from the game's level (lane E2: /models/galaxy/bf2017/levels/kamino/level.json,
    // `node scripts/bf2017-level.mjs levels/mp/kamino_01 --world kamino --spot
    // -252 -222 --share low=0.5`: the landing on the city's south pad, its deck 26.19 m under
    // the game's 0, the sea 296.42 m under it. The map has no ground, so the
    // site's y is the game's; the game's spawn is a kilometre west, on another
    // platform, so the spot is the pad's)
    level: 'kamino',
    // the game's other map of Kamino: Capital Supremacy's Venator, high over
    // the sea (Kamino_03's city is this one's without its cloning facility,
    // so its ship is what the district takes)
    districts: [
      {
        // (/models/galaxy/bf2017/levels/kamino/venator/level.json, `node
        // scripts/bf2017-level.mjs s7_1/levels/kamino_03 --world kamino --district
        // venator --spot -726 300 --subs Venator,Venator_Hangar,Venator_CargoBay,
        // Venator_ControlRoom,Venator_ReactorCore,Venator_Logic,Venator_Lighting --share low=0.5`)
        id: 'venator',
        name: 'The Venator over Kamino',
        level: 'kamino/venator',
        land: { at: [0, 0], yaw: Math.PI },
        line: 'A Republic Star Destroyer’s hangar, its doors open on the storm.',
        // (the hangar deck stands 239.5 m up: a column, a hand under the deck, for
        // the ship to set down on, the sea far under the rest)
        ground: { layers: [{ type: 'level', height: -340 }, { type: 'island', at: [0, 0], r: 14, height: 579.4, core: 0.85, ragged: 0 }] },
        site: { weather: [], lightning: null },
        door: { at: [0, 12], r: 2.4, prompt: 'Fly back down to Tipoca City' },
      },
    ],
    // the record's picture on the node renderer (src/data/bf2017/light/kamino.picture.json, applyGameLight)
    picture: 'kamino.picture.json',
    place: 'Tipoca City',
    line: 'Rain, and the sea, and white domes on stilts in the storm.',
    sky: {
      zenith: '#323c46',
      horizon: '#76828c',
      haze: 0.95,
      hazeColor: '#818d97',
      below: '#3a4650',
      suns: [{ az: 0.8, el: 0.6, color: '#c8d4e0', size: 0.01, glow: 0.3 }],
      clouds: { cover: 0.97, color: '#68747f', shade: '#2e3842', scale: 0.8, speed: 0.03, sharp: 0.8 },
    },
    fog: { color: '#6c7882', density: 0.0034 },
    light: { sun: 1.3, sky: '#9aa8b8', ground: '#3a4650', ambient: 1.15 },
    ground: {
      seed: 9,
      // (the sea floor, and the footing under the landing pad's deck: the
      // game's floors are the level's, its platforms over open sea)
      layers: [{ type: 'level', height: -340 }, { type: 'island', at: [0, 0], r: 14, height: 313.7, core: 0.85, ragged: 0 }],
      // (the flight's planet keeps the land it had, its sea at 0: the
      // game's ocean is under the flight's lowest ground)
      flight: [{ type: 'level', height: -40 }, { type: 'island', at: [0, 0], r: 14, height: 45, core: 0.85, ragged: 0 }],
      palette: { low: '#2a343c', high: '#2a343c', rock: '#22282e', hLow: -50, hHigh: -30, grain: 0.2 },
    },
    water: {
      // (the game's ocean, Shared_Art's WaterSurfaceEntityData, 296.42 m down)
      level: -296.42,
      color: '#3e525c',
      deep: '#16262e',
      kind: 'sea',
      foam: 0.7,
      waves: 1.4,
      // (where the storm breaks on the city, [x, z, r]: the pad's column, and
      // the game's support pillars where they go into the sea)
      legs: [[0, 0, 12], [231, 167, 11], [230, 300, 11], [-161, 181, 11], [-311, 418, 11], [-126, 484, 11], [510, 209, 11], [787, 257, 11], [520, 405, 11], [656, -452, 11], [495, -681, 11], [787, -598, 11], [-583, -880, 27], [-971, -509, 27], [-237, 1242, 11], [-383, 1111, 11], [-466, 1404, 11]],
    },
    weather: [{ kind: 'rain', count: 4200, speed: 1.3 }, { kind: 'spray', count: 900 }],
    lightning: { every: 9, strength: 3.2 },
    // (10 m under the city's lowest floors: off a platform is into the sea)
    fall: -45,
    // the decks the site's people stand on, walkable whatever a tier's fit
    // leaves out: the factory drops a mesh's collision with its drawing, and
    // at low it drops the landing pad's deck itself (lane E2's hand-off)
    floors: [
      { x: 0, z: 0, y: -26.19, r: 26 },
      { x: 231, z: 167, y: -22.77, r: 27 },
      { x: 230, z: 300, y: -22.77, r: 27 },
    ],
    // the way up to the Venator: a gunship's ride from the landing pad's edge
    zones: [{ id: 'venatorup', name: 'The Venator over Kamino', door: { at: [12, -18], r: 2.4, prompt: 'Take the gunship up to the Venator' }, to: { district: 'venator' } }],
    dust: '#c8d4dc',
    edge: 'Ocean, and storm, and nothing else for a thousand kilometres. Even the Jedi Archives lost this place.',
    lines: {
      out: {
        xwing: [['luke', 'Kamino. I can’t see a thing for the rain, Artoo.'], ['r2', '(A sputtering, waterlogged complaint.)']],
        falcon: [['han', 'Who parks a city in the middle of an ocean? In a storm?'], ['chewie', '(A miserable, dripping groan.)']],
        cruiser: [['rick', 'Clone farm, Morty. Ocean planet, permanent storm, tall polite aliens. Textbook.'], ['morty', 'Are they going to clone us, Rick?']],
        rv: [['jesse', 'Yo, it’s raining, like, sideways.'], ['walt', 'Stay away from the edge. And don’t sign anything.']],
      },
    },
    land: { at: [0, 0], yaw: -0.5 },
    places: [
      {
        id: 'facility',
        name: 'The cloning facility',
        // (the game's: its walk tubes and growth chambers)
        at: [-130, 280],
        r: 40,
        about: 'Where the Kaminoans grow the Republic’s army: a hundred thousand clones in their tubes, ordered ten years ago by a Jedi Master the Jedi say never ordered it.',
        lines: {
          xwing: [['luke', 'They grew an army in there. People, Artoo. Grown like crops.'], ['r2', '(A horrified, wobbling whistle.)']],
          falcon: [['han', 'A whole army out of one guy. Imagine the arguments.'], ['chewie', '(A disgusted huff.)']],
          cruiser: [['rick', 'Accelerated growth, Morty. Half the lifespan, all the obedience. That’s just bad ethics with good branding.'], ['morty', 'That’s horrible, Rick.'], ['rick', 'I said that.']],
          rv: [['walt', 'One product. Perfect consistency. Every unit the same.'], ['jesse', 'Yo, why do you sound jealous right now?']],
        },
        things: [
          { kind: 'kpad', at: [0, -30], abs: true, y: 22, opts: { r: 24 }, game: true },
          { kind: 'tipocadome', at: [0, 24], yaw: Math.PI, abs: true, y: 0, scale: 1.5, solid: { r: 29 }, game: true },
        ],
      },
      {
        id: 'parade',
        name: 'The parade ground',
        // (the game's east landing pad, by the barracks)
        at: [231, 167],
        r: 40,
        about: 'Clone troopers drilling in the rain, rank on rank of Jango Fett’s face behind white helmets. The Republic’s Grand Army, waiting for someone to give the order.',
        lines: {
          xwing: [['luke', 'Clone troopers. They became the stormtroopers, Artoo. The same ones.'], ['r2', '(A low, uneasy beep.)']],
          falcon: [['han', 'Real clones. Huh. I’d have figured they’d be better shots.'], ['chewie', '(A short laugh.)']],
          cruiser: [['morty', 'Rick, they all look the same. They all ARE the same.'], ['rick', 'Welcome to the military-industrial complex, Morty. It just has better hygiene here.']],
          rv: [['jesse', 'Dude, it’s like a whole army of the same guy. That guy’s gotta have a big ego.'], ['walt', 'He got paid, Jesse. And he got one for himself.']],
        },
        things: [{ kind: 'kpad', at: [0, 0], abs: true, y: 22, opts: { r: 40 }, game: true }],
      },
      {
        id: 'slave1',
        name: 'Jango Fett’s landing platform',
        // (the game's north-east landing pad, its deck 22.77 m down)
        at: [230, 300],
        r: 32,
        about: 'Where Slave I stood in the rain, and where Obi-Wan fought Jango Fett, rocket pack and all, to the very edge of the platform. Then Jango got away, with a tracker on his ship.',
        lines: {
          xwing: [['luke', 'A Firespray. Boba Fett’s ship! Artoo, that’s the ship that took Han away.'], ['r2', '(An angry, buzzing whistle.)']],
          falcon: [['han', 'Slave I. I know that ship. I hate that ship.'], ['chewie', '(A furious roar.)']],
          cruiser: [['rick', 'Firespray-31, Morty. Seismic charges. Very rude ship.'], ['morty', 'It looks like a big iron, Rick.']],
          rv: [['jesse', 'Yo, that ship looks like a flat iron.'], ['walt', 'That ship belongs to a man who kills for money. Keep walking.']],
        },
        things: [
          { kind: 'kpad', at: [0, 0], abs: true, y: 22, opts: { r: 28 }, game: true },
          { kind: 'slave1', at: [2, 4], yaw: 0.6, abs: true, y: -22.47 },
        ],
      },
      {
        id: 'quarters',
        name: 'Jango Fett’s quarters',
        // (the deck west of his platform, 20 m off its rail across open air:
        // found from the rail)
        at: [172, 284],
        r: 38,
        about: 'Where Jango Fett lived with his “son”, Boba, the one clone he kept for himself, unaltered: his payment, as well as his money.',
        lines: {
          xwing: [['luke', 'Someone lived here. A father and a son.'], ['r2', '(A careful, quiet beep.)']],
          falcon: [['han', 'Bounty hunter’s apartment. No pictures on the walls. Figures.']],
          cruiser: [['morty', 'He raised his own clone as his son, Rick. That’s kind of sweet?'], ['rick', 'That’s a mid-life crisis with extra steps, Morty.']],
        },
        things: [
          { kind: 'kpad', at: [-12, 10], abs: true, y: 22, opts: { r: 16 }, game: true },
          { kind: 'tipocadome', at: [-12, 38], yaw: Math.PI, abs: true, y: 0, scale: 0.7, solid: { r: 14 }, game: true },
        ],
      },
      {
        id: 'mast',
        name: 'The storm platform',
        // (the game's antenna array, beside the landing pad)
        at: [-47, -32],
        r: 26,
        about: 'Out at the edge of Tipoca City, a weather mast in the wind: from here you can watch the aiwhas glide in over the waves, under the lightning.',
        lines: {
          xwing: [['luke', 'Look, Artoo, out over the waves: something’s flying!'], ['r2', '(An excited, rising whistle.)']],
          falcon: [['han', 'Great view. Of rain.'], ['chewie', '(A shake, and a spray of water off his fur.)'], ['han', 'Hey!']],
          cruiser: [['rick', 'Aiwhas, Morty. Whales with wings. Evolution got bored and started doing requests.'], ['morty', 'They’re beautiful, Rick.']],
          rv: [['jesse', 'Mr. White. Mr. White. There’s a flying whale.'], ['walt', 'Of course there is.']],
        },
        things: [
          { kind: 'kpad', at: [0, 0], abs: true, y: 22, opts: { r: 22 }, game: true },
          { kind: 'kdischarge', at: [-6, 6], abs: true, y: -23, opts: { h: 24, seed: 7, every: 10 }, game: true },
        ],
      },
      {
        id: 'primeminister',
        name: 'The Prime Minister’s tower',
        // (the game's reception hall)
        at: [360, 265],
        r: 24,
        about: 'Lama Su’s tower. He showed Obi-Wan the army, and told him how pleased the Republic would be. Nobody there thought to mention who was paying.',
        lines: {
          xwing: [['luke', 'The Prime Minister of Kamino. I wonder what he’d make of the Empire.'], ['r2', '(A doubtful beep.)']],
          falcon: [['han', 'Let me guess. They want to talk about payment.']],
          cruiser: [['morty', 'Rick, they’re so polite.'], ['rick', 'Polite like a contract, Morty. Every word costs extra.']],
          rv: [['walt', 'A man who sells armies. He’ll want to know who we’re working for.'], ['jesse', 'Tell him we’re independent contractors, yo.']],
        },
        things: [
          { kind: 'kpad', at: [0, 0], abs: true, y: 22, opts: { r: 18 }, game: true },
          { kind: 'tipoca', at: [30, 36], abs: true, y: 0, opts: { style: 'tower' }, game: true },
        ],
      },
    ],
    things: [
      // (the site's built city is the flight's: the level draws the game's)
      { kind: 'kpad', at: [0, 0], abs: true, y: 22, opts: { r: 30 }, game: true },
      // the pad's stores, under tarps against the rain, on the game's deck
      { kind: 'cratecube', at: [-16, 12], yaw: 0.3, abs: true, y: -26.19 },
      { kind: 'cratecube', at: [-14.7, 12.6], yaw: 1.0, abs: true, y: -26.19 },
      { kind: 'barrel', at: [-17.5, 10.5], yaw: 0.2, abs: true, y: -26.19 },
      { kind: 'barrel', at: [-16.3, 9.8], yaw: 1.7, abs: true, y: -26.19 },
      { kind: 'empirecrate', at: [18, -12], yaw: 2.4, abs: true, y: -26.19 },
      { kind: 'lamp', at: [-20, 16], abs: true, y: -26.19, opts: { h: 5, light: '#cfe8ff', color: '#e8ecf0' } },
      { kind: 'lamp', at: [22, -8], abs: true, y: -26.19, opts: { h: 5, light: '#cfe8ff', color: '#e8ecf0' } },
      // the walkways between the game's three pads. The game's own run 6 m
      // under them, and the level's fit leaves their decks out at every tier
      // (76 of its 91 walkway and corridor floors at mid), so each pad was an
      // island: nobody could walk to the parade ground or to Jango Fett's
      // platform, where a quest sends you. Seven flights up from the landing
      // pad's rim (-26.19) to the parade pad's (-22.77), 231 m over the sea,
      // and a level bridge on from its south side to Jango's north
      ...flights([19.5, 15.6], [207.5, 166], -26.19, -22.77, 7),
      { kind: 'skybridge', at: [232, 233], yaw: 0, abs: true, y: -23.25, opts: { len: 89, w: 5, style: 'kamino' } },
      // (the gunship the door by the landing pad's edge names, standing off it)
      { kind: 'laat', at: [24, -32], yaw: 2.5, abs: true, y: -24.6, solid: false },
      { ...span([0, 0], [0, 120], 30, 24, 7, 'kamino', 22), game: true },
      { ...span([0, 0], [200, 50], 30, 40, 7, 'kamino', 22), game: true },
      { ...span([0, 0], [-170, -50], 30, 28, 6, 'kamino', 22), game: true },
      { ...span([-170, -50], [-200, 110], 28, 16, 5, 'kamino', 22), game: true },
      { ...span([0, 0], [70, -230], 30, 22, 5, 'kamino', 22), game: true },
      { ...span([200, 50], [230, 220], 40, 18, 5, 'kamino', 22), game: true },
      // the static discharge towers, taking the storm's lightning: two on the
      // game's pad, the rest on their own stilts out among the domes (the flight's)
      { kind: 'kdischarge', at: [16, -10], abs: true, y: -26.19, opts: { h: 16, seed: 1, every: 9 } },
      { kind: 'kdischarge', at: [-14, -14], abs: true, y: -26.19, opts: { h: 16, seed: 2, every: 13 } },
      { kind: 'kdischarge', at: [-100, 300], abs: true, y: 0, solid: false, opts: { h: 64, seed: 3, every: 10 }, game: true },
      { kind: 'kdischarge', at: [170, 290], abs: true, y: 0, solid: false, opts: { h: 70, seed: 4, every: 12 }, game: true },
      { kind: 'kdischarge', at: [370, -160], abs: true, y: 0, solid: false, opts: { h: 60, seed: 5, every: 8 }, game: true },
      { kind: 'kdischarge', at: [-360, -170], abs: true, y: 0, solid: false, opts: { h: 66, seed: 6, every: 11 }, game: true },
      // the rest of the city, out in the storm (the flight's: the level has the game's)
      { kind: 'tipocadome', at: [-130, 270], yaw: 0.5, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [130, 330], yaw: 2.1, abs: true, y: 0, solid: false, scale: 1.3, game: true },
      { kind: 'tipocadome', at: [-320, 240], yaw: 1.2, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [-330, -210], yaw: 0.1, abs: true, y: 0, solid: false, scale: 1.2, game: true },
      { kind: 'tipocadome', at: [340, -120], yaw: 2.6, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [-80, -330], yaw: 1.9, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [390, 160], yaw: 0.4, abs: true, y: 0, solid: false, scale: 1.4, game: true },
      { kind: 'tipocadome', at: [-430, 40], yaw: 1.4, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [210, -390], yaw: 0.9, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [20, 470], yaw: 2.8, abs: true, y: 0, solid: false, scale: 1.6, game: true },
      { kind: 'tipocadome', at: [520, -320], yaw: 0.2, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [-520, 380], yaw: 1.1, abs: true, y: 0, solid: false, scale: 1.3, game: true },
      { kind: 'tipocadome', at: [640, 60], yaw: 2.2, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [-640, -260], yaw: 0.7, abs: true, y: 0, solid: false, scale: 1.5, game: true },
      { kind: 'tipocadome', at: [300, 520], yaw: 1.6, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipocadome', at: [-240, -520], yaw: 2.4, abs: true, y: 0, solid: false, game: true },
      { kind: 'tipoca', at: [-180, 420], abs: true, y: 0, solid: false, opts: { style: 'tower' }, game: true },
      { kind: 'tipoca', at: [420, -40], abs: true, y: 0, solid: false, opts: { style: 'tower' }, game: true },
      { kind: 'tipoca', at: [-420, -120], abs: true, y: 0, solid: false, opts: { style: 'tower' }, game: true },
      { kind: 'kpad', at: [-260, 330], abs: true, y: 22, solid: false, opts: { r: 22 }, game: true },
      { kind: 'kpad', at: [460, 260], abs: true, y: 22, solid: false, opts: { r: 26 }, game: true },
    ],
    // (lifted from the sea floor to the waves: sink below nothing; the
    // domes are the flight's, the level's horizon has the game's)
    scatter: [
      { kind: 'tipocadome', n: 30, within: [360, 1000], scale: [0.8, 1.5], sink: -43.58, dry: false, solid: false, game: true },
      { kind: 'tipoca', n: 10, within: [360, 1000], scale: [0.8, 1.3], sink: -43.58, dry: false, solid: false, opts: { style: 'tower' }, game: true },
      { kind: 'buoy', n: 40, within: [80, 640], scale: [0.8, 1.2], sink: -44.18, dry: false, solid: false },
    ],
    life: [
      { kind: 'clone', n: 20, path: [[219, 153], [225, 153], [231, 153], [237, 153], [243, 153], [219, 160], [225, 160], [231, 160], [237, 160], [243, 160], [219, 167], [225, 167], [231, 167], [237, 167], [243, 167], [219, 174], [225, 174], [231, 174], [237, 174], [243, 174]], level: -22.6, still: true, face: Math.PI, name: 'Clone trooper', says: ['Sir!', 'Yes, sir.', 'We’re ready to ship out, sir. Just waiting on the order.', 'Training’s over when the Kaminoans say it’s over.'] },
      { kind: 'clone', n: 6, path: [[213, 151], [249, 151], [249, 183], [213, 183]], level: -22.6, speed: 1.5, name: 'Clone cadet', says: ['Left, right, left. Sir!', 'Excuse us, sir. Drill.'] },
      { kind: 'clone', n: 2, at: [6, -12], level: -26, spread: 8, roam: 10, speed: 1.1, name: 'Clone trooper', says: ['Welcome to Tipoca City, sir.', 'Mind the edge. It’s a long way down in this weather.'] },
      { kind: 'clonephase1', n: 4, at: [-8, -6], level: -26, spread: 4, still: true, face: 2.6, name: 'Clone trooper', says: ['Sir.', 'Phase One armour, sir. Heavy, but it keeps the rain out.', 'The cadets drill on the far pad. We stand here.'] },
      { kind: 'r5', n: 1, at: [16, 8], level: -26, roam: 6, speed: 0.6, name: 'An R5 unit', says: ['(A damp, miserable beep.)'] },
      // (on the landing pad, meeting who lands: at the facility there is no
      // floor for them at this height, and they stood 43 m under it, out of sight)
      { kind: 'kaminoan', n: 3, at: [8, 16], level: -26, spread: 4, roam: 3, speed: 0.7, name: 'Kaminoan', says: ['The clones are bred for combat. They show much less independence than the original host.', 'Ten years ago a Jedi Master placed the order. We have been working ever since.', 'Please, this way. The weather is most inclement today.'] },
      { kind: 'kaminoan', n: 1, at: [358, 261], level: -22, still: true, scale: 1.08, name: 'Lama Su', says: ['I trust you are going to stay for a while?', 'You will be delighted to hear we are on schedule. Two hundred thousand units are ready, with a million more well on the way.', 'Magnificent, aren’t they?'] },
      { kind: 'jango', n: 1, at: [214, 300], level: -22.6, roam: 4, speed: 0.9, name: 'Jango Fett', named: true, says: ['I’m just a simple man, trying to make my way in the universe.', 'Ever make your way as far into the interior as Coruscant?', 'Boba, pack your things. We’re leaving.'] },
      // (on his father's platform, at its west rail before their rooms: the
      // spot he had has no deck, and he stood on the sea's floor)
      { kind: 'villager', n: 1, at: [213, 286], level: -22.6, roam: 3, speed: 1.0, scale: 0.68, name: 'Boba Fett', voice: 'youngboba', says: ['My dad’s the best bounty hunter in the galaxy.', 'Dad! There’s a Jedi on the landing platform!', 'Get him, Dad! Get him!'] },
      // (gliding over the storm by the city's decks, and now and then down into the sea and out)
      { kind: 'aiwha', n: 2, path: [[300, -150], [430, -260], [300, -400], [170, -300]], y: 324, speed: 9, solid: false, dive: { high: 280, low: -4, every: 46 } },
      { kind: 'aiwha', n: 2, path: [[-300, -140], [-440, -40], [-380, 180], [-260, 40]], y: 318, speed: 8, solid: false, dive: { high: 274, low: -4, every: 38 } },
    ],
    flyovers: [
      { kind: 'delta7', n: 1, metres: 8, alt: 80, speed: 120, every: 60 },
      { kind: 'arc170', n: 2, metres: 14.5, alt: 110, speed: 130, every: 80 },
      { kind: 'acclamator', n: 1, metres: 752, alt: 420, speed: 40, every: 120 },
    ],
    skyships: [{ kind: 'acclamator', metres: 752, at: [1300, 320, -1500], yaw: 0.8 }],
  },
  geonosis: {
    // lit as the game lights its level (src/data/bf2017/light/geonosis.json, gameLit.js)
    gameLight: 'geonosis',
    // drawn from the game's level (lane E3: /models/galaxy/bf2017/levels/geonosis/level.json,
    // `node scripts/bf2017-level.mjs s5_1/levels/mp/geonosis_01 --world
    // geonosis --spawn --subs geonosis_01,world_content,world_factory,content`:
    // the strike's first team-one spawn, in the canyon by the game's arena
    // pillars; the map keeps its pieces in World_Content, so the subs). The
    // places' flats are the flight's (`game`), so the canyon, the plateau and
    // the basin stand as the game cut them; the foundry stands on the game's
    // factory doors, and the built foundry, spires and near hives are the
    // flight's: the game's rock stands.
    level: 'geonosis',
    // (Geonosis_02, the Capital Supremacy map's ground, its dunes and the
    // crash site: /models/galaxy/bf2017/levels/geonosis/second/level.json,
    // `node scripts/bf2017-level.mjs s6_2/geonosis_02/levels/geonosis_02
    // --world geonosis --district second --spot 1838 -767 --subs
    // geonosis_02,world_content,dunes,crashsite`, its first team-one spawn,
    // from Mode1_Logic, as the rulebook reads no season map's records)
    districts: [
      {
        id: 'second',
        name: 'The dunes of Geonosis',
        level: 'geonosis/second',
        // (facing the dunes and the crash site, north-west)
        land: { at: [0, 0], yaw: -0.78 },
        line: 'Dunes, a crashed Venator, and the droid foundries’ smoke on the horizon.',
        door: { at: [0, 6], r: 2.4, prompt: 'Back to the Plains of Geonosis' },
        ...ownMap('geonosis/second'),
      },
    ],
    // the record's picture on the node renderer (src/data/bf2017/light/geonosis.picture.json, applyGameLight)
    picture: 'geonosis.picture.json',
    place: 'The Plains of Geonosis',
    line: 'Red rock, hive spires and a ringed, rust-coloured sky.',
    sky: {
      zenith: '#b77a62',
      horizon: '#f1c39a',
      haze: 0.75,
      hazeColor: '#f5c89c',
      suns: [{ az: 2.3, el: 0.32, color: '#fff0d6', size: 0.02, glow: 1.3 }],
      clouds: { cover: 0.12, color: '#fbe0c4', shade: '#c08a6a', scale: 0.5, speed: 0.003 },
      bodies: [
        { az: -0.7, el: 0.5, size: 0.022, color: '#d8c0a8', color2: '#b89a80', bands: 0 },
        { az: -0.4, el: 0.36, size: 0.01, color: '#e0ccb4' },
      ],
    },
    // (the dust in the air, but not a wall of it: the hives and the core ships read to the horizon)
    fog: { color: '#e2ab84', density: 0.00055 },
    light: { sun: 3.2, sky: '#f0c8a8', ground: '#a0583a', ambient: 0.7 },
    ground: { detail: 'redsoil', detailLook: { color: 0.75, normal: 0.8 },
      seed: 33,
      wind: 1.1,
      // (the game's own ground: Geonosis_01's heightmap, 0 at the spot)
      layers: [{ type: 'image', pack: 'geonosis' }],
      // (the flight's planet keeps the plains the site drew before the level)
      flight: [
        { type: 'swell', scale: 420, height: 7 },
        { type: 'hills', scale: 160, height: 6 },
        { type: 'mesas', scale: 480, height: 34, cover: 0.3, cliff: 0.05 },
        { type: 'ridges', scale: 120, height: 4 },
        { type: 'mountains', from: 750, to: 3000, height: 380, scale: 1000 },
      ],
      palette: {
        low: '#b46c44',
        high: '#c98b5c',
        rock: '#8a4a2e',
        accent: '#d49c66',
        deep: '#9c5a36',
        hLow: -2,
        hHigh: 18,
        rockAt: 0.34,
        accentCover: 0.24,
        ripple: { strength: 0.06, scale: 2.6, wind: 1.1 },
        grain: 0.7,
        mark: '#8a4a2e',
      },
    },
    weather: [{ kind: 'sand', count: 1300, color: '#e8a878' }],
    dust: '#d89a6a',
    edge: 'Red rock and hive spires, as far as the haze lets you see. The droid army came from out there; best not to follow it.',
    lines: {
      out: {
        xwing: [['luke', 'Geonosis. This is where the Clone Wars started, Artoo.'], ['r2', '(A wary, low beep: Artoo remembers.)']],
        falcon: [['han', 'Bug planet. Great. Keep the blasters handy, Chewie.'], ['chewie', '(A grim growl.)']],
        cruiser: [['rick', 'Geonosis, Morty. A hive of space termites who build robots for whoever pays. My kind of planet.'], ['morty', 'Rick, there’s a ring in the sky!']],
        rv: [['jesse', 'Yo, it’s like New Mexico, but redder. And with bugs.'], ['walt', 'Factories, Jesse. The whole planet is a factory.']],
      },
    },
    land: { at: [0, 0], yaw: -0.6 },
    places: [
      {
        id: 'arena',
        name: 'The Petranaki arena',
        at: [-260, 200],
        r: 100,
        flat: { r: 92, edge: 24, game: true },
        about: 'The execution arena, where Obi-Wan, Anakin and Padmé were chained to the pillars for the reek, the acklay and the nexu; and where two hundred Jedi came to save them.',
        lines: {
          xwing: [['luke', 'The arena. Ben was chained up in there with my father. And my mother.'], ['r2', '(A frantic, remembering whistle: Artoo flew in there.)']],
          falcon: [['han', 'Executions as entertainment. Remind me why we came here?'], ['chewie', '(A disgusted roar.)']],
          cruiser: [['morty', 'Rick, they fed people to monsters here! For fun!'], ['rick', 'It’s a stadium, Morty. Every stadium is that, eventually.']],
          rv: [['jesse', 'Yo, it’s like the Colosseum. With bugs.'], ['walt', 'Bread and circuses, Jesse. Keep them watching the arena, and they never look up.']],
        },
        things: [
          { kind: 'arena', at: [0, 0], yaw: 2.23, sink: 3.5 },
          { kind: 'pillars', at: [0, 0], yaw: 2.23 },
          { kind: 'droideka', at: [6, -20], yaw: 2.4, opts: { shield: true } },
          { kind: 'droideka', at: [-14, -16], yaw: 2.0 },
        ],
      },
      {
        id: 'battle',
        name: 'The first battle',
        at: [260, 170],
        r: 70,
        flat: { r: 62, edge: 26, game: true },
        about: 'Where the Republic’s gunships came down out of the sky with the clone army, and the Clone Wars began: AT-TEs against spider droids, clones against droids, in the dust.',
        lines: {
          xwing: [['luke', 'This is where the clones fought the droids. The first battle of the whole war.'], ['r2', '(A soft, sad tune.)']],
          falcon: [['han', 'So this is where it all started. Look at the size of those walkers.'], ['chewie', '(A low whistle-growl.)']],
          cruiser: [['rick', 'The opening battle of a war both sides were secretly running, Morty. Twist.'], ['morty', 'That’s so messed up, Rick.']],
          rv: [['jesse', 'Yo, the gunships. The gunships are so sick, Mr. White.'], ['walt', 'One man ordered both armies. And everyone cheered.']],
        },
        things: [
          { kind: 'laat', at: [-20, -6], yaw: 2.6, y: 1.5 },
          { kind: 'laat', at: [14, 20], yaw: 2.9, y: 2.5 },
          { kind: 'laat', at: [24, -26], yaw: 2.3, y: 1.8 },
          { kind: 'atte', at: [-30, 30], yaw: 2.4 },
          { kind: 'crates', at: [0, 4] },
          { kind: 'crates', at: [-8, 14] },
        ],
      },
      {
        id: 'command',
        name: 'The forward command post',
        at: [120, 330],
        r: 26,
        flat: { r: 20, edge: 14, game: true },
        about: 'Yoda’s command post on a ridge over the battle, the fight drawn in blue light on the holotable. Begun, the Clone War has.',
        lines: {
          xwing: [['luke', 'Master Yoda was here? Commanding clones?'], ['r2', '(A confirming beep, and a holo-flicker of a tiny green Jedi.)']],
          falcon: [['han', 'A tactical map. Nice. I never had one of those. Didn’t need one.']],
          cruiser: [['morty', 'That’s Yoda’s table, Rick!'], ['rick', 'Nine hundred years old and he fights a war off a hologram, Morty. Delegation.']],
        },
        // (the holotable 4 m in front of the hull)
        things: [{ kind: 'commandpost', at: [0, 0], yaw: 3.6 }, { kind: 'holotable', at: [-3.5, -7.2], yaw: 3.6 }],
      },
      {
        id: 'foundry',
        name: 'The droid foundry',
        // (the game's factory doors, geo_factoryentranceblast_01)
        at: [1, -342],
        r: 60,
        flat: { r: 50, edge: 24, game: true },
        about: 'Where the Geonosians stamp out battle droids by the million in furnace light: Anakin and Padmé nearly went through the presses, and Threepio’s head ended up on a droid’s body.',
        lines: {
          xwing: [['luke', 'A droid factory. Artoo, stay away from those conveyors.'], ['r2', '(A very, very firm beep.)']],
          falcon: [['han', 'So this is where all those droids come from. Somebody should shut this place down.'], ['chewie', '(An approving growl.)']],
          cruiser: [['rick', 'Mass production, Morty. They’re not even trying to make them good. Just many.'], ['morty', 'That’s every robot army, Rick.']],
          rv: [['walt', 'An assembly line. Efficient. Terrible quality control.'], ['jesse', 'Yo, they put the gold guy’s head on a robot. That’s messed up.']],
        },
        things: [
          { kind: 'foundry', at: [0, -6], yaw: 0.8, game: true },
          { kind: 'droideka', at: [14, 22], yaw: 0.8 },
        ],
      },
      {
        id: 'hangar',
        name: 'Count Dooku’s hangar',
        at: [300, -300],
        r: 40,
        flat: { r: 34, edge: 18, game: true },
        about: 'Dooku’s secret hangar, where Yoda caught up with him, and the old Count dropped a pillar on Obi-Wan and Anakin to get away in his solar sailer.',
        lines: {
          xwing: [['luke', 'Yoda fought here. Ben told me. Yoda, with a lightsaber!'], ['r2', '(An awed warble.)']],
          falcon: [['han', 'A guy with a lightsaber and a solar sail. Sounds like a nice life.']],
          cruiser: [['morty', 'Yoda did flips here, Rick! Backflips!'], ['rick', 'Nine hundred years old, Morty, and he still can’t keep his feet on the ground.']],
          rv: [['jesse', 'Yo, that’s a sail. A space sail. That’s so tight.'], ['walt', 'It’s a getaway car, Jesse. The most important thing a man can own.']],
        },
        things: [
          // (in the east face of the game's mesa: the place is on its slope,
          // 0 m at the top and -45 m on the plain within 40 m, and the hangar
          // stood across it buried to its roof, its mouth to the slope. Its
          // mouth is where the face meets the plain now, its back to the
          // rock, its pad out on the plain before it and the sailer on the pad)
          { kind: 'geohangar', at: [13.5, -22], yaw: Math.PI / 2, sink: 1 },
          // (the mesa it's cut into, where the flight's ground has none)
          { kind: 'geohive', at: [-16.5, -22], yaw: Math.PI / 2, scale: 0.3, sink: 1.2, game: true },
          { kind: 'solarsailer', at: [25.5, -22], yaw: 2.4, y: 1.6 },
        ],
      },
      {
        id: 'hive',
        name: 'The Stalgasin hive',
        at: [-40, -420],
        r: 60,
        about: 'The Geonosians’ hive, their spires of red rock rising out of the plain, honeycombed, buzzing with drones on their wings.',
        lines: {
          xwing: [['luke', 'It’s a hive. Like a sandwasp nest, but the size of a city.'], ['r2', '(A buzzy, nervous whistle.)']],
          falcon: [['han', 'Bugs. I hate bugs.'], ['chewie', '(A rumbling, uneasy growl.)']],
          cruiser: [['rick', 'Eusocial insectoids, Morty. One queen, a billion workers, zero unions.'], ['morty', 'They’re kind of looking at us, Rick.']],
        },
        things: [
          { kind: 'geohive', at: [-10, -75], yaw: 0.4, scale: 0.55, sink: 2.2, game: true },
          { kind: 'geohive', at: [70, 10], yaw: 2.2, scale: 0.28, sink: 1.1, game: true },
        ],
      },
      {
        id: 'coreships',
        name: 'The core ships',
        at: [470, -120],
        r: 70,
        flat: { r: 50, edge: 24, game: true },
        about: 'The Separatists’ great spherical starships, set down on the plain to load the droid army; when the battle turned, they lifted off and ran for space.',
        lines: {
          xwing: [['luke', 'Those spheres are the hearts of Trade Federation battleships. Big enough to carry an army.'], ['r2', '(A long, impressed whistle.)']],
          falcon: [['han', 'Now that’s a cargo hold.'], ['chewie', '(A thoughtful rumble.)']],
          cruiser: [['morty', 'Rick, it’s taking off! A whole ball the size of a stadium!'], ['rick', 'Big round target, Morty. The Republic’s about to learn some geometry.']],
          rv: [['jesse', 'Yo, the giant balls are leaving.'], ['walt', 'Jesse.']],
        },
        things: [
          // (the galaxy's own core ship model, set down on its legs; the built sphere if it won't load)
          { kind: 'coresphere', url: '/models/galaxy/coreship.glb', metres: 240, at: [240, 40], yaw: 0.2, model: false, solid: false },
          { kind: 'coresphere', at: [160, -240], yaw: 1.1, model: false, solid: false, opts: { rise: 4 } },
          { kind: 'droideka', at: [-10, 6], yaw: -1.6 },
          { kind: 'droideka', at: [-14, -4], yaw: -1.5, opts: { shield: true } },
        ],
      },
    ],
    things: [
      // the ring, across the sky
      { kind: 'skyring', at: [0, 0], abs: true, y: 0, solid: false, opts: { az: 0.3, el: 0.36, width: 0.06 } },
      // where you set down: a clone squad's forward post, a BARC speeder,
      // and a spider droid they brought down
      { kind: 'barc', at: [-24, -18], yaw: 1.4 },
      { kind: 'cratecube', at: [-18, 14], yaw: 0.5 },
      { kind: 'cratecube', at: [-16.7, 14.5], yaw: 1.3 },
      { kind: 'barrel', at: [-19.5, 16], yaw: 0.2 },
      { kind: 'lamp', at: [-14, 18], opts: { h: 4, light: '#ffd9a0' } },
      { kind: 'homingspider', at: [62, -38], yaw: 2.6, roll: 0.4, sink: 0.5, solid: { r: 3 } },
      { kind: 'wrecksmoke', at: [62, -38], solid: false, opts: { h: 16, r: 1.2 } },
      // AT-TEs out on the plain, and a third gunship coming in
      { kind: 'atte', at: [140, 60], yaw: 2.0 },
      { kind: 'laat', at: [80, 140], yaw: 2.2, y: 24, solid: false },
      // the hives along the horizon (and three nearer), too big to scatter:
      // the hive model (a mesa with its spires), scaled to each one's height
      { kind: 'geohive', at: [-620, 120], yaw: 1.74, scale: 1.07, sink: 4.3, solid: false },
      { kind: 'geohive', at: [-560, -420], yaw: 3.04, scale: 0.8, sink: 3.2, solid: false },
      { kind: 'geohive', at: [380, 560], yaw: 4.34, scale: 0.93, sink: 3.7, solid: false },
      { kind: 'geohive', at: [650, 300], yaw: 5.64, scale: 0.73, sink: 2.9, solid: false },
      { kind: 'geohive', at: [-200, 640], yaw: 0.66, scale: 0.87, sink: 3.5, solid: false },
      { kind: 'geohive', at: [180, -640], yaw: 1.96, scale: 1, sink: 4, solid: false },
      { kind: 'geohive', at: [-120, 140], yaw: 3.26, scale: 0.3, sink: 1.2, game: true },
      { kind: 'geohive', at: [140, -120], yaw: 4.56, scale: 0.25, sink: 1, game: true },
      { kind: 'geohive', at: [-160, -60], yaw: 5.86, scale: 0.35, sink: 1.4, game: true },
    ],
    scatter: [
      // (the game's level stands its own spires and rock: these are the flight's)
      { kind: 'spire', n: 110, within: [70, 900], scale: [0.35, 1.2], stretch: [0.7, 1.4], game: true },
      { kind: 'spire', n: 90, within: [50, 600], scale: [0.2, 0.6], opts: { seed: 5, color: '#9a5a38' }, game: true },
      // (the plain's red boulders and stones, wearing the red rock scan)
      { kind: 'rock', n: 240, within: [16, 580], scale: [0.6, 3], opts: { color: '#94583a', sharp: 0.55, to: 'redrock' } },
      { kind: 'rock', n: 120, within: [12, 300], scale: [0.3, 1.1], opts: { seed: 9, color: '#a0623e', sharp: 0.4, to: 'redrock' } },
      { kind: 'stones', n: 500, within: [6, 420], scale: [0.25, 0.7], solid: false, opts: { color: '#a0623e', to: 'redrock' } },
    ],
    life: [
      { kind: 'geonosian', n: 8, at: [-250, 190], spread: 30, roam: 16, speed: 1.2, name: 'Geonosian', says: ['(A dry, clicking chatter.)', '(It buzzes its wings and points you back toward the gate.)', '(Clicks, a hiss, and something like a laugh.)'] },
      { kind: 'geonosian', n: 1, at: [-262, 220], still: true, scale: 1.1, name: 'Poggle the Lesser', says: ['(The Archduke clicks a command. Somewhere, the crowd roars.)', '(He gestures at the pillars, and then at you, and then at the pillars again.)'] },
      { kind: 'acklay', n: 1, at: [-262, 196], roam: 22, speed: 1.6, r: 2 },
      // (and the other two beasts they let out for the three at the pillars)
      { kind: 'nexu', n: 1, at: [-250, 186], roam: 20, speed: 2.2, r: 1.2 },
      { kind: 'reek', n: 1, at: [-274, 206], roam: 18, speed: 1.3, r: 1.8 },
      { kind: 'jedi', n: 2, at: [-256, 202], spread: 6, roam: 8, speed: 1.0, name: 'Jedi', says: ['This party’s over.', 'Hold on. This whole operation’s about to get a lot more interesting.', 'I’ve a bad feeling about this.'] },
      { kind: 'geonosian', n: 6, path: [[-80, -360], [10, -400], [-10, -435], [-100, -430]], y: 18, speed: 5, name: 'Geonosian drone', says: ['(A buzzing dive past your head.)'] },
      // (`level`: on the canyon's floor, not the rock over it: with none, a
      // person is stood on the highest thing the game's level has there)
      { kind: 'geonosian', n: 4, at: [11, -322], level: 6, spread: 24, roam: 14, speed: 1.1, name: 'Geonosian worker', says: ['(It clicks irritably and hauls a droid torso past you.)', '(Click. Click-click. Back to work.)'] },
      { kind: 'c3po', n: 1, at: [19, -318], still: true, name: 'C-3PO', says: ['Oh, this is such a drag.', 'Die, Jedi dogs! …Oh, what did I say?', 'I’m terribly sorry about all this.', 'Machines making machines. How perverse.'] },
      { kind: 'clonephase1', n: 4, at: [-20, 10], level: 3, spread: 5, still: true, face: -0.6, name: 'Clone trooper', says: ['Forward post, sir. The droids pulled back to the spires.', 'First day of the war, and we’re already winning.', 'Gunships inbound. Keep clear of the pad.'] },
      { kind: 'dwarfspider', n: 2, path: [[40, 50], [70, 40], [84, 60], [60, 76]], speed: 0.9, r: 1.0, name: 'Dwarf spider droid', says: ['(It clicks. Its cannon finds you, then loses interest.)'] },
      // (on the easy ground below the wreck: 20 m north of it the knoll climbs 30 m in 20)
      { kind: 'battledroid', n: 4, at: [54, -42], level: 18, spread: 8, roam: 6, speed: 1.2, name: 'Battle droid', says: ['Roger, roger.', 'The spider droid is… down. Uh-oh.', 'Fall back! Fall back!'] },
      { kind: 'clone', n: 10, at: [256, 176], spread: 36, roam: 14, speed: 1.6, name: 'Clone trooper', says: ['Move up! Move up!', 'Gunship coming in, keep your heads down!', 'Sir, the droids are pulling back to the core ships.', 'Watch the spider droids!'] },
      { kind: 'clone', n: 3, at: [117.8, 319.9], spread: 4, roam: 3, speed: 1, name: 'Clone commander', says: ['Master Yoda, all forward positions are advancing.', 'Target the core ships, sir?', 'Concentrate all fire on the nearest starship.'] },
      { kind: 'yoda', n: 1, id: 'yoda', quest: 'coreships', at: [113.6, 322.6], still: true, r: 0.3, name: 'Yoda', says: ['Concentrate all fire on the nearest starship.', 'Around the survivors a perimeter create.', 'Begun, the Clone War has.', 'Victory? Victory, you say? Not victory.'] },
      { kind: 'battledroid', n: 10, path: [[420, -60], [380, -10], [330, 30], [380, -100], [440, -140]], speed: 1.4, name: 'Battle droid', says: ['Roger, roger.', 'Retreat! Retreat! To the core ships!', 'Uh-oh.'] },
      { kind: 'superdroid', n: 4, at: [430, -110], spread: 20, roam: 12, speed: 1.0, name: 'Super battle droid', says: ['(It raises a wrist blaster and stomps past.)', 'Halt. Identify.'] },
      { kind: 'atte', n: 2, path: [[200, 260], [340, 120], [300, 40], [160, 180]], speed: 2.2, r: 5, solid: false },
      { kind: 'dooku', n: 1, at: [306, -296], roam: 6, speed: 0.8, name: 'Count Dooku', says: ['Master Kenobi, you disappoint me. Yoda holds you in such high esteem.', 'I have become more powerful than any Jedi.', 'This is just the beginning.'] },
    ],
    rides: [
      { kind: 'speederbike', at: [290, -282], yaw: 2.4 },
      { kind: 'speederbike', at: [18, -14], yaw: 2.0 },
    ],
    flyovers: [
      { kind: 'acclamator', n: 1, metres: 752, alt: 380, speed: 45, every: 90 },
      { kind: 'coreship', n: 1, metres: 600, alt: 500, speed: 30, every: 120 },
      { kind: 'delta7', n: 2, metres: 8, alt: 90, speed: 130, every: 60 },
      { kind: 'vulture', n: 3, metres: 7, alt: 70, speed: 140, every: 60 },
    ],
    skyships: [{ kind: 'acclamator', metres: 752, at: [-1400, 760, 2200], yaw: 2.6 }],
  },
};

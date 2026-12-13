// Coruscant, from the ground: the Federal District's platform, the Jedi
// Temple and its Processional Way, the Senate, 500 Republica, Dex's Diner,
// the Outlander Club and the Works, with the skylanes between. (sites/
// index.js has what a site is; core.js has the rest of the core worlds.)

import { span, tower } from './core';

// a walk along a skybridge from platform a to platform b, out on one side
// and back on the other (`side` metres off its middle), from `s0` to `s1`
// metres out from a: the people keep to the deck, with nothing under them
// either side of it
export const lane = (a, b, s0, s1, side = 1.2) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const at = (s, k) => [a[0] + u[0] * s + u[1] * k, a[1] + u[1] * s - u[0] * k];
  return [at(s0, side), at(s1, side), at(s1, -side), at(s0, -side)];
};

// where the Processional Way's statues stand, either side of its bridge
const WAY = [60, 100, 140, 180, 220].flatMap((z) => [[-17, z], [17, z]]);

export const SITE = {
  // the look (look.js): violet shade, the sunset's amber at the horizon and
  // the blue overhead, towers melting into the haze by distance
  look: { shadow: '#5a4a7a', edge: [0.12, 0.8], fogBelow: 0.7, halo: '#ff9a50' },
  place: 'The Federal District',
  line: 'A city to the edge of the world, and down further than anyone’s been.',
  sky: {
    zenith: '#26335e',
    horizon: '#f2a46a',
    haze: 0.95,
    hazeColor: '#f7b47c',
    below: '#6a4a52',
    suns: [{ az: -1.9, el: 0.07, color: '#ffb072', size: 0.03, glow: 1.7 }],
    clouds: { cover: 0.22, color: '#f6c49c', shade: '#6e5674', scale: 0.45, speed: 0.004, sharp: 1.5 },
    stars: 0.25,
    bodies: [
      { az: 0.9, el: 0.42, size: 0.016, color: '#d8d0c8', color2: '#b8aca0' },
      { az: 1.2, el: 0.3, size: 0.008, color: '#e0d8d0' },
    ],
  },
  fog: { color: '#c88c72', density: 0.0016 },
  light: { sun: 2.4, sky: '#8a92c4', ground: '#6a4a48', ambient: 0.9 },
  ground: {
    seed: 5,
    layers: [{ type: 'level', height: -330 }],
    palette: { low: '#4a3a3e', high: '#4a3a3e', rock: '#3a2e30', hLow: -340, hHigh: -320, grain: 0.2 },
  },
  fall: -40,
  // (no free roam: the ground is the city's floor, 330 m under the platforms,
  // and a camp or a wreck laid on it is one nobody can walk to)
  roam: false,
  dust: '#b8a8a0',
  edge: 'More city. All the way round the planet, and all the way down. Better turn back before you get lost on level 1313.',
  lines: {
    out: {
      xwing: [['luke', 'Coruscant. The whole planet is one city, Artoo. I didn’t think it’d be this… big.'], ['r2', '(A nervous warble about the long drop.)']],
      falcon: [['han', 'Imperial Center. Or whatever they call it now. Watch your pockets, Chewie.'], ['chewie', '(A low, wary growl.)']],
      cruiser: [['rick', 'An ecumenopolis, Morty. One city, one planet, a trillion people and not one decent parking spot.'], ['morty', 'Rick, I can’t see the ground. Where’s the ground?']],
      rv: [['jesse', 'Yo, Mr. White, it’s like, all city. Where do people even cook?'], ['walt', 'Down there, Jesse. Where nobody looks.']],
    },
  },
  land: { at: [0, 0], yaw: 0.6 },
  places: [
    {
      id: 'temple',
      name: 'The Jedi Temple',
      at: [0, 400],
      r: 125,
      about: 'Home of the Jedi Order for a thousand generations: a ziggurat of pale stone under five spires, the High Council meeting in the tallest. Until the night of Order 66.',
      lines: {
        xwing: [['luke', 'The Jedi Temple. Ben trained here, Artoo. And my father.'], ['r2', '(A long, sad, low whistle.)']],
        falcon: [['han', 'So this is where they kept all the Jedi. Huh. Bigger than I figured, for a bunch of hokey religion.'], ['chewie', '(A respectful rumble.)']],
        cruiser: [['morty', 'Rick, it’s the Jedi Temple! Can we go in?'], ['rick', 'It’s a monastery for space wizards, Morty. Ten thousand years and they never put in an elevator.']],
        rv: [['jesse', 'Yo, that’s where the Jedi live. Like, the actual Jedi.'], ['walt', 'Lived, Jesse. Something happened here.']],
      },
      things: [
        { kind: 'jeditemple', at: [0, 32], yaw: Math.PI, abs: true, y: 0, solid: { box: [100, 100] } },
        { kind: 'plinth', at: [0, 32], abs: true, y: 0, solid: false, opts: { w: 196, d: 196 } },
      ],
    },
    {
      id: 'processional',
      name: 'The Processional Way',
      at: [0, 150],
      r: 36,
      about: 'The avenue of statues to the Temple’s doors, Jedi of old standing over it. On the night of Order 66, Anakin Skywalker marched the 501st up it.',
      lines: {
        xwing: [['luke', 'Jedi, all the way up. I wonder if Ben’s master is one of them.'], ['r2', '(A quiet beep. Artoo saw that night, from Padmé’s window.)']],
        falcon: [['han', 'Nice statues. Bet nobody’s dusted ’em in twenty years.']],
        cruiser: [['rick', 'Statues of dead wizards lining the road to a building full of dead wizards, Morty. Subtle.'], ['morty', 'You’re really a buzzkill today, Rick.']],
      },
      things: [],
    },
    {
      id: 'senate',
      name: 'The Galactic Senate',
      at: [400, 40],
      r: 100,
      about: 'The Senate Rotunda, a dome as big as a city, where a thousand worlds argued, and where liberty died, with thunderous applause.',
      lines: {
        xwing: [['luke', 'The Senate. The Emperor dissolved it. Leia sat in it, though, when she was a senator.'], ['r2', '(An indignant squawk at the Emperor’s name.)']],
        falcon: [['han', 'Politicians. Give me a Hutt any day: at least you know where you stand.']],
        cruiser: [['morty', 'That’s where the Emperor took over, Rick. They all clapped!'], ['rick', 'A thousand senators cheered for a dictator, Morty. That’s the most realistic thing in the franchise.']],
        rv: [['walt', 'A man can say anything in a room like that, if they’re afraid enough.'], ['jesse', 'Yo, that’s dark, Mr. White.']],
      },
      things: [
        { kind: 'deck', at: [-60, 0], abs: true, y: 0, opts: { hw: 50, hd: 40 } },
        // (the Rotunda's drum, 56 m from its middle, against the plaza's far
        // edge: it stood 24 m off across open air, on a column of its own)
        { kind: 'senate', at: [46, 0], abs: true, y: 0, solid: { r: 56 } },
        { kind: 'plinth', at: [46, 0], abs: true, y: 0, solid: false, opts: { w: 112, round: true } },
        // repulsorpods parked on the plaza, as senators leave them
        { kind: 'senatepod', at: [-34, -20], abs: true, y: 0.6, yaw: 0.4 },
        { kind: 'senatepod', at: [-24, -25], abs: true, y: 0.6, yaw: -0.3 },
        { kind: 'senatepod', at: [-15, -17], abs: true, y: 0.6, yaw: 0.9 },
        { kind: 'statue', at: [-96, 34], abs: true, y: 0, yaw: Math.PI },
        { kind: 'statue', at: [-66, 34], abs: true, y: 0, yaw: Math.PI },
        { kind: 'statue', at: [-36, 34], abs: true, y: 0, yaw: Math.PI },
        { kind: 'statue', at: [-96, -34], abs: true, y: 0 },
        { kind: 'statue', at: [-66, -34], abs: true, y: 0 },
        { kind: 'statue', at: [-36, -34], abs: true, y: 0 },
      ],
    },
    {
      id: 'republica',
      name: '500 Republica',
      at: [-308, 65],
      r: 26,
      about: 'The tallest of the Senate’s apartment towers: Senator Amidala lived at the top. Assassins sent kouhuns to her bed here, and Anakin went out the window after the droid.',
      lines: {
        xwing: [['luke', 'This was my mother’s home? Artoo, you’ve been here before, haven’t you?'], ['r2', '(A soft, sad whistle, and a bleep of yes.)']],
        falcon: [['han', 'Senator’s penthouse. Swanky. I’d steal the furniture, but it’d never fit in the Falcon.']],
        cruiser: [['morty', 'Rick, Anakin jumped out of this window. Onto a flying droid.'], ['rick', 'And then he married her, Morty. Real “guy who jumps out of windows” energy.']],
      },
      // (the tower's model stands on the platforms' level, 48 to 53 m from
      // its middle to its wall there and nothing in the file below it or out
      // from it: a column of the city under it, as the Temple and the Senate
      // have, and the Senator's veranda a deck of its own against its wall,
      // where the bridge comes in)
      things: [
        { kind: 'republica', at: [-61.1, 13], yaw: 1.78, abs: true, y: 0, solid: { r: 49 } },
        { kind: 'plinth', at: [-61.1, 13], abs: true, y: 0, solid: false, opts: { w: 98, round: true } },
        { kind: 'cplatform', at: [-0.5, 0], abs: true, y: 0, opts: { r: 15.6, depth: 12, light: '#9ad8ff', color: '#bdb6a8' } },
      ],
    },
    {
      id: 'dex',
      name: 'Dex’s Diner',
      at: [-150, -270],
      r: 26,
      about: 'Dexter Jettster’s diner in CoCo Town, where Obi-Wan came with a strange dart: a Kamino saberdart, said Dex, from a planet the Jedi Archives didn’t have.',
      lines: {
        xwing: [['luke', 'A diner! Artoo, I could really go for something that isn’t a ration bar.'], ['r2', '(A grumpy beep: the sign says no droids.)']],
        falcon: [['han', 'Now this is my kind of place. Grease, caf and nobody asking questions.'], ['chewie', '(A hungry rumble.)']],
        cruiser: [['rick', 'Finally, Morty! A 1950s diner run by a four-armed alien. The one constant in the multiverse.'], ['morty', 'Do you think they do milkshakes?']],
        rv: [['jesse', 'Yo, a diner! Do you think they have, like, space pancakes?'], ['walt', 'Order something cheap. We’re not here to eat.']],
      },
      things: [
        { kind: 'cplatform', at: [0, 0], abs: true, y: 0, opts: { r: 24, light: '#ffb070' } },
        { kind: 'dexdiner', at: [0, 4], yaw: 0.6, abs: true, y: 0.3 },
        { kind: 'airspeeder', at: [-12, -8], yaw: 2.3, abs: true, y: 0.3 },
        { kind: 'lamp', at: [12, -10], abs: true, y: 0.3, opts: { h: 4, light: '#ffb070' } },
      ],
    },
    {
      id: 'club',
      name: 'The Outlander Club',
      at: [200, -290],
      r: 26,
      about: 'A gambling club in the Uscru entertainment district, all neon and noise: where Obi-Wan cornered the changeling Zam Wesell, and turned down some death sticks.',
      lines: {
        xwing: [['luke', 'Ben said never to go into places like this. I think. Stay close, Artoo.'], ['r2', '(A nervous little burble.)']],
        falcon: [['han', 'Uscru. I know a guy in there owes me money. Let’s not go in.'], ['chewie', '(A knowing growl.)']],
        cruiser: [['morty', 'Rick, a guy in there tried to sell me death sticks.'], ['rick', 'You don’t want to buy death sticks, Morty. You want to go home and rethink your life.']],
        rv: [['jesse', 'Death sticks, yo? Are they… is it like, a pyramid thing?'], ['walt', 'Jesse. Go home and rethink your life.']],
      },
      things: [
        { kind: 'cplatform', at: [0, 0], abs: true, y: 0, opts: { r: 24, light: '#ff6ad0' } },
        // (solid over the model's own walls, 24 m by 9: the built club's
        // 16 m depth left a wall of air 3.5 m out from its front)
        { kind: 'club', at: [0, 8], yaw: Math.PI + 0.6, abs: true, y: 0, solid: { box: [12, 4.4] } },
        { kind: 'airspeeder', at: [10, -10], yaw: -0.5, abs: true, y: 0.3, opts: { color: '#c8c8cc' } },
      ],
    },
    {
      id: 'works',
      name: 'The Works',
      at: [-430, -250],
      r: 38,
      about: 'A dead industrial district of rusting cranes and empty factories. Darth Sidious met his apprentices here, out of sight of the Jedi just across the skyline.',
      lines: {
        xwing: [['luke', 'I don’t like this place, Artoo. Something… cold happened here.'], ['r2', '(A frightened, falling whistle.)']],
        falcon: [['han', 'Abandoned factories. Perfect place for a deal. Or an ambush.'], ['chewie', '(A tense growl.)']],
        cruiser: [['rick', 'Every Sith Lord needs a creepy warehouse, Morty. It’s in the bylaws.'], ['morty', 'Can we not be in the creepy warehouse, Rick?']],
      },
      things: [
        { kind: 'cplatform', at: [0, 0], abs: true, y: 0, opts: { r: 36, light: '#ff8a4a', color: '#7a6a5c' } },
        { kind: 'works', at: [0, 0], yaw: 0.4, abs: true, y: 0.3 },
        // (the Republic's cargo left on the platform, the game's)
        { kind: 'repcontainer', model: 'game:objects/props/objectsets/_galacticrepublic/container_01/container_01_l_mesh', at: [-22, 18], yaw: 1.1, abs: true, y: 0.3 },
        { kind: 'repcrate', model: 'game:objects/props/objectsets/_galacticrepublic/crate_02_s/crate_02_s_mesh', at: [-16, 24], yaw: 0.5, abs: true, y: 0.3 },
        // (smoke off its two stacks)
        { kind: 'smoke', at: [18.6, 3.0], abs: true, y: 34.6, solid: false, opts: { h: 80, n: 9, color: '#2e2624' } },
        { kind: 'smoke', at: [19.2, -6.0], abs: true, y: 26.6, solid: false, opts: { h: 70, n: 8, color: '#2e2624' } },
      ],
    },
  ],
  things: [
    // where you land, and the bridges out
    { kind: 'cplatform', at: [0, 0], abs: true, y: 0, opts: { r: 30 } },
    // (the Temple's plaza, in under the ziggurat's foot at z 332: it stopped
    // 2 m short of it, a slot the width of the plaza to fall down)
    { kind: 'deck', at: [0, 292], abs: true, y: 0, opts: { hw: 60, hd: 42 } },
    span([0, 0], [0, 290], 30, 40, 16),
    span([0, 0], [340, 40], 30, 50.4, 7),
    span([0, 0], [-308.5, 65.4], 30, 15.6, 6),
    span([0, 0], [-150, -270], 30, 24, 6),
    span([0, 0], [200, -290], 30, 24, 6),
    span([-150, -270], [-430, -250], 24, 36, 6),
    // Anakin's airspeeder, by your ship, and the platform's clutter: cargo
    // waiting for a lift, a lamp over it
    { kind: 'cratecube', at: [-18, -10], yaw: 0.4, abs: true, y: 0 },
    { kind: 'cratecube', at: [-16.6, -9.4], yaw: 1.2, abs: true, y: 0 },
    { kind: 'empirecrate', at: [-19, -13], yaw: 2.1, abs: true, y: 0 },
    { kind: 'cooler', at: [-15, -12], yaw: 0.8, abs: true, y: 0 },
    { kind: 'lamp', at: [-22, -6], abs: true, y: 0, opts: { h: 5, light: '#ffd9a0' } },
    { kind: 'lamp', at: [22, 10], abs: true, y: 0, opts: { h: 5, light: '#ffd9a0' } },
    // the skylanes
    { kind: 'airlane', at: [0, 60], yaw: Math.PI / 2, abs: true, y: 40, solid: false, opts: { len: 1700, n: 30, seed: 1 } },
    { kind: 'airlane', at: [110, 0], yaw: 0, abs: true, y: -45, solid: false, opts: { len: 1700, n: 30, seed: 2 } },
    { kind: 'airlane', at: [-60, -100], yaw: 0.8, abs: true, y: 85, solid: false, opts: { len: 1700, n: 26, seed: 3, speed: 40 } },
    { kind: 'airlane', at: [0, -170], yaw: Math.PI / 2, abs: true, y: -90, solid: false, opts: { len: 1700, n: 30, seed: 4 } },
    { kind: 'airlane', at: [-200, 150], yaw: -0.6, abs: true, y: 22, solid: false, opts: { len: 1500, n: 24, seed: 5, speed: 28 } },
    { kind: 'airlane', at: [300, 200], yaw: 0.3, abs: true, y: 140, solid: false, opts: { len: 1700, n: 24, seed: 6, speed: 46 } },
    // the towers nearest, rising past you: Galactic City's own first
    { kind: 'corutower', at: [-120, 170], abs: true, y: -140, yaw: 0.4, scale: 1.7, solid: false, windows: true },
    { kind: 'corutower', at: [130, 170], abs: true, y: -170, yaw: 2.3, scale: 1.9, solid: false, windows: true },
    { kind: 'corutower', at: [-300, -120], abs: true, y: -120, yaw: 1.1, scale: 1.6, solid: false, windows: true },
    { kind: 'corutower', at: [330, -160], abs: true, y: -150, yaw: 3.0, scale: 1.5, solid: false, windows: true },
    { kind: 'corutower', at: [-250, 250], abs: true, y: -200, yaw: 0.9, scale: 2.1, solid: false, windows: true },
    { kind: 'corutower', at: [560, 250], abs: true, y: -180, yaw: 2.7, scale: 2.0, solid: false, windows: true },
    tower([-210, -70], 1, 380, 30),
    tower([190, -110], 2, 440),
    tower([60, -210], 1, 300, 28),
    tower([-60, -400], 3, 480),
    tower([260, 220], 0, 500),
    tower([420, -320], 1, 460, 34),
    tower([-470, 60], 3, 440),
    tower([-560, -380], 0, 520),
    tower([150, 520], 2, 560),
    tower([-200, 470], 1, 480, 32),
    tower([540, -120], 2, 470),
    tower([20, -560], 0, 500),
  ],
  scatter: [
    // the statues along the Processional Way (the Jedi of old, the audit
    // lane's model, its pedestal's top a little over the deck; a column
    // under each down to the city, which the model hasn't): two rows, so the
    // ten statues and their ten columns are four draws, not thirty (`sink`:
    // up from the city's floor, 330 m under the platforms, to 6 m under them)
    { kind: 'statue', items: WAY.map(([x, z]) => ({ at: [x, z], yaw: x < 0 ? Math.PI / 2 : -Math.PI / 2 })), sink: -324, solid: 2.5, opts: { h: 26, drop: 200, style: 'jedi' } },
    { kind: 'plinth', items: WAY.map((at) => ({ at })), sink: -324, solid: false, opts: { w: 11, round: true, depth: 200 } },
    { kind: 'skyscraper', n: 70, within: [640, 2600], scale: [1, 1.6], stretch: [1.3, 2.5], solid: false, opts: { style: 0, seed: 3 } },
    { kind: 'skyscraper', n: 60, within: [640, 2600], scale: [1, 1.6], stretch: [1.3, 2.4], solid: false, opts: { style: 1, seed: 4 } },
    { kind: 'skyscraper', n: 60, within: [640, 2600], scale: [1, 1.6], stretch: [1.3, 2.6], solid: false, opts: { style: 2, seed: 5 } },
    { kind: 'skyscraper', n: 60, within: [640, 2600], scale: [1, 1.6], stretch: [1.3, 2.5], solid: false, opts: { style: 3, seed: 6 } },
    { kind: 'skyscraper', n: 40, within: [60, 620], scale: [0.7, 1.1], stretch: [0.6, 1.25], solid: false, opts: { style: 0, seed: 7 } },
    { kind: 'skyscraper', n: 40, within: [60, 620], scale: [0.7, 1.1], stretch: [0.6, 1.25], solid: false, opts: { style: 1, seed: 8 } },
    { kind: 'skyscraper', n: 40, within: [60, 620], scale: [0.7, 1.1], stretch: [0.6, 1.25], solid: false, opts: { style: 3, seed: 9 } },
  ],
  // where the people go (needs.js): the commuters between the diner (a drink
  // out front), the landing and the lanes
  wants: [
    { id: 'dexfront', kind: 'food', at: [-148, -257.7], slots: 3, clip: 'drink', pause: 10 },
    { id: 'cocoview', kind: 'view', at: [-160, -254], pause: 8 },
    // (on the platform, by the airspeeder: it was out on the bridge, and
    // the straight way to it left the platform's rim for open air)
    { id: 'landing', kind: 'transit', at: [12, -20], pause: 5 },
    { id: 'lane', kind: 'view', at: [0, 150], pause: 6 },
    { id: 'senatesteps', kind: 'view', at: [300, 40], pause: 8 },
  ],
  life: [
    { kind: 'jedi', n: 5, at: [0, 290], spread: 24, roam: 10, speed: 1.0, name: 'Jedi Knight', says: ['May the Force be with you.', 'The Council is in session. Even the Masters are worried.', 'Clouded, the future is. Even here.', 'The Archives are open to all Jedi. If an item does not appear in our records, it does not exist.'] },
    { kind: 'yoda', n: 1, at: [8, 300], roam: 6, speed: 0.6, r: 0.3, name: 'Yoda', says: { when: { done: ['order66'] }, lines: ['Into exile, I must go. Failed, I have.', 'Not if anything to say about it, I have.'], else: ['Begun, the Clone War has.', 'Clouded, this boy’s future is.', 'Do, or do not. There is no try.', 'Lost a planet, Master Obi-Wan has. How embarrassing.'] } },
    { kind: 'clone', n: 4, path: [[-5, 40], [-5, 245], [5, 245], [5, 40]], speed: 1.5, name: 'Clone trooper', says: ['Sir.', 'Yes, sir.', 'Move along. The Temple is closed.', 'Execute Order Sixty-Six.'] },
    { kind: 'senateguard', n: 4, at: [320, 40], spread: 24, roam: 5, speed: 0.6, r: 0.5, name: 'Senate Guard', says: ['(The guard says nothing. The helmet tilts, very slightly, toward the way out.)', 'The Senate is in session. State your business.'] },
    { kind: 'villager', n: 1, at: [330, 30], roam: 8, speed: 0.8, name: 'Padmé Amidala', says: { when: { side: 'separatists' }, lines: ['A Separatist, here? The Senate is in session. Mind what you say.', 'I truly believe that the Republic is worth fighting for.'], else: ['So this is how liberty dies. With thunderous applause.', 'I truly believe that the Republic is worth fighting for.', 'Aggressive negotiations? What’s that?'] } },
    { kind: 'villager', n: 5, path: lane([0, 0], [340, 40], 26, 300), speed: 1.2, name: 'Senate aide', says: ['The Chancellor has emergency powers now. Just until the crisis is over, they say.', 'The Military Creation Act vote is today. Everyone’s nervous.', 'I’m late, I’m late: the Senator from Alderaan is waiting.'] },
    { kind: 'villager', n: 3, path: lane([0, 0], [-150, -270], 26, 290), speed: 1.1, name: 'Coruscanti', says: ['Don’t look down. Seriously, don’t.', 'Dex does the best nuna legs this side of the Federal District.', 'Mind the skylanes. Some of those drivers are maniacs.'] },
    { kind: 'c3po', n: 1, at: [-306, 70], still: true, r: 0.4, name: 'C-3PO', says: { when: { era: 'clone' }, lines: ['Oh, Master Anakin! I’m so glad you’re back. Mistress Padmé has been terribly worried.', 'I do believe the Senator’s apartment is the finest view on Coruscant. Not that I would know what to do with a view.', 'Don’t go too near the edge! It’s a long way down.'], else: ['Oh, my. I don’t believe I’ve been here since the Republic. It has not improved.', 'Don’t go too near the edge! It’s a long way down.'] } },
    { kind: 'kenobi', id: 'kenobi', at: [20, -6], still: true, face: -2.2, name: 'Obi-Wan Kenobi', named: true, quest: 'speederchase', says: ['Anakin, how many times have I told you to stay away from power couplings?', 'I hate flying.', 'Why do I get the feeling you’re going to be the death of me?'] },
    { kind: 'droid', n: 2, at: [6, 10], spread: 8, roam: 8, speed: 0.8, name: 'Astromech', says: ['(A busy, beeping hurry: it has somewhere to be.)'] },
    { kind: 'mousedroid', n: 2, at: [-8, 6], spread: 8, roam: 8, speed: 1.6, r: 0.2, solid: false },
    { kind: 'clone', n: 2, at: [-12, -4], spread: 4, still: true, face: 0.6, name: 'Coruscant Guard', says: ['Platform’s clear, sir.', 'The Temple is that way. Mind the drop.'] },
    // (CoCo Town's own, between the diner's front and the platform's rail)
    { kind: 'villager', n: 2, at: [-154, -255], spread: 3, roam: 4, speed: 0.9, needs: ['food', 'view'], name: 'CoCo Town local', says: ['Dex’s nuna legs. Worth the walk across.', 'You can see the Temple from here, when the lanes are clear.', 'No droids inside. Dex’s rule, not mine.'] },
    { kind: 'villager', n: 3, at: [8, 14], spread: 6, roam: 6, speed: 1.0, needs: ['food', 'transit', 'view'], fears: ['clone'], name: 'Commuter', says: ['Skylane’s backed up to the 500 block again.', 'Don’t look down. I never look down.', 'Dex’s is that way, if you’re hungry.'] },
  ],
  // what you can ride: Anakin's airspeeder, by the ship
  rides: [{ kind: 'airspeeder', at: [16, -14], yaw: 0.9 }],

  // ── The places you go into ──
  zones: [
    {
      id: 'dex',
      name: 'Dex’s Diner',
      // (at the diner's own door, the arch at the west end of its front:
      // the old spot was 3 m inside its wall, reached only pressed against it)
      door: { at: [-151.8, -256.4], r: 2.6, prompt: 'Go into Dex’s' },
      back: [-150.5, -254.6],
      inside: {
        build: 'dexinside',
        spawn: [0, 3.6],
        yaw: Math.PI,
        exit: { at: [0, 4.8], r: 1.4 },
        bounds: [7.5, 5, 3.6],
        rooms: [[0, 0, 7.5, 5, 0, 3.6]],
        light: { sky: '#e0c8a8', ground: '#4a3a2c', ambient: 0.7, fog: '#2a2018', density: 0.014 },
        lamps: [[-3, 3.2, -1, '#ffb070', 30, 12], [3, 3.2, -1, '#ffb070', 30, 12], [0, 3.2, 3, '#ffd0a0', 18, 10], [6, 2.4, 0, '#ffb070', 14, 8]],
      },
      life: [
        { kind: 'dex', id: 'dex', at: [0, -3.3], still: true, face: 0, r: 0.8, reach: 5, name: 'Dexter Jettster', named: true, quest: 'dart', says: { when: { side: 'republic' }, lines: ['Hey, old buddy! Take a seat, I’ll be right with you.', 'Those Kaminoans keep to themselves. They’re cloners. Damn good ones, too.', 'You’re with the Republic, huh? Then you’re paying. Jedi never do.'], else: { when: { side: 'separatists' }, lines: ['Hey, old buddy! Take a seat, I’ll be right with you.', 'Separatist, huh? I don’t care who you’re with, long as you tip.', 'Those Kaminoans keep to themselves. They’re cloners. Damn good ones, too.'], else: ['Hey, old buddy! Take a seat, I’ll be right with you.', 'Those Kaminoans keep to themselves. They’re cloners. Damn good ones, too.', 'I’d expect better from you Jedi. You oughta be able to tell the difference between knowledge and wisdom.'] } } },
        { kind: 'wa7', path: [[-4.5, -3.3], [4.5, -3.3]], speed: 1.4, pause: 2, solid: false, name: 'WA-7', says: ['Whaddya want?', 'Dex says it’s on the house. Dex is lying.', '(She rolls off with a tray of jawa juice.)'] },
        { kind: 'villager', at: [6.4, -2.6], still: true, face: -Math.PI / 2, name: 'A diner', says: ['Nuna legs. Get the nuna legs.', 'Jedi come in here, you know. Dex knows everybody.'] },
        { kind: 'clone', at: [6.4, 3.7], still: true, face: -Math.PI / 2, name: 'An off-duty clone', says: ['Best caf in CoCo Town. Don’t tell the Commander.'] },
        { kind: 'villager', at: [-2.4, -1.2], still: true, face: Math.PI, name: 'A Besalisk regular', says: ['(He’s got four arms and a plate for each.)'] },
      ],
    },
    {
      id: 'club',
      name: 'the Outlander Club',
      music: 'cantina',
      // (at the round portal in the club's front)
      door: { at: [200.7, -289.6], r: 2.8, prompt: 'Go into the Outlander Club' },
      back: [199.5, -291.4],
      inside: {
        build: 'clubinside',
        spawn: [0, 5.2],
        yaw: Math.PI,
        exit: { at: [0, 6.3], r: 1.4 },
        bounds: [9.5, 6.5, 4.6],
        rooms: [[0, 0, 9.5, 6.5, 0, 4.6]],
        light: { sky: '#6a3a8a', ground: '#101018', ambient: 0.5, fog: '#0c0810', density: 0.02 },
        lamps: [[-6, 3.4, 0, '#ff6ad0', 30, 14], [6, 3.4, 0, '#6ad0ff', 30, 14], [1, 3.6, -4, '#9a5aff', 22, 10], [0, 2.8, 4, '#ff8ad0', 16, 9]],
      },
      things: [
        { kind: 'dejarik', at: [2.5, 1.5], yaw: 0.4 },
        { kind: 'dejarik', at: [-2.5, 2.5], yaw: -0.6 },
      ],
      life: [
        { kind: 'villager', id: 'elan', at: [-6.2, 1.4], still: true, face: Math.PI / 2, name: 'Elan Sleazebaggano', named: true, says: { when: { hero: 'luke' }, lines: ['You wanna buy some death sticks?', '(You don’t want to sell me death sticks.) …I don’t want to sell you death sticks.', '(You want to go home and rethink your life.) …I want to go home and rethink my life.'], else: ['You wanna buy some death sticks?', 'Best price in the Uscru district. Don’t tell the Guard.', '(He looks at you, and at the door, and at you.)'] } },
        { kind: 'zam', id: 'zam', at: [-6.2, -3.4], still: true, face: Math.PI / 2, name: 'Zam Wesell', named: true, says: ['(She watches the door, and keeps her face turned from the light.)', 'I don’t know you. Go away.'] },
        { kind: 'villager', at: [-7.6, 0], still: true, face: Math.PI / 2, name: 'The barman', says: ['What’ll it be?', 'No credits, no drink.'] },
        { kind: 'twilek', n: 3, at: [2, -1], spread: 3, roam: 3, speed: 0.5, name: 'A gambler', says: ['Dejarik, five credits a game. You in?', 'The podraces are rigged. Everyone knows. We bet anyway.'] },
        { kind: 'aqualish', at: [8.2, 1.5], still: true, face: -Math.PI / 2, name: 'A bounty hunter', says: ['(It doesn’t look up. It doesn’t need to.)'] },
        { kind: 'villager', n: 2, at: [3, -4.8], spread: 2, still: true, level: 0.4, name: 'A dancer', says: ['(The music doesn’t stop. Neither does she.)'] },
        { kind: 'jedi', at: [6.4, 4.5], still: true, face: -2.2, name: 'A Jedi in plain clothes', says: ['Elan Sleazebaggano is in there. Watch your pockets.', 'Jedi business. Nothing to see.'] },
      ],
    },
    {
      id: 'temple',
      name: 'the Jedi Temple',
      // (at the Temple's own doors, across the plaza)
      door: { at: [0, 327.5], r: 3.4, prompt: 'Go into the Jedi Temple' },
      back: [0, 321],
      inside: {
        build: 'templeinside',
        spawn: [0, 8],
        yaw: Math.PI,
        exit: { at: [0, 9.4], r: 1.6 },
        bounds: [35, 10, 10],
        rooms: [[0, 0, 21, 10, 0, 10], [-27, -2, 6, 7, 0, 6], [28, 0, 7, 7, 0, 7]],
        light: { sky: '#cfd8ff', ground: '#6a6050', ambient: 0.75, fog: '#3a3a44', density: 0.008 },
        lamps: [[0, 8, -3, '#cfd8ff', 60, 30], [-27, 5, -2, '#5a9aff', 40, 16], [28, 6, 0, '#cfd8ff', 36, 16], [0, 7, 7, '#ffe0c0', 30, 16]],
      },
      life: [
        { kind: 'jocasta', id: 'jocasta', at: [-27, 1], still: true, face: Math.PI, name: 'Jocasta Nu', named: true, quest: ['training', 'order66'], says: { when: { done: ['training'] }, lines: ['The Archives are open to every Jedi. Mind the holobooks.', 'Lost a planet, has he? How embarrassing.', 'Back from the training room? Then you’ll want the restricted section. You won’t get it.'], else: ['If an item does not appear in our records, it does not exist.', 'The Archives are open to every Jedi. Mind the holobooks.', 'Lost a planet, has he? How embarrassing.'] } },
        { kind: 'jedi', id: 'master', at: [28, 2.4], still: true, face: Math.PI, name: 'A Jedi Master', named: true, says: ['Stretch out with your feelings.', 'A remote never lies. Your blade does.'] },
        { kind: 'jedi', n: 4, at: [0, 0], spread: 8, roam: 6, speed: 0.7, name: 'Jedi Knight', says: ['May the Force be with you.', 'The Council is in session. Even the Masters are worried.'] },
        { kind: 'yoda', at: [2, -6], roam: 3, speed: 0.5, r: 0.3, name: 'Yoda', says: { when: { done: ['order66'] }, lines: ['Into exile, I must go. Failed, I have.', 'Not if anything to say about it, I have.'], else: ['Begun, the Clone War has.', 'Clouded, this boy’s future is.', 'Do, or do not. There is no try.', 'Lost a planet, Master Obi-Wan has. How embarrassing.'] } },
        { kind: 'caretaker', n: 2, at: [-4, 4], spread: 3, roam: 4, speed: 0.6, name: 'A youngling', says: ['Master Yoda says I shouldn’t talk to strangers. Are you a stranger?'] },
        { kind: 'clone', n: 2, at: [0, 8.6], spread: 3, still: true, face: Math.PI, name: 'Temple guard', says: ['The Temple is open. Mind the Archives.'] },
      ],
    },
  ],

  // ── Things to do ──
  quests: [
    {
      id: 'speederchase',
      name: 'The assassin’s speeder',
      giver: 'kenobi',
      achievement: 'coruscantrace',
      about: 'An assassin just tried to kill Senator Amidala. Her speeder went into the skylanes. Anakin’s borrowed airspeeder is right there.',
      intro: [['Obi-Wan Kenobi', 'There she goes. Anakin, the speeder. Space to climb, and for once, stay with the lanes.']],
      steps: [
        { type: 'ride', kind: 'airspeeder', text: 'Get into the airspeeder' },
        { type: 'race', ride: 'airspeeder', gates: [[0, 60], [0, 120], [0, 180], [0, 240], [100, 12], [200, 24], [300, 36], [340, 40]], r: 10, time: 60, text: 'Through the skylanes to the Senate, after the assassin', lines: [['Obi-Wan Kenobi', 'Pull up! Anakin, pull up!']] },
      ],
      done: [['Obi-Wan Kenobi', 'You know I don’t like it when you do that.'], ['Zam Wesell', '(She’s gone to ground. The Outlander Club, if you know where to look.)']],
    },
    {
      id: 'order66',
      name: 'Order 66',
      giver: 'jocasta',
      achievement: 'order66',
      after: ['training'],
      about: 'The clones on the Processional have turned. The Temple holds, or it burns.',
      intro: [['Jocasta Nu', 'The clones. They’re coming up the steps, and they’re not here to guard us. Hold the door.']],
      steps: [
        { type: 'reach', at: [0, 245], r: 8, text: 'Get to the Temple steps' },
        {
          type: 'shoot',
          tag: 'clones66',
          n: 9,
          text: 'Hold the steps against the 501st',
          lines: [['Clone commander', 'Execute Order Sixty-Six.']],
          spawn: [
            { kind: 'clone', n: 8, at: [0, 150], spread: 5, roam: 2, leash: 96, hp: 2, tag: 'clones66', hostile: { range: 40, every: 2, damage: 8, chase: 1.6, burst: { n: 3, gap: 0.1 } } },
            { kind: 'clone', at: [0, 140], hp: 5, roam: 3, leash: 106, tag: 'clones66', hostile: { range: 16, chase: 2, melee: true, reach: 2.6, every: 1.6, damage: 14, delay: 1, parry: 0.5, guard: 3, blade: { color: '#4aa8ff' } } },
          ],
        },
      ],
      done: [['Jocasta Nu', '(She closes the Archives’ doors behind you.) It will not hold them for long. But it will hold.']],
    },
    {
      id: 'training',
      name: 'Training remotes',
      giver: 'jocasta',
      about: 'The training room is through the east wall. The remotes don’t miss, so you learn not to either.',
      intro: [['Jocasta Nu', 'The training room is yours, if the Masters are done with it. Eight remotes. Hit them all.']],
      steps: [
        { type: 'enter', zone: 'temple', text: 'Go into the Jedi Temple', start: [{ signal: 'remotes' }] },
        { type: 'reach', zone: 'temple', at: [28, 0], r: 5, text: 'Go through to the training room' },
        { type: 'shoot', zone: 'temple', tag: 'remote', n: 8, text: 'Hit the training remotes', spawn: { kind: 'remote', n: 8, at: [28, 0], spread: 4, roam: 4, speed: 2.4, hp: 1, tag: 'remote' } },
      ],
      done: [['A Jedi Master', 'Good. The Force is with you.'], ['Jocasta Nu', 'Mind you put them back.']],
    },
    {
      id: 'dart',
      name: 'The saberdart',
      giver: 'dex',
      about: 'A dart like that? Kamino. Dex will tell you, if you bring him the one they found at the club.',
      intro: [['Dexter Jettster', 'A dart like that? Kamino. Bring me the one they found at the Outlander and I’ll prove it.']],
      steps: [
        { type: 'enter', zone: 'club', text: 'Go into the Outlander Club' },
        { type: 'collect', zone: 'club', item: 'dart', n: 1, spots: [[-6, -3]], text: 'Find the saberdart by Zam’s table' },
        { type: 'talk', actor: 'dex', text: 'Bring it to Dex' },
      ],
      done: [['Dexter Jettster', 'Kamino saberdart. Those funny little cuts on the side give it away. Those Kaminoans keep to themselves. They’re cloners. Damn good ones, too.']],
    },
  ],
  flyovers: [
    { kind: 'shuttle', n: 1, metres: 20, alt: 380, speed: 70, every: 40 },
    { kind: 'arc170', n: 3, metres: 14.5, alt: 420, speed: 130, every: 60 },
    { kind: 'delta7', n: 2, metres: 8, alt: 360, speed: 140, every: 70 },
    { kind: 'nubian', n: 1, metres: 76, alt: 470, speed: 60, every: 90 },
    { kind: 'transport', n: 1, metres: 40, alt: 300, speed: 50, every: 70 },
  ],
  skyships: [{ kind: 'acclamator', metres: 752, at: [-2200, 520, 2600], yaw: 0.5 }],

};

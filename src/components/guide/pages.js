import { ABOUT } from './abouts';
import { GUIDES, guideKeyFor } from './routes';
import { CYBERTRON_KEYS, CYBERTRON_PAD, CYBERTRON_TOUCH } from './cybertron';
import { TRIBUTE_KEYS, TRIBUTE_PAD, TRIBUTE_TOUCH } from './mario64';
import { C137 } from './c137';
import { CURVE } from './curve';
import { HOGWARTS_KEYS, HOGWARTS_PAD, HOGWARTS_TOUCH } from './hogwarts';
import { SEAT_ROW, VIEW_ROW } from '../../lib/viewMode';
import { PAD_CAPS } from '../../lib/padInUse';

// What the guide says about each page: a line on what it is, its controls
// (`keys` for a keyboard, `touch` for a phone; each a list of groups, a group
// a label and rows of [keys, what they do], keys written as keys.js reads
// them) and its tips. Its title, and whether its first visit gets a note,
// are in routes.js. Loaded with the guide's panel, not before.

// the portfolio pages run into one another (components/feed)
const FEED_TIP = ['Keep scrolling', 'The classic site’s six pages run into one another: reach the end of one and the next begins. After the sixth, the end.'];

// flying, on either map: the same keys in every ship, the arms among them
// (universe/weapons.js's lines and universe/shipPowers.js's powers, on the
// universe map and in the galaxy alike)
const ARMS = [
  ['R / 1 2 3', 'Weapons: blaster, secondary, heavy ordnance (Shift+R back)'],
  ['G', 'Your crew’s power: Force Focus, Never tell me the odds, the portal gun or Magnets'],
  ['X', 'The big one, once your kills have charged it: a torpedo salvo, Chewie on the guns, the death ray or Say my name'],
  ['4 / 5', 'A fight’s aids from the hold: a shield cell (+40 shields) / an ammo pack (the heavy rack full), made at a station’s works; on touch, a chip for each on the powers row in a fight, Cell then Pack, as 4 and 5'],
];
const fly = () => [
  ['W S', 'Throttle (or tap to set a speed it holds: flight settings)'],
  ['A D', 'Roll (or turn, or strafe: flight settings)'],
  ['← →', 'Swing the nose (a tap nudges it)'],
  ['↑ ↓', 'Nose up and down (all the way over, if you hold it)'],
  ['Space / Shift', 'Boost (the pulse drive, out in the open)'],
  ['hold F', 'Fire'],
  ...ARMS,
  ['T / Q', 'Next / previous target'],
  ['Z', 'Scan: what’s in your scanner’s reach, charted and paid for at the next station (the universe map)'],
  ['K', 'Jettison the cheapest cargo aboard, never a contract’s: it drifts behind you to be flown back through (the universe map)'],
  ['V', 'Cockpit or chase camera'],
  ['Drag', 'With a mouse, point the nose: it comes round as far as you drag, onto a star to jump to'],
];

const WALK = [
  ['W A S D / ← ↑ ↓ →', 'Walk'],
  ['Shift', 'Run'],
  ['Drag', 'Look round'],
  ['E / Enter', 'Do what the prompt says'],
  ['M', 'The list of things to do'],
];
const WALK_TOUCH = [
  ['Stick', 'Walk (push it all the way to run)'],
  ['Swipe', 'Look round'],
];

// A home station's keys, walking it (the six round the home sun: Home, Experience, Projects, Résumé, Contact,
// the Terminal): scene.js's dockKey for E, R and the view, places/HomeDo.jsx for the list. Its own guide's group
// on /universe, the page a station is walked on.
export const HOME_STATION_KEYS = [
  ['W A S D / ← ↑ ↓ →', 'Walk, and turn'],
  ['Q', 'Step sideways'],
  ['Shift', 'Run'],
  ['Space', 'Jump'],
  ['E / Enter', 'What the prompt says: at an exhibit, its card; at a thing to use, use it (a lever, a dial, a demo, a game in a sheet); at someone, their next line; at the screen, on through it into the station’s page; by the ship, back aboard'],
  ['R', 'Walk to the screen, and on through it into the page'],
  ['L', 'The list of things to do, open and shut (E at the lobby’s board opens it too)'],
  ['P / V', 'Out of your eyes, and back'],
  ['Esc', 'Shut a card, a sheet or the list'],
];
export const HOME_STATION_PAD = [
  ['Left stick', 'Walk, and step sideways'],
  ['Right stick', 'Turn'],
  ['A', 'Jump'],
  ['LT', 'Run, held'],
  ['X', 'What E does: an exhibit, a thing to use, someone, the screen, the ship (and the list, at the lobby’s board)'],
  ['B', 'The list of things to do, open and shut'],
  ['Y', 'Out of your eyes, and back'],
  ['Start', 'The menu (Leave the station is in it)'],
];
export const HOME_STATION_TOUCH = [
  ['Drag', 'Walk, anywhere'],
  ['Board', 'What the prompt says: an exhibit, a thing to use, someone, the screen; by the ship, back aboard'],
  ['View', 'Out of your eyes, and back'],
  ['Tap', 'The things-to-do chip, for the list'],
];

export const PAGES = {
  '/home': {
    tips: [
      ['The route line', 'It draws itself down the page as you scroll, lighting each stop.'],
      ['The Game Boy', 'It plays. In Super Tilak Land a fire flower lets B throw fire, stomps in a row score more each time, and a king waits at the end of the castle. Each game keeps its best score.'],
      ['Off the clock', 'Every icon in the row does something, and every card has a toy in it.'],
      FEED_TIP,
    ],
    keys: [
      {
        label: 'The Game Boy',
        rows: [
          ['← ↑ ↓ →', 'D-pad'],
          ['Z / Space', 'A'],
          ['X', 'B'],
          ['Enter', 'Start'],
          ['Shift', 'Select'],
        ],
      },
    ],
    pad: [{ label: 'The Game Boy', rows: [['Left stick / cross', 'Move'], ['A / Cross and B / Circle', 'The handheld’s A and B'], ['Start / Options', 'Start'], ['View / Create', 'Select'], ['R3', 'Leave the handheld']] }],
    touch: [{ label: 'The Game Boy', rows: [['Tap', 'Its own buttons']] }],
  },
  '/experience': {
    tips: [
      ['Company colours', 'Each role re-themes the site as you scroll past it.'],
      ['The crawl', 'Play the opening crawl for the whole story so far.'],
      ['Share a role', 'Each role has its own address (/experience/aws): a link opens right on it.'],
      FEED_TIP,
    ],
  },
  '/projects': {
    tips: [
      ['The periodic table', 'Click a tile to light up the projects built with it. Click again to clear.'],
      ['The sitar string', 'Pluck it.'],
      FEED_TIP,
    ],
  },
  '/project': {
    tips: [['The demo', 'The panel at the top is live: try it.']],
  },
  '/resume': {
    tips: [
      ['Skills', 'Click any skill on the résumé to light up every line that uses it; the PDF tab has the one-page version.'],
      ['Elsewhere', 'Every role and project on it has its own page, under Experience and Projects.'],
      FEED_TIP,
    ],
  },
  '/contact': {
    tips: [
      ['The memo', 'The form opens your email app with the memo filled in. Nothing is sent from this page.'],
      ['Email', 'Copy email address copies it with one press; ⌘K (Ctrl K) can copy it from anywhere on the site, too.'],
      FEED_TIP,
    ],
  },
  '/universe': {
    about: ABOUT['/universe'],
    keys: [
      { label: 'Flying', rows: [...fly(), ['B', 'The attack sight for your crew’s planet power, out among the generated stars: it locks on to the world your nose is on and says what the power will do; B again (or Fire) uses it, Esc shuts it. Luke’s Force lift (B again throws it), Han’s baradium payload, Rick’s planet vaporiser (keep the nose on it; on a sun, the sun goes nova and throws its worlds, a blue giant supernova), Walt’s planet magnet. A use or two, each back after minutes'], ['hold S', 'Drop out of a lane'], ['hold W', 'Carry on through a junction'], ['M', 'The nav map: pick a place and a drive'], ['J', 'Jump to the place picked, or stop the remaining hops'], ['P', 'Rick’s portal gun: a portal ahead to his dimension (or home); fly into it'], ['U', 'Home, from the Central Finite Curve: to its portal and through, back to the universe'], ['E / Enter', 'Land or dock where you are'], ['H', 'The Hangar: crew, arms, powers and the shipyard'], ['C', 'The Hangar, on your crew'], ['O', 'Flight settings'], ['Esc', 'Back out to the whole universe']] },
      { label: 'On foot', rows: [['W A S D', 'Walk'], ['Q E', 'Step sideways'], ['Shift', 'Run'], ['Space', 'Jump'], ['Click, then the mouse', 'Look round (Esc lets go)'], ['F / Click', 'Fire (held, the gun keeps firing at its own pace: bursts and pellets as it has them, the gun picked in the Hangar’s Arms)'], ['R', 'Vent the gun’s heat (overheated, hit the sweet spot)'], ['G', 'Through a door, or back into the ship; anywhere else, your crew member’s ability: Rick’s portal hop, Morty’s and Jesse’s sprint, Walt’s fulminate, Han’s detonite charge, Chewie’s leap, Luke’s Force push, Artoo’s booster rockets (held)'], ['V', 'Their second: an overcharge (no heat and a harder shot), a medpack, Luke’s repulse or Artoo’s patch-up'], ['X', 'Play the other one of your crew'], ['B', 'Rick’s next gadget: the portal gun, the freeze ray, the shrink ray'], ['P', 'Out of their eyes, and back'], ['Enter', 'Into the planet’s page']] },
      { label: 'On the nav map', rows: [['W A S D / ← ↑ ↓ →', 'Drive the ship across the chart; it’s put where it stops, parked at a place it stops beside'], ['Click the chart', 'The ship flies itself there'], ['+ − 0', 'Zoom in, out, back to the ship'], ['Drag', 'Move the chart'], ['Shift and drag', 'Tilt and turn it (a right drag too); Look straight down puts it back']] },
      // (walking a home station: scene.js's dockKey, places/HomeDo.jsx's L)
      { label: 'In a home station', rows: HOME_STATION_KEYS },
    ],
    // (a controller's, shown while one's flying the ship: lib/padInUse.js; universe/controls.js says what each does)
    pad: [
      {
        label: 'Flying',
        rows: [
          [PAD_CAPS.throttle, 'Left stick: throttle (up and down; or nudge a set speed: flight settings), and roll (side to side; or turn, or strafe: flight settings)'],
          [PAD_CAPS.nose, 'Right stick: the nose'],
          [PAD_CAPS.boost, 'Boost'],
          [PAD_CAPS.fire, 'Fire'],
          [PAD_CAPS.brake, 'Brake'],
          [PAD_CAPS.act, 'Do what the prompt says: mine, salvage, survey'],
          [`${PAD_CAPS.prevTarget} / ${PAD_CAPS.nextTarget}`, 'Previous / next target'],
          [PAD_CAPS.weapon, 'Next weapon'],
          [PAD_CAPS.power, 'Your crew’s power (in the menu, back out of it)'],
          [PAD_CAPS.jump, 'Jump to the star on your nose, or the nav map to pick one'],
          [PAD_CAPS.scan, 'Scan'],
          [PAD_CAPS.seat, 'Cockpit or chase camera'],
          [PAD_CAPS.map, 'The nav map'],
          [PAD_CAPS.menu, 'The menu, open and shut'],
          [PAD_CAPS.jettison, 'Jettison the cheapest lot (not contract cargo)'],
          [`${PAD_CAPS.cell} / ${PAD_CAPS.pack}`, 'A shield cell / an ammo pack from the hold, in a fight (press the left or the right stick)'],
          ['Either stick', 'Takes a trip off the autopilot'],
        ],
      },
      // (walking a home station: footInput.js's reading and FOOT_PRESSES)
      { label: 'In a home station', rows: HOME_STATION_PAD },
    ],
    touch: [
      {
        rows: [
          ['Drag', 'Fly, anywhere on the map'],
          ['↑ ↓', 'Hold to pull the nose up and down'],
          ['Tap', 'A planet, station or wonder to fly there; a hunter to lock on'],
          ['Two fingers on the nav map', 'Pinch to zoom; turn or slide them to turn and tilt it'],
        ],
      },
      { label: 'The buttons', rows: [['Boost', 'Hold to go fast'], ['Fire', 'Shoot'], ['Weapon', 'The next of your three guns'], ['Power', 'Your crew’s power'], ['Big one', 'Once your kills have charged it'], ['The two arrows', 'The nose, up and down'], ['Menu', 'Everything else: the ship and the Hangar, the map, settings (the cockpit’s view and Rick’s portal gun are there), help and the site’s pages']] },
      { label: 'In a home station', rows: HOME_STATION_TOUCH },
    ],
    tips: [
      ['Pick a ship', 'Rick and Morty’s cruiser, Luke and Artoo’s X-wing, Han and Chewie’s Falcon or Walt and Jesse’s RV. Each crew has a word about every place. No ship? Pick a place and the camera flies there.'],
      ['Getting about', 'The worlds are far apart. Boost in the open and the pulse drive takes over; it drops back near a place. Or put the nose on a far star and press J to jump to it, or open the nav map (M) and let the ship take you: a jump, super speed or cruise. Star systems are on it too: pick one and the ship flies through the gate. Fly past everything visits every place, nearest first; Esc stops it.'],
      ['Long jumps', 'By default, one jump takes you to your destination. To stop along the way, choose Hops under Long jumps in Flight settings. Press J or choose Stop hops during the trip to cancel the remaining jumps.'],
      ['Links', 'Every place has a link that opens the map there (/universe/aurelia, say): Copy a link here on the nav map. The terminal’s fly <place> and ⌘K’s Fly to do the same.'],
      ['Deep space', 'Between the worlds are the wonders: a ringed gas giant, an ice giant, two other suns with their own worlds, a black hole, two nebulae, the Citadel of Ricks, a pulsar, a binary star, a rogue planet and a wreck field round a white dwarf, with a rim of ice round the edge of the map. The crew have a word about each.'],
      ['The way home', 'Two places on the map are spaces of their own. A galaxy far, far away is through its gate, and a gold gate in every system there brings you back. The Central Finite Curve is through the green portal by the Rick and Morty planet, and the portal home by the Citadel brings you back. In either, U (Home on a touch screen) flies you to the way back and through it.'],
      ['Mind the planets', 'Fly down into a planet’s air and you’re straight into its world; come in boosting and you crash into it. Brush a station and you bounce off.'],
      ['The Star Destroyer', 'Approach a rocky world in the Expanse and the ship holds outside its air. Launch a fighter with E or land the destroyer with Enter. On a controller, press X or hold LT and press X. On a touch screen, tap your choice. If there’s no level ground for the ship, you’ll go down in a fighter.'],
      ['Mind the stars', 'Fly too near a star and it pulls you in while its heat burns through the shields: cruise and it has you, boost and you’re out. Burn through them all and you’re back at the nearest place.'],
      ['Hunted', 'Now and then someone comes after you, sooner if you’ve been shooting. The guns lock on: shoot at the pip ahead of them and the shots bend home. Lose your shields and you’re back at the nearest place.'],
      ['Wanted', 'Shooting down what came for you is never a crime. Shooting down an ordinary ship or one of the law’s patrols going about its business is, if anyone sees it; so is firing on an inspector, running from one, or shooting down the police. Stars bring the police and a bounty stays on your head. It all belongs to the sector you’re in: cross into the next and the chase stays behind, though a big bounty is heard next door, and the biggest everywhere. Land or dock with no stars on you to pay it off; go down with the law on you and it takes what it can. The nav map says where there’s a price on you.'],
      ['The Citadel of Ricks', 'Knock out the four shield generators, then only heavy ordnance hurts the core. Everyone online shares the siege.'],
      ['Happenings', 'A Star Destroyer drops out of hyperspace and launches fighters, someone calls for help with pirates on their tail, a convoy goes by, a star flares and rattles the ship, a rift opens ahead (fly in and it drops you elsewhere on the map), and something enormous swims past: purrgil, or a Cromulon. Rocks cross your path (shoot or steer round them), and now and then a bounty hunter comes for you: Boba Fett in Slave I, or Phoenixperson.'],
      ['The black hole', 'The one thing out there you don’t come back from. On its far side is a friend’s universe; Back brings you home. The black holes further out pull as hard: boost away while you can, or fall in and be thrown out of another one, sectors off, with the hull in pieces.'],
      ['Online', 'Multiplayer, bottom left: everyone else on the map is there in their own ships. Fly together, or shoot each other down.'],
    ],
  },
  '/galaxy': {
    about: ABOUT['/galaxy'],
    // (a controller's, while one's flying the ship: lib/padInUse.js; galaxy/pad.js says what each does here)
    pad: [
      {
        label: 'Flying',
        rows: [
          [PAD_CAPS.throttle, 'Left stick: throttle (up and down; or nudge a set speed: flight settings), and roll (side to side; or turn, or strafe: flight settings)'],
          [PAD_CAPS.nose, 'Right stick: the nose'],
          [PAD_CAPS.boost, 'Boost'],
          [PAD_CAPS.fire, 'Fire'],
          [PAD_CAPS.brake, 'Brake'],
          [PAD_CAPS.act, 'Land on the planet (or board the Death Star, or go through the gate home)'],
          [`${PAD_CAPS.prevTarget} / ${PAD_CAPS.nextTarget}`, 'Previous / next target'],
          [PAD_CAPS.weapon, 'Next weapon'],
          [PAD_CAPS.power, 'Your crew’s power (in the menu, back out of it)'],
          [PAD_CAPS.jump, 'Jump to lightspeed, to the star on your nose, or else to the course you plotted'],
          [PAD_CAPS.home, 'Home: fly into the gate home, back to the universe'],
          [PAD_CAPS.seat, 'Cockpit or chase camera'],
          [PAD_CAPS.map, 'The galaxy map'],
          [PAD_CAPS.menu, 'The menu, open and shut'],
          [`${PAD_CAPS.cell} / ${PAD_CAPS.pack}`, 'A shield cell / an ammo pack from the hold, in a fight (press the left or the right stick)'],
          ['Either stick', 'Takes a trip off the autopilot'],
        ],
      },
      // (walking a home station: footInput.js's reading and FOOT_PRESSES)
      { label: 'In a home station', rows: HOME_STATION_PAD },
    ],
    keys: [{ label: 'Flying', rows: [...fly(), ['M', 'The galaxy map: plot a course'], ['J', 'Jump to lightspeed, to the star on your nose, or else to the course you plotted'], ['U', 'Home: fly into the gate home, back to the universe'], ['E / Enter', 'Land on the planet (or board the Death Star, or go through the gate home)'], ['H', 'The Hangar: crew, arms, powers and the shipyard'], ['C', 'The Hangar, on your crew'], ['O', 'Flight settings']] }, { label: 'On the galaxy map', rows: [['M / Esc', 'Close the galaxy map'], ['/', 'Find a system'], ['J', 'Jump to the course you plotted'], ['+ − 0', 'Zoom in, out, the whole galaxy; drag to pan']] }],
    touch: [{ rows: [['Drag', 'Fly'], ['Tap', 'A star’s name to plot a course'], ['Jump', 'Lightspeed, to the star on your nose'], ['Weapon', 'The next of your three guns'], ['Power', 'Your crew’s power'], ['Big one', 'Once your kills have charged it'], ['Home', 'Flies you into the gate home, back to the universe'], ['Shipyard', 'Open the shipyard in the panel: build, paint and parts']] }],
    tips: [
      ['The way home', 'A gold gate hangs in every system, beside the planet as you come out of hyperspace: the gate you came in by, seen from this side. Fly into it and you’re back on the universe map. U (Home on a touch screen) flies you into it from anywhere in the system, and so does a tap on its name.'],
      ['Jumping', 'Turn the nose toward a star and its name comes up; press J, or fly out of the system toward it. A course plotted on the galaxy map (M) stays on your flight HUD, and J with the nose on no star jumps to it. The map filters by era or film, and its layers switch off what you don’t need.'],
      ['Ship powers', 'Each crew has its own. Luke slows time and Artoo locks four torpedoes; Han corkscrews out of trouble and Chewie takes the quad guns; Rick portals onto a tail and fires the death ray; Walt and Jesse’s magnet drags fighters into a ball, then the crystal goes off. The big one charges as you shoot them down.'],
      ['Pickups', 'A fighter you shoot down now and then leaves one behind (an ace or a capital ship always), floating for 25 seconds: fly through it. A repair kit gives back 40 shields, Overcharge a faster boost, Rapid fire quicker guns, a bubble shield takes the next 60 damage, and a power cell charges the big one a quarter and cuts the crew power’s cooldown. The effects show over the cluster, and each pickup is a cyan dot on the radar. A jump, a crash or a landing loses them all.'],
      ['The shipyard', 'H, or the wrench in the corner: the same shipyard as on the universe map, and what you fit there is on the ship in both.'],
      ['Missions', 'Each system has one. The trench run and boarding the Death Star are playable now; the rest are briefings for games still being built. Watch for the tractor beam at Alderaan.'],
      ['Out there', 'Each system is open 2,400 out from its planet, with three to six places to find in it: a derelict, a comet, a beacon, an outpost. Well out from everything, holding Boost opens the drive into super speed; it eases off again coming up on anything.'],
      ['Online', 'The other pilots in the same system are there with you, in their own ships. The galaxy map shows how many are where.'],
      ['The wars', 'Three wars at once, one for each era: the Clone Wars, the Galactic Civil War and the Remnant War, with the Hutts against everyone. Pick yours on the galaxy map and swear to a side; battles near you count for it, you rise in its ranks, and who holds a system decides who hunts you there and who flies with you.'],
    ],
  },
  '/galaxy/surface': {
    about: ABOUT['/galaxy/surface'],
    keys: [
      {
        rows: [
          ['W A S D', 'Walk (the way the camera faces); on a ride, throttle and steer'],
          ['Shift', 'Run (or boost)'],
          ['Space', 'Jump'],
          ['Click, then the mouse', 'Look round (Esc lets go; the menu’s Settings has drag instead)'],
          ['Scroll', 'Zoom'],
          ['E', 'Talk or continue a quest, ride (and get off), go in, get in the ship'],
          ['N', 'Speak with a nearby person: greet, ask about their day or apologise when they are ready'],
          ['F / Left button', 'Fire your blaster (bursts and pellets as the gun has them); with a lightsaber, a stroke on release: strokes chain, and held is the heavy one, which breaks shields'],
          ['Right button', 'Hold to aim down the sights (the weapon’s zoom; a steadier shot); with a lightsaber, hold to block'],
          ['C', 'Hold to block with the lightsaber: bolts come off the blade, swipes cost your guard; a block as a swipe lands is a parry'],
          ['R', 'Throw the lightsaber (it comes back); with a gun, vent the heat (overheated, hit the blue band)'],
          ['X', 'Dodge: a roll the way you’re going, nothing landing through its start'],
          ['G', 'Your hero’s first power: a Force push (a Jedi), a choke (Vader, Maul), lightning held (the Emperor), or a thermal detonator (anyone else)'],
          ['V', 'The second: a Force pull, a repulse, a rage or a rush (the hero’s own, as the panel says); or the overcharge: no heat and a harder shot for a while'],
          ['Q', 'Things to do'],
          ['J', 'Jobs, in free roam: bounties, salvage, courier runs, speeder runs and patrols, and one from further out where the ground has no edge, paid every time (a new board once one’s done)'],
          ['1 to 9', 'On the board: take that job (the arrows walk the list)'],
          ['Tab', 'Swap to your crewmate'],
          ['L', 'Lock on: the camera stays on the one you’re squared up to (L again lets go)'],
          ['B', 'Hold for the emote wheel (a hero from the 2017 game does its own four)'],
          ['P', 'Out of your own eyes, and back (on foot, on a computer; a figure from the 2017 game holds its gun as the game does)'],
          ['Esc', 'The menu: the world and the ways on, settings, help and the site’s pages'],
        ],
      },
    ],
    pad: [
      {
        rows: [
          ['Left stick / L3', 'Walk or steer; click the stick to run or boost'],
          ['Right stick / R3', 'Look around; hold the stick button to crouch'],
          ['A / Cross', 'Jump; hold to climb on a flying ride'],
          ['X / Square', 'Talk or continue a quest, ride, use a nearby object or board the ship'],
          ['B / Circle', 'Dodge'],
          ['Y / Triangle', 'Facing a nearby person, open conversation choices; otherwise swap to your crewmate'],
          ['RT / R2', 'Fire or swing; hold and release for a heavy lightsaber strike'],
          ['LT / L2', 'Hold to aim, or block with a lightsaber'],
          ['LB / L1', 'Throw the lightsaber or vent heat'],
          ['RB / R1 / D-pad right', 'First power / second power'],
          ['D-pad left / up', 'Toggle lock-on / first-person view'],
          ['D-pad down', 'Hold for the emote wheel, then point with the left stick'],
        ],
      },
      { label: 'Conversation choices', rows: [['D-pad', 'Move between the choices'], ['A / Cross', 'Choose'], ['B / Circle', 'Close the choices']] },
    ],
    touch: [
      {
        rows: [
          ['Stick', 'Walk; pushed all the way, run'],
          ['Drag', 'Look round'],
          ['Fire', 'Hold to fire (Swing, with a lightsaber: held, the heavy stroke); it brings the fight’s buttons out, which go eight seconds after the fight'],
          ['Jump', 'Jump'],
          ['The words over them', 'What there is to do here, when there is something: talk, ride, go in, get in the ship'],
          ['Speak', 'Choose a greeting, ask about their day or apologise when they are ready'],
          ['Block / Aim', 'In a fight: hold to block with the lightsaber, or toggle the sights'],
          ['Dodge', 'In a fight: a roll'],
          ['Push / Bomb, Pull / Charge', 'In a fight: the Force, or the detonator and the overcharge'],
          ['Throw / Vent', 'In a fight: throw the lightsaber, or vent a gun’s heat'],
          ['Unlock', 'The lock-on comes on by itself when an enemy comes close (the camera stays on them): this lets go'],
          ['Menu', 'The world and the ways on, the emotes, settings and help'],
        ],
      },
    ],
    tips: [
      ['Play as', 'Loadout, on the menu’s World tab (Esc, or Menu in the top corner): pick who you play as (Luke, Leia, Han, Chewie, Ahsoka, Boba Fett); for a Jedi the blade’s colour, the hilt and the stance (single, double, dual, crossguard); for the rest the gun (the galaxy’s and others’) and two mods on it; and three perks for anyone, Battlefront’s star cards in spirit.'],
      ['Speaking', 'Face someone nearby and use N, Speak or Y/Triangle for conversation choices. E or X/Square keeps the usual quest action. Release LT/L2 and RT/R2 before opening the choices. People keep going about their day, and may move on while you decide.'],
      ['The fight', 'Enemies show their health over their heads; the one you’re squared up to wears a ring and is named at the bottom, and your strokes step in to them. Blocking spends your guard: broken, you stagger. A duellist’s guard is the white line over his health: his blade turns your strokes until it breaks. Guns heat up; vent early or ride the lock.'],
      ['The places', 'The compass names the places from the films until you’ve found them, with what the crew have to say about each.'],
      ['Galactic assault', 'On Hoth, Geonosis, Scarif and Endor, a battle for the command posts (from the system’s mission page). Pick a side and a post to deploy at; stand in a post with more of yours than theirs and it turns; take every post of the phase and the next begins. Down, you deploy again for one of your side’s reinforcements.'],
      ['Heroes vs Villains', 'On Hoth, Endor, Tatooine, Geonosis and Kashyyyk, four heroes against four villains in the level’s hero arena, you one of your side as the hero you’re playing. Each side has a target, marked over its head: only a target going down scores, ten points win. Down, you’re back in ten seconds; ten seconds outside the arena’s wall of light and you’re down.'],
      ['Blast', 'On the same five worlds, ten a side on the level’s team-deathmatch ground: no posts, just the score bar. The first side to a hundred kills wins.'],
      ['Leaving', 'Get back in the ship (E by it, or Back to orbit) to take off.'],
    ],
  },
  '/galaxy/mission': {
    tips: [['The briefing', 'Each system’s mission opens with its own crawl. The trench run, boarding the Death Star, Endor’s chase, Lothal’s star map, Dagobah’s swamp and the battles of Hoth, Geonosis, Scarif and Endor play now; the rest are games still being built.']],
  },
  '/deathstar': {
    about: ABOUT['/deathstar'],
    pad: [{ label: 'The trench run', rows: [['Left stick / D-pad', 'Steer'], ['RT / R2', 'Hold to fire lasers'], ['A / Cross', 'Fire a torpedo'], ['X / Square', 'Switch the targeting computer'], ['Start / Options', 'Pause']] }],
    keys: [
      {
        label: 'The trench run',
        rows: [
          ['W A S D / ← ↑ ↓ →', 'Steer'],
          ['hold Space', 'Lasers (or hold the mouse)'],
          ['F / Enter', 'Proton torpedo'],
          ['T', 'Targeting computer off: half again on the score'],
        ],
      },
    ],
    touch: [{ label: 'The trench run', rows: [['Drag', 'Steer'], ['Laser', 'Hold to fire'], ['Torpedo', 'Fire one']] }],
    tips: [
      ['The superlaser', 'Fire it, or set a course to another planet first.'],
      ['The Battle of Yavin', 'Set course for Yavin 4 and a clock starts. Fly the trench run before the moon is in range.'],
      ['The trench run', 'Shoot the TIEs and towers over the surface, then dive in: dodge the catwalks, shoot the turrets, lose Vader. Torpedoes hit the first thing in their path, so keep one for the port: it glows as you close in and turns green when you’re lined up, low and centred. Rookie, Red Five or Jedi; each keeps its best.'],
      ['The readout', 'Open any part of the station on the technical readout.'],
    ],
  },
  // planet flight: begin (scripts/flight-island.mjs removes this block)
  '/fly': {
    about: ABOUT['/fly'],
    pad: [{ label: 'Planet flight', rows: [
      ['Start / Options', 'Open or close the world menu'],
      ['View / Create', 'Open or close the planet map'],
      ['R3', 'Toggle the camera view'],
      ['D-pad up', 'Harvest while walking, where available'],
      ['Left stick', 'Pitch and bank; on foot, walk and step aside'],
      ['Right stick', 'Turn; on foot, turn'],
      ['LT / RT', 'Slower / faster'],
      ['RB', 'Fire'],
      ['D-pad right / left', 'Build / take down a turret'],
      ['X / Square', 'Land, get out or board'],
      ['Y / Triangle', 'Return to orbit'],
      ['A / Cross', 'Rise from the ground; on foot, jump'],
      ['L3', 'Run on foot'],
    ] }],
    keys: [
      {
        rows: [
          ['W S / ↑ ↓', 'Nose down and up'],
          ['A D', 'Bank: the ship turns the way it leans'],
          ['Q E / ← →', 'Turn'],
          ['Shift / R', 'Faster'],
          ['F', 'Slower'],
          ['M', 'The planet map: tap a place or the ground for a waypoint; Esc closes it'],
          ['Space', 'Fire'],
          ['B', 'Build a turret on the ground under you (low and slow)'],
          ['X', 'Take down your own turret, within 30 m'],
          ['L', 'Land, on a planet you came down to from the universe: low and slow, on the nearest flat ground'],
          ['T', 'Take off, back out to orbit of that planet'],
          SEAT_ROW,
        ],
      },
      { label: 'Landed', rows: [['G', 'Get out, and back in by the ship'], ['T', 'Take off to orbit'], ['Shift / R', 'Lift off and fly on']] },
      { label: 'On foot', rows: [['W S / ↑ ↓', 'Walk and back up'], ['A D / ← →', 'Turn'], ['Q E', 'Step aside'], ['Shift', 'Run'], ['Space', 'Jump'], VIEW_ROW] },
    ],
    touch: [{ rows: [['Menu', 'View: the chase camera or the cockpit; on foot, over the shoulder or through their eyes. Map: the planet map (drag to look about, pinch to zoom, tap for a waypoint). Build turret: one on the ground under you'], ['Stick', 'Fly: up is the nose down, to the side a bank; on foot, walk'], ['+ −', 'Faster and slower; landed, + lifts off and flies on'], ['Land', 'The button at the foot, low and slow'], ['Get out', 'And get back in, by the ship'], ['Take off', 'Back out to orbit']] }],
    tips: [
      ['The ground', 'Made as you fly, from the planet’s seed: the same planet is the same land every time, however far you go.'],
      ['Echo Base', 'On Hoth, straight ahead from where you start: a flat field the snow eases into.'],
      ['Too low', 'Touch the ground and you’re put back up 200 m over where you were.'],
      ['The screen', 'While you fly, only your speed and height, bottom left, and Land when you can; the rest is in the Menu and on its keys. A waypoint you pick on the map shows which way and how far, top middle.'],
      ['The map', 'M, or the Menu’s Map: all you’ve flown over, the named places with how far they are, and the shared world’s cell you’re in.'],
      ['Other planets', 'Fifty, each its own world’s ground: the galaxy’s, Rick and Morty’s moons, the map’s worlds and the Expanse’s. The Menu has a few; any of them is /fly/ and its name.'],
      ['Turrets', 'Built turrets stay for everyone who flies here, and fire at every ship but their builder’s. Shoot one to nothing and it’s gone for everyone.'],
      ['Online', 'Online, you see the pilots in the few kilometres round you, and they see you.'],
    ],
  },
  // planet flight: end
  '/deathstar/inside': {
    about: ABOUT['/deathstar/inside'],
    pad: [{ label: 'Aboard', rows: [
      ['Left / right stick', 'Walk / look'],
      ['A / Cross', 'Jump'],
      ['X / Square', 'Use a lift, console, person or hatch'],
      ['B / Circle', 'Crouch'],
      ['LB / L1', 'Run'],
      ['LT / L2 and RT / R2', 'Aim and fire'],
      ['RB / R1', 'Vent the gun'],
      ['R3', 'Hold for the alternate or Force action'],
      ['Y / Triangle', 'Change view'],
      ['View / Create', 'Open or close the station map'],
      ['Start / Options', 'Pause'],
      ['Directional pad', 'In a conversation, choose a reply: up, right, down, left. Otherwise left changes the helmet and down roars'],
    ] }],
    keys: [
      {
        label: 'Moving',
        rows: [
          ['W A S D / ← ↑ ↓ →', 'Walk'],
          ['Shift', 'Run'],
          ['Space', 'Jump'],
          ['C', 'Crouch'],
          ['Mouse', 'Look (click the station first to hold the pointer)'],
          ['E', 'Use: doors, lifts, consoles, people'],
          ['V', 'Third or first person'],
        ],
      },
      {
        label: 'Fighting',
        rows: [
          ['Click', 'Fire'],
          ['Right-click', 'Aim'],
          ['R', 'Vent the gun before it overheats'],
        ],
      },
      {
        label: 'Aboard',
        rows: [
          ['H', 'Helmet on or off'],
          ['G', 'Roar (as Chewbacca)'],
          ['M / Tab', 'The station’s map'],
          ['1 – 4', 'Choose what to say in a conversation'],
          ['Esc / P', 'Pause'],
        ],
      },
    ],
    touch: [
      {
        rows: [
          ['Stick', 'Walk (push it all the way to run)'],
          ['Drag', 'Look'],
          ['Fire', 'Shoot'],
          ['Aim', 'Hold to aim'],
          ['Use', 'Doors, lifts, consoles, people'],
          ['Jump', 'Jump'],
          ['Crouch', 'Crouch'],
        ],
      },
    ],
    tips: [
      ['Two stations', 'The first Death Star, over Alderaan and Yavin, and the second, over Endor. Pick one, and a side, on the start screen.'],
      ['Rebel or Imperial', 'A Rebel in stormtrooper armour is in disguise: running, shooting or a restricted room makes the garrison wonder, and with the helmet off you’re known at once. An Imperial serves aboard and hunts the intruders.'],
      ['Story or free roam', 'Follow the films’ story, or walk the station as you like: the story waits for you.'],
      ['Security', 'Each section has its own. Seen where you shouldn’t be, it goes to alert, then lockdown: the blast doors seal and squads come looking. Stay out of sight and it stands down.'],
      ['The gun', 'It heats as you fire, and when it’s too hot it vents and won’t fire for a moment. R vents it sooner, at a time you choose.'],
      ['Saving', 'Your story, the rooms you’ve seen and the secrets you’ve found are kept on this device.'],
    ],
  },
  '/caribbean': {
    about: ABOUT['/caribbean'],
    keys: [
      {
        label: 'Dead man’s tide',
        rows: [
          ['A D / ← →', 'Turn'],
          ['W S', 'More or less sail'],
          ['Q', 'Port guns'],
          ['E', 'Starboard guns'],
          ['Click / Space', 'Fire the side you’re looking at (move the mouse to look)'],
          ['1 2 3', 'Pick a refit'],
          ['V', 'Look from the helm, or from astern of her'],
          ['P', 'Pause'],
        ],
      },
    ],
    touch: [{ label: 'Dead man’s tide', rows: [['Stick', 'Sail'], ['Tap', 'The buttons to fire each side'], ['Eye', 'The button at the top: look from the helm, and back']] }],
    tips: [
      ['Dead man’s tide', 'You’re Jack Sparrow at the Black Pearl’s helm. Gold arcs on the water show what each side can reach. Sink the patrol, take the four chests, silence the fort (keep off the red rings), then the Flying Dutchman and the kraken. A controller works too.'],
      ['The captain’s effects', 'The compass points at what you want most: press it to want something else. Drink the rum, all of it. Press the jar of dirt until it tells you what’s inside.'],
      ['Wanted', 'Every poster does something. Jack and Davy Jones recolour the whole site (so does typing savvy); Barbossa brings the moonlight, and in the moonlight the curse shows.'],
      ['The code', 'Press an article to see what it comes to in practice.'],
    ],
  },
  '/invincible': {
    about: ABOUT['/invincible'],
    keys: [
      {
        label: 'The page',
        rows: [
          ['Click the sky', 'Hit the page there (the Hit it button does the same)'],
          ['Space / Enter', 'Hit it, from the button'],
          ['Click a file', 'Put them in the next corner of the fight'],
          ['← / →', 'The run, an issue back or on (on its slider)'],
          ['H / ?', 'The guide'],
        ],
      },
    ],
    touch: [{ label: 'The page', rows: [['Tap the sky', 'Hit the page there'], ['Tap a file', 'Put them in the next corner of the fight'], ['Drag the run', 'Through the issues, #1 to #144']] }],
    tips: [
      ['The title', 'Every hit leaves a crack in the sky behind it. Twelve and it gives; Patch it up puts it back.'],
      ['Who wins?', 'Pick two from the files, or tap two cards; or press Pick for me. Three rounds: power, then speed, then who can take it. Two rounds out of three wins; the margin says how long it took.'],
      ['The run', 'Every issue from #1 to #144, in its 25 trades, most named after a sitcom. Press a spine or a mark on the track to jump to a turning point.'],
      ['Pop quiz', 'Eight questions on the comic; get them all for an achievement.'],
      ['The season', 'The first season’s eight episodes, a card each. Like the show’s own, they get rougher as the season goes on.'],
    ],
  },
  '/hogwarts': {
    about: ABOUT['/hogwarts'],
    keys: HOGWARTS_KEYS,
    pad: HOGWARTS_PAD,
    touch: HOGWARTS_TOUCH,
    tips: [
      ['The shore', 'You come in on the shingle as the light goes, the castle lit across the water. The jetty and its boats are down the shingle on your right: walk out to them.'],
      ['Still being built', 'The boats, the Sorting, the castle’s rooms, the wand, the broom and the Map come as the world is made; Things to do, in the Menu, will hold the term’s quests.'],
    ],
  },
  '/middle-earth': {
    about: ABOUT['/middle-earth'],
    keys: [
      {
        label: 'In the study',
        rows: [
          ['← → / LB RB', 'Turn the pages'],
          ['D-pad · A / Cross', 'Select and activate a control'],
          ['Right stick · RT / R2', 'Point at and inspect something in the study'],
          ['LT / L2 + right stick', 'Look around'],
          ['L', 'Look round the study, or back to the book'],
          ['W', 'Look out of the window, or back to the book'],
          ['B', 'Back to the book'],
          ['R', 'Put on the Ring, or take it off'],
          ['F', 'With the Ring in your hand: cast it into the fire'],
          ['P', 'Look into the Palantír, or look away'],
          ['Esc', 'The Menu; or look away, put the Ring down, back to the book'],
        ],
      },
    ],
    tips: [
      ['The Red Book', 'Touch what stands up on a page: three to five things on each answer. Play opens that place’s chapter, to walk about in; Ride the Road from here starts the long ride at that page. The Menu’s ways through Middle-earth says how the book, the Road and the chapters fit together.'],
      ['The Palantír', 'The smoke parts on the Eye of Sauron, and it follows where you look. Hold it long and it speaks to you; longer, and it sees you.'],
      ['The study', 'Bilbo’s study answers too: stir the fire, snuff a candle, draw Sting, blow smoke rings, take down a book. The round door opens on the Road, the map on the wall on the map.'],
      ['The window', 'Out of the round window: Gandalf at the gate, and over him Eru’s light and the Valar in the stars. Point at each to hear who they are.'],
      ['The One Ring', 'Touch it on the desk to take it up: put it on, or cast it into the fire and watch the letters come up on it.'],
      ['The Ring', 'In the study, it shows the moon-letters and one hidden thing on every page, until the Eye comes for it.'],
      ['The map', 'Middle-earth’s map, from the Menu or the stone: pick a place and the camera flies down to it. A wax seal marks each place you’ve won.'],
      ['The Doors of Durin', 'Move your pointer over the cliff to light the lines, or call the moon. Then say the word: read the arch.'],
      ['The bridge', 'Face the Balrog. Raise the staff (Space) as the whip falls; strike the bridge (Enter) with it right over the deep for a perfect.'],
      ['Gorgoroth', 'Hold to walk (Space or →). Let go when the Eye’s light comes close: standing still, the elven cloaks hide you. Rest before the Ring gets too heavy.'],
      ['The Ring', 'Hold it to the fire to read it, put it on (Esc takes it off), or cast it in.'],
    ],
  },
  '/middle-earth/road': {
    about: ABOUT['/middle-earth/road'],
    keys: [
      {
        label: 'On the Road',
        rows: [
          ['W / ↑', 'Walk on'],
          ['S / ↓', 'Step back'],
          ['Shift', 'Run'],
          ['Space', 'Let the road walk itself, or stop it'],
          ['Drag', 'Look about'],
          ['E', 'Do what the card asks (hold it when it says hold)'],
          ['A, D', 'In turn, when the card asks for a rhythm'],
          ['T', 'A word with whoever walks beside you'],
          ['H', 'Online: raise your staff to the others riding this stage'],
          ['Enter', 'Next (with reduced motion), or carry on'],
          ['1 … 9, 0', 'The first ten stages'],
          ['L', 'The last lore card again'],
          ['Esc', 'The Menu'],
        ],
      },
    ],
    touch: [{ label: 'On the Road', rows: [['Walk', 'Hold to walk on'], ['Run', 'Hold to run'], ['Hail', 'Online: raise your staff to the others riding'], ['Drag', 'Look about'], ['A dot', 'Go to that stage']] }],
    tips: [
      ['The road walks itself', 'Leave the keys and it walks on, stopping where something happens. Space turns it off and on.'],
      ['Your part', 'At some moments the road stops and a card asks you to act: press, hold, keep a rhythm or choose a word. Leave it, and the company does it after a while.'],
      ['The stages', 'Each dot along the foot is a stage: press one to go there. A long press or a right click on one you’ve passed opens its lore.'],
      ['Coming back', 'It keeps your place. Come back and it offers to carry on from where you were.'],
      ['Riding together', 'Go online from the Menu and the others on your stage walk the verge beside you, pale, their names over them. Keep within a few paces and the Road says who you ride with; H raises your staff to them, and they see each deed you do.'],
    ],
  },
  '/middle-earth/place': {
    about: ABOUT['/middle-earth/place'],
    keys: [
      { label: 'Walking', rows: [...WALK, ['R', 'The Ring, on or off (in the Shire)'], ['Esc', 'Leave what you’re doing']] },
      { label: 'In the kitchen', rows: [['W A S D', 'Walk'], ['E / Space', 'Pick up, put down, serve'], ['hold F', 'Work: chop, wash, scrape'], ['Shift', 'Dash']] },
    ],
    touch: [
      { label: 'Walking', rows: WALK_TOUCH },
      { label: 'In the kitchen', rows: [['Stick', 'Walk'], ['Grab', 'Pick up, put down, serve'], ['Work', 'Hold to work'], ['Dash', 'Dash']] },
    ],
    tips: [
      ['Co-op', 'The kitchen gives you a room code: send it (or its link) to a friend and you cook together.'],
      ['A controller', 'Works too, walking and cooking.'],
    ],
  },
  '/avengers': {
    about: ABOUT['/avengers'],
    keys: [
      {
        label: 'The page',
        rows: [
          ['Tab', 'From one button or link to the next'],
          ['Enter', 'Open it: the compound, a stone’s game, the archive'],
          ['H / ?', 'The guide'],
        ],
      },
    ],
    touch: [{ rows: [['Tap', 'A button, a link, or the archive to open it']] }],
    tips: [
      ['The clock', 'It never reads the time. It stands one minute from midnight with nothing held and twelve with everything: win a stone back in the compound and the hand moves, and the two Earths part.'],
      ['Two ways down', 'Fly into the planet gently and you land at the Citadel. Come in too fast and the ship comes down here, on the page, and its card offers the walk there.'],
      ['Old addresses', 'A building’s old address, #/avengers/gate and the like, goes on to its new one under #/avengers/compound.'],
      ['A controller', 'Works too: it moves from one button or link to the next, and opens it.'],
    ],
  },
  '/avengers/citadel': {
    about: ABOUT['/avengers/citadel'],
    keys: [{ rows: [['W A S D / ← ↑ ↓ →', 'Walk'], ['Shift', 'Run'], ['Space', 'Jump'], ['Drag', 'Look round'], ['Esc', 'The menu']] }],
    touch: [{ rows: [['Stick', 'Walk (all the way to run)'], ['Drag', 'Look round'], ['Jump', 'Jump']] }],
    tips: [
      ['The way in', 'From the shelf the causeway climbs north, three flights and two landings, to the doors in the carved front. They open as you come near.'],
      ['The edge', 'The shelf and the causeway end in a long drop into the cloud. Fall, and you are back on the shelf.'],
      ['The rest of the world', 'The menu goes to the Doomsday page and to the compound, where the swing and the stones are.'],
    ],
  },
  '/avengers/compound': {
    about: ABOUT['/avengers/compound'],
    keys: [
      { label: 'On the ground', rows: [['W A S D / ← ↑ ↓ →', 'Walk'], ['Shift', 'Run'], ['Space', 'Jump (at a wall: run up it)'], ['Drag', 'Look round'], ['E / Enter', 'Go in at a door'], ['M', 'Things to do: the buildings, with Go there'], ['Esc', 'Out of a game']] },
      { label: 'Swinging', rows: [['hold Space', 'In the air: web a roof edge, tree or mast and swing'], ['Right-click', 'Hold to swing, too'], ['Shift', 'In the air: zip'], ['Q', 'Launch to a perch'], ['T', 'A flip (or a twist, with a direction held)']] },
      { label: 'In the armour', rows: [['W A S D', 'Fly (it leans into its speed)'], ['Space', 'Climb'], ['Shift', 'Come down'], ['E', 'Step out, wherever you are']] },
      { label: 'Anywhere', rows: [VIEW_ROW, ['O', 'Settings'], ['P', 'Photo mode: drag the camera round him, [ and ] for the lens']] },
    ],
    touch: [
      { rows: [['Stick', 'Walk (all the way to run)'], ['Jump', 'Hold in the air to swing (at a wall: run up it)'], ['Zip', 'Zip'], ['Perch', 'Launch to a perch'], ['Trick', 'A flip in the air'], ['Menu', 'View: over the shoulder, or through his eyes']] },
      { label: 'In the armour', rows: [['Stick', 'Fly'], ['Up', 'Hold to climb'], ['Down', 'Hold to come down'], ['Step out', 'Out of the armour']] },
    ],
    tips: [
      ['Swinging', 'Let go on the upswing for a perfect release. Hold on with nothing to catch for web wings. Race the swing tour’s rings round the compound.'],
      ['The stones', 'Win a building’s game and its stone hangs over the door. The Space Stone opens a portal over the helipad: walk under it to Titan.'],
      ['A link to each game', 'Each game has an address of its own, #/avengers/compound/ and its building: workshop, lawn, training, range, operations, lab, gate or hangar. It opens at once over the compound; Esc or Back closes it.'],
      ['Other players', 'See other players goes online: everyone else on the compound shows as a hologram with their name over them.'],
      ['The gate: Thwip!', 'Spider-Man, late for school. Hold to web the wall ahead and swing, let go to fly; let go on the upswing for a perfect. Grab Peter’s backpacks, beat the bell, keep off the street.'],
      ['Without 3D', 'The compound is drawn from the air. Pick a pin to find its building on the ops board below, where Play opens its game.'],
    ],
  },
  '/scranton': {
    about: ABOUT['/scranton'],
    keys: [{ rows: [...WALK, VIEW_ROW, ['1 2 3 4', 'Pick what to say'], ['Space / Enter', 'Go on (a talk), throw (paper toss)'], ['Esc', 'Leave a job']] }],
    touch: [{ rows: [...WALK_TOUCH, ['Tap', 'The prompt, and what to say'], ['View', 'Its chip under the map: out of Jim’s eyes, and back']] }],
    tips: [
      ['The office from above', 'Further down: pick a desk to visit someone (on a phone, tap a name under the plan).'],
      ['The paper airplane', 'It glides down the page with you as you scroll.'],
      ['Kevin mode', 'Why waste time say lot word.'],
      ['The Dundies', 'One for every easter egg you have found on the site.'],
    ],
  },
  '/cybertron': {
    about: ABOUT['/cybertron'],
    keys: [
      // (the world at the top of the page, its start card's keys: ./cybertron.js)
      { label: 'The world', rows: CYBERTRON_KEYS },
      {
        label: 'Roll out',
        rows: [
          ['A D / ← →', 'Steer'],
          ['Space / ↑', 'Boost (vehicle) or jump (robot)'],
          ['Shift / T / ↓', 'Transform'],
          ['P', 'Pause'],
        ],
      },
    ],
    touch: [
      { label: 'The world', rows: CYBERTRON_TOUCH },
      { label: 'Roll out', rows: [['Drag', 'Steer'], ['Tap', 'The buttons to boost, jump and transform']] },
    ],
    tips: [
      ['Sides', 'Join the Autobots or the Decepticons: the site changes colour with you, and so does who you can transform.'],
      ['A controller', CYBERTRON_PAD],
      ['Roll out', 'As a vehicle you’re fast and smash debris; as a robot you fight and jump the barricades, but standing up burns energon. Transforming takes half a second: read the road. Clearing an obstacle pays double if you changed at the last moment.'],
      ['Ground bridge', 'Hold the button, Space, or the scene to open the bridge as an Autobot reaches it. Let go before a Vehicon does.'],
      ['The Iacon database', 'Pick what each Cybertronian entry says before the decryption bar fills. Show the key to read it letter by letter.'],
      ['The roster', 'Roll out as any of them to wear their colours. The soundboard plays through Soundwave’s visor.'],
    ],
  },
  '/albuquerque': {
    about: ABOUT['/albuquerque'],
    keys: [
      {
        label: 'Driving',
        rows: [
          ['W A S D / ← ↑ ↓ →', 'Drive'],
          ['hold Space', 'Handbrake: hold it into a turn and the tail swings round'],
          ['E / Enter', 'Go in (or wash the Aztek at A1A)'],
          ['M', 'Things to do: the places, as each one opens'],
          ['R', 'Run a delivery'],
          ['B', 'Stuck? Back to where you last drove clear (Y on a pad)'],
          ['T', 'The time of day'],
          ['P', 'Throw a pizza on the roof (at Walt’s house)'],
          ['H', 'The horn'],
          ['V', 'Driver’s seat or chase camera'],
          ['O', 'Driving settings'],
        ],
      },
    ],
    touch: [{ label: 'Driving', rows: [['Stick', 'Drive'], ['Slide', 'Hold into a turn: the handbrake'], ['Menu', 'View: the chase camera or the driver’s seat']] }],
    tips: [
      ['Walt’s Metherria', 'Cook to order, Papa’s style: take the ticket at the hatch, then work the stations along the bench. Every station is scored, and so is the wait. From day three Hank drops by (press H to hide the batch).'],
      ['The title card', 'Type a name and it becomes a Breaking Bad title card.'],
      ['The letter board', 'Rows light up in turn: ring (Space, the button or a tap) to pick the row, then again on the right letter.'],
      ['Inside', 'Order at the Los Pollos Hermanos counter (Gus is serving) and the tray fills up. Then call Saul.'],
      ['Others online', 'Other drivers show as ghost Azteks.'],
    ],
  },
  '/c-137': { about: ABOUT['/c-137'], ...C137 },
  '/curve': { about: ABOUT['/curve'], ...CURVE },
  // a Rick and Morty planet, landed on from the universe map (/c-137/<id>)
  '/c-137/planet': {
    about: 'A planet from the show, landed on from the universe map. Gazorpazorp is a whole world: the cruiser sets down and you climb out as Rick, Morty beside you. The others you walk into as Morty, through a portal, with something to do.',
    keys: [
      {
        rows: [
          ['W A S D / ← ↑ ↓ →', 'Walk'],
          ['Shift', 'Run'],
          ['Space', 'Jump'],
          ['Click, then the mouse', 'Look round (Esc lets go)'],
          ['E', 'Talk, take, ride, get in the cruiser: whatever the prompt says'],
          ['F', 'Fire the portal gun (on a planet the cruiser landed on)'],
          ['M', 'Things to do'],
          ['V', 'Third or first person (P, on Gazorpazorp)'],
          ['B', 'Hold for the emote wheel'],
          ['H', 'The Hangar: the crew’s looks, and the cruiser’s arms, powers, skills and shipyard (C, on a small planet, opens it on the crew)'],
          ['Esc', 'On Gazorpazorp, the menu: the world, Back to space, the Hangar, settings and help (on a planet you walked into, the portal behind you is the way out)'],
        ],
      },
      {
        label: 'On a ride',
        rows: [
          ['W S', 'Throttle, and back'],
          ['A D', 'Steer'],
          ['Shift', 'Boost'],
          ['Space', 'Climb (the glider: let go and it sinks)'],
          ['E', 'Get off'],
        ],
      },
    ],
    touch: [{ rows: [...WALK_TOUCH, ['Tap', 'Jump, fire and act, on their buttons']] }],
    tips: [
      ['The way out', 'Where the cruiser set you down, E at it takes off, back out to space by the planet. On a planet you walked into, the portal you came in by, just behind you, does it.'],
      ['The compass', 'The places to find are on the bar at the top, with how far: walk up to one and it’s found, and kept for next time.'],
      ['Run', 'Some of the people here come for you. Caught, you’re back where you came in.'],
      ['Rides', 'Where the cruiser set down there’s something to ride: the rock sled on Gazorpazorp. E at it gets on; a hover rides over water as well as sand.'],
      ['A minute', 'On Planet Squanch and the Purge Planet, once it goes wrong, get back through the portal inside a minute.'],
      ['The games', 'Bird World, Gear World and Pluto each have a game, with its meter in the corner: the crystals, the city’s cogs, the king’s ear. Lose and you’re back at the portal to try again.'],
      ['The list', 'On a planet you walked into, what you do counts on Dimension C-137’s list of things to do too.'],
    ],
  },
  '/c-137/citadel': {
    about: ABOUT['/c-137/citadel'],
    keys: [{ rows: [...WALK, VIEW_ROW, ['1 2 3 4', 'Answer'], ['Space', 'Drop a wafer (Simple Rick’s)'], ['Esc', 'Leave a scene'], ['H', 'The Hangar: the crew’s looks, and the cruiser’s arms, powers, skills and shipyard'], ['C', 'The Hangar, on the crew']] }],
    touch: [{ rows: [...WALK_TOUCH, ['Tap', 'The prompt, and the answers'], ['View', 'Its chip under the map: out of Rick’s eyes, and back']] }],
    tips: [
      ['Morty Day Care', 'Six Mortys are loose. They run from you, so come at them from the far side and drive them through the gate.'],
      ['Simple Rick’s', 'Lay the next layer as the dispenser swings over the stack. What hangs over is cut off. Three good wafers.'],
      ['The Council', 'Answer the way C-137 would. Grovelling gets you held in contempt.'],
      ['Election day', 'Once the first three are done: hear out three voters, then vote at Candidate Morty’s booth.'],
      ['Red alert', 'The Cop Ricks see in a cone and hear you running. The core, the kiosks and the planters hide you; the benches don’t. Get to the hangar.'],
      ['The story', 'The Citadel is episode 10 of the story: its step heads the line at the top, and getting away in the cruiser ends it.'],
    ],
  },
  '/dot-matrix': {
    about: ABOUT['/dot-matrix'],
    keys: [
      {
        rows: [
          ['W A S D / ← ↑ ↓ →', 'Walk'],
          ['Space / Z', 'Jump (hold to jump higher)'],
          ['X / Enter', 'Read a sign, play the Game Boy or the N64, go down a pipe'],
          ['Q E', 'Turn the camera'],
          VIEW_ROW,
          ['Drag', 'Turn the island'],
          ['+ − / wheel', 'Zoom'],
          ['M', 'The cartridges, with hints'],
        ],
      },
    ],
    touch: [{ rows: [['Pad', 'Walk'], ['A', 'Jump'], ['B', 'Read, play, go down'], ['Drag', 'Turn the island'], ['Menu', 'View: over the shoulder, or through his eyes']] }],
    tips: [
      ['The cartridges', 'Eight of them, each one a project of mine, hidden round the island.'],
      ['Mind', 'Jump on the walkers; walking into one hurts. A plant won’t come up while you stand on its pipe. Three hearts, and a “?” block gives one back.'],
      ['The screen', 'Screen, in the Menu, switches between the DMG’s greens, the Pocket’s greys and the Light’s teal.'],
    ],
  },
  '/dot-matrix/64': {
    about: ABOUT['/dot-matrix/64'],
    keys: [
      {
        label: 'The N64 (your own ROM)',
        rows: [
          ['W A S D', 'Control Stick'],
          ['Space', 'A (jump)'],
          ['J', 'B (punch)'],
          ['Shift', 'Z (crouch)'],
          ['← ↑ ↓ →', 'C buttons (the camera)'],
          ['Enter', 'Start'],
          ['Q E', 'L and R'],
          ['Hold both stick buttons', 'Leave the emulator and return to the island after one second'],
        ],
      },
      {
        label: 'The fan tribute',
        rows: TRIBUTE_KEYS, // (the pause screen's too: ./mario64.js)
      },
    ],
    touch: [
      { label: 'The N64 (your own ROM)', rows: [['On-screen pad', 'The emulator’s own N64 controller']] },
      { label: 'The fan tribute', rows: TRIBUTE_TOUCH },
    ],
    tips: [
      ['The N64', 'It plays a real N64 game: give it your own Super Mario 64 ROM (.z64, .n64 or .v64) and it boots in the browser. The file stays on your device, kept for next time until you forget it. A controller works; the emulator’s menu along its bottom edge has its controls, save states and full screen.'],
      ['The paintings', 'In the tribute: jump into one to go to its world. Each world has three Power Stars; a star sends you back to the castle.'],
      ['The star doors', 'They open at so many stars. The number is on the door.'],
      ['Moves', 'Run and turn hard to side flip; crouch and jump to backflip; run, crouch and jump to long jump. Jump into a wall and jump again as you touch it to wall kick.'],
      ['Health', 'Eight wedges. A coin gives one back, and fifty coins are a life. Under water the meter is your air: come up before it runs out.'],
      ['Bob-omb Ridge', 'King Bob-omb is on the summit: get behind him, pick him up and throw him. Eight red coins make a star. Pound the Chain Chomp’s post three times.'],
      ['The look', 'On the title and the pause menu: Modern, Ultra or the N64’s own.'],
      ['A controller', TRIBUTE_PAD],
    ],
  },
  '/dot-matrix/minecraft': {
    about: ABOUT['/dot-matrix/minecraft'],
    keys: [
      {
        rows: [
          ['W A S D / ← ↑ ↓ →', 'Walk'],
          ['Mouse', 'Look (click the world first to hold the pointer)'],
          ['Space', 'Jump; swim up'],
          ['Shift', 'Sneak (you won’t walk off an edge)'],
          ['Ctrl / W twice', 'Sprint'],
          ['Click (hold)', 'Dig the block under the crosshair'],
          ['Right-click', 'Place the held block; open a crafting table'],
          ['1 – 9 / wheel', 'The hotbar'],
          ['E', 'The inventory and its 2 × 2 crafting'],
          ['Q', 'Drop one of what you hold (Ctrl Q: all)'],
          ['V / F5', 'First or third person'],
          ['Esc', 'Pause'],
        ],
      },
    ],
    pad: [{ label: 'The tribute', rows: [['Left stick / Right stick', 'Walk and look'], ['A / Cross', 'Jump'], ['B / Circle', 'Sneak'], ['L3', 'Sprint'], ['RT / R2', 'Dig'], ['LT / L2', 'Use or place'], ['LB / L1 and RB / R1', 'Change hotbar slot'], ['Y / Triangle', 'Open or close the inventory'], ['R3', 'Change view'], ['Start / Options', 'Pause']] }],
    touch: [{ rows: [['Stick', 'Walk'], ['Drag', 'Look'], ['Jump', 'Jump; swim up'], ['Sneak', 'Sneak'], ['Pause', 'The game menu, and the view: first or third person']] }],
    tips: [
      ['The game itself', 'With the password, Minecraft 1.12.2 and 1.8.8 run right here (Eaglercraft): singleplayer worlds saved on this device, worlds to import and export, and Open to LAN for friends. Its controls are the game’s own.'],
      ['The tribute', 'Without it, the tribute built for this site: the keys above.'],
      ['The world', 'Endless, and made from its seed: the same seed is the same world. New world on the title starts another.'],
      ['The textures', 'The game’s own, from Minecraft 1.21.11, used with Mojang’s permission.'],
      ['Crafting', 'A log makes four planks, two planks four sticks, four planks a crafting table. Right-click the table for its 3 × 3: three planks over two sticks is a pickaxe. In a screen, click picks up and puts down, right-click halves a stack or puts one, Shift-click sends it across.'],
      ['Saving', 'What you dig and build is kept on this device, and the same world comes back next time.'],
      ['The night', 'A day is twenty minutes. Torches (coal over a stick) and glowstone push the dark back; a bed (three wool over three planks) sleeps the night away and moves where you wake.'],
      ['Underground', 'Caves, ores, water and lava that flow, a furnace (ore and coal), a chest, hunger, and the night that kills.'],
    ],
  },
  '/earth': {
    about: ABOUT['/earth'],
    pad: [{ rows: [['Left stick / D-pad', 'Steer the plane'], ['Right stick', 'Look round'], ['A / Cross or RT / R2', 'Fly faster'], ['B / Circle', 'Barrel roll'], ['X / Square', 'Orbit or fly'], ['Y / Triangle', 'Open the passport'], ['RB / R1', 'Cockpit or chase camera'], ['Start / Options', 'Open the menu']] }],
    keys: [
      { label: 'From orbit', rows: [['Drag', 'Turn the globe'], ['Click', 'A place, to fly there'], ['M', 'Down to the globe, or back up']] },
      { label: 'Flying', rows: [['W A S D / ← ↑ ↓ →', 'Turn, climb and descend'], ['Shift / Space', 'Faster'], ['R', 'A barrel roll'], ['Drag', 'Look round'], ['V', 'Cockpit or chase camera'], ['P', 'The passport'], ['N', 'Always day'], ['Esc', 'Take the controls back from the autopilot']] },
    ],
    touch: [{ rows: [['Drag', 'Turn the globe'], ['Stick', 'Fly'], ['Faster', 'Go faster'], ['Roll', 'A barrel roll']] }],
    tips: [
      ['From orbit', 'The Earth right now: the sun where it is, so the night side is the real night.'],
      ['The passport', 'Fly over a place to stamp it and get its postcard. Fly here sets the autopilot along the great circle; the arrow at the bottom points at the next place.'],
      ['A controller', 'Works too.'],
    ],
  },
  '/music': {
    about: ABOUT['/music'],
    keys: [{ label: 'The courtyard', rows: [['W A S D', 'Walk'], ['← →', 'Turn'], ['Drag', 'Look round'], ['E', 'Sit down to the instrument you’re by'], ['Esc', 'Get up again']] }, { label: 'The sitar and the jal tarang', rows: [['1 to = , Q to ]', 'The frets, or the bowls, in order'], ['hold Space', 'A chikari roll']] }],
    touch: [{ label: 'The courtyard', rows: [...WALK_TOUCH, ['Tap', 'An instrument’s button to play it']] }],
    tips: [
      ['Controller', 'Focus the courtyard to walk with the left stick and look with the right. Square (PlayStation) or X (Xbox) opens a nearby instrument, Options or Start opens the menu, and Circle or B returns to the music room. In an instrument panel, use the D-pad or left stick to move between controls. With the sitar, tabla, harmonium or jal tarang focused, Cross/A, Square/X and Triangle/Y play notes; the bumpers change groups.'],
      ['Tune up', 'Pick a Sa and a raga (nearly fifty of them, or one of your own), then start the tanpura.'],
      ['The hour', 'The courtyard keeps the hour of the raga you tune to: dawn for Bhairav, the dead of night for Malkauns, rain for Megh. This hour’s raga picks one for the time it is where you are.'],
      ['Play', 'Click the sitar’s frets, the harmonium’s keys, the tabla or the jal tarang’s bowls. Everything tunes to the same Sa. Record the room keeps what you play.'],
      ['The codex', 'Kirtans of the Swaminarayan sant-poets: find one, read and hear it on Anirdesh, and tune the room to its raga.'],
    ],
  },
  '/terminal': {
    keys: [{ rows: [['Enter', 'Run a command'], ['Tab', 'Complete'], ['↑ ↓', 'Walk the history'], ['Ctrl+L', 'Clear']] }],
    tips: [['Commands', 'Type help. Try worlds, order66, deathstar or language.'], ['The screen', 'Lines decode as they print, and a command that fails tears the picture. Motion: Reduced in the settings holds it still.']],
  },
  '/travel': {
    tips: [
      ['The globe', 'Drag to spin it, and click a place to fly there.'],
      ['Fly there yourself', 'Earth, on the universe map, puts you in a little plane to every place on it.'],
      FEED_TIP,
    ],
  },
};

// The site's own keys, after ⌘K (the guide adds that one, in this device's way)
export const SHORTCUTS = [
  ['?', 'The guide'],
  ['\\', 'Switch between the universe and the classic site, to the same place in the other'],
  ['Esc', 'Close whatever’s open'],
  ['↑ ↑ ↓ ↓ ← → ← → B A', 'Lightspeed'],
];

export const SITE = [
  ['Two ways round', 'The switch at the top, Universe or Classic site: fly through the universe, or read the classic site. Either takes you to the same place in the other (rest on it and it says where), and the site remembers which you picked. The \\ key does the same from either. Going across and back is a step: the page keeps its place and the map its ship.'],
  ['Controller', 'On the classic site and in menus, use the D-pad or left stick to move focus, Cross (PlayStation) or A (Xbox) to select, and Circle or B to close a dialog. The right stick scrolls; left and right adjust a focused slider or list. Select a text field to open the controller keyboard. On pages with a Browse page prompt, press View (Xbox) or Create (PlayStation) to switch between the world and its surrounding page. For a nearby speaker, hold LT/L2 and choose Talk, Greet or Challenge. With a keyboard or mouse, hold left Alt or the right mouse button and use 1/2/3, or left click, wheel up and wheel down. Games have their own controls, shown in their guide.'],
  ['Getting around', 'The menu at the top, or the command palette, which goes anywhere and does most things. The Terminal page takes commands too.'],
  ['Colours', 'The dot in the menu picks the site’s colours: each company I’ve worked at, any fan world’s you’ve unlocked, or your own. Each brings a background: quiet for the companies, lively for the fan worlds (click an empty part of the page). Switch them off at the bottom of the same menu.'],
  ['Settings', 'The gear beside the colours (or ⌘K, Settings) sets the quality: Auto picks what this machine can draw, or choose Low, Medium, High or Ultra yourself. Sound, motion, sharpness and what your device is doing are there too.'],
  ['Languages', 'Read the whole site in Aurebesh, Cybertronian or Dwarf runes, from the Off the clock row, ⌘K, or the Death Star, Middle-earth and Cybertron pages. Back to English is always at the bottom of the screen, or type english.'],
  ['Easter eggs', 'One on each main page, and one more on the page that isn’t there. Some words work typed anywhere: try aurebesh, rollout, mellon, snap, twss, parkour, precious, wubbalubbadubdub or say my name.'],
  ['Achievements', 'Each egg you find is counted; the Dundies in Scranton show you where you stand.'],
];

// A path's entry, with its `key` (the entry's own path) and title, or null
export function guideFor(pathname) {
  const key = guideKeyFor(pathname);
  return key && PAGES[key] ? { key, ...GUIDES[key], ...PAGES[key] } : null;
}

// What is said over the Emperor's holocomm on the Destroyer's bridge: the
// visitor's own words as Darth Vader or Admiral Piett, and the Emperor's
// answers, each read off the battle as it stands. Pure: the state machine
// that plays them is ./palpatineRules.js.
//
//   BRANCHES: { vader, piett } → [{ id, key, alt, label }]   the choices offered, in order
//     (G/1, R/2, F/3, Q/4, E/Esc: the same five keys for both, the last always the end)
//   readBattle(ctx) → { phase, foes, capitals, shields, kills, calls }
//     ctx: { foesRemaining, capitalsRemaining, battlePhase, shieldsPct (0 … 100), playerKills, priorCalls };
//     a phase not given is read off the numbers: 'won' with no foes left, 'pressed' under
//     PRESSED_AT of the shields, 'engaged' while any foe stands, 'calm' before the first
//   opening(who, battle) → [{ id, by, text }]          the call answered
//   reply(who, id, battle) → { exchange, orders }      one choice, and what the Emperor grants
//   farewell(who, battle) → [{ id, by, text }]         the call ended by the visitor
//   EMPEROR_LINES: { id → text }   every line the Emperor can speak, each a fixed string, so the
//     desktop's voices job records each once (docs/superpowers/HANDOFF-living-cast.md: fixed lines
//     with ids); a count is never spoken inside his line, it is bucketed (one, a few, many) or left
//     to the visitor's own report, which is read on screen and never recorded
//   count(n) → the number in words to twenty, in figures past it (the visitor's lines only)
//
// An order only ever adds. `orders` holds what the Emperor grants: { broadside: true },
// { launch: true }, { stance: 'flagship' | 'fighters' | 'shields' | 'gather' | 'picket' }. A
// refusal is words alone, never an order: nothing he says takes away what the visitor may do
// (walk to the hangar and fly whenever they like, open fire from any station).
//
// Every line is British English with curly apostrophes and original to the site,
// but for these short beats of the films, kept as they were said: Vader's “What is
// thy bidding, my master?” and “As you wish”; the Emperor's “Everything has
// proceeded as I have foreseen” (`emp.vader.report.won`) and “I can feel your
// anger” (inside `emp.vader.open.pressed`). Nobody from the later films is named.

export const BATTLE_PHASES = Object.freeze(['calm', 'engaged', 'pressed', 'won']);
export const PRESSED_AT = 0.35;
// a count of their ships the Emperor speaks of as a bucket: one, a few (to FEW), many
export const FEW = 4;

const choice = (id, key, alt, label) => Object.freeze({ id, key, alt, label });
export const BRANCHES = Object.freeze({
  vader: Object.freeze([
    choice('report', 'G', '1', 'Report the engagement'),
    choice('broadside', 'R', '2', 'Request a full broadside'),
    choice('flagship', 'F', '3', 'Consult on their flagship'),
    choice('launch', 'Q', '4', 'Ask leave to fly your TIE Advanced'),
    choice('end', 'E', 'Esc', 'End transmission'),
  ]),
  piett: Object.freeze([
    choice('report', 'G', '1', 'Report the engagement'),
    choice('orders', 'R', '2', 'Request the Emperor’s orders'),
    choice('vader', 'F', '3', 'Answer for Lord Vader'),
    choice('fleet', 'Q', '4', 'Request more ships'),
    choice('end', 'E', 'Esc', 'End transmission'),
  ]),
});

export const EMPEROR_LINES = Object.freeze({
  // to Lord Vader
  'emp.vader.often': 'You call upon me often, Lord Vader. I trust it is not doubt that moves you.',
  'emp.vader.open.calm': 'The fleet waits upon your word, Lord Vader. Tell me what you sense in the dark beyond the bow.',
  'emp.vader.open.engaged.one': 'I have felt the battle begin, my friend. One of their ships still dares to stand against us.',
  'emp.vader.open.engaged.few': 'I have felt the battle begin, my friend. A handful of their ships still dare to stand against us.',
  'emp.vader.open.engaged.many': 'I have felt the battle begin, my friend. Their fleet still dares to stand against us.',
  'emp.vader.open.pressed': 'Your shields are failing, Lord Vader. I can feel your anger. Use it, but do not let it blind you.',
  'emp.vader.open.won': 'The battle is ended, and the field is ours. I am pleased, Lord Vader.',
  'emp.vader.report.won': 'Everything has proceeded as I have foreseen.',
  'emp.vader.report.quiet': 'Then be patient. They will come to us; they always do.',
  'emp.vader.report.pressed': 'Then end it quickly. A fleet that bleeds too long invites questions I would rather not answer.',
  'emp.vader.report.engaged': 'Good. Let none of them reach hyperspace. Their destruction must be complete.',
  'emp.vader.broadside.none': 'There is nothing left to fire upon, Lord Vader. Hold your guns.',
  'emp.vader.broadside.wait': 'Not with your shields in tatters. Draw them in close, let them believe they are winning, and then strike. Patience.',
  'emp.vader.broadside.yes': 'You have it. Turn every gun upon them, and let them see the full power of the Empire.',
  'emp.vader.flagship.gone': 'Their flagship is gone, and whatever you felt went with it. Do not chase shadows, Lord Vader.',
  'emp.vader.flagship.bend': 'Yes. I sense it too: a will that refuses to bend. Bend it, my friend, or break it.',
  'emp.vader.flagship.many': 'Their capital ships yet stand. Break the largest, and the rest will scatter like leaves.',
  'emp.vader.launch.none': 'There is nothing left out there worthy of you.',
  'emp.vader.launch.wait': 'Your place is on the bridge until their capital ships are broken. But go, if you must; you always do.',
  'emp.vader.launch.yes': 'Go, then. Let their pilots learn what it is to face you alone.',
  'emp.vader.bye.won': 'Rest, my friend. There will be other battles, and greater ones.',
  'emp.vader.bye': 'See that you do not. Go now.',
  // to Admiral Piett
  'emp.piett.expected': 'Admiral. I expected Lord Vader. No matter: you will carry my words to him.',
  'emp.piett.again': 'You again, Admiral. Lord Vader must find you useful.',
  'emp.piett.open.calm': 'The sector is still. Stillness is when the careless officer dies.',
  'emp.piett.open.engaged.one': 'One of their ships remains, Admiral. Explain to me why.',
  'emp.piett.open.engaged.more': 'Their ships remain, Admiral. Explain to me why.',
  'emp.piett.open.pressed': 'Your shields are weakening. I trust you have not come to tell me you are losing.',
  'emp.piett.open.won': 'I am told the battle is won. Report.',
  'emp.piett.report.calm': 'Quiet does not last. Keep your guns warm.',
  'emp.piett.report.engaged': 'Numbers are not victory, Admiral. Bring me victory.',
  'emp.piett.report.pressed': 'Holding is not enough. Bring the ship about and give Lord Vader the battle he wants.',
  'emp.piett.report.won': 'Then you have done well, Admiral. Lord Vader may yet let you keep your post.',
  'emp.piett.orders.gather': 'Gather what is left of them. I want survivors to question.',
  'emp.piett.orders.picket': 'Set a picket at the edge of the system, and wait.',
  'emp.piett.orders.shields': 'Angle your deflectors to the bow and keep the enemy before you. Do not show them your flank.',
  'emp.piett.orders.flagship': 'Hold your line and concentrate your fire upon their flagship. Do not let it slip away.',
  'emp.piett.orders.fighters': 'Hunt down their fighters, one by one. Let none of them return to tell of it.',
  'emp.piett.vader': 'Then serve him well, Admiral. Lord Vader does not tolerate failure, and neither do I. Do not fail him.',
  'emp.piett.fleet.pressed': 'You have the ships you require, Admiral. Use them better.',
  'emp.piett.fleet': 'You have what you need. Ask me again, and Lord Vader will hear of it.',
  'emp.piett.bye.won': 'Tell Lord Vader I am pleased. He will know what that is worth.',
  'emp.piett.bye': 'Remember, Admiral: Lord Vader does not forgive.',
});

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const count = (n) => (Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : String(Math.max(0, Math.round(n || 0))));
const Count = (n) => {
  const w = count(n);
  return w.charAt(0).toUpperCase() + w.slice(1);
};
const ships = (n) => `${count(n)} ${n === 1 ? 'ship' : 'ships'}`;
const whole = (n, fallback = 0) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback);
// how the Emperor speaks of a number of their ships
const bucket = (n) => (n <= 1 ? 'one' : n <= FEW ? 'few' : 'many');

export function readBattle(ctx = {}) {
  const foes = whole(ctx.foesRemaining);
  const capitals = Math.min(foes, whole(ctx.capitalsRemaining));
  const pct = Number.isFinite(ctx.shieldsPct) ? ctx.shieldsPct : 100;
  const shields = Math.min(1, Math.max(0, pct / 100));
  const kills = whole(ctx.playerKills);
  const calls = whole(ctx.priorCalls);
  let phase = BATTLE_PHASES.includes(ctx.battlePhase) ? ctx.battlePhase : null;
  if (!phase) {
    if (foes === 0) phase = kills > 0 ? 'won' : 'calm';
    else if (shields < PRESSED_AT) phase = 'pressed';
    else phase = 'engaged';
  }
  return { phase, foes, capitals, shields, kills, calls };
}

// the Emperor's: a fixed line by its id; the visitor's: an id for the beat, the words as they fall
const E = (id) => ({ id, by: 'emperor', text: EMPEROR_LINES[id] });
const V = (id, text) => ({ id, by: 'vader', text });
const P = (id, text) => ({ id, by: 'piett', text });

// ——— Darth Vader ———

function vaderOpening(b) {
  const greeting = b.calls > 0 ? V('vader.return', 'Master. I return to you.') : V('vader.bidding', 'What is thy bidding, my master?');
  const again = b.calls > 2 ? E('emp.vader.often') : null;
  const word = b.phase === 'engaged' ? E(`emp.vader.open.engaged.${bucket(b.foes)}`) : E(`emp.vader.open.${b.phase}`);
  return [greeting, ...(again ? [again] : []), word];
}

function vaderReply(id, b) {
  if (id === 'report') {
    if (b.phase === 'won' || b.foes === 0) {
      return {
        exchange: b.kills > 0
          ? [V('vader.report.won', `Their fleet is destroyed, master. ${Count(b.kills)} of their ships ${b.kills === 1 ? 'was' : 'were'} destroyed by my guns.`), E('emp.vader.report.won')]
          : [V('vader.report.quiet', 'The sector is quiet, master. Nothing stands before us.'), E('emp.vader.report.quiet')],
        orders: {},
      };
    }
    const report = V('vader.report', `${Count(b.foes)} enemy ${b.foes === 1 ? 'ship remains' : 'ships remain'}, ${count(b.capitals)} of them capital ${b.capitals === 1 ? 'ship' : 'ships'}. My gunners have destroyed ${count(b.kills)}. None will escape.`);
    const answer = b.phase === 'pressed'
      ? E('emp.vader.report.pressed')
      : E('emp.vader.report.engaged');
    return { exchange: [report, answer], orders: {} };
  }
  if (id === 'broadside') {
    const ask = V('vader.broadside', 'Master, I ask your authority to bring the fleet broadside and open fire with every battery.');
    if (b.foes === 0) return { exchange: [ask, E('emp.vader.broadside.none')], orders: {} };
    if (b.shields < PRESSED_AT) {
      return { exchange: [ask, E('emp.vader.broadside.wait')], orders: {} };
    }
    return {
      exchange: [ask, E('emp.vader.broadside.yes'), V('vader.wish', 'As you wish.')],
      orders: { broadside: true },
    };
  }
  if (id === 'flagship') {
    const sense = V('vader.flagship', 'Their flagship. Something aboard it disturbs the Force.');
    if (b.capitals === 0) {
      return { exchange: [sense, E('emp.vader.flagship.gone')], orders: {} };
    }
    const more = b.capitals > 1 ? [E('emp.vader.flagship.many')] : [];
    return { exchange: [sense, E('emp.vader.flagship.bend'), ...more], orders: {} };
  }
  if (id === 'launch') {
    const ask = V('vader.launch', 'Master, give me leave to take my TIE Advanced into the battle myself.');
    if (b.foes === 0) return { exchange: [ask, E('emp.vader.launch.none')], orders: {} };
    if (b.capitals > 1) {
      // (words, never a lock: the hangar and the TIE stay his whenever he walks to them)
      return { exchange: [ask, E('emp.vader.launch.wait')], orders: {} };
    }
    return {
      exchange: [ask, E('emp.vader.launch.yes'), V('vader.ready', 'Have my ship made ready.')],
      orders: { launch: true },
    };
  }
  return null;
}

function vaderFarewell(b) {
  if (b.phase === 'won') return [V('vader.bye.won', 'The fleet is yours, master.'), E('emp.vader.bye.won')];
  return [V('vader.bye', 'I will not fail you, master.'), E('emp.vader.bye')];
}

// ——— Admiral Piett ———

function piettOpening(b) {
  const greeting = P('piett.greet', 'Your Majesty. Admiral Piett, at your service.');
  const expected = b.calls > 0
    ? E('emp.piett.again')
    : E('emp.piett.expected');
  const word = b.phase === 'engaged' ? E(`emp.piett.open.engaged.${b.foes <= 1 ? 'one' : 'more'}`) : E(`emp.piett.open.${b.phase}`);
  return [greeting, expected, word];
}

function piettReply(id, b) {
  if (id === 'report') {
    const lines = {
      calm: [P('piett.report.calm', 'All quiet, Your Majesty. Our patrols report nothing.'), E('emp.piett.report.calm')],
      engaged: [P('piett.report.engaged', `We are engaged, Your Majesty. ${Count(b.foes)} enemy ${b.foes === 1 ? 'ship remains' : 'ships remain'}; our gunners have accounted for ${count(b.kills)}.`), E('emp.piett.report.engaged')],
      pressed: [P('piett.report.pressed', `Our shields are at ${Math.round(b.shields * 100)} per cent, Your Majesty. We are holding.`), E('emp.piett.report.pressed')],
      won: [P('piett.report.won', `The enemy fleet is destroyed, Your Majesty: ${ships(b.kills)} by our guns.`), E('emp.piett.report.won')],
    };
    return { exchange: lines[b.phase], orders: {} };
  }
  if (id === 'orders') {
    const ask = P('piett.orders', 'Have you orders for the fleet, Your Majesty?');
    const yes = P('piett.once', 'At once, Your Majesty.');
    if (b.phase === 'won' || b.foes === 0) {
      return b.kills > 0
        ? { exchange: [ask, E('emp.piett.orders.gather'), yes], orders: { stance: 'gather' } }
        : { exchange: [ask, E('emp.piett.orders.picket'), yes], orders: { stance: 'picket' } };
    }
    if (b.shields < PRESSED_AT) {
      return { exchange: [ask, E('emp.piett.orders.shields'), yes], orders: { stance: 'shields' } };
    }
    if (b.capitals > 0) {
      return { exchange: [ask, E('emp.piett.orders.flagship'), yes], orders: { stance: 'flagship' } };
    }
    return { exchange: [ask, E('emp.piett.orders.fighters'), yes], orders: { stance: 'fighters' } };
  }
  if (id === 'vader') {
    return {
      exchange: [
        P('piett.vader', 'Lord Vader is aboard, Your Majesty, and in command of the fleet.'),
        E('emp.piett.vader'),
        P('piett.vader.yes', 'I shall not, Your Majesty.'),
      ],
      orders: {},
    };
  }
  if (id === 'fleet') {
    const ask = P('piett.fleet', 'Might I request more ships from the fleet, Your Majesty?');
    const no = b.phase === 'pressed'
      ? E('emp.piett.fleet.pressed')
      : E('emp.piett.fleet');
    return { exchange: [ask, no], orders: {} };
  }
  return null;
}

function piettFarewell(b) {
  const bye = P('piett.bye', 'By your command, Your Majesty.');
  if (b.phase === 'won') return [bye, E('emp.piett.bye.won')];
  return [bye, E('emp.piett.bye')];
}

const who_ = (who) => (who === 'piett' ? 'piett' : 'vader');
export const opening = (who, b) => (who_(who) === 'piett' ? piettOpening(b) : vaderOpening(b));
export const reply = (who, id, b) => (who_(who) === 'piett' ? piettReply(id, b) : vaderReply(id, b));
export const farewell = (who, b) => (who_(who) === 'piett' ? piettFarewell(b) : vaderFarewell(b));

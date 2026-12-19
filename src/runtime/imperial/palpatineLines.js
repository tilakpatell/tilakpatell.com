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
//   opening(who, battle) → [{ by, text }]          the call answered
//   reply(who, id, battle) → { exchange, orders }  one choice, and what the Emperor decided
//     (orders: { broadside | launch | stance | reinforce } for the scene to act on, or {})
//   farewell(who, battle) → [{ by, text }]         the call ended by the visitor
//   count(n) → the number in words to twenty, in figures past it
//
// Every line is British English with curly apostrophes, original to the site
// but for a few short beats of the films (Vader's greeting and his “As you
// wish”), and names nobody from the later films.

export const BATTLE_PHASES = Object.freeze(['calm', 'engaged', 'pressed', 'won']);
export const PRESSED_AT = 0.35;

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

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const count = (n) => (Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : String(Math.max(0, Math.round(n || 0))));
const Count = (n) => {
  const w = count(n);
  return w.charAt(0).toUpperCase() + w.slice(1);
};
const ships = (n) => `${count(n)} ${n === 1 ? 'ship' : 'ships'}`;
const whole = (n, fallback = 0) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback);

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

const E = (text) => ({ by: 'emperor', text });
const V = (text) => ({ by: 'vader', text });
const P = (text) => ({ by: 'piett', text });

// ——— Darth Vader ———

function vaderOpening(b) {
  const greeting = b.calls > 0 ? V('Master. I return to you.') : V('What is thy bidding, my master?');
  const again = b.calls > 2 ? E(`You call upon me often, Lord Vader. ${Count(b.calls)} times now. I trust it is not doubt that moves you.`) : null;
  const word = {
    calm: E('The fleet waits upon your word, Lord Vader. Tell me what you sense in the dark beyond the bow.'),
    engaged: E(`I have felt the battle begin, my friend. ${Count(b.foes)} of their ${b.foes === 1 ? 'ships still dares' : 'ships still dare'} to stand against us.`),
    pressed: E('Your shields are failing, Lord Vader. I can feel your anger. Use it, but do not let it blind you.'),
    won: E('The battle is ended, and the field is ours. I am pleased, Lord Vader.'),
  }[b.phase];
  return [greeting, ...(again ? [again] : []), word];
}

function vaderReply(id, b) {
  if (id === 'report') {
    if (b.phase === 'won' || b.foes === 0) {
      return {
        exchange: b.kills > 0
          ? [V(`Their fleet is destroyed, master. ${Count(b.kills)} of their ships ${b.kills === 1 ? 'was' : 'were'} destroyed by my guns.`), E('Everything has proceeded as I have foreseen.')]
          : [V('The sector is quiet, master. Nothing stands before us.'), E('Then be patient. They will come to us; they always do.')],
        orders: {},
      };
    }
    const report = V(`${Count(b.foes)} enemy ${b.foes === 1 ? 'ship remains' : 'ships remain'}, ${count(b.capitals)} of them capital ${b.capitals === 1 ? 'ship' : 'ships'}. My gunners have destroyed ${count(b.kills)}. None will escape.`);
    const answer = b.phase === 'pressed'
      ? E('Then end it quickly. A fleet that bleeds too long invites questions I would rather not answer.')
      : E('Good. Let none of them reach hyperspace. Their destruction must be complete.');
    return { exchange: [report, answer], orders: {} };
  }
  if (id === 'broadside') {
    const ask = V('Master, I ask your authority to bring the fleet broadside and open fire with every battery.');
    if (b.foes === 0) return { exchange: [ask, E('There is nothing left to fire upon, Lord Vader. Hold your guns.')], orders: { broadside: false } };
    if (b.shields < PRESSED_AT) {
      return { exchange: [ask, E('Not with your shields in tatters. Draw them in close, let them believe they are winning, and then strike. Patience.')], orders: { broadside: false } };
    }
    return {
      exchange: [ask, E('You have it. Turn every gun upon them, and let them see the full power of the Empire.'), V('As you wish.')],
      orders: { broadside: true },
    };
  }
  if (id === 'flagship') {
    const sense = V('Their flagship. Something aboard it disturbs the Force.');
    if (b.capitals === 0) {
      return { exchange: [sense, E('Their flagship is gone, and whatever you felt went with it. Do not chase shadows, Lord Vader.')], orders: {} };
    }
    const more = b.capitals > 1 ? [E(`${Count(b.capitals)} capital ships yet stand. Break the largest, and the rest will scatter like leaves.`)] : [];
    return { exchange: [sense, E('Yes. I sense it too: a will that refuses to bend. Bend it, my friend, or break it.'), ...more], orders: {} };
  }
  if (id === 'launch') {
    const ask = V('Master, give me leave to take my TIE Advanced into the battle myself.');
    if (b.foes === 0) return { exchange: [ask, E('There is nothing left out there worthy of you.')], orders: { launch: false } };
    if (b.capitals > 1) {
      return { exchange: [ask, E('No. Your place is on the bridge until their capital ships are broken. Then, and only then.')], orders: { launch: false } };
    }
    return {
      exchange: [ask, E('Go, then. Let their pilots learn what it is to face you alone.'), V('Have my ship made ready.')],
      orders: { launch: true },
    };
  }
  return null;
}

function vaderFarewell(b) {
  if (b.phase === 'won') return [V('The fleet is yours, master.'), E('Rest, my friend. There will be other battles, and greater ones.')];
  return [V('I will not fail you, master.'), E('See that you do not. Go now.')];
}

// ——— Admiral Piett ———

function piettOpening(b) {
  const greeting = P('Your Majesty. Admiral Piett, at your service.');
  const expected = b.calls > 0
    ? E('You again, Admiral. Lord Vader must find you useful.')
    : E('Admiral. I expected Lord Vader. No matter: you will carry my words to him.');
  const word = {
    calm: E('The sector is still. Stillness is when the careless officer dies.'),
    engaged: E(`${Count(b.foes)} of their ${b.foes === 1 ? 'ships remains' : 'ships remain'}, Admiral. Explain to me why.`),
    pressed: E('Your shields are weakening. I trust you have not come to tell me you are losing.'),
    won: E('I am told the battle is won. Report.'),
  }[b.phase];
  return [greeting, expected, word];
}

function piettReply(id, b) {
  if (id === 'report') {
    const lines = {
      calm: [P('All quiet, Your Majesty. Our patrols report nothing.'), E('Quiet does not last. Keep your guns warm.')],
      engaged: [P(`We are engaged, Your Majesty. ${Count(b.foes)} enemy ${b.foes === 1 ? 'ship remains' : 'ships remain'}; our gunners have accounted for ${count(b.kills)}.`), E('Numbers are not victory, Admiral. Bring me victory.')],
      pressed: [P(`Our shields are at ${Math.round(b.shields * 100)} per cent, Your Majesty. We are holding.`), E('Holding is not enough. Bring the ship about and give Lord Vader the battle he wants.')],
      won: [P(`The enemy fleet is destroyed, Your Majesty: ${ships(b.kills)} by our guns.`), E('Then you have done well, Admiral. Lord Vader may yet let you keep your post.')],
    };
    return { exchange: lines[b.phase], orders: {} };
  }
  if (id === 'orders') {
    const ask = P('Have you orders for the fleet, Your Majesty?');
    if (b.phase === 'won' || b.foes === 0) {
      return b.kills > 0
        ? { exchange: [ask, E('Gather what is left of them. I want survivors to question.'), P('At once, Your Majesty.')], orders: { stance: 'gather' } }
        : { exchange: [ask, E('Set a picket at the edge of the system, and wait.'), P('At once, Your Majesty.')], orders: { stance: 'picket' } };
    }
    if (b.shields < PRESSED_AT) {
      return { exchange: [ask, E('Angle your deflectors to the bow and keep the enemy before you. Do not show them your flank.'), P('At once, Your Majesty.')], orders: { stance: 'shields' } };
    }
    if (b.capitals > 0) {
      return { exchange: [ask, E('Hold your line and concentrate your fire upon their flagship. Do not let it slip away.'), P('At once, Your Majesty.')], orders: { stance: 'flagship' } };
    }
    return { exchange: [ask, E('Hunt down their fighters, one by one. Let none of them return to tell of it.'), P('At once, Your Majesty.')], orders: { stance: 'fighters' } };
  }
  if (id === 'vader') {
    return {
      exchange: [
        P('Lord Vader is aboard, Your Majesty, and in command of the fleet.'),
        E('Then serve him well, Admiral. Lord Vader does not tolerate failure, and neither do I. Do not fail him.'),
        P('I shall not, Your Majesty.'),
      ],
      orders: {},
    };
  }
  if (id === 'fleet') {
    const ask = P('Might I request more ships from the fleet, Your Majesty?');
    const no = b.phase === 'pressed'
      ? E('You have the ships you require, Admiral. Use them better.')
      : E('You have what you need. Ask me again, and Lord Vader will hear of it.');
    return { exchange: [ask, no], orders: { reinforce: false } };
  }
  return null;
}

function piettFarewell(b) {
  if (b.phase === 'won') return [P('By your command, Your Majesty.'), E('Tell Lord Vader I am pleased. He will know what that is worth.')];
  return [P('By your command, Your Majesty.'), E('Remember, Admiral: Lord Vader does not forgive.')];
}

const who_ = (who) => (who === 'piett' ? 'piett' : 'vader');
export const opening = (who, b) => (who_(who) === 'piett' ? piettOpening(b) : vaderOpening(b));
export const reply = (who, id, b) => (who_(who) === 'piett' ? piettReply(id, b) : vaderReply(id, b));
export const farewell = (who, b) => (who_(who) === 'piett' ? piettFarewell(b) : vaderFarewell(b));

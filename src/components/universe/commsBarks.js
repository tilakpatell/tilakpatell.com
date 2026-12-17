// What the crew may say about an event on the comms (Comms.jsx), and how much
// it matters: the event's kind, its priority, its pool of exchanges, its
// kind's gap and what it's about, for the cast's cadence (lib/npc/cadence.js)
// to say yes or no to. Pure: the sounds stay in Comms.jsx.
//
// barkOf(e, crew, said) → { kind, priority, pool, gap?, about?, after?, follow? } | null
// `said` is the visit's Set of what's been said once (a world's arrival, the
// sun, an ace's first sight), which this adds to.
//
// The priorities (cadence.js): an alert is what the pilot must hear (shields
// going, shot down, a world reached, the sun); news is something new (a pack
// on you, a set piece, a world's people); chatter is a remark on what keeps
// happening (a hit, a kill, a boost, a bump), said only into a quiet.

import { linesFor } from './crews';
import { crewArrivalLines } from './crewArrivalLines';
import { planetLinesFor } from './cataclysm/lines';
import { retold } from './callers';

// ms before the same kind of line again (the cadence's spacing and each
// line's own rest come on top)
export const GAP = { boost: 60_000, bump: 30_000, edge: 60_000, crash: 15_000, pulled: 20_000, traffic: 45_000, kill: 30_000, hit: 45_000, hunted: 30_000, shielded: 30_000, deflect: 20_000, dry: 30_000, closed: 20_000, power: 30_000, refuse: 20_000, hurt: 45_000 };

const one = (lines) => (lines?.length ? [lines] : []);
const b = (kind, priority, lines, more = {}) => (lines?.length || more.pool?.length ? { kind, priority, pool: more.pool ?? one(lines), gap: GAP[kind] ?? 0, ...more } : null);
const once = (said, key) => {
  if (said.has(key)) return false;
  said.add(key);
  return true;
};

export function barkOf(e, crew, said = new Set()) {
  switch (e.type) {
    case 'lines':
      return b(`lines:${e.lines?.[0]?.[0] ?? ''}`, e.priority ?? 'news', e.lines);
    case 'crewArrival':
      return b('crewArrival', 'alert', crewArrivalLines(e.kind, e.mode).map(({ id, text, clip }) => [id, text, clip]));
    case 'arrive':
      return once(said, `arrive:${e.id}`) ? b('arrive', 'alert', linesFor(crew, 'arrive', e.id)) : null;
    case 'launch':
      return once(said, 'launch') ? b('launch', 'news', linesFor(crew, 'launch')) : null;
    case 'boost':
      return b('boost', e.first ? 'news' : 'chatter', linesFor(crew, 'boost'), e.first ? { gap: 0 } : {});
    case 'bump':
      return e.hard ? b('bump', 'chatter', linesFor(crew, 'bump'), { about: e.id ?? 'thing' }) : null;
    case 'pulled':
      return b('pulled', 'news', linesFor(crew, 'pulled'));
    case 'crash':
      if (e.swallowed) return b('swallowed', 'alert', linesFor(crew, 'swallowed'));
      if (e.id === 'sun') return once(said, 'sun') ? b('sun', 'alert', [['comms', 'Oh shit, mother—', 'ohShit']]) : null;
      if (e.kind) return b(`crashInto:${e.kind}`, 'alert', linesFor(crew, 'crashInto', e.kind));
      return b('crash', 'news', linesFor(crew, 'crash'));
    case 'traffic':
      if (once(said, `traffic:${e.kind}`)) return b('traffic', 'news', linesFor(crew, 'traffic', e.kind), { gap: 0 });
      return b('traffic', 'chatter', linesFor(crew, 'traffic', e.kind));
    case 'kill': {
      if (e.ram) return b('kill', 'chatter', linesFor(crew, 'ram', 'kill') ?? linesFor(crew, 'kill', e.kind));
      // its own kind's line, and the any line beside it, for some variety
      const own = crew?.kill?.[e.kind];
      return b('kill', 'chatter', null, { pool: [own, crew?.kill?.any].filter((x) => x?.length) });
    }
    case 'edge':
      return b('edge', 'chatter', linesFor(crew, 'edge'));
    case 'idle':
      return once(said, 'idle') ? b('idle', 'chatter', linesFor(crew, 'idle'), { gap: 0 }) : null;
    case 'dry':
      return b('dry', 'chatter', linesFor(crew, 'siege', 'dry'));
    case 'siege':
      if (e.what === 'shielded') return b('shielded', 'chatter', linesFor(crew, 'siege', 'shielded'));
      if (e.what === 'deflected') return b('deflect', 'chatter', linesFor(crew, 'siege', 'deflect'));
      if (e.what === 'gen') return b('gen', 'alert', linesFor(crew, 'siege', e.left === 0 ? 'shield' : 'gen'));
      if (e.what === 'down') return b('siegeDown', 'alert', linesFor(crew, 'siege', 'down'));
      if (e.what === 'rebuilt') return b('rebuilt', 'news', linesFor(crew, 'siege', 'rebuilt'));
      if (e.what === 'closed') return b('closed', 'chatter', linesFor(crew, 'siege', 'closed'));
      return null;
    case 'interdicted':
      return b('interdicted', 'alert', linesFor(crew, 'interdicted'));
    case 'hunted': {
      // an ace (Vader, Hank, Gus, Evil Morty) gets its own line, the first time
      if (e.ace && once(said, `ace:${e.ace}`)) return b('ace', 'alert', linesFor(crew, 'hunted', e.ace) ?? linesFor(crew, 'hunted', 'ace'));
      return b('hunted', 'news', linesFor(crew, 'hunted', e.faction));
    }
    case 'laser':
      return b('hit', 'chatter', linesFor(crew, 'hit'));
    case 'shields':
      return b('shields', 'alert', linesFor(crew, 'shields'));
    case 'destroyed':
      return b('destroyed', 'alert', linesFor(crew, 'destroyed'));
    case 'escaped':
    case 'cleared':
      return b(e.type, 'news', (e.ram && linesFor(crew, 'ram', 'cleared')) || linesFor(crew, e.type));
    case 'event':
      if (e.id === 'leave') return null;
      // (`calm`: a remark, not news: it waits its turn behind what's being said)
      return b(`event:${e.id}`, e.calm ? 'chatter' : 'news', linesFor(crew, 'event', e.id, e.sub), e.calm ? { after: true, follow: true, gap: 0 } : {});
    case 'foot':
      return footBark(e, crew);
    case 'npc': {
      const lines = linesFor(crew, 'npc', e.id, e.key, e.sub);
      // (an offer or a tip waits for the hello it comes with to be said)
      const news = e.key === 'tip' || e.key === 'offer';
      const told = lines && e.part ? lines.map((l) => retold(crew, l, l[1].replace('{part}', e.part))) : lines;
      return b(`npc:${e.id}:${e.key}`, 'news', told, news ? { after: true, follow: true } : {});
    }
    case 'power':
      if (e.what === 'use') return b('power', e.slot === 'ultimate' ? 'news' : 'chatter', linesFor(crew, 'power', e.id, 'use'), e.slot === 'ultimate' ? { gap: 0 } : {});
      if (e.what === 'ready' && e.slot === 'ultimate') return b('powerReady', 'news', linesFor(crew, 'power', e.id, 'ready'));
      if (e.what === 'big') return b('powerBig', 'news', linesFor(crew, 'power', e.id, 'big'));
      if (e.what === 'denied' && e.why) return b('refuse', 'chatter', linesFor(crew, 'power', e.id, 'refuse', e.why));
      return null;
    case 'cataclysm': {
      const lines = planetLinesFor(e.crew ?? crew?.id, e.what, e.why);
      return e.what === 'refuse' ? b('refuse', 'chatter', lines) : b(`cataclysm:${e.what}`, 'news', lines);
    }
    case 'wonder':
      return once(said, `wonder:${e.id}`) ? b('wonder', 'alert', linesFor(crew, 'wonder', e.id)) : null;
    default:
      return null;
  }
}

function footBark(e, crew) {
  if (e.id === 'out' && e.where === 'station' && e.home) return null; // the crew spoke on the way down its ramp
  if (['portal', 'freeze', 'shrink', 'locked', 'ability', 'boom', 'vent', 'off'].includes(e.id)) return null; // sounds alone
  if (e.id === 'gadget') return b('gadget', 'news', linesFor(crew, 'foot', 'gadget', e.gun));
  if (e.id === 'kill') return b('kill', 'chatter', linesFor(crew, 'foot', 'kill', e.kind));
  if (e.id === 'hurt') return b('hurt', 'chatter', linesFor(crew, 'foot', 'hurt'));
  if (e.id === 'swap') return b('swap', 'news', linesFor(crew, 'foot', 'swap', e.who));
  if (e.id === 'far' || e.id === 'nowhere') return b('edge', 'chatter', linesFor(crew, 'foot', e.id));
  return b(`foot:${e.id}`, e.id === 'down' ? 'alert' : 'news', linesFor(crew, 'foot', e.id, e.who));
}

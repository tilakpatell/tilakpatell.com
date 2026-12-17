// How often the crew speak on the comms, before and after the cast's cadence
// (src/lib/npc/cadence.js): `node scripts/voice-cadence-bench.mjs [--minutes 10] [--seeds 6] [--json out.json]`.
//
// A seeded session of normal flying and fighting is laid down as the events the
// page hands Comms.jsx (launch, boosts, bumps, traffic, worlds reached, the edge,
// and two pack fights: the pack's arrival, hits on you at the dogfight bot's
// rate for a pack by mouse, 17.6 a minute, kills, the shields alarm, the pack
// cleared, the ship's lesser power). Each is said, or not, by two rule sets on
// the same queue: `before`, the comms' rules as they were on main on 16 Dec 2026
// (a gap a kind, one fixed exchange an event, an urgent line replacing what
// waits), and `after`, commsBarks.js through the cadence. A line takes the time
// Comms.jsx gives it to be read (1.5 s and 42 ms a character; a clip 1.2 s and
// 32 ms). What it counts, per minute of session and over every crew:
//   lines      lines said
//   fightLines lines said in the fights (3 of each 10 minutes; per minute of session)
//   repeats    a line (its speaker and words) said again within two minutes
//   cut        exchanges cut off before their last line (stepped on)
//   chatterCut news or an alert cut off by chatter
//   late       chatter said more than 5 s after what it was about
//   offContext a line naming a planet said for something that wasn't one
// The trace is a model of a session, not a recording; scripts/dogfight-bot.mjs
// is where the hit rate comes from.

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const MINUTES = Number(opt('minutes', 10));
const SEEDS = Number(opt('seeds', 6));
const JSON_OUT = opt('json', null);

const { createServer } = await import('vite');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const load = (p) => vite.ssrLoadModule(p);
  const { CREWS, linesFor } = await load('/src/components/universe/crews.js');
  const { barkOf } = await load('/src/components/universe/commsBarks.js');
  const { createCadence, outranks } = await load('/src/lib/npc/cadence.js');

  const rng = (seed) => {
    let s = seed >>> 0 || 1;
    return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  };
  const expo = (r, perMin) => (-Math.log(1 - r()) * 60_000) / perMin;

  // the session's events, in time order
  function trace(crew, seed) {
    const r = rng(seed);
    const end = MINUTES * 60_000;
    const ev = [];
    const at = (t, e) => t < end && ev.push({ t, e });
    const pick = (o) => {
      const keys = Object.keys(o ?? {});
      return keys.length ? keys[Math.floor(r() * keys.length)] : null;
    };
    at(500, { type: 'launch' });
    at(1500, { type: 'boost', first: true });
    for (let t = 1500 + expo(r, 5); t < end; t += expo(r, 5)) at(t, { type: 'boost' });
    for (let t = expo(r, 3); t < end; t += expo(r, 3)) at(t, { type: 'bump', id: r() < 0.7 ? 'rock' : 'freighter', hard: r() < 0.35, force: 1 });
    for (let t = expo(r, 2); t < end; t += expo(r, 2)) at(t, { type: 'traffic', kind: pick(crew.traffic) });
    const worlds = Object.keys(crew.arrive ?? {});
    for (let t = 45_000, i = 0; t < end; t += 70_000 + r() * 50_000, i++) if (worlds.length) at(t, { type: 'arrive', id: worlds[(seed + i) % worlds.length] });
    for (let t = expo(r, 0.5); t < end; t += expo(r, 0.5)) at(t, { type: 'edge' });
    at(end * 0.8, { type: 'idle' });
    // two fights of 90 s
    for (const start of [end * 0.2, end * 0.6]) {
      const faction = pick(crew.hunted);
      at(start, { type: 'hunted', faction });
      for (let t = start + expo(r, 17.6); t < start + 90_000; t += expo(r, 17.6)) at(t, { type: 'laser' });
      for (let t = start + 12_000; t < start + 85_000; t += 12_000 + r() * 8_000) at(t, { type: 'kill', kind: pick(crew.kill) });
      at(start + 50_000, { type: 'shields' });
      for (let t = start + expo(r, 3); t < start + 90_000; t += expo(r, 3)) at(t, { type: 'power', id: 'p', what: 'use', slot: 'q' });
      at(start + 90_000, { type: 'cleared' });
    }
    return ev.sort((a, b) => a.t - b.t);
  }

  // the comms' rules as they were (Comms.jsx before this change): what an event says, and how
  const OLD_GAP = { boost: 25000, bump: 12000, edge: 20000, traffic: 18000, kill: 9000, hit: 14000, hunted: 8000, power: 15000 };
  function before(crew) {
    const lastAt = {};
    const said = new Set();
    const often = (k, t) => {
      if (t - (lastAt[k] ?? -Infinity) < OLD_GAP[k]) return false;
      lastAt[k] = t;
      return true;
    };
    return (e, t) => {
      const u = (lines, urgent = true) => ({ lines, priority: urgent ? 'alert' : 'chatter', urgent });
      switch (e.type) {
        case 'launch':
          return said.has('launch') ? null : (said.add('launch'), u(linesFor(crew, 'launch'), false));
        case 'boost':
          return e.first || often('boost', t) ? u(linesFor(crew, 'boost'), false) : null;
        case 'bump':
          return e.hard && often('bump', t) ? { ...u(linesFor(crew, 'bump')), about: e.id } : null;
        case 'traffic': {
          const key = `traffic:${e.kind}`;
          if (!said.has(key) || often('traffic', t)) return (said.add(key), u(linesFor(crew, 'traffic', e.kind), false));
          return null;
        }
        case 'arrive':
          return said.has(`arrive:${e.id}`) ? null : (said.add(`arrive:${e.id}`), u(linesFor(crew, 'arrive', e.id)));
        case 'edge':
          return often('edge', t) ? u(linesFor(crew, 'edge'), false) : null;
        case 'idle':
          return said.has('idle') ? null : (said.add('idle'), u(linesFor(crew, 'idle'), false));
        case 'hunted':
          return often('hunted', t) ? u(linesFor(crew, 'hunted', e.faction)) : null;
        case 'laser':
          return often('hit', t) ? u(linesFor(crew, 'hit'), false) : null;
        case 'kill':
          return often('kill', t) ? u(linesFor(crew, 'kill', e.kind)) : null;
        case 'shields':
          return u(linesFor(crew, 'shields'));
        case 'cleared':
          return u(linesFor(crew, 'cleared'));
        case 'power':
          return often('power', t) ? u(linesFor(crew, 'power', e.id, 'use')) : null;
        default:
          return null;
      }
    };
  }

  const length = (l) => (l[2] ? 1200 + l[1].length * 32 : 1500 + l[1].length * 42);

  // one session through the queue (Comms.jsx's run and say), by one rule set
  function play(events, rules) {
    const fights = events.filter((x) => x.e.type === 'hunted').map((x) => [x.t, x.t + 90_000]);
    const out = { lines: 0, fightLines: 0, repeats: 0, cut: 0, chatterCut: 0, late: 0, offContext: 0, saidLines: [] };
    let queue = []; // { l, meta }
    let playing = null; // { meta, endsAt }
    let busyPriority = null;
    const lastSaid = new Map();
    const startNext = (t) => {
      while (queue.length) {
        const { l, meta } = queue.shift();
        if (rules.fresh && !meta.begun && t > meta.until) continue;
        if (!meta.begun) {
          meta.begun = true;
          if (meta.priority === 'chatter' && t - meta.at > 5_000) out.late += 1;
        }
        const key = `${l[0]}|${l[1]}`;
        if (t - (lastSaid.get(key) ?? -Infinity) < 120_000) out.repeats += 1;
        lastSaid.set(key, t);
        if (fights.some(([a, b]) => t >= a && t < b)) out.fightLines += 1;
        meta.said += 1;
        out.lines += 1;
        if (/\bplanets?\b/i.test(l[1]) && meta.about && meta.about !== 'planet') out.offContext += 1;
        out.saidLines.push({ t, who: l[0], text: l[1] });
        busyPriority = meta.priority;
        playing = { meta, endsAt: t + length(l) + 300 };
        return;
      }
      playing = null;
      busyPriority = null;
    };
    const advance = (t) => {
      while (playing && playing.endsAt <= t) startNext(playing.endsAt);
    };
    const replace = (lines, meta, t, byChatter) => {
      for (const q of queue) if (q.meta !== meta && !q.meta.counted && q.meta.begun && q.meta.said < q.meta.lines.length) {
        q.meta.counted = true;
        out.cut += 1;
        if (byChatter && q.meta.priority !== 'chatter') out.chatterCut += 1;
      }
      queue = lines;
      if (!playing) startNext(t);
    };
    for (const { t, e } of events) {
      advance(t);
      const r = rules.ask(e, t, busyPriority);
      if (!r || !r.lines?.length) continue;
      const meta = { lines: r.lines, priority: r.priority, at: t, until: t + (r.ttl ?? Infinity), said: 0, begun: false, about: r.about };
      const lines = r.lines.map((l) => ({ l, meta }));
      if (r.after) {
        queue.push(...lines);
        if (!playing) startNext(t);
      } else if (!playing) replace(lines, meta, t, r.priority === 'chatter');
      else if (r.replaces) replace(lines, meta, t, r.priority === 'chatter');
    }
    advance(Infinity);
    return out;
  }

  const TTL = { chatter: 5000, news: 15000, alert: 15000 };
  const rulesBefore = (crew) => {
    const f = before(crew);
    return { ask: (e, t) => {
      const r = f(e, t);
      return r && r.lines ? { ...r, replaces: r.urgent } : null;
    } };
  };
  const rulesAfter = (crew) => {
    let now = 0;
    const k = createCadence({ now: () => now });
    const said = new Set();
    return {
      fresh: true,
      ask: (e, t, busy) => {
        now = t;
        const ask = barkOf(e, crew, said);
        if (!ask) return null;
        if (!ask.after && busy && !outranks(ask.priority, busy)) return null;
        const lines = k.ask(ask);
        return lines ? { lines, priority: ask.priority, after: ask.after, about: ask.about, replaces: outranks(ask.priority, busy), ttl: TTL[ask.priority] } : null;
      },
    };
  };

  const sum = { before: {}, after: {} };
  const perCrew = {};
  const samples = {};
  for (const crew of CREWS) {
    for (const [name, make] of [['before', rulesBefore], ['after', rulesAfter]]) {
      for (let s = 1; s <= SEEDS; s++) {
        const o = play(trace(crew, s * 7919 + crew.id.length), make(crew));
        for (const k of ['lines', 'fightLines', 'repeats', 'cut', 'chatterCut', 'late', 'offContext']) {
          sum[name][k] = (sum[name][k] ?? 0) + o[k];
          perCrew[crew.id] ??= { before: {}, after: {} };
          perCrew[crew.id][name][k] = (perCrew[crew.id][name][k] ?? 0) + o[k];
        }
        if (s === 1 && crew.id === 'cruiser') samples[name] = o.saidLines.slice(0, 40).map((x) => `${(x.t / 1000).toFixed(1).padStart(6)} s  ${x.who}: ${x.text}`);
      }
    }
  }
  const minutes = MINUTES * SEEDS * CREWS.length;
  const per = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round((v / minutes) * 100) / 100]));
  const perOne = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round((v / (MINUTES * SEEDS)) * 100) / 100]));
  const perCrewPerMinute = Object.fromEntries(Object.entries(perCrew).map(([id, v]) => [id, { before: perOne(v.before), after: perOne(v.after) }]));
  const result = { minutes: MINUTES, seeds: SEEDS, crews: CREWS.map((c) => c.id), perMinute: { before: per(sum.before), after: per(sum.after) }, perCrewPerMinute, samples };
  if (JSON_OUT) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(JSON_OUT, `${JSON.stringify(result, null, 2)}\n`);
  }
  console.log(`${MINUTES} min × ${SEEDS} seeds × ${CREWS.length} crews; per minute of session:`);
  console.log(`  ${'measure'.padEnd(12)} ${'before'.padStart(8)} ${'after'.padStart(8)}`);
  for (const k of Object.keys(result.perMinute.before)) console.log(`  ${k.padEnd(12)} ${String(result.perMinute.before[k]).padStart(8)} ${String(result.perMinute.after[k]).padStart(8)}`);
  for (const [name, lines] of Object.entries(samples)) {
    console.log(`\nRick and Morty's first lines, seed 1, ${name}:`);
    for (const l of lines.slice(0, 20)) console.log(`  ${l}`);
  }
} finally {
  await vite.close();
}

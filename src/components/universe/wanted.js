// Wanted: the law's chase, after Red Dead Redemption 2 and GTA. Standing
// (standing.js) is what the universe makes of you over time; this is the
// chase happening now, and the bounty that outlives it.
// - Only a crime counts, never a fight you didn't start: shooting down what
//   came for you (the director's hunters, whoever's they are, the pirates,
//   the bounty hunters) is self-defence, and puts nothing on you. A crime is
//   firing on the law's inspector or running from one, shooting down one of
//   its patrols going about its business or an ordinary ship, shooting down
//   the police it sent, bringing down a capital ship, or being recognised
//   with a bounty already on you (`busted`: the stars go by that bounty,
//   RECOGNISED).
// - A crime the law sees (one of its ships near, or the cops already on
//   you) counts at once: stars, and a price on your head. One only the
//   ordinary ships see starts a report: REPORT seconds while any of those
//   witnesses is still near (the scene says which are); shoot them or
//   leave them behind and the report dies with them. One nobody sees
//   doesn't count.
// - Stars (up to STARS) bring the space cops (RESPONSE: who comes, how
//   often, how many at once, how good, whether they hold your drive down,
//   and at five the Most Wanted boss). While they can see you it's a
//   pursuit; out of their sight LOSE_SIGHT seconds and they search where
//   they last saw you (SEARCH seconds by stars, twice as quick once you're
//   out of the SEARCH_ZONE round that spot); seen again, it's a pursuit
//   again; not, and the stars go.
// - It's a sector's (lib/space/address.js's, the chart's squares): the
//   stars and the bounty are the sector's where the crime was, and its law
//   doesn't follow you over the line. Leave the sector and the chase is
//   over (`escaped`); the bounty stays posted there. A bigger bounty
//   travels (REACH, by bountyTier): the neighbouring sectors hear of the
//   second tier, every sector of the third, and where it's heard the chase
//   comes with you, the patrols know you and the bounty hunters come.
// - The bounty stays when the stars go: where it's known it brings bounty
//   hunters (by bountyTier) until you pay it off out of the wallet
//   (economy.js: what you earn shooting down anyone who isn't the law),
//   somewhere you land with no stars on you. Going down clears the stars;
//   brought down with the law on you, it takes what it can of the bounty
//   out of the wallet (`settle`), and the rest stays.
// The bounties are kept per side (sides.js) and sector in storage
// (get(key, fallback) and set(key, value): lib/hooks' `local`); the stars
// and the search are the visit's. Pure (no three.js, no DOM), so it's
// tested in Node; scene.js says what you did, who saw, where you are and
// whether the cops can see you, and sends who RESPONSE says.
//
// createWanted({ storage, key }) → { side(id), sector({ key, cube }) → events,
//   crime(what, { seen, witnesses, at }) → events,
//   tick(dt, { seen, at, witnesses, search }) → events, payOff(credits) →
//   events (a 'paid' one's amount is for the scene to take from the wallet),
//   settle(amount) → events, clear() → events, response(), notices(), stars,
//   phase, bounty (what's known of you here), own (this sector's), total,
//   reach, sectorKey, lastSeen, searchLeft, report, state() }
// A sector is { key, cube: [sx, sy, sz] | null }: a pocket with no cube
// (the Curve) neighbours nothing. Before the scene says where, it's the Core.
// Events: { type: 'wanted', stars, was }, { type: 'bounty', bounty, was },
// { type: 'witness', n, left }, { type: 'reported', stars }, { type:
// 'silenced' }, { type: 'search', left }, { type: 'resighted' }, { type:
// 'lost' } (you got away), { type: 'escaped', from, stars, bounty } (over
// the sector's line, and its law stayed behind), { type: 'entered', key,
// bounty } (into a sector that knows of a bounty on you), { type:
// 'followed', key, stars } (over a line, and the chase came too), { type: 'notice',
// reach, tier } (the bounty's grown, and is heard further), { type: 'paid',
// amount }, { type: 'short', need }, { type: 'chased' } (no paying with the
// law on you), { type: 'fined', amount, left }.

export const STARS = 5;
// what each crime is worth: the bounty it adds, the stars it puts you at
// (at least), and how much of a star on top
export const CRIMES = {
  shotLaw: { bounty: 60, stars: 1 }, // fired on one of theirs
  ran: { bounty: 80, stars: 1 }, // ran from an inspector
  busted: { bounty: 0, known: true }, // recognised, a bounty on you: the stars go by it (RECOGNISED), and with none it's nothing
  killCop: { bounty: 150, stars: 1, add: 0.34 }, // one of the police sent after you: every three, another star
  killPatrol: { bounty: 200, stars: 1, add: 0.5 }, // one of theirs in passing, that wasn't after you: every two, another star
  killCivil: { bounty: 250, stars: 2, add: 0.5 },
  capitalKill: { bounty: 2500, stars: 5 },
};
export const REPORT = 8; // seconds a witness takes to report you
export const LOSE_SIGHT = 3; // seconds out of their sight before they're searching
export const SEARCH = [0, 12, 18, 25, 32, 40]; // seconds they search, by stars
export const SEARCH_ZONE = 60; // map units round where they last saw you
// who comes, by stars: `units` (sides.js's police roles: cop, enforcer,
// heavy, medic) each time, every `every` seconds while fewer than `max` are
// after you, `skill` tiers better than the difficulty's, `interdict`: they
// hold your drive down, `boss`: the Most Wanted comes too
export const RESPONSE = [
  null,
  { every: 30, max: 2, skill: 0, units: ['cop', 'cop'] },
  { every: 24, max: 4, skill: 1, units: ['cop', 'cop', 'enforcer'] },
  { every: 20, max: 6, skill: 1, units: ['enforcer', 'cop', 'heavy'], interdict: true },
  { every: 16, max: 7, skill: 2, units: ['enforcer', 'enforcer', 'heavy', 'medic'], interdict: true },
  { every: 13, max: 9, skill: 2, units: ['enforcer', 'enforcer', 'heavy', 'heavy', 'medic'], interdict: true, boss: true },
];
// a bounty's tier: nobody (0), a bounty hunter now and then (1), more of
// them and tougher (2), the Most Wanted (3)
export const TIERS = [300, 1200, 3000];
export const bountyTier = (b) => TIERS.filter((t) => b >= t).length;
// how far a sector's bounty is heard, by its tier, in sectors (the
// furthest of the three steps): its own sector's alone, the sectors round
// it, every sector there is
export const REACH = [0, 0, 1, Infinity];
// the stars a bounty brings when the law knows you by it, by the tier of
// what's known of you there
export const RECOGNISED = [1, 2, 3, 4];
// where it is before the scene has said: the Core
export const CORE = Object.freeze({ key: 'E:0,0', cube: Object.freeze([0, 0, 0]) });

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const dist = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
const cubeOf = (c) => (Array.isArray(c) && c.length >= 3 && c.slice(0, 3).every(Number.isInteger) ? [c[0], c[1], c[2]] : null);
// sectors between two (the furthest of the three steps); a pocket's next to nothing
const apart = (a, b) => (a && b ? Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) : Infinity);
// whether a sector's bounty is heard in another
export const heardIn = (notice, sector) => notice.key === sector.key || apart(notice.cube, sector.cube) <= REACH[bountyTier(notice.bounty)];

// a side's bounties out of storage: { sectors: { [key]: { bounty, cube } } },
// or the one bounty a side had before they were a sector's (the Core's now)
function read(got) {
  const out = new Map();
  if (!got || typeof got !== 'object') return out;
  if (got.sectors && typeof got.sectors === 'object') {
    for (const [key, n] of Object.entries(got.sectors)) {
      const bounty = num(n?.bounty);
      if (bounty) out.set(key, { key, cube: cubeOf(n.cube), bounty });
    }
  } else if (num(got.bounty)) out.set(CORE.key, { key: CORE.key, cube: [...CORE.cube], bounty: num(got.bounty) });
  return out;
}

export function createWanted({ storage = null, key = 'tp:universe-wanted' } = {}) {
  const stored = storage?.get(key, null);
  const all = stored && typeof stored === 'object' ? stored : {};
  let sideId = null;
  let here = { key: CORE.key, cube: [...CORE.cube] };
  let notices = new Map(); // the side's bounties, by sector: { key, cube, bounty }
  let chase = null; // the sector the chase is over (its bounty's what carries it over a line)
  let level = 0; // stars, and the part-stars on top
  let phase = 'clear';
  let unseen = 0;
  let searchLeft = 0;
  let lastSeen = null;
  let report = null; // { crimes, ids, left }
  const stars = () => Math.min(STARS, Math.floor(level + 1e-9));
  const own = () => notices.get(here.key)?.bounty ?? 0;
  // what's known of you here: this sector's bounty, and every one heard here
  const known = (where = here) => {
    let sum = 0;
    for (const n of notices.values()) if (heardIn(n, where)) sum += n.bounty;
    return sum;
  };
  const save = () => {
    if (!storage || !sideId) return;
    all[sideId] = { sectors: Object.fromEntries([...notices.values()].map((n) => [n.key, { bounty: n.bounty, cube: n.cube }])) };
    storage.set(key, all);
  };
  const calm = () => {
    level = 0;
    phase = 'clear';
    report = null;
    unseen = 0;
    searchLeft = 0;
    chase = null;
  };
  // a crime counted: the stars and the bounty it brings, here
  const commit = (what, where, out) => {
    const c = CRIMES[what];
    const was = stars();
    const wasBounty = known();
    const at = c.known ? RECOGNISED[bountyTier(wasBounty)] : c.stars;
    if (c.known && !wasBounty) return;
    level = Math.min(STARS, Math.max(level, at) + (c.add ?? 0));
    if (c.bounty) {
      const n = notices.get(here.key) ?? { key: here.key, cube: here.cube, bounty: 0 };
      const reach = REACH[bountyTier(n.bounty)];
      n.bounty += c.bounty;
      notices.set(here.key, n);
      const tier = bountyTier(n.bounty);
      if (REACH[tier] > reach) out.push({ type: 'notice', reach: REACH[tier], tier });
    }
    if (where) lastSeen = { x: where.x, y: where.y, z: where.z };
    phase = 'pursuit';
    unseen = 0;
    chase = here.key;
    if (stars() !== was) out.push({ type: 'wanted', stars: stars(), was });
    if (known() !== wasBounty) out.push({ type: 'bounty', bounty: known(), was: wasBounty });
  };

  return {
    // whose law (null: nobody's, and nothing counts): a side's own bounties
    side(id) {
      if ((id ?? null) === sideId) return;
      sideId = id ?? null;
      notices = read(sideId ? all[sideId] : null);
      calm();
      lastSeen = null;
    },
    // which sector you're in: over a line the law stays behind, unless the
    // bounty the chase is over is heard where you've gone
    sector(place) {
      const next = place?.key ? { key: String(place.key), cube: cubeOf(place.cube) } : { key: CORE.key, cube: [...CORE.cube] };
      if (next.key === here.key) return [];
      const from = here;
      here = next;
      if (!sideId) return [];
      const out = [];
      if (report) {
        report = null; // (the witnesses stayed behind, and so did what they saw)
        out.push({ type: 'silenced' });
      }
      const was = stars();
      const over = chase ? notices.get(chase) : null;
      if (was && !(over && heardIn(over, here))) {
        calm();
        out.push({ type: 'escaped', from: from.key, stars: was, bounty: known(from) });
        out.push({ type: 'wanted', stars: 0, was });
      } else if (was) out.push({ type: 'followed', key: here.key, stars: was });
      else if (known() > 0) out.push({ type: 'entered', key: here.key, bounty: known() });
      return out;
    },
    // something you did: seen by the law (`seen`), or by these witnesses
    // (anything that tells them apart: the scene's own ships), or nobody
    crime(what, { seen = false, witnesses = [], at = null } = {}) {
      if (!sideId || !CRIMES[what]) return [];
      const out = [];
      if (seen) {
        commit(what, at, out);
        save();
      } else if (witnesses.length) {
        if (report) {
          report.crimes.push(what);
          for (const w of witnesses) report.ids.add(w);
        } else report = { crimes: [what], ids: new Set(witnesses), left: REPORT, at };
        out.push({ type: 'witness', n: report.ids.size, left: report.left });
      }
      return out;
    },
    // a moment on: whether the cops can see you, where you are, which of
    // a report's witnesses are still near, how long the law searches (of
    // SEARCH: difficulty.js's)
    tick(dt, { seen = false, at = null, witnesses = null, search = 1 } = {}) {
      if (!sideId) return [];
      const out = [];
      if (report) {
        if (witnesses) for (const id of [...report.ids]) if (!witnesses.includes(id)) report.ids.delete(id);
        if (!report.ids.size) {
          report = null;
          out.push({ type: 'silenced' });
        } else if ((report.left -= dt) <= 0) {
          const { crimes, at: where } = report;
          report = null;
          for (const what of crimes) commit(what, where ?? at, out);
          save();
          out.push({ type: 'reported', stars: stars() });
        }
      }
      if (phase === 'pursuit') {
        if (seen) {
          unseen = 0;
          if (at) lastSeen = { x: at.x, y: at.y, z: at.z };
        } else if ((unseen += dt) >= LOSE_SIGHT) {
          phase = 'search';
          searchLeft = SEARCH[stars()] * search;
          out.push({ type: 'search', left: searchLeft });
        }
      } else if (phase === 'search') {
        if (seen) {
          phase = 'pursuit';
          unseen = 0;
          if (at) lastSeen = { x: at.x, y: at.y, z: at.z };
          out.push({ type: 'resighted' });
        } else {
          // (out of the zone they're searching, the trail goes cold twice as fast)
          const away = at && lastSeen && dist(at, lastSeen) > SEARCH_ZONE;
          searchLeft -= dt * (away ? 2 : 1);
          if (searchLeft <= 0) {
            const was = stars();
            level = 0;
            phase = 'clear';
            searchLeft = 0;
            chase = null;
            out.push({ type: 'lost' });
            if (was) out.push({ type: 'wanted', stars: 0, was });
          }
        }
      }
      return out;
    },
    // what's known of you here paid off, if there's any, `credits` (the
    // wallet's) cover it, and the law isn't on you
    payOff(credits = 0) {
      const amount = known();
      if (!sideId || !amount) return [];
      if (stars() > 0) return [{ type: 'chased' }];
      if (!(credits >= amount)) return [{ type: 'short', need: amount - Math.max(0, credits || 0) }];
      for (const n of [...notices.values()]) if (heardIn(n, here)) notices.delete(n.key);
      save();
      return [{ type: 'paid', amount }, { type: 'bounty', bounty: 0, was: amount }];
    },
    // brought down with the law on you: `amount` of what's known of you
    // here taken (the scene has had it out of the wallet), this sector's
    // first, then the biggest heard here
    settle(amount = 0) {
      let left = Math.min(num(amount), known());
      if (!sideId || !left) return [];
      const taken = left;
      const order = [...notices.values()].filter((n) => heardIn(n, here)).sort((a, b) => (b.key === here.key) - (a.key === here.key) || b.bounty - a.bounty);
      for (const n of order) {
        const take = Math.min(left, n.bounty);
        n.bounty -= take;
        left -= take;
        if (!n.bounty) notices.delete(n.key);
        if (!left) break;
      }
      save();
      return [{ type: 'fined', amount: taken, left: known() }];
    },
    // shot down: the chase is over (the bounty isn't)
    clear() {
      const was = stars();
      calm();
      return was ? [{ type: 'wanted', stars: 0, was }] : [];
    },
    response() {
      return RESPONSE[stars()] ?? null;
    },
    // every bounty on you, the biggest first: { key, cube, bounty, tier,
    // reach, here (this sector's own), known (heard where you are) }
    notices() {
      return [...notices.values()]
        .map((n) => ({ key: n.key, cube: n.cube, bounty: n.bounty, tier: bountyTier(n.bounty), reach: REACH[bountyTier(n.bounty)], here: n.key === here.key, known: heardIn(n, here) }))
        .sort((a, b) => b.bounty - a.bounty);
    },
    get sideId() {
      return sideId;
    },
    get sectorKey() {
      return here.key;
    },
    get stars() {
      return stars();
    },
    get phase() {
      return phase;
    },
    get bounty() {
      return known();
    },
    get own() {
      return own();
    },
    get total() {
      let sum = 0;
      for (const n of notices.values()) sum += n.bounty;
      return sum;
    },
    get lastSeen() {
      return lastSeen;
    },
    get searchLeft() {
      return searchLeft;
    },
    get report() {
      return report ? { left: report.left, n: report.ids.size } : null;
    },
    state() {
      return { side: sideId, sector: here.key, stars: stars(), level, phase, bounty: known(), own: own(), total: this.total, searchLeft, lastSeen, report: this.report, notices: this.notices() };
    },
  };
}

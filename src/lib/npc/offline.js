// While you were away: a bounded catch-up, run when a universe is opened. At
// most OFFLINE.most steps however long the gap (a clock that went backwards
// is no gap). A step resolves one dealing between people the ledger knows, by
// dice over their power and a bias per kind, as S.T.A.L.K.E.R.'s offline
// combat does, and puts the news of it on the ledger's list for the radio, a
// station's gossip or an informant to read out through lines.js.
//
// What it must not do (decisions/2026-12-13-the-cast-changes-only-who-was-
// there.md): take one of your meetings as its cause to change somebody else.
// So it reads only who a person is and how they stand (people, power, status,
// home), in the order of their ids, never their events, tally, cause or when
// you last saw them; it is driven by the clock and the dice alone.
//
// OFFLINE: { step (ms of absence a step stands for), most (steps at most) }
// stepsFor(elapsed, step?) → 0 … OFFLINE.most
// catchUp(ledger, { elapsed?, now?, rand? }) → { steps, news: [the news told] }
//   (elapsed defaults to now − the ledger's clock, none on a first visit; the clock is set to now)

import { relation } from './peoples';

export const OFFLINE = Object.freeze({ step: 60 * 60 * 1000, most: 6 });
// how likely each dealing is, before it is known whether one can happen
const BIAS = Object.freeze({ duel: 3, raid: 1, migrate: 1, heal: 2, home: 1 });
const finite = (x) => typeof x === 'number' && Number.isFinite(x);

export function stepsFor(elapsed, step = OFFLINE.step) {
  if (!finite(elapsed) || elapsed <= 0 || !finite(step) || step <= 0) return 0;
  return Math.min(OFFLINE.most, Math.floor(elapsed / step));
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];

// one step: who is about, and what could happen between them
function step(ledger, rand, t) {
  const about = ledger.people().filter((r) => r.people && !r.authored && r.status !== 'dead').sort(byId);
  if (!about.length) return null;
  const a = pick(rand, about);
  const prey = about.filter((b) => b.id !== a.id && b.status === 'alive' && a.status === 'alive' && relation(a.people, b.people).kind === 'hunts');
  const homes = [...new Set(about.filter((b) => b.home && b.home !== a.home).map((b) => b.home))].sort();
  const can = {
    duel: prey.length > 0,
    raid: prey.some((b) => b.home),
    migrate: a.status === 'alive' && homes.length > 0,
    heal: a.status === 'alive' && a.power < 1,
    home: a.status === 'gone',
  };
  const kinds = Object.keys(BIAS).filter((k) => can[k]);
  if (!kinds.length) return null;
  let roll = rand() * kinds.reduce((s, k) => s + BIAS[k], 0);
  let kind = kinds[kinds.length - 1];
  for (const k of kinds) if ((roll -= BIAS[k]) < 0) { kind = k; break; }

  if (kind === 'duel' || kind === 'raid') {
    const b = pick(rand, kind === 'raid' ? prey.filter((p) => p.home) : prey);
    const edge = 1 + 0.5 * relation(a.people, b.people).strength;
    const pa = (a.power * edge) / (a.power * edge + b.power || 1);
    const [win, lose] = rand() < pa ? [a, b] : [b, a];
    // a raid wounds; a duel may kill
    const killed = kind === 'duel' && rand() < 0.3;
    const place = kind === 'raid' ? b.home : a.home;
    ledger.update(win.id, { power: win.power + 0.25, event: { type: kind, t, place, data: { with: lose.id, won: true } } });
    ledger.update(lose.id, killed
      ? { status: 'dead', event: { type: kind, t, place, data: { with: win.id, won: false } } }
      : { power: lose.power - 0.5, event: { type: kind, t, place, data: { with: win.id, won: false } } });
    return { type: kind, t, who: [win.id, lose.id], place, data: { winner: win.id, killed } };
  }
  if (kind === 'migrate') {
    const to = pick(rand, homes);
    ledger.update(a.id, { home: to, event: { type: 'migrate', t, place: to, data: { from: a.home } } });
    return { type: 'migrate', t, who: [a.id], place: to, data: { from: a.home } };
  }
  if (kind === 'heal') {
    ledger.update(a.id, { power: Math.min(1, a.power + 0.25), event: { type: 'heal', t, place: a.home } });
    return { type: 'heal', t, who: [a.id], place: a.home, data: null };
  }
  ledger.update(a.id, { status: 'alive', event: { type: 'home', t, place: a.home } });
  return { type: 'home', t, who: [a.id], place: a.home, data: null };
}

export function catchUp(ledger, { elapsed, now, rand = Math.random } = {}) {
  const last = ledger.clock();
  const gap = finite(elapsed) ? elapsed : finite(now) && last > 0 ? now - last : 0;
  const steps = stepsFor(gap);
  const news = [];
  const base = finite(now) ? now : last;
  for (let i = 0; i < steps; i++) {
    const t = base - (steps - 1 - i) * OFFLINE.step;
    const n = step(ledger, rand, t);
    if (n) { ledger.tell(n); news.push(n); }
  }
  if (finite(now)) ledger.setClock(now);
  return { steps, news };
}

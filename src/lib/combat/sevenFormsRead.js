// What an opponent has learned of the player: how they answer its strikes,
// how early their guard goes up, what they strike with and how often, the
// distance they keep. Each a running average that moves by `learn` a
// sighting, so a habit is believed after a few and forgotten when it changes;
// `trust` says how far to believe it. Pure: sevenFormsMind.js notes what it
// saw and asks `lean`. The design's section 3
// (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md).
//
//   ANSWERS                            parry, block, dodgeL, dodgeR, dodgeB, none
//   createRead({ learn = 0.25 }) → r
//   noteAnswer(r, answer, lead?)       lead: s the guard went up before the strike's live edge (a parry, tried or made)
//   noteStrike(r, kind, now)           kind: light | heavy | special | force
//   noteRange(r, dist, dt)
//   lean(r, now?) → { answer: { [a]: p }, likely, trust, lead, dodges, dodgeSide, guards, heavy, light, aggression (strikes/s), range }
//   trust(n)                           n / (n + 3): half believed after three sightings

export const ANSWERS = Object.freeze(['parry', 'block', 'dodgeL', 'dodgeR', 'dodgeB', 'none']);
const KINDS = Object.freeze(['light', 'heavy', 'special', 'force']);
// how long a stretch the strike rate is counted over, and how slowly the range is learned (s)
const RATE_SECS = 5;
const RANGE_SECS = 3;

export const trust = (n) => n / (n + 3);

const even = (keys) => Object.fromEntries(keys.map((k) => [k, 1 / keys.length]));

export function createRead({ learn = 0.25 } = {}) {
  return { learn, answer: even(ANSWERS), n: 0, lead: 0, nLead: 0, mix: even(KINDS), nMix: 0, times: [], range: 2.4 };
}

function nudge(dist, key, a) {
  for (const k of Object.keys(dist)) dist[k] = (1 - a) * dist[k] + (k === key ? a : 0);
}

export function noteAnswer(r, answer, lead) {
  if (!ANSWERS.includes(answer)) return;
  nudge(r.answer, answer, r.learn);
  r.n++;
  if (Number.isFinite(lead)) {
    r.lead = r.nLead ? (1 - r.learn) * r.lead + r.learn * lead : lead;
    r.nLead++;
  }
}

export function noteStrike(r, kind, now) {
  if (!KINDS.includes(kind)) return;
  nudge(r.mix, kind, r.learn);
  r.nMix++;
  r.times.push(now);
  while (r.times.length && r.times[0] < now - RATE_SECS) r.times.shift();
}

export function noteRange(r, dist, dt) {
  const a = Math.min(1, Math.max(0, dt) / RANGE_SECS);
  r.range += (dist - r.range) * a;
}

export function lean(r, now) {
  const answer = { ...r.answer };
  let likely = ANSWERS[0];
  for (const a of ANSWERS) if (answer[a] > answer[likely]) likely = a;
  const dodges = answer.dodgeL + answer.dodgeR + answer.dodgeB;
  const sides = [['left', answer.dodgeL], ['right', answer.dodgeR], ['back', answer.dodgeB]].sort((x, y) => y[1] - x[1]);
  // a side is read only once dodging is most of what you do and one side is most of the dodging
  const dodgeSide = r.n && dodges > 0.4 && sides[0][1] > 0.6 * dodges ? sides[0][0] : null;
  const t = now ?? (r.times.length ? r.times[r.times.length - 1] : 0);
  const recent = r.times.filter((x) => x >= t - RATE_SECS && x <= t).length;
  return {
    answer,
    likely,
    trust: trust(r.n),
    lead: r.lead,
    leadTrust: trust(r.nLead),
    dodges,
    dodgeSide,
    guards: answer.parry + answer.block,
    heavy: r.mix.heavy,
    light: r.mix.light,
    mixTrust: trust(r.nMix),
    aggression: recent / RATE_SECS,
    range: r.range,
  };
}

// What to say: a rule matcher after Valve's (Ruskin, GDC 2012), cut to what a
// static site needs. A query is a flat set of facts; a rule says which facts
// it wants; every criterion must pass, a criterion on a fact the query lacks
// fails, and the rule with the most criteria wins (the caller's random breaks
// a tie). So a line written for one person, third meeting, after you ran,
// beats the general one, and a person with nothing special says the general.
//
// A rule: { id?, concept, who?, when?: { fact: value | [lo, hi] }, say, once?,
//   wait? (seconds), set?: { fact: value }, then?: { concept, who } }
// `say` is [[speaker, text, lineId?]…] as crews.js writes it; a text may hold
// slots ({name}, {place}) that `fill` puts the facts in.
// Memory is the caller's object, kept as long as it likes (a visit, a save):
// { facts: {…}, said: { [rule id]: t } }. `set` writes facts there, which
// later queries see; `once` and `wait` read `said`.
//
// createLines(rules) → { ask(query, { rand?, memory?, now? }) → { rule, say, then } | null,
//   answer(line, { present, rand?, memory?, now?, facts? }) → the reply | null, size }
// crewRules(crew) → rules from a crews.js crew's `npc` table, matched as
//   linesFor(crew, 'npc', id, sub, more) is: { concept: sub, who: id, topic: more }
// fill(text, facts) → the text with its slots filled (an unknown slot left as written)

const RANGE = (v) => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number';

function passes(rule, facts) {
  for (const [k, want] of Object.entries(rule.when ?? {})) {
    if (!Object.hasOwn(facts, k)) return false;
    const have = facts[k];
    if (RANGE(want)) {
      if (typeof have !== 'number' || !(have >= want[0] && have <= want[1])) return false;
    } else if (have !== want) return false;
  }
  return true;
}

const score = (rule) => Object.keys(rule.when ?? {}).length + (rule.who != null ? 1 : 0);

export function createLines(rules = []) {
  // bucketed by concept, then by speaker ('' for anyone), at load
  const buckets = new Map();
  rules.forEach((r, i) => {
    if (!r || typeof r.concept !== 'string' || !Array.isArray(r.say)) return;
    const rule = { ...r, id: r.id ?? `${r.concept}:${r.who ?? ''}:${i}`, score: score(r) };
    const byWho = buckets.get(rule.concept) ?? new Map();
    const key = rule.who ?? '';
    byWho.set(key, [...(byWho.get(key) ?? []), rule]);
    buckets.set(rule.concept, byWho);
  });

  function ask(query, { rand = Math.random, memory = null, now = 0 } = {}) {
    if (!query || typeof query.concept !== 'string') return null;
    const byWho = buckets.get(query.concept);
    if (!byWho) return null;
    const facts = { ...(memory?.facts ?? {}), ...query };
    const said = memory?.said ?? {};
    const pool = [...(query.who != null ? byWho.get(query.who) ?? [] : []), ...(byWho.get('') ?? [])];
    let best = [];
    let top = -1;
    for (const r of pool) {
      if (r.once && Object.hasOwn(said, r.id)) continue;
      if (r.wait && Object.hasOwn(said, r.id) && now - said[r.id] < r.wait) continue;
      if (!passes(r, facts)) continue;
      if (r.score > top) { top = r.score; best = [r]; } else if (r.score === top) best.push(r);
    }
    if (!best.length) return null;
    const rule = best.length === 1 ? best[0] : best[Math.floor(rand() * best.length) % best.length];
    if (memory) {
      if (rule.once || rule.wait) memory.said = { ...said, [rule.id]: now };
      if (rule.set) memory.facts = { ...(memory.facts ?? {}), ...rule.set };
    }
    return { rule, say: rule.say, then: rule.then ?? null };
  }

  // the second line of an exchange, asked when the first ends; nothing when
  // whoever was to answer is no longer there
  function answer(line, { present = [], facts = {}, ...opts } = {}) {
    const then = line?.then;
    if (!then || !present.includes(then.who)) return null;
    return ask({ ...facts, concept: then.concept, who: then.who }, opts);
  }

  return { ask, answer, size: rules.length };
}

// A crews.js crew's `npc` table as rules with no criteria but who speaks, and
// one (`topic`) for an informant's line keyed again by what is coming, so every
// line there is said as before and a new line is a rule beside it.
export function crewRules(crew) {
  const out = [];
  for (const [who, subs] of Object.entries(crew?.npc ?? {})) {
    for (const [concept, f] of Object.entries(subs ?? {})) {
      if (Array.isArray(f)) out.push({ concept, who, say: f });
      else if (f && typeof f === 'object') {
        for (const [topic, say] of Object.entries(f)) {
          if (!Array.isArray(say)) continue;
          out.push(topic === 'any' ? { concept, who, say } : { concept, who, when: { topic }, say });
        }
      }
    }
  }
  return out;
}

export const fill = (text, facts = {}) => String(text).replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(facts, k) && facts[k] != null ? String(facts[k]) : m));

// The one line of words under the sight (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.7, §6.2,
// §7.2): the rule that keeps a fight to one sentence. Asks come from the fight's events; cautionOf(asks, now) gives the
// one line to show, or none. One at a time, by weight; a heavier ask replaces a lighter at once; an equal one waits its
// turn, its life counted from when it shows; a warning held by its cause (`holds`) stays while the cause holds. Pure.
//
//   ask: { kind, at (seconds), words, holds? }      → { kind, shape, role, words } | null

export const CAUTION = Object.freeze({
  missile: Object.freeze({ weight: 6, shape: 'c-missile', role: 'warn', life: 2 }), // a missile on you
  shields: Object.freeze({ weight: 5, shape: 'c-system', role: 'warn', life: 2 }), // shields down
  system: Object.freeze({ weight: 4, shape: 'c-system', role: 'warn', life: 2.5 }), // a system hit or out
  refused: Object.freeze({ weight: 3, shape: 'c-system', role: 'amber', life: 1.5 }), // a refusal's why
  teach: Object.freeze({ weight: 2, shape: null, role: 'ink', life: 4 }), // the one control a station teaches
  name: Object.freeze({ weight: 1, shape: null, role: 'ink', life: 1.2 }), // a name on a change (a gun line, a stance)
});

// when each ask of one weight shows: in the order asked, each from when the one before it ends. A warning whose cause
// still holds stays (and keeps the ones after it waiting); one whose cause has ended (`holds: false`) is not shown.
const schedule = (asks, now) => {
  let free = -Infinity;
  for (const a of [...asks].sort((x, y) => x.at - y.at)) {
    if (a.at > now) break;
    if (a.holds === false) continue;
    const from = Math.max(a.at, free);
    const until = a.holds ? Infinity : from + CAUTION[a.kind].life;
    if (now >= from && now < until) return a;
    free = until;
  }
  return null;
};

export const cautionOf = (asks, now) => {
  const byWeight = new Map();
  for (const a of asks) {
    const k = CAUTION[a.kind];
    if (!k) throw new Error(`caution: no ask of kind ${a.kind}`);
    if (!byWeight.has(k.weight)) byWeight.set(k.weight, []);
    byWeight.get(k.weight).push(a);
  }
  for (const w of [...byWeight.keys()].sort((a, b) => b - a)) {
    const shown = schedule(byWeight.get(w), now);
    if (shown) {
      const k = CAUTION[shown.kind];
      return { kind: shown.kind, shape: k.shape, role: k.role, words: shown.words };
    }
  }
  return null;
};

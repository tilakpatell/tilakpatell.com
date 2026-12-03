// The two small stores the wallet's React side reads through, kept out of
// the provider and the hooks so they're tested in Node. Both are read with
// useSyncExternalStore, so a component re-renders only when what it reads
// has moved: a wallet change used to re-render every page that held the
// wallet, the universe map and its panel among them, about 9 ms of work a
// kill (measured in a development build, 2026-12-03).
//
// createTicker() → { get() → a count, bump(), subscribe(fn) → off }: the
//   count moves on every change of the wallet, the market or the explorer's
//   record (EconomyProvider.jsx), and tells whoever listens.
// createNotes({ later, cancel }) → { get() → { text, level, n } | null,
//   show(said, ms), clear(), subscribe(fn) → off }: what a page's earning
//   says (useEarn.js): each note up for `ms`, then nothing; `n` counts the
//   notes in a run, so two alike are still two (EarnNote.jsx keys on it).

const listeners = () => {
  const fns = new Set();
  return {
    // (over a copy: a listener that stops listening as it's told doesn't skip the next)
    tell: () => [...fns].forEach((fn) => fn()),
    subscribe(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
};

export function createTicker() {
  const { tell, subscribe } = listeners();
  let n = 0;
  return {
    get: () => n,
    bump() {
      n += 1;
      tell();
    },
    subscribe,
  };
}

export function createNotes({ later = (fn, ms) => setTimeout(fn, ms), cancel = (h) => clearTimeout(h) } = {}) {
  const { tell, subscribe } = listeners();
  let note = null;
  let timer = null;
  return {
    get: () => note,
    show(said, ms) {
      if (!said) return;
      note = { ...said, n: (note?.n ?? 0) + 1 };
      if (timer !== null) cancel(timer);
      timer = later(() => {
        timer = null;
        note = null;
        tell();
      }, ms);
      tell();
    },
    // (the page going: nothing left to say, and no timer left behind)
    clear() {
      if (timer !== null) cancel(timer);
      timer = null;
    },
    subscribe,
  };
}

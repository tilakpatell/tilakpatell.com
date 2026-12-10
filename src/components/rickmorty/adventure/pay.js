// What pays Schmeckles in the Rick and Morty worlds (P13; the owner's choice,
// docs/decisions/2026-12-09-schmeckles-on-the-sites-wallet.md): an episode
// finished pays PAY.episode, once ever; a place's game won the first time pays
// PAY.win, and won again a tenth of that (repeatPay), at most PAY.repeats
// times a visit, so a visit's repeats (visitCap) are worth less than one first
// win. The rates and that bound are proved in proofs/Proofs/Pay.lean
// (`repeat_le`, `visit_le_cap`, `visit_lt_first`).
//
// What's been paid is kept under `tp-rm-paid` (version 1, on the runtime's
// saves): the episodes paid and the places won, so a reload never pays a
// first win twice. A visit's repeats are counted here, in memory: one pay
// is made a page visit (./purse.js's usePurse). What was won or finished
// before the ledger existed can be handed in as `won` and `episodes`, so it
// counts as paid. Pure: no React, no wallet (./purse.js credits the sums).
//
// createPay({ saves, won, episodes }) → { episode(n) → Schmeckles,
//   win(place) → Schmeckles, seen(place) (won, and paid elsewhere: a place's
//   task pays through ../earn.js, so its first win here pays nothing),
//   repeatsLeft }
// payFeed(pay, event, out, placeOf) → Schmeckles: what the adventure's feed
//   pays (./useAdventure.js): an episode ended in `out`, and a task done in
//   `event` marks its place (placeOf(taskId)) as won
// repeatPay(first, share) → whole Schmeckles; visitCap() → the most a
// visit's repeats pay

export const PAID_KEY = 'tp-rm-paid';
export const EPISODES = 13;

export const PAY = Object.freeze({
  episode: 300, // an episode finished: about one perk at the bench
  win: 100, // a place's game, won the first time
  share: 0.1, // a repeat's share of a first win
  repeats: 3, // repeats paid a visit
});

export const repeatPay = (first = PAY.win, share = PAY.share) => Math.floor(first * share);
export const visitCap = () => PAY.repeats * repeatPay();

const isEpisode = (n) => Number.isInteger(n) && n >= 1 && n <= EPISODES;
const isPlace = (p) => typeof p === 'string' && p.length > 0;
const valid = (v) => Boolean(v) && typeof v === 'object' && Array.isArray(v.episodes) && Array.isArray(v.won);

export function createPay({ saves = null, won = [], episodes = [] } = {}) {
  saves?.register({ key: PAID_KEY, version: 1 });
  const stored = saves?.get(PAID_KEY, null);
  const ledger = valid(stored) ? stored : { episodes: [], won: [] };
  const paidEpisodes = new Set([...ledger.episodes.filter(isEpisode), ...(Array.isArray(episodes) ? episodes.filter(isEpisode) : [])]);
  const placesWon = new Set([...ledger.won.filter(isPlace), ...(Array.isArray(won) ? won.filter(isPlace) : [])]);
  let repeats = 0;
  const save = () => saves?.set(PAID_KEY, { episodes: [...paidEpisodes], won: [...placesWon] });

  return {
    episode(n) {
      if (!isEpisode(n) || paidEpisodes.has(n)) return 0;
      paidEpisodes.add(n);
      save();
      return PAY.episode;
    },
    win(place) {
      if (!isPlace(place)) return 0;
      if (!placesWon.has(place)) {
        placesWon.add(place);
        save();
        return PAY.win;
      }
      if (repeats >= PAY.repeats) return 0;
      repeats += 1;
      return repeatPay();
    },
    seen(place) {
      if (!isPlace(place) || placesWon.has(place)) return;
      placesWon.add(place);
      save();
    },
    get repeatsLeft() {
      return PAY.repeats - repeats;
    },
  };
}

export function payFeed(pay, event, out, placeOf = () => null) {
  if (event?.type === 'task') pay.seen(placeOf(event.id));
  return (Array.isArray(out) ? out : []).reduce((n, o) => n + (o?.type === 'done' ? pay.episode(o.episode) : 0), 0);
}

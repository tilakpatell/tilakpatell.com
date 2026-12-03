import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAchievements } from '../Achievements';
import { local } from '../../lib/hooks';
import { skillTaken } from './skillsTaken';
import { WalletContext } from './useWallet';
import { createTicker } from './walletStore';

// The wallet for the whole site (economy.js), held above the pages beside
// OnlineProvider, so the hangar, the record card and every world that pays
// into it share one. It's made on the runtime's saves (runtime/saves.js:
// `tp-pilot`, versioned) the first time something asks for it, not when
// the site opens: the wallet brings the crews, the galaxy's war and the
// runtime with it, and a portfolio page needs none of them. Made the first
// time ever, it grants whatever is fitted on every crew (economy.js does
// that when there's no save), so nobody loses a part to the shop.
//
// It reads what you've earned elsewhere as it goes: the achievements (the
// provider above), your standing with each universe's law, ordinary ships
// and pirates, your oath and rank in the galaxy's wars (pilotMarks.js), and
// the skill tree's nodes taken (its provider, below this one, tells
// skillsTaken.js).
//
// The context holds the handles only (the wallet, the market, the record),
// the same objects from the moment they load, and a ticker that counts
// their changes (walletStore.js). A change re-renders whoever reads it and
// nobody else: before, the version rode in the context, so each kill
// re-rendered every page that held the wallet, the universe map and its
// side panel among them, whether or not they showed a credit.
//
// The hooks that read it are useWallet.js's: useWallet (the handles),
// useWalletValue (one value of them) and useEconomy (the handles and a
// version that bumps on every change, for the shop, the hangar and the menu).

const SIDES = ['starwars', 'rickmorty', 'breakingbad'];

// One for the page visit, whoever asks first (and StrictMode's second mount
// finds it made, rather than a second wallet writing over the first).
let made = null;
let unlockedNow = [];

function load() {
  made ??= Promise.all([import('../../runtime'), import('./economy'), import('./pilotMarks'), import('../galaxy/warState'), import('../galaxy/allegiance'), import('./market/store'), import('./explore/record'), import('./catalog')]).then(([rt, eco, pm, war, oath, mk, ex, cat]) => {
    const allegiance = () => local.get(oath.SIDE_KEY, null);
    const points = (w) => war.mine(w).points;
    const economy = eco.createEconomy({
      saves: rt.runtime().saves,
      achievements: () => unlockedNow,
      standingOf: (side) => pm.standingLevels(local, side),
      rankOf: (side) => pm.warRank(allegiance(), side, points),
      skillOf: skillTaken,
    });
    // (a buy just before the tab closes is kept, not lost to the debounce)
    // (the market beside it, on the same saves: each crew's hold, your trade at the stations, the fields emptied; market/store.js)
    const market = mk.createMarket({ saves: rt.runtime().saves });
    // (and the explorer's record: the sectors charted, what's scanned, the data not yet sold; explore/record.js)
    const record = ex.createRecord({ saves: rt.runtime().saves });
    window.addEventListener('pagehide', () => (economy.flush(), market.flush(), record.flush()));
    const marks = () => ({ standing: Object.fromEntries(SIDES.map((s) => [s, pm.standingLevels(local, s)])), oath: pm.oathAndRank(allegiance(), points) });
    // (an achievement's part is the pilot's once it's earned, as it was: catalog.js's grantsFor)
    const grantParts = (unlocked) => economy.grant(cat.grantsFor(unlocked));
    return { economy, market, record, marks, grantParts };
  });
  return made;
}

export default function EconomyProvider({ children }) {
  const { unlocked } = useAchievements();
  // (each ask while nothing's loaded is another try: a chunk that failed
  // to load is tried again by the next page that wants the wallet)
  const [asks, setAsks] = useState(0);
  const [held, setHeld] = useState(null);
  const loaded = useRef(false);
  const [changes] = useState(createTicker);
  const want = useCallback(() => {
    if (!loaded.current) setAsks((n) => n + 1);
  }, []);
  useEffect(() => {
    unlockedNow = unlocked;
  }, [unlocked]);
  // an achievement's part, given when it's earned (and every one already earned, once the wallet's here)
  useEffect(() => {
    held?.grantParts?.(unlocked);
  }, [held, unlocked]);
  // (an achievement can open a lock: what the shop shows changes with it)
  const opened = useRef(unlocked.length);
  useEffect(() => {
    if (opened.current === unlocked.length) return;
    opened.current = unlocked.length;
    changes.bump();
  }, [unlocked.length, changes]);

  useEffect(() => {
    if (!asks) return undefined;
    let gone = false;
    let off = null;
    load().then(
      (h) => {
        if (gone) return;
        loaded.current = true;
        setHeld(h);
        const offWallet = h.economy.on(changes.bump);
        const offMarket = h.market.on(changes.bump);
        const offRecord = h.record.on(changes.bump);
        off = () => (offWallet(), offMarket(), offRecord());
      },
      () => {
        made = null; // (so the next ask, want()'s, imports it afresh)
      },
    );
    return () => {
      gone = true;
      off?.();
    };
  }, [asks, changes]);

  const value = useMemo(() => ({ economy: held?.economy ?? null, market: held?.market ?? null, record: held?.record ?? null, want, marks: () => held?.marks() ?? null, changes }), [held, want, changes]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

// (the hooks are useWallet.js's; useEconomy is handed on from here too, where its readers have always found it)
// eslint-disable-next-line react-refresh/only-export-components
export { useEconomy } from './useWallet';

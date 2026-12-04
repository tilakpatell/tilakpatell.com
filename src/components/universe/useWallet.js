import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { createTicker } from './walletStore';

// Reading the wallet (EconomyProvider.jsx holds it above the pages): the
// context carries the handles and a ticker of their changes, and each hook
// here re-renders its reader only for what it reads.
//
// useWallet() → { economy, market, record (null until they're loaded),
//   marks() → { standing: { side: levels }, oath: { war, side, rank } } or
//   null, want(), changes }: the handles, for a page that pays in or hands
//   them to its scene; no change re-renders it
// useWalletValue(read) → read({ economy, market, record }), re-rendering
//   only when that value changes (a number, a string or a boolean: the
//   level, what's owned, a crew's tiers)
// useEconomy() → { economy, market, record, version, want, marks }: the
//   handles and `version`, which bumps on every change, for a render: the
//   shop, the hangar and the menu, which show the credits
//
// Each hook asks for the wallet (loading it if no page has yet); with
// { ask: false } it only reads it if a page has already asked: the link to
// the other pilots is up on every page, and a portfolio page shouldn't
// fetch the wallet just to say your level (it's 1 in the hello till the
// universe or the galaxy has opened it)
export const WalletContext = createContext({ economy: null, market: null, record: null, want: () => {}, marks: () => null, changes: createTicker() });

export function useWallet({ ask = true } = {}) {
  const ctx = useContext(WalletContext);
  const { want } = ctx;
  useEffect(() => {
    if (ask) want();
  }, [ask, want]);
  return ctx;
}

// (`read` hands back a number, a string or a boolean: the same value is no change)
export function useWalletValue(read, { ask = true } = {}) {
  const wallet = useWallet({ ask });
  const get = () => read(wallet);
  return useSyncExternalStore(wallet.changes.subscribe, get, get);
}

export function useEconomy({ ask = true } = {}) {
  const { economy, market, record, want, marks, changes } = useWallet({ ask });
  const version = useSyncExternalStore(changes.subscribe, changes.get, changes.get);
  return useMemo(() => ({ economy, market, record, version, want, marks }), [economy, market, record, version, want, marks]);
}

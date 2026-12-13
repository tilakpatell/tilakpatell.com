import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { earnNote } from './economy';
import { createPayLedger, createPayQueue } from './earnRules';
import { useWallet } from './useWallet';
import { createNotes } from './walletStore';

const NOTE_MS = 2500; // a "+40" (in the ship's money) up long enough to read
const LEVEL_MS = 4500; // and a level reached, a while longer

// Earning, for a page whose scene pays into the wallet (economy.js through
// EconomyProvider): pay(what, n, side) earns it and puts up a short note,
// "+40" in the ship's money (lib/money.js), or with "· Level 4 · Wingmate", for the page's EarnNote. What's
// earned before the wallet has loaded (it comes in its own chunk) is kept
// and paid once it's there, so a kill in the first second isn't lost.
// Given the online client, an alliance made pays allyMade, once a pilot a
// visit (made, ended and made again is still one).
//
// The note is a store (walletStore.js's createNotes), not the page's state:
// EarnNote reads it, so a kill re-renders one line of text and not the page
// that hosts the scene. usePay hands the store on; useEarn reads it too, for
// a page that passes the note down as a value.
//
// usePay({ client }) → { pay(what, n = 1, side = null, { danger }), notes }
//   (danger: the area's, for a fight's pay; notes: for <EarnNote notes>)
// useEarn({ client }) → { pay, note: { text, level, n } | null, notes }
export function usePay({ client = null } = {}) {
  const { economy } = useWallet();
  const [queue] = useState(createPayQueue); // (earnRules.js: kept till the wallet's there)
  const [notes] = useState(createNotes);
  const [allied] = useState(createPayLedger); // (the pilots allied with this visit)
  useEffect(() => () => notes.clear(), [notes]);

  const show = useCallback(
    (got) => {
      const said = earnNote(got);
      if (said) notes.show(said, said.level ? LEVEL_MS : NOTE_MS);
    },
    [notes],
  );
  useEffect(() => {
    if (!economy) return undefined;
    for (const got of queue.attach(economy)) show(got);
    if (!import.meta.env.DEV) return undefined;
    // (in development, for checking from a browser: put on the scene's hook,
    // the universe map's or the galaxy's, which the wallet often beats up, so wait for it)
    const hook = () => {
      for (const d of [window.__universeDebug, window.__galaxyDebug]) if (d && !d.economy) d.economy = economy;
    };
    hook();
    const every = setInterval(hook, 500);
    return () => clearInterval(every);
  }, [economy, queue, show]);

  const pay = useCallback(
    (what, n = 1, side = null, opts = {}) => {
      for (const got of queue.pay(what, n, side, opts)) show(got);
    },
    [queue, show],
  );

  useEffect(() => {
    if (!client) return undefined;
    return client.on((e) => {
      if (e.type === 'allied' && allied.once(e.id)) pay('allyMade');
    });
  }, [client, allied, pay]);

  return { pay, notes };
}

export function useEarn(opts) {
  const { pay, notes } = usePay(opts);
  const note = useSyncExternalStore(notes.subscribe, notes.get, notes.get);
  return { pay, note, notes };
}

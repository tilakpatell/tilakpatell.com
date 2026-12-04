import { useEffect, useRef } from 'react';
import { useOnline } from '../../universe/shared/online';

// The site’s duel pack (universe/online/expansions/duel/) and the world,
// joined (docs/superpowers/specs/2026-12-03-hogwarts-spellbook-and-duels-
// design.md §2). Draws nothing: hands the world a getter for the pack’s view
// and its acts (play/grimoire.js’s duel(), play/duelists.js draws it), tells
// the pack the world’s kit every couple of seconds (what you carry, whether
// it’s night here, the title your achievements have opened), and gives the
// world each result once, for the record and the achievements.
//
//   <DuelLink api={() => world} on={whether the world is up} unlocked={[ids]} />

const KIT_MS = 2000;

export default function DuelLink({ api, on = false, unlocked = [] }) {
  const online = useOnline();
  const ref = useRef(null);
  const onlineRef = useRef(online);
  onlineRef.current = online;
  const view = online?.x?.find?.((p) => p.id === 'duel')?.view ?? null;
  ref.current = view ? { view, act: (name, ...args) => Boolean(onlineRef.current?.xAct?.('duel', name, ...args)) } : null;

  useEffect(() => {
    if (!on) return undefined;
    api()?.grimoire?.duel?.(() => ref.current);
    // (the checks' view of it, in development only: online-check.mjs --duel)
    if (import.meta.env.DEV) window.__HOGWARTS_DUEL__ = () => ref.current;
    return () => {
      api()?.grimoire?.duel?.(null);
      if (import.meta.env.DEV) delete window.__HOGWARTS_DUEL__;
    };
  }, [on, api]);

  useEffect(() => {
    if (!on) return undefined;
    const send = () => {
      const kit = api()?.grimoire?.kit?.();
      if (kit) onlineRef.current?.xAct?.('duel', 'kit', kit);
    };
    send();
    const t = setInterval(send, KIT_MS);
    return () => clearInterval(t);
  }, [on, api, unlocked]);

  const result = view?.result ?? null;
  useEffect(() => {
    if (on && result) api()?.grimoire?.duelled?.(result);
  }, [on, api, result]);
  return null;
}

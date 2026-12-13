import { useEffect, useRef } from 'react';
import { createWorldCast } from '../../../lib/npc/world';
import { WORLD, barkLine, caughtLine, idOf, newVisit, notesOf, spottedLine } from './remember';
import { newsHeard } from './news';

// The living cast in Dimension C-137 (./remember.js): the world cast for the
// page's life, written as the page goes, and what RmWorld.jsx asks of it, so
// the world's own file stays its size.
//
//   useC137Cast() → { hear(name, e, s) → e, with the line the cast has for it (a callback
//     once a visit where one fits), noted for whoever was in it; or null for news not heard
//     (./news.js: a win's heard through a fade); won(area, who) }
const SAYS = { caught: caughtLine, spotted: spottedLine, bark: (e, f, m) => barkLine(e, f, m) ?? e.text };

export function useC137Cast() {
  const ref = useRef(null);
  if (!ref.current) {
    const cast = createWorldCast({ world: WORLD });
    const visit = newVisit();
    const memory = {};
    const note = (name, e) => {
      for (const [id, n] of notesOf(visit, name, e)) cast.note(id, { authored: true }, n);
    };
    ref.current = {
      cast,
      hear(name, e, s) {
        if (!newsHeard(name, s, e)) return null;
        const facts = (e?.area && e.who ? cast.recall(idOf(e.area, e.who)) : null) ?? {};
        const heard = SAYS[name] ? { ...e, text: SAYS[name](e, facts, memory) } : e;
        note(name, heard);
        // (what the places' people said, for the browser checks: one line shows at a time)
        if (import.meta.env.DEV && heard.text && SAYS[name]) (window.__C137_SAID__ ??= []).push({ name, area: e.area, who: e.who, text: heard.text });
        return heard;
      },
      won: (area, who) => note('won', { area, who }),
    };
  }
  useEffect(() => {
    const over = () => ref.current.cast.flush();
    window.addEventListener('pagehide', over);
    return () => {
      window.removeEventListener('pagehide', over);
      over();
    };
  }, []);
  return ref.current;
}

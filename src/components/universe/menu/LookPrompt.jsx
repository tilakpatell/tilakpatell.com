import { useEffect, useRef } from 'react';
import Prompt from '../../../runtime/hud/Prompt.jsx';
import '../../../runtime/hud/hud.css'; // (the kit's parts by their files, as FlightMenu.jsx takes them)
import { useMediaQuery } from '../../../lib/hooks';
import { lookActs } from './dress';
import './menu.css';

// The camera's line at the foot of a quiet map with no ship, on the universe
// map and in the galaxy alike: what the side panel's boxes were for, as the
// HUD kit's prompt in the house glass (dress.js's lookActs says what). The
// rest of the panel is the flight menu's Map tab, as it is with a ship.
// M and Enter are heard here, since with no ship the scene hears no key; H
// is the menu's (its Ship tab) and Esc the page's, which backs out first.
//
//   <LookPrompt where picked onAct />
//   where: 'universe' | 'galaxy'; picked: { name, goIn } | null;
//   onAct(id): the page's for each ('map', 'ship', 'enter', 'back')

const typingIn = (el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const onControl = (el) => el instanceof HTMLElement && el !== document.body && Boolean(el.closest('button, a, [role="button"], [tabindex]:not([tabindex="-1"])'));

export default function LookPrompt({ where = 'universe', picked = null, onAct }) {
  const touch = useMediaQuery('(pointer: coarse)');
  const { sub, acts } = lookActs({ where, picked });
  const now = useRef({});
  now.current = { acts, onAct };
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || typeof e.key !== 'string') return;
      const key = e.key.toLowerCase();
      const id = key === 'm' ? 'map' : key === 'enter' ? 'enter' : null;
      if (!id || !now.current.acts.some((a) => a.id === id)) return;
      // (not while typing, nor under a dialog; on a button or a link, Enter is its own)
      if (typingIn(e.target) || (id === 'enter' && onControl(e.target)) || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      now.current.onAct?.(id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [first, ...rest] = acts;
  const pill = (a, more = {}) => <Prompt key={a.id} k={a.k} verb={a.verb} thing={a.thing ?? ''} touch={touch} onClick={() => onAct?.(a.id)} {...more} />;
  return (
    <div className="hud fm-look" data-where={where}>
      {pill(first, { sub, alt: rest.map((a) => pill(a)), className: 'fm-look-card' })}
    </div>
  );
}

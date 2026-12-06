import { useEffect, useState } from 'react';
import { local } from '../../lib/hooks';
import { LEGS, SHIRTS, SWATCHES } from '../../lib/three/folk';
import { LOOK_KEY, YOU, myLook } from './crew';

// Who you walk as, on foot anywhere in the world (the island, the terraces,
// the party, the picture hall): the next of your ship's two and yourself,
// and as yourself, your look: a man or a woman, a shirt and trousers of the
// colours you pick (lib/three/folk.js's swatches). The look is kept in this
// browser (./crew.js LOOK_KEY) and goes to everyone else with who you are.
//
// <WalkAs get swap rewear className? />
//   get() → who you walk as now ({ party, index, id, look }) or null: asked
//   now and then; swap() the next; rewear() yourself again in the look kept
const BODIES = [
  ['man', 'A man'],
  ['woman', 'A woman'],
];
const named = (id) => id[0].toUpperCase() + id.slice(1);
const hex = (id) => `#${SWATCHES[id].toString(16).padStart(6, '0')}`;

export default function WalkAs({ get, swap, rewear, className = '' }) {
  const [who, setWho] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let last = null;
    const read = () => {
      const now = get() ?? null;
      if (now !== last) setWho((last = now));
    };
    read();
    const t = setInterval(read, 400);
    return () => clearInterval(t);
  }, [get]);
  if (!who || who.party.length < 2) return null;
  const next = who.party[(who.index + 1) % who.party.length];
  const me = who.id === YOU.id;
  const look = me ? { ...myLook(), ...who.look } : null;
  const pick = (k, v) => {
    local.set(LOOK_KEY, { ...myLook(), [k]: v });
    rewear();
  };
  const swatches = (k, ids, what) => (
    <div className="dk-look-swatches" role="group" aria-label={what}>
      {ids.map((id) => (
        <button key={id} type="button" className="dk-swatch" style={{ '--swatch': hex(id) }} aria-label={`${named(id)} ${what.toLowerCase()}`} aria-pressed={look[k] === id} onClick={() => pick(k, id)} />
      ))}
    </div>
  );
  return (
    <div className={`dk-walkas ${className}`}>
      <div className="dk-walkas-row">
        <button type="button" className="dk-chip" onClick={() => swap()}>
          Walk as {next.id === YOU.id ? 'yourself' : next.name}
        </button>
        {me && (
          <button type="button" className="dk-chip" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Done' : 'Your look'}
          </button>
        )}
      </div>
      {me && open && (
        <div className="dk-look" role="group" aria-label="Your look">
          <div className="dk-walkas-row">
            {BODIES.map(([id, label]) => (
              <button key={id} type="button" className="dk-chip" aria-pressed={look.body === id} onClick={() => pick('body', id)}>
                {label}
              </button>
            ))}
          </div>
          <p className="dk-look-label">Shirt</p>
          {swatches('shirt', SHIRTS, 'Shirt')}
          <p className="dk-look-label">Trousers</p>
          {swatches('legs', LEGS, 'Trousers')}
        </div>
      )}
    </div>
  );
}

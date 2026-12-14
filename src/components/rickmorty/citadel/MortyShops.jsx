import { useCallback, useEffect, useRef, useState } from 'react';
import { GOODS, RESTOCK, newRestock, shelve, stepRestock } from './restock';
import { CARDS, call, newTable } from './cards';
import { freshSeed } from './shifts';

// Mortytown's two lit doors, gone in at (./mortytown.js's SHOPS): Morty
// Mart's stockroom (./restock.js) and the back table at The Creepy Morty
// (./cards.js). Each is a panel over the street, as Simple Rick's line is
// over its floor; nobody serves at either, they run themselves. Keys: 1 to 4
// the shelves; ↑ or H higher, ↓ or L lower, 1 to 3 the stake at the table;
// Enter another go once one's over; Esc back out. Every button's a hand's
// width, for a tablet's touch.
//
// <MortyShop room="mart" | "club" touch onLeave onWin(id, seconds) />
// (onWin: once a game's won, with its time: CitadelWorld keeps the best and pays)

const now = () => performance.now() / 1000;
const ownKey = (e) => e.metaKey || e.ctrlKey || e.altKey || e.target?.closest?.('input, textarea');

function Restock({ touch, onLeave, onWin }) {
  const [r, setR] = useState(() => newRestock(freshSeed()));
  const [, redraw] = useState(0);
  const [said, setSaid] = useState('Crates through the stockroom door. Each on its own shelf, before the clock runs out.');
  const rRef = useRef(r);
  rRef.current = r;
  // the clock, while it's on: a tenth of a second at a time (a countdown, not
  // a frame: the frame loop's the runtime's alone, docs/health/RULES.md)
  useEffect(() => {
    if (r.state !== 'on') return undefined;
    let last = now();
    const id = setInterval(() => {
      const t = now();
      const ev = stepRestock(r, Math.min(0.5, t - last));
      last = t;
      if (ev.some((e) => e.type === 'out')) setSaid(`Out of time, with ${r.queue.length} ${r.queue.length === 1 ? 'crate' : 'crates'} still on the floor.`);
      redraw((n) => n + 1);
      if (r.state !== 'on') clearInterval(id);
    }, 100);
    return () => clearInterval(id);
  }, [r]);
  const put = useCallback(
    (shelf) => {
      const ev = shelve(rRef.current, shelf);
      for (const e of ev) {
        if (e.type === 'wrong') setSaid(`That’s not where ${GOODS.find((g) => g.id === e.good).name} go. ${RESTOCK.wrong} seconds lost.`);
        else if (e.type === 'run') setSaid(`${RESTOCK.run} in a row. ${e.gain} seconds back on the clock.`);
        else if (e.type === 'shelved') setSaid('');
        else if (e.type === 'won') {
          setSaid(`Stocked, with ${rRef.current.left.toFixed(1)} seconds to spare.`);
          onWin('restock', e.t);
        }
      }
      redraw((n) => n + 1);
    },
    [onWin],
  );
  const again = useCallback(() => {
    setR(newRestock(freshSeed()));
    setSaid('Another delivery. Same shelves.');
  }, []);
  useEffect(() => {
    const down = (e) => {
      if (ownKey(e)) return;
      if (/^[1-4]$/.test(e.key) && rRef.current.state === 'on') {
        e.preventDefault();
        put(GOODS[Number(e.key) - 1].id);
      } else if (e.key === 'Enter' && rRef.current.state !== 'on') {
        e.preventDefault();
        again();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onLeave();
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [put, again, onLeave]);
  const good = (id) => GOODS.find((g) => g.id === id);
  return (
    <div className="shire-panel citadel-shop" data-room="mart" data-pad-menu role="dialog" aria-label="Morty Mart’s stockroom">
      <p className="shire-panel-title">Morty Mart’s stockroom</p>
      <p className="shire-panel-stats">
        <span>
          Time <b>{r.left.toFixed(1)}</b> s
        </span>
        <span>
          Crates left <b>{r.queue.length}</b>
        </span>
      </p>
      <ol className="citadel-crates" aria-label="The crates, next first">
        {r.queue.slice(0, 4).map((id, i) => (
          <li key={`${r.queue.length}-${i}`} data-next={i === 0 || undefined} style={{ '--good': good(id).tint }}>
            {good(id).name}
          </li>
        ))}
      </ol>
      <div className="citadel-shelves" role="group" aria-label="The shelves">
        {GOODS.map((g, i) => (
          <button key={g.id} type="button" className="btn btn-sm citadel-shelf" style={{ '--good': g.tint }} disabled={r.state !== 'on'} onClick={() => put(g.id)}>
            {!touch && <kbd className="hud-cap shire-key">{i + 1}</kbd>} {g.name}
            <small>
              {r.shelves[g.id]} of {RESTOCK.room}
            </small>
          </button>
        ))}
      </div>
      <p className="shire-panel-say" aria-live="polite">
        {said}
      </p>
      <div className="shire-panel-row">
        {r.state !== 'on' && (
          <button type="button" className="btn btn-primary btn-sm" onClick={again}>
            {!touch && <kbd className="hud-cap shire-key key-first">Enter</kbd>} Another delivery
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>
          Back to the street {!touch && <kbd className="hud-cap shire-key">Esc</kbd>}
        </button>
      </div>
    </div>
  );
}

const CARD_NAMES = { red: 'red', blue: 'blue', gold: 'gold' };

function Table({ touch, onLeave, onWin }) {
  const [t, setT] = useState(() => newTable(freshSeed()));
  const [stake, setStake] = useState(1);
  const [, redraw] = useState(0);
  const [said, setSaid] = useState('Big Morty looks the other way. The back table takes anyone’s chips.');
  const from = useRef(now());
  const tRef = useRef(t);
  tRef.current = t;
  const play = useCallback(
    (way) => {
      const tt = tRef.current;
      const s = Math.min(stake, tt.chips);
      for (const e of call(tt, way, s)) {
        const turned = `${e.card ? `A ${CARD_NAMES[e.card.colour]} ${e.card.n}. ` : ''}`;
        if (e.type === 'right') setSaid(`${turned}${e.pair ? `Same colour: ${e.won} chips, double.` : `${e.won} ${e.won === 1 ? 'chip' : 'chips'} to you.`}`);
        else if (e.type === 'wrong') setSaid(`${turned}The house takes ${e.lost}.`);
        else if (e.type === 'tie') setSaid(`${turned}The same number. The house keeps a tie: ${e.lost} gone.`);
        else if (e.type === 'won') {
          setSaid(`Table cleared in ${e.rounds} hands. The house shuffles, not pleased.`);
          onWin('cards', now() - from.current);
        } else if (e.type === 'broke') setSaid('Not a chip left. The house thanks you for your custom.');
        else if (e.type === 'closed') setSaid(`That was the last hand, ${CARDS.target - tt.chips} short. The table closes.`);
      }
      redraw((n) => n + 1);
    },
    [stake, onWin],
  );
  const again = useCallback(() => {
    setT(newTable(freshSeed()));
    setStake(1);
    from.current = now();
    setSaid('A fresh deck, and ten chips on the house.');
  }, []);
  useEffect(() => {
    const down = (e) => {
      if (ownKey(e)) return;
      const on = tRef.current.state === 'on';
      if (on && (e.key === 'ArrowUp' || e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        play('higher');
      } else if (on && (e.key === 'ArrowDown' || e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        play('lower');
      } else if (on && /^[1-3]$/.test(e.key)) {
        e.preventDefault();
        setStake(Number(e.key));
      } else if (e.key === 'Enter' && !on) {
        e.preventDefault();
        again();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onLeave();
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [play, again, onLeave]);
  const on = t.state === 'on';
  return (
    <div className="shire-panel citadel-shop" data-room="club" data-pad-menu role="dialog" aria-label="The back table">
      <p className="shire-panel-title">The back table</p>
      <p className="shire-panel-stats">
        <span>
          Chips <b>{t.chips}</b> of {CARDS.target}
        </span>
        <span>
          Hands left <b>{CARDS.hands - t.rounds}</b>
        </span>
      </p>
      <p className="citadel-card" data-colour={t.card.colour} aria-label={`Showing: a ${t.card.colour} ${t.card.n}`}>
        {t.card.n}
      </p>
      <div className="citadel-stakes" role="radiogroup" aria-label="Your stake">
        {CARDS.stakes.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stake === n} className="btn btn-sm citadel-stake" disabled={!on || n > t.chips} onClick={() => setStake(n)}>
            {!touch && <kbd className="hud-cap shire-key">{n}</kbd>} {n} {n === 1 ? 'chip' : 'chips'}
          </button>
        ))}
      </div>
      <div className="shire-panel-row">
        <button type="button" className="btn btn-primary btn-sm citadel-call" disabled={!on} onClick={() => play('higher')}>
          {!touch && <kbd className="hud-cap shire-key key-first">↑</kbd>} Higher
        </button>
        <button type="button" className="btn btn-primary btn-sm citadel-call" disabled={!on} onClick={() => play('lower')}>
          {!touch && <kbd className="hud-cap shire-key key-first">↓</kbd>} Lower
        </button>
      </div>
      <p className="shire-panel-say" aria-live="polite">
        {said}
      </p>
      <p className="shire-panel-help">Call the next card. A tie is the house’s; the same colour pays double. {CARDS.target} chips in {CARDS.hands} hands clears the table.</p>
      <div className="shire-panel-row">
        {!on && (
          <button type="button" className="btn btn-primary btn-sm" onClick={again}>
            {!touch && <kbd className="hud-cap shire-key key-first">Enter</kbd>} Deal again
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>
          Back to the street {!touch && <kbd className="hud-cap shire-key">Esc</kbd>}
        </button>
      </div>
    </div>
  );
}

export default function MortyShop({ room, touch = false, onLeave, onWin }) {
  if (room === 'mart') return <Restock touch={touch} onLeave={onLeave} onWin={onWin} />;
  if (room === 'club') return <Table touch={touch} onLeave={onLeave} onWin={onWin} />;
  return null;
}


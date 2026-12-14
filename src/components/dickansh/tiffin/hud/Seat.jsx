import { useRef, useState } from 'react';
import { RiCheckLine, RiCloseLine, RiCupLine, RiFileList3Line, RiFireLine, RiRestaurantLine, RiWalkLine } from 'react-icons/ri';
import { nameOf } from '../../names';
import { DISHES } from '../menu';
import Thumb from './Thumb';
import { useCardFocus } from './focus';

// Sat at a table: the menu as pictures in a grid, a tray of three dishes
// and a cup to fill (the tray says the limit, so no sentence does), the
// order's way to the table as four marks, the plate going down as you
// eat, and the bill with its tip as a choice and one button to pay. The
// menu and the bill take the focus as they open (./focus.js: the first dish,
// Pay) and give it back; Esc, or B on a controller, gets up from the table.

const MAX_ITEMS = 3;
const GROUPS = [
  { id: 'tiffin', name: 'Tiffins', te: 'టిఫిన్లు' },
  { id: 'meal', name: 'Meals', te: 'భోజనం' },
  { id: 'drink', name: 'Drinks', te: 'పానీయాలు' },
];
const MENU = Object.entries(DISHES).map(([id, d]) => ({ id, ...d }));
const rupees = (n) => `₹${n}`;

function MenuCard({ act, pic }) {
  const card = useRef(null);
  useCardFocus(card);
  const [group, setGroup] = useState('tiffin');
  const [items, setItems] = useState([]);
  const [drink, setDrink] = useState(null);
  const total = items.reduce((a, id) => a + DISHES[id].price, 0) + (drink ? DISHES[drink].price : 0);
  const add = (d) => {
    if (d.kind === 'drink') setDrink((x) => (x === d.id ? null : d.id));
    else setItems((l) => (l.length < MAX_ITEMS ? [...l, d.id] : l));
  };
  const drop = (k) => setItems((l) => l.filter((_, i) => i !== k));
  const full = items.length >= MAX_ITEMS;
  return (
    <div ref={card} className="tf-card tf-menu" role="dialog" aria-labelledby="tf-menu-title" data-pad-menu>
      <header className="tf-menu-top">
        <h2 id="tf-menu-title" className="tf-title">
          Menu <span lang="te">{nameOf('houseTe')} టిఫిన్ రూమ్</span>
        </h2>
        <button type="button" className="tf-icon" aria-label="Get up from the table (Esc)" data-pad-back onClick={() => act('stand')}>
          <RiCloseLine aria-hidden="true" />
        </button>
      </header>
      <div className="tf-tabs" role="tablist">
        {GROUPS.map((g) => (
          <button key={g.id} type="button" role="tab" aria-selected={group === g.id} className="tf-tab" onClick={() => setGroup(g.id)}>
            {g.name} <small lang="te">{g.te}</small>
          </button>
        ))}
      </div>
      <div className="tf-grid" role="tabpanel">
        {MENU.filter((d) => d.kind === group).map((d, k) => {
          const n = d.kind === 'drink' ? (drink === d.id ? 1 : 0) : items.filter((x) => x === d.id).length;
          return (
            <button key={d.id} type="button" className="tf-dish" data-first={k === 0 || undefined} title={d.te} aria-pressed={n > 0 || undefined} disabled={d.kind !== 'drink' && full && !n} onClick={() => add(d)}>
              <Thumb id={d.id} pic={pic} size={72} label />
              <span className="tf-dish-name">{d.name}</span>
              <b>{rupees(d.price)}</b>
              {n > 0 && <i className="tf-badge">{n}</i>}
            </button>
          );
        })}
      </div>
      <footer className="tf-tray">
        <ol aria-label="Your order">
          {Array.from({ length: MAX_ITEMS }, (_, k) => (
            <li key={k}>
              {items[k] ? (
                <button type="button" className="tf-slot" aria-label={`Take off ${DISHES[items[k]].name}`} onClick={() => drop(k)}>
                  <Thumb id={items[k]} pic={pic} size={40} />
                </button>
              ) : (
                <span className="tf-slot" aria-hidden="true" />
              )}
            </li>
          ))}
          <li>
            {drink ? (
              <button type="button" className="tf-slot tf-slot-cup" aria-label={`Take off ${DISHES[drink].name}`} onClick={() => setDrink(null)}>
                <Thumb id={drink} pic={pic} size={40} />
              </button>
            ) : (
              <span className="tf-slot tf-slot-cup" aria-hidden="true">
                <RiCupLine />
              </span>
            )}
          </li>
        </ol>
        <button type="button" className="tf-btn tf-next" disabled={!items.length && !drink} onClick={() => act('order', { items, drink })}>
          Order {total ? rupees(total) : ''}
        </button>
      </footer>
    </div>
  );
}

// the order's way to the table: taken, on the fire, on its way, here
const WAY = [
  ['ordered', RiFileList3Line, 'Taken'],
  ['cooking', RiFireLine, 'Cooking'],
  ['coming', RiWalkLine, 'Coming'],
  ['eating', RiRestaurantLine, 'Eat'],
];

function Bill({ g, act, pic, lines }) {
  const card = useRef(null);
  useCardFocus(card);
  const tips = [0, 10, 20, Math.round(g.bill * 0.1)].filter((t, i, a) => a.indexOf(t) === i);
  const [tip, setTip] = useState(tips[2] ?? 0);
  return (
    <div ref={card} className="tf-card tf-bill" role="dialog" aria-labelledby="tf-bill-title" data-pad-menu>
      <h2 id="tf-bill-title" className="tf-title">
        Bill
      </h2>
      <ul>
        {lines.map((id, i) => (
          <li key={i}>
            <Thumb id={id} pic={pic} size={28} />
            <span className="tf-bill-name">{DISHES[id].name}</span>
            <b>{rupees(DISHES[id].price)}</b>
          </li>
        ))}
      </ul>
      <div className="tf-tips" role="radiogroup" aria-label="Tip">
        {tips.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={tip === t} className="tf-tab" onClick={() => setTip(t)}>
            {t ? `+${rupees(t)}` : 'No tip'}
          </button>
        ))}
      </div>
      <button type="button" className="tf-btn tf-next tf-wide" data-first onClick={() => act('pay', tip)}>
        Pay {rupees(g.bill + tip)}
      </button>
    </div>
  );
}

export default function Seat({ g, act, pic }) {
  const lines = g.order ? [...g.order.items.map((i) => i.dish), ...(g.order.drink ? [g.order.drink] : [])] : [];
  if (g.phase === 'menu') return <MenuCard act={act} pic={pic} />;
  if (g.phase === 'bill') return <Bill g={g} act={act} pic={pic} lines={lines} />;
  const at = WAY.findIndex(([p]) => p === g.phase);
  return (
    <div className="tf-card tf-guest" role="status" data-phase={g.phase} data-pad-menu>
      <span className="tf-plates">
        {lines.map((id, i) => (
          <Thumb key={i} id={id} pic={pic} size={40} />
        ))}
      </span>
      {at >= 0 && at < 3 && (
        <ol className="tf-way" aria-label="Your order">
          {WAY.map(([p, Icon, word], i) => (
            <li key={p} data-on={i === at || undefined} data-done={i < at || undefined}>
              {i < at ? <RiCheckLine aria-hidden="true" /> : <Icon aria-hidden="true" />}
              <span>{word}</span>
            </li>
          ))}
        </ol>
      )}
      {g.phase === 'eating' && (
        <span className="tf-left" role="meter" aria-label="Left on the table" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((g.left ?? 1) * 100)}>
          <span style={{ width: `${(g.left ?? 1) * 100}%` }} />
          {(g.left ?? 1) >= 0.999 && <small>Click the food</small>}
        </span>
      )}
      {g.phase === 'full' && <span className="tf-word">Bill’s coming</span>}
      {g.phase === 'paid' && <span className="tf-word">Thank you</span>}
      <span className="tf-seat-acts">
        {g.phase === 'eating' && (
          <button type="button" className="tf-btn tf-next" onClick={() => act('bite')}>
            Bite <kbd className="hud-cap tf-key">F</kbd>
          </button>
        )}
        {g.phase === 'paid' && (
          <button type="button" className="tf-btn" onClick={() => act('again')}>
            More
          </button>
        )}
        <button type="button" className="tf-btn" onClick={() => act('stand')}>
          Up <kbd className="hud-cap tf-key">Esc</kbd>
        </button>
      </span>
    </div>
  );
}

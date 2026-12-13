import { SIDE_SPECS } from '../sides';
import { ICONS, katori, specks } from './foodart';

// An ingredient, a topping or a side as its own picture (./foodart.jsx), or
// a dab of its colour where it has none.
//
// <FoodIcon id size? colour? title? /> — `id`: an ingredient's
//   (../stations/stove.js INGREDIENTS), a topping's (../menu.js TOPPINGS) or a
//   side's (SIDES); `colour`: the dab's, for one with no picture; `title`: its
//   name, said to a screen reader and shown on hover (none: it's a picture only)

const hex = (n) => (typeof n === 'number' ? `#${n.toString(16).padStart(6, '0')}` : n);

export default function FoodIcon({ id, size = 32, colour = null, title }) {
  const own = ICONS[id];
  // a side with no picture of its own: a katori of it
  const side = !own && SIDE_SPECS[id]?.c;
  const body = own ?? (side ? katori(side, specks('rgb(255 255 255 / 0.55)', 0.9, [[15, 18], [24, 19]])) : null);
  if (!body) return <i className="tf-swatch" style={{ '--c': hex(colour ?? 0x999999) }} title={title} aria-hidden={title ? undefined : 'true'} />;
  return (
    <svg className="tf-food" viewBox="0 0 40 40" width={size} height={size} role={title ? 'img' : undefined} aria-label={title || undefined} aria-hidden={title ? undefined : 'true'} focusable="false">
      {title && <title>{title}</title>}
      {body}
    </svg>
  );
}

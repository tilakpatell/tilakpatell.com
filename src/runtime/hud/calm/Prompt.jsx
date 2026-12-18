// The prompt (the game UI's design, §9.1 with A3 and A28; §7.5): a cap, a verb, a thing, at the foot's middle; a
// second act beside it at the label's size. Refused: the cap an outline, the verb and the why at the ink. A hold
// shows on the cap's own outline. By touch the prompt is its own button, 76 u at the right thumb, a second 56 u
// beside it: a ring in the sight's line, the verb and the thing inside, no cap. It takes prompt.js's values.
//   Prompt({ prompt, cut, on, onAct, onSecond })   on: it stands (it comes in 150 ms and goes in 400 ms)
import Cap from '../menu/Cap.jsx';
import { placeOf, styleOf } from './places.js';
import Word from './Word.jsx';

// a round button's ring: the casing under, the line over, the hold's share in the accent closing from the top
function Ring({ size, hold }) {
  const r = size / 2 - 2;
  return (
    <svg className="hc-mark hc-ring" viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} aria-hidden="true">
      <circle className="hc-k" r={r} />
      <circle className="hc-l" r={r} />
      {hold != null && <circle className="hc-hold" r={r} pathLength="1" strokeDasharray={`${Math.max(0, Math.min(1, hold)).toFixed(3)} 1`} transform="rotate(-90)" />}
    </svg>
  );
}

function Button({ part, verb, thing, hold, refused, onPress }) {
  const place = placeOf(part, { touch: true });
  return (
    <button type="button" className="hc-tbtn" data-part={part} data-refused={refused || undefined} style={styleOf(place)} onClick={onPress}>
      <Ring size={place.size} hold={hold} />
      <span className="hc-tlabel">
        <Word size={part === 'second' ? 'label' : 'prompt'} role={refused ? null : 'name'}>
          {verb}
        </Word>
        {thing && <Word>{thing}</Word>}
      </span>
    </button>
  );
}

export default function Prompt({ prompt: p, cut = 'square', on = true, onAct, onSecond }) {
  if (!p) return null;
  if (p.touch)
    return (
      <div className="hc-prompt" data-on={on || undefined} data-touch>
        <Button part="prompt" verb={p.verb} thing={p.refused ? p.why : p.thing} hold={p.hold} refused={p.refused} onPress={onAct} />
        {p.second && <Button part="second" verb={p.second.verb} onPress={onSecond} />}
      </div>
    );
  return (
    <div className="hc-prompt" data-on={on || undefined} style={styleOf(placeOf('prompt'))}>
      <span className="hc-act" data-refused={p.refused || undefined}>
        <Cap cap={p.cap} cut={cut} outline={p.refused} hold={p.hold} />
        <Word size="prompt" role={p.refused ? null : 'name'}>
          {p.verb}
        </Word>
        {p.thing && <Word size="prompt">{`· ${p.thing}`}</Word>}
        {p.refused && <Word size="prompt">{`· ${p.why}`}</Word>}
      </span>
      {p.second && (
        <span className="hc-act" data-second>
          <Cap cap={p.second.cap} cut={cut} />
          <Word>{p.second.verb}</Word>
        </span>
      )}
    </div>
  );
}

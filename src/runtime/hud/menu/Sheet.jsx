// A sheet at a side (the game UI's design, §3.4, §5): one panel of the kit's glass, edged by the hairline and lit along
// its top, never blurred; at the right unless the thing it is about is there (sheet.js's sideOf), 420 u to 560 u wide.
// The world goes on and can be seen. Its title, the skin's edge as its top rule, its rows, its legend; by touch the
// Back at its head. Nothing inside it wears a frame. One at a time: the caller keeps one (sheet.js's openSheet).
//   Sheet({ title, side, width, look, legend, onBack, onAct, touch, away, children })   look: look.js's sheetLook()
import Back from './Back.jsx';
import Legend from './Legend.jsx';
import { Rule } from './Edge.jsx';

export default function Sheet({ title, side = 'right', width = 440, look, legend = null, onBack, onAct, touch = false, away = false, children }) {
  return (
    <section className="hm-root hm-sheet" data-side={side} data-away={away || undefined} aria-label={title} style={{ ...look?.vars, '--hm-sheet-w': width }}>
      <div className="hm-titlerow">
        {touch && <Back onBack={onBack} />}
        <h2 className="hm-title">{title}</h2>
      </div>
      <Rule edge={look?.edge} width={width - 32} />
      <div className="hm-list">{children}</div>
      {touch ? <div /> : <Legend legend={legend} cut={look?.cut} onAct={onAct} />}
    </section>
  );
}

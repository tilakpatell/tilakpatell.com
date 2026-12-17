// The tabs (the game UI's design, §5): words alone, the open one at full ink with the accent's rule under it; the two
// caps that turn them at the row's ends (none by touch); the skin's edge under the row. Upright by touch they scroll
// sideways, the open one kept in view, the rule fading at the edge that has more (A16): `shift` and `more`.
//   Tabs({ tabs, open, onOpen, last, next, cut, edge, width, shift, more })   last, next: caps (cap.js)
import Cap from './Cap.jsx';
import { Rule } from './Edge.jsx';

export default function Tabs({ tabs, open, onOpen, last = null, next = null, cut = 'square', edge = 'plain', width = 1120, shift = 0, more = null }) {
  return (
    <div className="hm-tabbar">
      <div className="hm-tabs" role="tablist" style={shift ? { translate: `calc(var(--hm-u) * ${-shift}) 0` } : undefined}>
        <Cap cap={last} cut={cut} />
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" className="hm-tab" aria-selected={t === open} tabIndex={t === open ? 0 : -1} onClick={() => onOpen?.(t)}>
            {t}
          </button>
        ))}
        <Cap cap={next} cut={cut} />
      </div>
      <Rule edge={edge} width={width} />
      {more?.after && <i className="hm-more" data-at="after" aria-hidden="true" />}
    </div>
  );
}

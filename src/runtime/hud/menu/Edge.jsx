// The edge (the game UI's design, §3.8, A14): the skin's one line, drawn as a sheet's top rule (Rule) and as the bar
// of the row in focus (Bar), from edge.js's paths.
//   Rule({ edge = 'plain', width = 1120 })   Bar({ edge = 'plain' })
import { barOf, ruleOf } from './edge.js';

export function Rule({ edge = 'plain', width = 1120 }) {
  return (
    <svg className="hm-edge" viewBox={`0 0 ${width} 12`} preserveAspectRatio="xMinYMid slice" aria-hidden="true">
      {ruleOf(edge, width).map((p, i) => (
        <path key={i} className={`hm-e-${p.cls}`} d={p.d} />
      ))}
    </svg>
  );
}

export function Bar({ edge = 'plain' }) {
  return (
    <svg className="hm-bar" viewBox="0 0 8 44" preserveAspectRatio="none" aria-hidden="true">
      {barOf(edge).map((p, i) => (
        <path key={i} className={p.cls === 'thin' ? 'hm-b-thin' : undefined} d={p.d} />
      ))}
    </svg>
  );
}

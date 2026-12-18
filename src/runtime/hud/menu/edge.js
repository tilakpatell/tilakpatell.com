// The five edges (the game UI's design, §3.8, A14): the one line a skin or a world gives a sheet, from a closed list,
// drawn twice: as the sheet's top rule and as the bar of the row in focus. Still one mark of focus and no box. Pure:
// paths in u, for an SVG 12 u tall (the rule, its line at 6) and 8 by 44 (the bar).
//
//   EDGES: the closed list;  EDGE_OF: the skins that name one (the rest are plain);  edgeOf(skin) → its edge
//   ruleOf(edge, width) → [{ cls, d }]: cls hair | tick | accent | heavy | under
//   barOf(edge) → [{ cls, d }]: cls bar | thin;  BAR_MARKS: how many strokes each bar is
//   TICK: a tick every 24 u, the leading one long;  STENCIL_BRIDGE: the stencil bridged every 96 u

export const EDGES = Object.freeze(['plain', 'ticked', 'notched', 'stencilled', 'doubled']);
export const EDGE_OF = Object.freeze({ xwing: 'ticked', falcon: 'stencilled', destroyer: 'doubled', hogwarts: 'notched' });
export const TICK = 24;
export const STENCIL_BRIDGE = 96;
const Y = 6;
const GAP = 3; // (the stencil's bridge, each side of a cut)

export const edgeOf = (skin) => EDGE_OF[skin] ?? 'plain';

export function ruleOf(edge, w) {
  if (edge === 'ticked')
    return [
      { cls: 'hair', d: `M0 ${Y}H${w}` },
      ...Array.from({ length: Math.floor(w / TICK) + 1 }, (_, i) => ({ cls: 'tick', d: `M${i * TICK} ${Y}v${i % 4 === 0 ? -5 : -3}` })),
      { cls: 'accent', d: `M0.5 ${Y}v-6` },
    ];
  if (edge === 'notched') {
    const at = Math.round(w / 3);
    return [{ cls: 'hair', d: `M0 ${Y}H${at - 8}L${at} ${Y + 8}L${at + 8} ${Y}H${w}` }];
  }
  if (edge === 'stencilled')
    return Array.from({ length: Math.ceil(w / STENCIL_BRIDGE) }, (_, i) => ({
      cls: 'heavy',
      d: `M${i === 0 ? 0 : i * STENCIL_BRIDGE + GAP} ${Y}H${Math.min(w, (i + 1) * STENCIL_BRIDGE - GAP)}`,
    }));
  if (edge === 'doubled')
    return [
      { cls: 'hair', d: `M0 ${Y - 1.5}H${w}` },
      { cls: 'under', d: `M0 ${Y + 1.5}H${w}` },
    ];
  return [{ cls: 'hair', d: `M0 ${Y}H${w}` }];
}

const BARS = {
  plain: [{ cls: 'bar', d: 'M1.5 0V44' }],
  ticked: [{ cls: 'bar', d: 'M1.5 0V44M1.5 22H6' }],
  notched: [
    { cls: 'bar', d: 'M1.5 0V17M1.5 27V44' },
    { cls: 'thin', d: 'M0.5 17L4 22L0.5 27' },
  ],
  stencilled: [{ cls: 'bar', d: 'M1.5 0V20M1.5 24V44' }],
  doubled: [
    { cls: 'thin', d: 'M1 0V44' },
    { cls: 'thin', d: 'M5 0V44' },
  ],
};
export const BAR_MARKS = Object.freeze(Object.fromEntries(Object.entries(BARS).map(([k, v]) => [k, v.length])));

export const barOf = (edge) => BARS[edge] ?? BARS.plain;

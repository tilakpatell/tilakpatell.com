// A prompt's mark in the world (the game UI's design, §9.2): the pick's corners at the thing's size, in the ink with
// the casing under, so the eye is told where before it is told what. Given the thing's box on the screen, in pixels.
//   Mark({ box: [x0, y0, x1, y1], arm = 14 })
export default function Mark({ box, arm = 14 }) {
  if (!box) return null;
  const [x0, y0, x1, y1] = box;
  const w = Math.round(x1 - x0);
  const h = Math.round(y1 - y0);
  const a = Math.min(arm, w / 3, h / 3);
  const d = `M0 ${a}V0H${a}M${w - a} 0H${w}V${a}M${w} ${h - a}V${h}H${w - a}M${a} ${h}H0V${h - a}`;
  return (
    <svg className="hc-mark hc-corners" viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute', left: `${x0}px`, top: `${y0}px`, width: `${w}px`, height: `${h}px` }} aria-hidden="true">
      <path className="hc-k" d={d} />
      <path className="hc-l" d={d} />
    </svg>
  );
}

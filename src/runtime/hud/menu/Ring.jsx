// The hold's ring (the game UI's design, §4.7): the accent closing clockwise from the top about a cap, as hold.js's
// share says; let go early and it opens again. Wide enough for the cap it rings: `size` in u, at least 32.
//   Ring({ share, size = 32, children })
export default function Ring({ share = 0, size = 32, children }) {
  const d = Math.max(32, size);
  const r = d / 2 - 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="hm-ring">
      {children}
      <svg viewBox={`${-d / 2} ${-d / 2} ${d} ${d}`} style={{ width: `calc(var(--hm-u) * ${d})`, height: `calc(var(--hm-u) * ${d})` }} aria-hidden="true">
        <circle className="hm-r-case" r={r} />
        <circle className="hm-r-track" r={r} />
        <circle className="hm-r-fill" r={r} strokeDasharray={`${(c * share).toFixed(2)} ${c.toFixed(2)}`} transform="rotate(-90)" />
      </svg>
    </span>
  );
}

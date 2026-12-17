// The hold's ring (the game UI's design, §4.7): the accent closing clockwise from the top about a cap, as hold.js's
// share says; let go early and it opens again.
//   Ring({ share, children })
const R = 14;
const C = 2 * Math.PI * R;

export default function Ring({ share = 0, children }) {
  return (
    <span className="hm-ring">
      {children}
      <svg viewBox="-16 -16 32 32" aria-hidden="true">
        <circle className="hm-r-case" r={R} />
        <circle className="hm-r-track" r={R} />
        <circle className="hm-r-fill" r={R} strokeDasharray={`${(C * share).toFixed(2)} ${C.toFixed(2)}`} transform="rotate(-90)" />
      </svg>
    </span>
  );
}

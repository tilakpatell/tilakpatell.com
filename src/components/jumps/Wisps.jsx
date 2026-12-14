import { useEffect, useRef } from 'react';
import { ARRIVAL, wispsOf } from './arrival';
import { paintPuff } from './cloudPuff';
import './wayCover.css';

// The cloud falling by, under a cover (WayCover.jsx's, come down into a world; and any page's own that makes
// its world under the cloud a dive went into). It fills the box it
// is put in, and none of it shows with less motion (wayCover.css).

const WISPS = wispsOf(ARRIVAL.wisps);
let puff = null; // (painted once, the first time a world is come down into)

// The cloud falling by: each wisp a copy of the one puff, falling in the
// browser's own 3D (wayCover.css), never painted again
export default function Wisps() {
  const box = useRef(null);
  useEffect(() => {
    puff ??= paintPuff();
    for (const c of box.current?.querySelectorAll('canvas') ?? []) {
      c.width = puff.width;
      c.height = puff.height;
      c.getContext('2d')?.drawImage(puff, 0, 0);
    }
  }, []);
  return (
    <div ref={box} className="way-wisps" style={{ '--fall': `${ARRIVAL.fall}s` }}>
      {WISPS.map((w, i) => (
        <canvas
          key={i}
          className="way-wisp"
          style={{ '--wx': `${(w.x * 50).toFixed(2)}vw`, '--wy': `${(w.y * 50).toFixed(2)}vh`, '--ws': `${(w.size * 100).toFixed(1)}vmax`, '--wd': `${w.delay.toFixed(3)}s`, '--wt': `${w.turn}deg`, '--wo': (0.3 + 0.45 * w.light).toFixed(2) }}
        />
      ))}
    </div>
  );
}

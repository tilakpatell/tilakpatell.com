import { FILM, STRANDS } from './files';

// Three universes, one collision: the premise as the studio states it, drawn
// as three strands bending to one point, and a short file on each. The
// strands are lines and a ring; whose worlds they are is said in words.

// a 1000 × 300 drawing: where each strand starts, top to bottom, and where they meet
const STARTS = [52, 150, 248];
const MEET = { x: 860, y: 150 };
const pathOf = (y, i) => `M 0 ${y} C 220 ${y + (i - 1) * 18}, 420 ${y - (i - 1) * 26}, 600 ${(y + MEET.y) / 2} S 780 ${MEET.y}, ${MEET.x} ${MEET.y}`;
// (the meeting's rays, every 15 degrees, long and short by turns)
const RAYS = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  const r = i % 2 ? 38 : 64;
  return `M ${MEET.x + Math.cos(a) * 18} ${MEET.y + Math.sin(a) * 18} L ${MEET.x + Math.cos(a) * r} ${MEET.y + Math.sin(a) * r}`;
});

export default function Premise() {
  return (
    <section id="dd-premise" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="dd-premise-title">
      <p className="eyebrow">The premise</p>
      <h2 id="dd-premise-title" className="title dd-h2">
        Three universes, one collision
      </h2>
      <p className="lead mt-4 max-w-[58ch]">{FILM.premise}</p>
      <div className="dd-premise dd-night">
        <figure className="dd-strands">
          <svg viewBox="0 0 1000 300" role="img" aria-label="Three strands, numbered 616, 828 and 10005, bending toward one point">
            {[60, 120, 180, 240].map((y) => (
              <line key={y} className="dd-strands-grid" x1="0" x2="1000" y1={y} y2={y} />
            ))}
            <g className="dd-meet-rays">
              {RAYS.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
            {STRANDS.map((s, i) => (
              <g key={s.id} style={{ '--strand': s.colour }}>
                <path className="dd-strand-glow" d={pathOf(STARTS[i], i)} />
                <path className="dd-strand" d={pathOf(STARTS[i], i)} style={{ animationDelay: `${i * -1.3}s` }} />
                <text className="dd-strand-n" x="4" y={STARTS[i] - 14}>
                  {s.id}
                </text>
              </g>
            ))}
            <circle className="dd-meet-ring" cx={MEET.x} cy={MEET.y} r="34" />
            <circle className="dd-meet-ring" cx={MEET.x} cy={MEET.y} r="18" />
            <circle className="dd-meet" cx={MEET.x} cy={MEET.y} r="6" />
            <text className="dd-meet-when" x={MEET.x} y={MEET.y + 92} textAnchor="middle">
              {FILM.opens}
            </text>
          </svg>
          <figcaption>{FILM.caveat}</figcaption>
        </figure>
        <ul className="dd-files">
          {STRANDS.map((s) => (
            <li key={s.id} className="dd-file" style={{ '--strand': s.colour }}>
              <p className="dd-file-n" aria-hidden="true">
                {s.id}
              </p>
              <h3 className="dd-file-whose">
                <span className="sr-only">Universe {s.id}: </span>
                {s.whose}
              </h3>
              <p className="dd-file-what">{s.what}</p>
              <p className="dd-file-shown">
                <span>On screen</span> {s.shown}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

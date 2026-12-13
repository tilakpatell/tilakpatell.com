import { FILM, STRANDS } from './files';

// Three universes, one collision: the premise as the studio states it, drawn
// as three strands bending to one point, and a short file on each. The
// strands are lines and a ring; whose worlds they are is said in words.

// where each strand starts, top to bottom, on a 600 × 220 drawing
const STARTS = [36, 110, 184];
const MEET = { x: 520, y: 110 };

export default function Premise() {
  return (
    <section id="dd-premise" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="dd-premise-title">
      <p className="eyebrow">The premise</p>
      <h2 id="dd-premise-title" className="title dd-h2">
        Three universes, one collision
      </h2>
      <p className="lead mt-4 max-w-[58ch]">{FILM.premise}</p>
      <figure className="dd-strands dd-night">
        <svg viewBox="0 0 600 220" role="img" aria-label="Three strands, numbered 616, 828 and 10005, bending toward one point">
          {STRANDS.map((s, i) => (
            <g key={s.id} style={{ '--strand': s.colour }}>
              <path className="dd-strand-glow" d={`M 0 ${STARTS[i]} C 250 ${STARTS[i]}, 360 ${MEET.y}, ${MEET.x} ${MEET.y}`} />
              <path className="dd-strand" d={`M 0 ${STARTS[i]} C 250 ${STARTS[i]}, 360 ${MEET.y}, ${MEET.x} ${MEET.y}`} style={{ animationDelay: `${i * -1.3}s` }} />
              <text className="dd-strand-n" x="2" y={STARTS[i] - 10}>
                {s.id}
              </text>
            </g>
          ))}
          <circle className="dd-meet-ring" cx={MEET.x} cy={MEET.y} r="26" />
          <circle className="dd-meet-ring" cx={MEET.x} cy={MEET.y} r="14" />
          <circle className="dd-meet" cx={MEET.x} cy={MEET.y} r="5" />
        </svg>
        <figcaption className="text-sm text-muted">{FILM.caveat}</figcaption>
      </figure>
      <ul className="dd-files dd-night">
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
    </section>
  );
}

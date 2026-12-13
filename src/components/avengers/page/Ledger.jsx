import { LEDGER, RULES, STRANDS } from './files';

// The ledger of worlds: the designations the films say out loud and what
// each is, then the multiverse's rules as the films state them. A world in
// the premise keeps its strand's colour.
const inkOf = (id) => STRANDS.find((s) => s.id === id)?.colour;

export default function Ledger() {
  return (
    <section id="dd-ledger" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="dd-ledger-title">
      <p className="eyebrow">The ledger</p>
      <h2 id="dd-ledger-title" className="title dd-h2">
        Worlds, by number
      </h2>
      <p className="lead mt-4 max-w-[58ch]">Only the numbers said on screen are here, and each with the film that says it.</p>
      <ol className="dd-ledger">
        {LEDGER.map((w) => (
          <li key={w.id} className="dd-ledger-row" style={inkOf(w.id) ? { '--ink': inkOf(w.id) } : undefined}>
            <p className="dd-ledger-n">{w.id}</p>
            <div className="dd-ledger-body">
              <h3 className="dd-ledger-name">{w.name}</h3>
              <p className="dd-ledger-what">{w.what}</p>
            </div>
            <p className="dd-ledger-note">{w.note}</p>
          </li>
        ))}
      </ol>
      <h3 className="dd-h3 mt-16">The rules, as the films state them</h3>
      <dl className="dd-rules">
        {RULES.map((r, i) => (
          <div key={r.term} className="dd-rule">
            <dt>
              <span className="dd-rule-i" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              {r.term}
            </dt>
            <dd>
              {r.what} <cite>{r.from}</cite>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

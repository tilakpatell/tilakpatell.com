import { LEDGER, RULES } from './files';

// The ledger of worlds: the designations the films say out loud and what
// each is, then the multiverse's rules as the films state them.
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
          <li key={w.id} className="dd-ledger-row">
            <p className="dd-ledger-n">{w.id}</p>
            <div>
              <h3 className="dd-ledger-name">{w.name}</h3>
              <p className="dd-ledger-what">{w.what}</p>
              <p className="dd-ledger-note">{w.note}</p>
            </div>
          </li>
        ))}
      </ol>
      <h3 className="dd-h3 mt-14">The rules, as the films state them</h3>
      <dl className="dd-rules">
        {RULES.map((r) => (
          <div key={r.term} className="dd-rule">
            <dt>{r.term}</dt>
            <dd>
              {r.what} <cite>{r.from}</cite>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

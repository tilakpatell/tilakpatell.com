import { useMemo, useState } from 'react';
import { RAGAS, TIMES } from '../tuning';
import { useTuning } from '../useTuning';
import { ANIRDESH, KIRTANS, POETS, POET_IDS, find, hearPoetUrl, kirtanUrl, kirtansOf, ragasSung } from './kirtans';
import '../music.css';
import '../../../styles/lazy/music.css';

// The kirtan codex: kirtans of the Nand Santo, the sant-poets of Bhagwan
// Swaminarayan's time (./kirtans.js), to browse by poet, by raga or by a
// word of the first line. Each opens to where it is read and heard: its page
// in the Anirdesh Kirtan Muktavali, which can be read here in a frame (the
// page is Anirdesh's own, its player with it) or on their site. Where
// Anirdesh names the raga a kirtan is sung in, the room can be tuned to it,
// so the instruments play in it and the courtyard turns to its hour.

const out = { target: '_blank', rel: 'noopener noreferrer' };
const sourceName = (url) => (url.includes('wikipedia') ? 'Wikipedia' : 'the Bhuj mandir’s lives of the Nand Santo');

export default function Codex({ onPhrase, playing }) {
  const [tuning, setTuning] = useTuning();
  const [poet, setPoet] = useState('all');
  const [raga, setRaga] = useState('all');
  const [heard, setHeard] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(KIRTANS[0].id);
  const [reading, setReading] = useState(null); // the kirtan whose page is open in the frame
  const sung = useMemo(() => ragasSung(), []);
  const shown = useMemo(() => find({ poet, raga, heard, query }), [poet, raga, heard, query]);
  const kirtan = KIRTANS.find((k) => k.id === picked) ?? KIRTANS[0];
  const by = POETS[kirtan.poet];
  const url = kirtanUrl(kirtan.id);

  const pick = (id) => {
    setPicked(id);
    setReading(null);
  };
  const tune = (id) => setTuning({ raga: id, first: RAGAS[id].first });

  return (
    <div className="codex">
      <div className="raga-filters">
        <label className="raga-search">
          <span className="sr-only">Find a kirtan</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Find a kirtan: ${KIRTANS.length} here, by a word of its first line`} />
        </label>
        <div className="seg seg-wrap" role="group" aria-label="Poet">
          <button type="button" aria-pressed={poet === 'all'} onClick={() => setPoet('all')}>
            Every poet
          </button>
          {POET_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={poet === id} onClick={() => setPoet(id)}>
              {POETS[id].name.replace(' Swami', '')} <span className="codex-count">{kirtansOf(id)}</span>
            </button>
          ))}
        </div>
        <div className="codex-narrow">
          <label>
            <span className="text-sm">Raga</span>
            <select value={raga} onChange={(e) => setRaga(e.target.value)}>
              <option value="all">Any, or none stated</option>
              <option value="any">Any stated</option>
              {sung.map((r) => (
                <option key={r.id} value={r.id}>
                  {RAGAS[r.id].name} ({r.count})
                </option>
              ))}
            </select>
          </label>
          <label className="codex-check">
            <input type="checkbox" checked={heard} onChange={(e) => setHeard(e.target.checked)} />
            <span>With something to hear</span>
          </label>
        </div>
      </div>

      <div className="codex-body">
        <div>
          <ul className="codex-list" aria-label="Kirtans">
            {shown.map((k) => (
              <li key={k.id}>
                <button type="button" aria-pressed={k.id === kirtan.id} onClick={() => pick(k.id)}>
                  <span className="codex-gu" lang="gu">
                    {k.gu}
                  </span>
                  <span className="codex-latin">{k.latin}</span>
                  <span className="raga-list-meta">
                    {POETS[k.poet].name}
                    {k.ragas.length > 0 && ` · ${k.ragas.map((r) => RAGAS[r].name).join(', ')}`}
                    {(k.audio || k.video) && (
                      <>
                        {' · '}
                        <span aria-hidden="true">♪</span>
                        <span className="sr-only">{k.audio ? 'a recording' : 'a video'}</span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="text-sm text-muted">No kirtan here matches. Try another poet or raga, or clear the search.</p>}
        </div>

        <div className="codex-side">
          <article className="codex-card card" aria-live="polite">
            <p className="label">
              {by.name} · {kirtan.section}
            </p>
            <h3 className="codex-title mt-1" lang="gu">
              {kirtan.gu}
            </h3>
            <p className="codex-title-latin">{kirtan.latin}</p>

            {kirtan.ragas.length ? (
              <ul className="codex-ragas">
                {kirtan.ragas.map((id) => (
                  <li key={id}>
                    <p>
                      <b>Raga {RAGAS[id].name}</b>, sung {TIMES[RAGAS[id].time].when}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn btn-primary" aria-pressed={tuning.raga === id} onClick={() => tune(id)}>
                        {tuning.raga === id ? `The room is in ${RAGAS[id].name}` : `Tune the room to ${RAGAS[id].name}`}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={playing}
                        onClick={() => {
                          tune(id);
                          onPhrase?.();
                        }}
                      >
                        {playing ? 'Playing…' : 'Hear the raga'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">Anirdesh names no raga for this one, as for most: a kirtan is sung in whichever dhal, or tune, a singer has it in.</p>
            )}

            <div className="codex-links">
              <button type="button" className="btn btn-ghost" aria-expanded={reading === kirtan.id} onClick={() => setReading(reading === kirtan.id ? null : kirtan.id)}>
                {reading === kirtan.id ? 'Close the page' : kirtan.audio ? 'Read and hear it here' : kirtan.video ? 'Read and watch it here' : 'Read it here'}
              </button>
              <a className="link" href={url} {...out}>
                Open it on Anirdesh ↗
              </a>
            </div>
            <p className="mt-2 text-sm text-muted">
              {kirtan.audio && kirtan.video
                ? 'Anirdesh’s page has a recording and a video of it sung.'
                : kirtan.audio
                  ? 'Anirdesh’s page has a recording of it sung.'
                  : kirtan.video
                    ? 'Anirdesh’s page has a video of it sung.'
                    : 'Anirdesh has its words, in Gujarati and in English letters, and no recording yet.'}{' '}
              Kirtan {kirtan.id} in its Kirtan Muktavali.
            </p>
          </article>

          <aside className="codex-poet card" aria-label={by.name}>
            <p className="label">The poet</p>
            <h3 className="stretch-semi mt-1 text-lg font-semibold text-ink">
              {by.name}
              {by.years && <span className="codex-years"> {by.years}</span>}
            </h3>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-body">{by.note}</p>
            <p className="mt-2 text-sm text-muted">
              Anirdesh lists {by.listed} kirtans of his; {kirtansOf(kirtan.poet)} {kirtansOf(kirtan.poet) === 1 ? 'is' : 'are'} here.{' '}
              <a className="link" href={hearPoetUrl(kirtan.poet)} {...out}>
                Hear his kirtans sung, on the Kundaldham mandir’s site ↗
              </a>
            </p>
            {by.sources.length > 0 && (
              <p className="mt-2 text-sm text-muted">
                His life from{' '}
                {by.sources.map((s, i) => (
                  <span key={s}>
                    {i > 0 && ' and '}
                    <a className="link" href={s} {...out}>
                      {sourceName(s)}
                    </a>
                  </span>
                ))}
                .
              </p>
            )}
          </aside>
        </div>
      </div>

      {reading && (
        <section className="codex-reader card" aria-label={`Anirdesh’s page for ${kirtan.latin}`}>
          <header>
            <p className="text-sm text-muted">
              This is Anirdesh’s own page, in a frame: the words, the player and everything else on it are theirs.
            </p>
            <button type="button" className="btn btn-ghost" onClick={() => setReading(null)}>
              Close
            </button>
          </header>
          {/* nothing is asked of Anirdesh until a visitor opens a kirtan; the frame may run its own page's scripts and player, and may not move this page */}
          <iframe
            key={reading}
            src={kirtanUrl(reading)}
            title={`Anirdesh Kirtan Muktavali: ${kirtan.latin}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
            allow="autoplay; encrypted-media; fullscreen"
          />
        </section>
      )}

      <p className="mt-4 max-w-[70ch] text-sm text-muted">
        First lines, poets, sections and ragas as the{' '}
        <a className="link" href={ANIRDESH} {...out}>
          Anirdesh Kirtan Muktavali
        </a>{' '}
        gives them (kept by Pritesh Patel, from the BAPS Kirtan Muktavali), where there are some 2,500 kirtans to read. The words and the recordings stay with the
        sites that hold them; this codex only finds the way to them.
      </p>
    </div>
  );
}

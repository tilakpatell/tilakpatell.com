import SwaraLabel from './SwaraLabel';
import { SITAR_FRETS, SITAR_NECK, addFret, canLower, lowerFret, moveFret, parseFrets, removeFret, sitarFretsFor, spareFrets } from './tuning';

// The sitar's frets, moved by hand, as a player moves them before a raga:
// each is tied to the neck with thread, and slides. The fret chosen on the
// neck can be slid a note down or up (as far as the next fret), tied a shade
// lower than komal, or taken off; a note with no fret can have one tied on.
// `tied` is the frets from the nut up (tuning.js parseFrets), `sel` the one
// chosen or -1, and `onChange(next, sel)` takes the new frets and which is
// chosen after.
export default function FretBench({ tied, sel, onChoose, onChange, ragaId, ragaName }) {
  const f = tied[sel];
  const down = moveFret(tied, sel, -1);
  const up = moveFret(tied, sel, 1);
  const spare = spareFrets(tied);
  const full = tied.length >= SITAR_NECK.most;
  const tie = (s, oct) => {
    const next = addFret(tied, s, oct);
    onChange(next, next.findIndex((x) => x.s === s && x.oct === oct));
  };
  return (
    <div className="fret-bench mb-4" role="group" aria-label="Your frets">
      <p className="fret-bench-on" aria-live="polite">
        {f ? (
          <>
            Fret {sel + 1} of {tied.length}: <SwaraLabel s={f.s} oct={f.oct} ati={f.low} />
          </>
        ) : (
          `${tied.length} frets. Tap one on the neck to choose it.`
        )}
      </p>
      <div className="seg seg-wrap" role="group" aria-label="The chosen fret">
        <button type="button" disabled={sel <= 0} onClick={() => onChoose(sel - 1)}>
          Previous fret
        </button>
        <button type="button" disabled={sel >= tied.length - 1} onClick={() => onChoose(sel + 1)}>
          Next fret
        </button>
        <button type="button" disabled={down === tied} onClick={() => onChange(down, sel)}>
          Slide down a note
        </button>
        <button type="button" disabled={up === tied} onClick={() => onChange(up, sel)}>
          Slide up a note
        </button>
        <button type="button" disabled={!canLower(f)} aria-pressed={Boolean(f?.low)} onClick={() => onChange(lowerFret(tied, sel), sel)}>
          Tie it a shade lower
        </button>
        <button type="button" disabled={!f || tied.length <= SITAR_NECK.fewest} onClick={() => onChange(removeFret(tied, sel), Math.min(sel, tied.length - 2))}>
          Take it off
        </button>
      </div>
      <div className="fret-bench-row">
        <span className="label">Tie one on</span>
        {spare.length && !full ? (
          <div className="seg seg-wrap" role="group" aria-label="Tie a fret on for">
            {spare.map((x) => (
              <button key={`${x.s}${x.oct}`} type="button" onClick={() => tie(x.s, x.oct)}>
                <SwaraLabel s={x.s} oct={x.oct} />
              </button>
            ))}
          </div>
        ) : (
          <span className="text-sm text-muted">{full ? 'The neck is full.' : 'Every note has a fret.'}</span>
        )}
      </div>
      <div className="fret-bench-row">
        <span className="label">Start again</span>
        <div className="seg seg-wrap">
          <button type="button" onClick={() => onChange(sitarFretsFor(ragaId), -1)}>
            Set for {ragaName}
          </button>
          <button type="button" onClick={() => onChange(parseFrets(SITAR_FRETS), -1)}>
            As a sitar comes
          </button>
        </div>
      </div>
    </div>
  );
}

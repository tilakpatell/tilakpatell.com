import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { audioContext } from '../../lib/audio';
import { useAchievements } from '../Achievements';
import { DESERT_RELIC, standingOf } from './campaign';
import { record } from './record';
import { useRecord } from './useRecord';
import '../../styles/lazy/cybertron.css';

// The Iacon database: entries on the relics the Autobots hid, in Cybertronian.
// Read each one (the key helps) before the Decepticons decrypt it. What you
// recover stays in the vault between visits (Cybertron's record, ./record.js,
// which tells the rest of the page); all nine is an achievement. On the
// Decepticon side you read for Soundwave, against Teletraan-1, and the
// relics go to the Nemesis, in a vault of their own. The Autobots' vault has
// a tenth place no decoding fills: the relic the world's mission digs out of
// the desert outside Jasper.

const sfx = () => import('../../lib/sfx');
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ROUND = 5;

const SIDES = {
  autobot: {
    achievement: 'iacon',
    console: 'Teletraan-1',
    intro: 'Before Iacon fell, the Autobots hid their relics. Where they are is written in the database, in Cybertronian, and the Decepticons are decrypting it too. Read each entry before they do.',
    rival: 'Decepticon decryption',
    first: 'Soundwave got there first.',
    none: 'The Decepticons read them all first.',
    vault: 'The vault',
    all: 'All nine relics are in the vault. Orion Pax would be proud.',
    some: (n, of) => `${n} of ${of} relics in the vault so far.`,
  },
  decepticon: {
    achievement: 'iacon-dcp',
    console: 'Soundwave',
    intro: 'Before Iacon fell, the Autobots hid their relics. Where they are is written in the database, in Cybertronian. Soundwave has tapped into it, and Teletraan-1 is decrypting it too. Read each entry before the Autobots do.',
    rival: 'Autobot decryption',
    first: 'Teletraan-1 got there first.',
    none: 'The Autobots read them all first.',
    vault: 'Aboard the Nemesis',
    all: 'All nine relics are aboard the Nemesis. Lord Megatron is pleased.',
    some: (n, of) => `${n} of ${of} relics aboard the Nemesis so far.`,
  },
};

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICONS = {
  sword: <path d="M12 2 L14 14 H10 Z M7 14 H17 M12 14 V20 M10.5 21.5 h3" />,
  armor: <path d="M5 5 L12 3 L19 5 L18 14 L12 20 L6 14 Z M12 3 V20 M7 9 h10" />,
  phase: <path d="M4 10 h16 v5 h-16 Z M3 6 q2.25 -2 4.5 0 t4.5 0 t4.5 0 t4.5 0 M3 19 q2.25 -2 4.5 0 t4.5 0 t4.5 0 t4.5 0" />,
  magnet: <path d="M6 4 V12 a6 6 0 0 0 12 0 V4 M6 7 h3 M15 7 h3 M9 4 V12 a3 3 0 0 0 6 0 V4" />,
  waves: <path d="M3 10 h9 v5 h-9 Z M12 11 h4 M6 15 v3 M17 8 a5 5 0 0 1 0 7 M19.5 6 a8.5 8.5 0 0 1 0 11" />,
  lock: <path d="M12 7 V21 M12 1.5 a3 3 0 1 0 0.01 0 M8 11 l8 4 M16 11 l-8 4" />,
  spark: <path d="M12 4 L13.8 10.2 L20 12 L13.8 13.8 L12 20 L10.2 13.8 L4 12 L10.2 10.2 Z M5 5 l2 2 M19 5 l-2 2 M5 19 l2 -2 M19 19 l-2 -2" />,
  shield: <path d="M3 17 a9 9 0 0 1 18 0 Z M7 17 a5 5 0 0 1 10 0 M12 4 v3" />,
  key: <path d="M8 12 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M12 12 H21 M18 12 V15 M21 12 V15" />,
  pod: <path d="M3 17 h18 M6 17 a6 9 0 0 1 12 0 M12 8 V4 M9.5 12 h5 M5 20.5 h3 M11 20.5 h8" />,
};

const RELICS = [
  { id: 'star-saber', name: 'Star Saber', icon: 'sword', text: 'Forged by Solus Prime. Only a Prime can wield it.' },
  { id: 'apex-armor', name: 'Apex Armor', icon: 'armor', text: 'Armour that almost nothing can get through.' },
  { id: 'phase-shifter', name: 'Phase Shifter', icon: 'phase', text: 'Lets whoever wears it pass straight through solid walls.' },
  { id: 'polarity-gauntlet', name: 'Polarity Gauntlet', icon: 'magnet', text: 'Complete control over magnetism.' },
  { id: 'resonance-blaster', name: 'Resonance Blaster', icon: 'waves', text: 'Fires sonic bursts that scramble a Cybertronian’s audio circuits.' },
  { id: 'immobilizer', name: 'Immobilizer', icon: 'lock', text: 'Its beam locks a Transformer’s servos, so they cannot move.' },
  { id: 'spark-extractor', name: 'Spark Extractor', icon: 'spark', text: 'Draws the sparks out of any Transformer in range.' },
  { id: 'force-field', name: 'Force Field Generator', icon: 'shield', text: 'Raises shields of any shape and size.' },
  { id: 'omega-keys', name: 'Omega Keys', icon: 'key', text: 'Four of them. Together, in the Omega Lock, they could make Cybertron live again.' },
];

const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

function Icon({ name, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...S}>
      {ICONS[name]}
    </svg>
  );
}

const seconds = (i) => Math.max(9, 15 - i * 1.5);

// A change of sides goes back to idle and opens that side's vault.
export default function Iacon({ side = 'autobot' }) {
  return <Database key={side} side={side} />;
}

function Database({ side }) {
  const cfg = SIDES[side] ?? SIDES.autobot;
  const { unlock } = useAchievements();
  const rec = useRecord();
  const kept = rec.relics[side] ?? rec.relics.autobot;
  const vault = useMemo(() => kept.filter((id) => RELICS.some((r) => r.id === id)), [kept]);
  // (the Autobots' alone: Arcee's mission in the world is theirs)
  const desert = side === 'autobot' ? { have: standingOf(rec).desertRelic } : null;
  const [round, setRound] = useState(null); // { entries, i, results }
  const [stage, setStage] = useState('idle'); // idle | ask | reveal | done
  const [options, setOptions] = useState([]);
  const [wrong, setWrong] = useState([]);
  const [progress, setProgress] = useState(0);
  const [showKey, setShowKey] = useState(false);
  const clock = useRef({ start: 0, penalty: 0 });
  const settled = useRef(false);
  const next = useRef(null);

  const entry = round ? round.entries[round.i] : null;

  const ask = (r, i) => {
    const relic = r.entries[i];
    const others = shuffle(RELICS.filter((x) => x.id !== relic.id)).slice(0, 3);
    setOptions(shuffle([relic, ...others]));
    setWrong([]);
    setProgress(0);
    clock.current = { start: performance.now(), penalty: 0 };
    settled.current = false;
    setStage('ask');
  };

  const start = () => {
    audioContext(); // in the click, so the console can be heard
    // the relics you haven't recovered come up first
    const missing = shuffle(RELICS.filter((r) => !vault.includes(r.id)));
    const have = shuffle(RELICS.filter((r) => vault.includes(r.id)));
    const entries = [...missing, ...have].slice(0, ROUND);
    const r = { entries, i: 0, results: [] };
    setRound(r);
    ask(r, 0);
  };

  const settle = (got) => {
    if (!round || settled.current) return;
    settled.current = true;
    const results = [...round.results, got];
    const r = { ...round, results };
    setRound(r);
    setStage('reveal');
    if (got) {
      sfx().then((s) => s.decode());
      if (!vault.includes(entry.id)) {
        record.relic(side, entry.id);
        if (vault.length + 1 === RELICS.length) {
          unlock(cfg.achievement);
          record.refresh(); // (the achievement is in the record's count too)
        }
      }
    } else sfx().then((s) => s.alarm());
  };

  const advance = () => {
    clearTimeout(next.current);
    if (!round) return;
    if (round.i + 1 >= round.entries.length) {
      setStage('done');
      return;
    }
    const r = { ...round, i: round.i + 1 };
    setRound(r);
    ask(r, r.i);
  };

  const choose = (relic) => {
    if (stage !== 'ask') return;
    audioContext();
    if (relic.id === entry.id) settle(true);
    else {
      sfx().then((s) => s.buzz());
      setWrong((w) => [...w, relic.id]);
      clock.current.penalty += 0.22; // a wrong guess hands the other side time
    }
  };

  // the effects below call the latest settle and advance, and read the latest round
  const settleRef = useRef(settle);
  const advanceRef = useRef(advance);
  const roundRef = useRef(round);
  useLayoutEffect(() => {
    settleRef.current = settle;
    advanceRef.current = advance;
    roundRef.current = round;
  });

  // the other side's decryption creeps up; pauses while the tab is hidden
  const roundI = round?.i;
  useEffect(() => {
    if (stage !== 'ask' || !roundRef.current) return undefined;
    const total = seconds(roundI) * 1000;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (document.hidden) clock.current.start += now - last;
      last = now;
      const p = Math.min(1, (now - clock.current.start) / total + clock.current.penalty);
      setProgress(p);
      if (p >= 1) settleRef.current(false);
    }, 100);
    return () => clearInterval(id);
  }, [stage, roundI]);

  // after a reveal, the next entry comes up on its own
  useEffect(() => {
    if (stage !== 'reveal') return undefined;
    next.current = setTimeout(() => advanceRef.current(), 2600);
    return () => clearTimeout(next.current);
  }, [stage]);

  const got = round?.results[round.results.length - 1];
  const score = round ? round.results.filter(Boolean).length : 0;
  const shown = stage === 'reveal' && !got ? 1 : progress;

  return (
    <div className="iacon" data-side={side}>
      <div className="iacon-console card">
        <div className="iacon-bar">
          <span className="label">Iacon database</span>
          <span className="label">{round && stage !== 'idle' && stage !== 'done' ? `Entry ${round.i + 1} of ${round.entries.length}` : cfg.console}</span>
        </div>

        {stage === 'idle' && (
          <div className="iacon-body">
            <p className="text-[0.95rem] leading-relaxed text-body">{cfg.intro}</p>
            <button type="button" className="btn btn-primary btn-sm mt-5" onClick={start}>
              Access the database
            </button>
          </div>
        )}

        {(stage === 'ask' || stage === 'reveal') && entry && (
          <div className="iacon-body">
            <p className="iacon-glyphs" aria-hidden="true">
              {entry.name.toUpperCase()}
            </p>
            <p className="sr-only">An entry in Cybertronian, {entry.name.replace(/ /g, '').length} letters long.</p>
            <div className="iacon-decrypt" aria-hidden="true">
              <span style={{ transform: `scaleX(${shown})` }} />
            </div>
            <p className="mt-2 text-xs text-muted">{`${cfg.rival} ${Math.round(shown * 100)}%`}</p>
            <div className="iacon-options mt-4" role="group" aria-label="What does the entry say?">
              {options.map((o) => {
                const isWrong = wrong.includes(o.id);
                const isRight = stage === 'reveal' && o.id === entry.id;
                return (
                  <button key={o.id} type="button" className="iacon-option" data-wrong={isWrong || undefined} data-right={isRight || undefined} disabled={stage !== 'ask' || isWrong} onClick={() => choose(o)}>
                    {o.name}
                  </button>
                );
              })}
            </div>
            <div className="iacon-result" role="status" aria-live="polite">
              {stage === 'reveal' &&
                (got ? (
                  <div className="iacon-found">
                    <Icon name={entry.icon} className="iacon-found-icon" />
                    <div>
                      <p className="font-semibold text-ink">Recovered: {entry.name}</p>
                      <p className="text-sm text-body">{entry.text}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-body">
                    {cfg.first} It was the <b className="text-ink">{entry.name}</b>.
                  </p>
                ))}
            </div>
            {stage === 'reveal' && (
              <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={advance}>
                {round.i + 1 >= round.entries.length ? 'Finish' : 'Next entry'}
              </button>
            )}
          </div>
        )}

        {stage === 'done' && round && (
          <div className="iacon-body">
            <p className="text-lg font-semibold text-ink">
              {score === round.entries.length ? 'Every entry read first.' : score === 0 ? cfg.none : `You read ${score} of ${round.entries.length} first.`}
            </p>
            <p className="mt-2 text-sm text-body">{vault.length === RELICS.length ? cfg.all : cfg.some(vault.length, RELICS.length)}</p>
            <button type="button" className="btn btn-primary btn-sm mt-5" onClick={start}>
              Another search
            </button>
          </div>
        )}

        <div className="iacon-keybar">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowKey((k) => !k)} aria-expanded={showKey} aria-controls="iacon-key">
            {showKey ? 'Hide the key' : 'Show the key'}
          </button>
        </div>
        {showKey && (
          <ul id="iacon-key" className="iacon-key" aria-label="The Cybertronian alphabet">
            {[...ALPHABET].map((ch) => (
              <li key={ch}>
                <span className="iacon-key-glyph" aria-hidden="true">
                  {ch}
                </span>
                <span className="iacon-key-letter">{ch}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="iacon-vault">
        <p className="label">
          {cfg.vault} · {vault.length} of {RELICS.length}
          {desert?.have && ', and one from the desert'}
        </p>
        <ul className="iacon-relics mt-3">
          {RELICS.map((r) => {
            const have = vault.includes(r.id);
            return (
              <li key={r.id} className="iacon-relic" data-have={have || undefined} title={have ? r.text : undefined}>
                <Icon name={r.icon} className="iacon-relic-icon" />
                <span className="iacon-relic-name">{have ? r.name : <span className="iacon-relic-unknown">{r.name.toUpperCase()}</span>}</span>
                {!have && <span className="sr-only">not yet recovered</span>}
              </li>
            );
          })}
          {desert && (
            <li className="iacon-relic iacon-relic-world" data-have={desert.have || undefined}>
              <Icon name={DESERT_RELIC.icon} className="iacon-relic-icon" />
              <span className="iacon-relic-name">
                {desert.have ? DESERT_RELIC.name : <span className="iacon-relic-unknown" aria-hidden="true">{DESERT_RELIC.name.toUpperCase().replace('’', '')}</span>}
                <span className="iacon-relic-note">{desert.have ? 'Dug out of the desert outside Jasper, before Soundwave could.' : 'Not in the database. It lies in the desert outside Jasper: Arcee has the entry, at the base, in the world.'}</span>
              </span>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { audioContext } from '../../lib/audio';
import { capturePointer } from '../../lib/pointer';
import { useInstrumentPad } from './useInstrumentPad';
import { useMediaQuery } from '../../lib/hooks';
import { ragaOf } from './engine';
import { useTuning } from './useTuning';
import { bowlForKey, bowls, run } from './jalTarangRules';
import { strikeBowl } from './jalTarang';
import SwaraLabel from './SwaraLabel';
import '../../styles/lazy/music.css';

// The jal tarang: china bowls in an arc, each tuned to a note of the raga by
// the water in it, the lowest at your left. Tap a bowl to strike it; draw
// the stick along the arc for a run; keep it pressed and the stick rests in
// the water, which wavers the note.
// Keys: 1 to = and Q to ] strike the bowls in order (the sitar's row).

const VIEW = { w: 640, h: 330 };

// where each bowl is drawn: one arc on a wide screen, as the instrument is
// laid out; two on a narrow one (the low bowls outside, the high inside), so
// each is big enough for a thumb
function place(set, rows) {
  const arc = (list, radius, spread, cy, big, small) =>
    list.map((b, k) => {
      const u = list.length > 1 ? k / (list.length - 1) : 0.5;
      const a = -Math.PI / 2 - spread + 2 * spread * u;
      return { ...b, cx: VIEW.w / 2 + Math.cos(a) * radius, cy: cy + Math.sin(a) * radius, r: small + (big - small) * b.size };
    });
  if (rows === 1) return arc(set, 292, 1.18, 318, 21, 13.5);
  const half = Math.ceil(set.length / 2);
  return [...arc(set.slice(0, half), 286, 1.16, 322, 31, 26), ...arc(set.slice(half), 176, 1.05, 322, 26, 22)];
}

export default function JalTarang({ onPlay }) {
  const [tuning] = useTuning();
  const narrow = useMediaQuery('(max-width: 767px)');
  const raga = ragaOf(tuning.raga);
  const set = useMemo(() => place(bowls(tuning.raga, tuning), narrow ? 2 : 1), [tuning, narrow]);
  const [struck, setStruck] = useState({}); // bowl -> a count, so each stroke restarts its ripple
  const svg = useRef(null);
  const padHint = useInstrumentPad(svg, 'jaltarang');
  // its SVG's ids, its own (the music planet opens a second one)
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const stick = useRef({ id: null, at: -1, voice: null });
  const timers = useRef([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const strike = (i, { vel = 0.9, when = 0 } = {}) => {
    const b = set[i];
    if (!b || !audioContext()) return null; // (inside the press, so it may sound)
    const voice = strikeBowl(b.ratio, { vel, when, index: i });
    const show = () => setStruck((s) => ({ ...s, [i]: (s[i] || 0) + 1 }));
    if (when > 0) timers.current.push(setTimeout(show, when * 1000));
    else show();
    onPlay?.('jaltarang');
    return voice;
  };

  // the bowl under a point of the screen, or -1
  const bowlAt = (e) => {
    const el = svg.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * VIEW.w;
    const y = ((e.clientY - r.top) / r.height) * VIEW.h;
    let best = -1;
    let near = Infinity;
    set.forEach((b, i) => {
      const d = Math.hypot(x - b.cx, y - b.cy) - b.r;
      if (d < 7 && d < near) {
        near = d;
        best = i;
      }
    });
    return best;
  };

  const onDown = (e) => {
    if (e.button > 0) return;
    const i = bowlAt(e);
    if (i < 0) return;
    capturePointer(e);
    svg.current?.focus({ preventScroll: true }); // the keys come with the stick
    stick.current = { id: e.pointerId, at: i, voice: strike(i) };
    // the stick left on the bowl goes into the water
    const held = stick.current;
    timers.current.push(setTimeout(() => stick.current === held && held.voice?.waver(true), 260));
  };
  const onMove = (e) => {
    const s = stick.current;
    if (s.id !== e.pointerId) return;
    const i = bowlAt(e);
    if (i < 0 || i === s.at) return;
    s.voice?.waver(false);
    // every bowl the stick passed over, not only where it is now
    let last = null;
    for (const [k, when] of run(s.at, i, 0.045).slice(1)) last = strike(k, { vel: 0.8, when });
    stick.current = { id: s.id, at: i, voice: last };
  };
  const onUp = (e) => {
    if (stick.current.id !== e.pointerId) return;
    stick.current.voice?.waver(false);
    stick.current = { id: null, at: -1, voice: null };
  };

  const onKeyDown = (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const i = bowlForKey(e.key);
    if (i < 0 || i >= set.length) return;
    e.preventDefault();
    strike(i, { vel: e.shiftKey ? 0.5 : 0.92 });
  };

  return (
    <div className="jal">
      <svg
        ref={svg}
        className="jal-svg"
        viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
        role="group"
        aria-label={`Jal tarang: ${set.length} bowls tuned to ${raga.name}, the lowest at the left`}
        tabIndex={0}
        data-keys=""
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKeyDown}
      >
        <defs>
          <radialGradient id={`jal-china-${uid}`} cx="38%" cy="32%" r="80%">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.7" stopColor="#e9eef2" />
            <stop offset="1" stopColor="#b9c4cf" />
          </radialGradient>
          <radialGradient id={`jal-water-${uid}`} cx="45%" cy="40%" r="75%">
            <stop offset="0" stopColor="#8fd0dc" />
            <stop offset="1" stopColor="#2f7f95" />
          </radialGradient>
        </defs>
        {set.map((b, i) => (
          <g key={`${b.s}${b.oct}`} className="jal-bowl" data-sa={b.s === 'S' || undefined}>
            <circle cx={b.cx} cy={b.cy + 2} r={b.r + 1.5} fill="rgba(0,0,0,0.22)" />
            <circle cx={b.cx} cy={b.cy} r={b.r} fill={`url(#jal-china-${uid})`} stroke="#8a97a5" strokeWidth="0.8" />
            {/* the water: the fuller the bowl, the nearer the rim it stands */}
            <circle cx={b.cx} cy={b.cy} r={b.r * (0.42 + 0.46 * b.fill)} fill={`url(#jal-water-${uid})`} opacity="0.92" />
            <circle key={struck[i] || 0} className={struck[i] ? 'jal-ripple' : undefined} cx={b.cx} cy={b.cy} r={b.r * 0.28} fill="none" stroke="#f4fbff" strokeWidth="1.4" opacity="0" />
            <circle cx={b.cx} cy={b.cy} r={b.r - 1.6} fill="none" stroke="#1f4f8a" strokeWidth="0.9" strokeDasharray="1.6 2.6" opacity="0.55" />
          </g>
        ))}
      </svg>
      {padHint && <p className="text-sm text-muted">{padHint}</p>}
      <ol className="jal-notes" aria-label="The bowls, lowest first">
        {set.map((b, i) => (
          <li key={`${b.s}${b.oct}`}>
            <button type="button" className="jal-note" data-sa={b.s === 'S' || undefined} onClick={(e) => e.detail === 0 && strike(i)} onPointerDown={(e) => e.button === 0 && strike(i)}>
              <SwaraLabel s={b.s} oct={b.oct} />
              {!narrow && b.key && <kbd className="kbd" data-size="sm">{b.key.toUpperCase()}</kbd>}
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">
        {set.length} bowls for {raga.name}. The fuller a bowl, the lower it rings: each size of bowl covers a few notes, the water doing the tuning between them.
      </p>
    </div>
  );
}

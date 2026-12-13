import { useEffect, useMemo, useState } from 'react';
import { profile } from '../../../../data/profile';
import { byId } from '../../universes';
import { CHANNEL_NAMES, TUBES, WORLDS } from './contact';
import { clarity, locked, mhz, signalsOf, turn } from './contactDial';
import { outbox } from './contactPost';
import './contactSheets.css';

// Contact’s sheets (places/HomeUse.jsx opens them, by name):
//   dish  the listening post’s dial: pick a world, turn the dial till its signal comes in clear and locks
//         (contactDial.js’s rule); each world locked counts `use:tune-<world>`
//   send  the post room: the channel you pick at its tube, its link opened at your press (a link of the
//         Classic contact page’s own: profile.js), and the word left in the outbox for the scene to send
//         up that tube as a probe (contactPost.js); counts `use:send-<channel>`. Nothing is sent by the site.

const SIGNALS = signalsOf(WORLDS.map((w) => w.id));
const nameOf = (id) => byId(id)?.world ?? byId(id)?.label ?? id;
const W = 320;
const H = 96;

// the scope’s trace: the world’s carrier as clear as the dial allows, under the hiss
function trace(c, t, seed) {
  let d = '';
  for (let x = 0; x <= W; x += 4) {
    const u = x / W;
    const carrier = Math.sin(u * 9 * Math.PI * 2 + t * 4) * 0.55 + Math.sin(u * 23 * Math.PI * 2 - t * 6 + seed) * 0.2;
    const hiss = Math.sin(x * 12.9898 + t * 78.233 + seed) * 43758.5453;
    const noise = (hiss - Math.floor(hiss)) * 2 - 1;
    const y = H / 2 + (carrier * c + noise * (1 - c) * 0.8) * Math.sin(u * Math.PI) * (H * 0.42);
    d += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
  }
  return d;
}

export function Dish({ doing }) {
  const tuned = (id) => doing.seen('use', `tune-${id}`);
  const [world, setWorld] = useState(() => WORLDS.find((w) => !tuned(w.id))?.id ?? WORLDS[0].id);
  const [dial, setDial] = useState(0.5);
  const [t, setT] = useState(0);
  const [, bump] = useState(0);
  const f = SIGNALS[world];
  const c = clarity(dial, f);
  const on = locked(dial, f);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now) => {
      setT((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  // (locked on: counted once, and the next world not yet tuned is offered)
  useEffect(() => {
    if (!on || tuned(world)) return;
    doing.happen({ by: 'use', id: `tune-${world}` });
    bump((n) => n + 1);
  }, [on, world]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = WORLDS.filter((w) => tuned(w.id)).length;
  const move = (n) => setDial((d) => turn(d, n));
  const accent = WORLDS.find((w) => w.id === world)?.accent;
  return (
    <div className="contact-dish" style={{ '--signal': accent }}>
      <p className="contact-dish-read" aria-live="polite">
        <span className="contact-dish-mhz">{mhz(dial)} MHz</span>
        <span>{on ? `Locked on ${nameOf(world)}` : c > 0.05 ? `${nameOf(world)}, coming in` : `Listening for ${nameOf(world)}`}</span>
      </p>
      <svg className="contact-dish-scope" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Signal ${Math.round(c * 100)}% clear`}>
        {[1, 2, 3].map((k) => (
          <line key={k} x1="0" x2={W} y1={(H * k) / 4} y2={(H * k) / 4} />
        ))}
        <path d={trace(c, t, f * 100)} data-on={on || undefined} />
      </svg>
      <div className="contact-dish-meter" aria-hidden="true">
        <span style={{ width: `${Math.round(c * 100)}%` }} />
      </div>
      <div className="contact-dish-knobs">
        <button type="button" className="home-card-link" onClick={() => move(-10)} aria-label="Turn down a lot">
          «
        </button>
        <button type="button" className="home-card-link" onClick={() => move(-1)} aria-label="Turn down">
          ‹
        </button>
        <input
          type="range"
          min="0"
          max="1000"
          value={Math.round(dial * 1000)}
          onChange={(e) => setDial(Number(e.target.value) / 1000)}
          onKeyDown={(e) => {
            // (the arrows turn the fine knob here, a step at a time)
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            e.stopPropagation();
            move(e.key === 'ArrowLeft' ? -1 : 1);
          }}
          aria-label="The dial"
        />
        <button type="button" className="home-card-link" data-sheet-first="" onClick={() => move(1)} aria-label="Turn up">
          ›
        </button>
        <button type="button" className="home-card-link" onClick={() => move(10)} aria-label="Turn up a lot">
          »
        </button>
      </div>
      <p className="contact-dish-note">
        {done} of {WORLDS.length} tuned. Pick a world, then turn till its trace is clean.
      </p>
      <div className="contact-dish-worlds" role="group" aria-label="The worlds">
        {WORLDS.map((w) => (
          <button key={w.id} type="button" className="home-card-link" aria-pressed={w.id === world} data-tuned={tuned(w.id) || undefined} style={{ '--signal': w.accent }} onClick={() => setWorld(w.id)}>
            {tuned(w.id) ? '● ' : ''}
            {nameOf(w.id)}
          </button>
        ))}
      </div>
    </div>
  );
}
Dish.title = 'Tune the dish';
Dish.sub = 'The listening post’s dial';

// a channel: where its link goes and what it says (the Classic contact page’s own)
const LINKS = Object.freeze({
  email: { href: `mailto:${profile.email}`, label: profile.email, own: true },
  github: { href: profile.github.url, label: `github.com/${profile.github.handle}` },
  linkedin: { href: profile.linkedin.url, label: `linkedin.com/in/${profile.linkedin.handle}` },
});

export function Send({ doing }) {
  const first = useMemo(() => outbox.picked() ?? TUBES[0], []);
  const [sent, setSent] = useState(null);
  // (the sheet stays till you shut it: the probe goes up the tube as the room comes back)
  const send = (ch) => {
    outbox.send(ch);
    doing.happen({ by: 'use', id: `send-${ch}` });
    setSent(ch);
  };
  return (
    <div className="contact-send">
      <p className="contact-send-note">{sent ? `Sent by ${CHANNEL_NAMES[sent]}: its link has opened. Shut this and watch it go up the tube.` : 'Pick a channel. Its link opens as your word leaves, and nothing is sent until you send it there.'}</p>
      <ul className="contact-send-list">
        {TUBES.map((ch) => {
          const l = LINKS[ch];
          return (
            <li key={ch} data-picked={ch === first || undefined}>
              <span className="contact-send-name">{CHANNEL_NAMES[ch]}</span>
              <span className="contact-send-to">{l.label}</span>
              <a className="home-card-link" href={l.href} {...(l.own ? {} : { target: '_blank', rel: 'noopener noreferrer' })} data-sheet-first={ch === first ? '' : undefined} onClick={() => send(ch)}>
                Send by {CHANNEL_NAMES[ch]}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
Send.title = 'Send word';
Send.sub = 'The post room: a tube a channel';

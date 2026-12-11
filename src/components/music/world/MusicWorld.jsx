import { useCallback, useEffect, useRef, useState } from 'react';
import { audioContext } from '../../../lib/audio';
import { use3D } from '../../../lib/gpu';
import { useFrameLoop, useInView, useMediaQuery } from '../../../lib/hooks';
import { capturePointer } from '../../../lib/pointer';
import { keyDown, keyUp } from '../../middleearth/towns/keys';
import { edges, readPad } from '../../games/pad';
import { RAGAS, SWARA_NAME, TIMES, bolLabel, onHarmoniumNote, onJalTarang, onSitarChikari, onSitarPluck, onTablaBol, onTanpuraPluck, ragaOf, swaraOf } from '../engine';
import { bowls } from '../jalTarangRules';
import { useTuning } from '../useTuning';
import { BODY, EYE, INSTRUMENTS, PITCH, START, lookAside, moveFor, nearInstrument, seatFor, stickMove, verbFor, walker } from './layout';
import { courtyardTitle, ragasAt, timeAt, timeOf } from './samay';
import { courtyardPad, createMusicPadGate, musicAudioStatus } from './pad';
import { MUSIC_BUTTONS, musicBank, musicKey } from './padNotes';
import './world.css';
import '../../../styles/lazy/music.css';
import GuideCue from '../../guide/GuideCue';
import { useTravellers } from '../../middleearth/towns/useTravellers';
import LoadingVeil from '../../worlds/LoadingVeil';
import { Stick, alliesText } from '../../../runtime/hud';
import { throttled } from '../../worlds/loadingSteps';
import { WorldMenu, useWorldMenu } from '../../universe/shared/menu';

// others online in the courtyard (middleearth/towns/useTravellers), as lamps
const ROOM = { bound: 80, motion: true };

// The music planet: land in a courtyard and walk about it, first person. It
// keeps the hour of the raga the room is tuned to (./samay.js): tune to
// Bhairav and the dawn comes up, to Malkauns and it is the dead of night.
// The instruments lie on a rug before a sandstone chhatri, laid out as for a
// recital; a jal tarang and a codex of kirtans stand either side of the
// pool. Walk up to one and it opens (`panel(id)` is what plays it: the page's
// own sitar, tabla, harmonium, tanpura, jal tarang and codex), and you sit
// down in its player's place, looking over it at the courtyard. Whatever
// sounds glows, and its notes float up as sargam. The courtyard is in
// ./layout.js, the drawing in ./scene.js. Without 3D, a card says what's
// missing and the page's instruments below play as ever.
//
// Keys: W S (or ↑ ↓) to walk, A D to step aside, ← → to turn, Shift to hurry;
// drag to look. E (or Enter) plays the instrument before you, Esc goes back.

const label = (ratio) => SWARA_NAME[swaraOf(ratio).s];
const TURN = 1.9; // radians a second, from the arrow keys
const SIT = 3.2; // how briskly you sit down to an instrument and get up from it

// the hour by the visitor's own clock, and the next of its ragas after the one the room is in
const hourNow = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};
function nextOfHour(current) {
  const list = ragasAt(timeAt(hourNow()));
  return list[(list.indexOf(current) + 1) % list.length];
}

// How much of the stage an open panel covers (./world.css): the right of a
// wide screen, the bottom of a phone. Shares of its width and height.
function covered(w, h) {
  if (!w || !h) return {};
  const rem = 16;
  if (w < 768) return { bottom: Math.min(0.78 * h, 40 * rem) / h };
  return { right: Math.min(46 * rem, w - 1.5 * rem) / w };
}

// the walk's numbers on the ?debug panel (layout.js's BODY, which the walker reads as it goes)
const walkItem = (key, label, min, max, step) => ({ key, label, type: 'range', min, max, step, get: () => BODY[key], set: (v) => {
  BODY[key] = v;
} });
const WALK_GROUPS = [{ name: 'walk', items: [walkItem('walk', 'walk (m/s)', 0.5, 6, 0.1), walkItem('run', 'run (m/s)', 1, 10, 0.1), walkItem('accel', 'accel', 2, 40, 0.5), walkItem('turn', 'turn', 2, 30, 0.5)] }];

export default function MusicWorld({ panel }) {
  const three = use3D();
  const [tuning, setTuning] = useTuning();
  const raga = ragaOf(tuning.raga, tuning);
  const time = timeOf(raga);
  const hour = useRef(time);
  hour.current = time;
  const size = useRef({ w: 0, h: 0 });
  const touch = useMediaQuery('(pointer: coarse)');
  const [gl, setGl] = useState('loading'); // loading | on | failed | lost
  const [prep, setPrep] = useState({ value: 0, step: 'load' }); // (how far it's got sending itself to the graphics chip)
  const trav = useTravellers('music', gl === 'on', ROOM);
  const [models, setModels] = useState(false);
  const [near, setNear] = useState(null);
  const [open, setOpen] = useState(null);
  const [opened, setOpened] = useState([]); // panels made so far: they stay, so a theka plays on as you walk
  const [moved, setMoved] = useState(false);
  const [noteBank, setNoteBank] = useState(0);
  const [audioStatus, setAudioStatus] = useState('ready');
  const canvas = useRef(null);
  const padBefore = useRef(null);
  const padGate = useRef(createMusicPadGate());
  const padNotes = useRef({ bank: 0, held: new Map() });
  const api = useRef(null);
  const wrap = useRef(null);
  const [viewRef, inView] = useInView({ rootMargin: '200px 0px' });
  const sim = useRef({ h: { x: START.x, z: START.z, face: 0, vx: 0, vz: 0 }, yaw: START.yaw, pitch: -0.06, eye: EYE, held: new Set(), stick: null, drag: null, bob: 0, step: 0, near: null, open: null, stood: null, rising: null });
  const want = three.on && gl !== 'failed' && gl !== 'lost';
  const releaseNotes = useCallback(() => {
    for (const held of padNotes.current.held.values()) held.target.dispatchEvent(new KeyboardEvent('keyup', { key: held.key, bubbles: true }));
    padNotes.current.held.clear();
    padBefore.current = null;
  }, []);
  useEffect(() => {
    const release = () => { padGate.current(readPad(), true); releaseNotes(); };
    const hidden = () => { if (document.hidden) release(); };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      release();
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [releaseNotes]);

  // the world: made once 3D is on
  useEffect(() => {
    if (!want) return undefined;
    let dead = false;
    const fit = () => {
      const c = canvas.current;
      if (!c || !api.current) return;
      const r = c.getBoundingClientRect();
      size.current = { w: r.width, h: r.height };
      api.current.resize(Math.round(r.width), Math.round(r.height));
    };
    import('./scene')
      .then(({ createMusicWorld }) => (dead || !canvas.current ? null : createMusicWorld(canvas.current, { onLost: () => !dead && setGl('lost'), time: hour.current })))
      .then(async (a) => {
        if (!a) return;
        if (dead) {
          a.dispose();
          return;
        }
        api.current = a;
        a.tune?.(WALK_GROUPS); // (behind ?debug: the walk's numbers)
        if (import.meta.env.DEV) window.__MUSIC_WORLD__ = { api: a, sim: sim.current }; // for the QA scripts
        fit();
        // everything on the graphics chip before it's shown, behind the loading screen
        await a.prepare?.(throttled(setPrep), { alive: () => !dead });
        if (dead) return;
        setGl('on');
        a.loaded.then(() => !dead && setModels(true));
      })
      .catch((e) => {
        if (import.meta.env.DEV) console.error(e);
        if (!dead) setGl('failed');
      });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (canvas.current) ro?.observe(canvas.current);
    return () => {
      dead = true;
      ro?.disconnect();
      api.current?.dispose();
      api.current = null;
    };
    // made once; `want` turning false (3D off, a lost GPU) takes it down
  }, [want]);

  // the menu every world has (universe/menu/WorldMenu.jsx: your crew, your cargo, the ways on): Esc in the
  // courtyard, with no instrument's panel up; the courtyard holds still under it
  const menu = useWorldMenu({ enabled: gl === 'on' && inView });
  const live = gl === 'on' && inView && !menu.open;
  useEffect(() => {
    if (live) return undefined;
    const gate = padGate.current;
    gate(readPad(), true);
    releaseNotes();
    // The loop slept while the menu was open; read what is held as it closes.
    return () => { gate(readPad(), true); };
  }, [live, releaseNotes]);

  // the courtyard keeps the raga's hour, and the jal tarang's bowls are filled for its notes
  useEffect(() => {
    if (gl === 'on') api.current?.hour(time);
  }, [gl, time]);
  useEffect(() => {
    if (gl === 'on') api.current?.bowls(bowls(tuning.raga, tuning));
  }, [gl, tuning]);

  // whatever sounds, the courtyard shows: the instrument glows, its notes float up
  useEffect(() => {
    if (gl !== 'on') return undefined;
    const show = (id, text, k, index) => api.current && inView && api.current.sound(id, text, k, index);
    const offs = [
      onSitarPluck((r) => show('sitar', label(r), 0.6)),
      onSitarChikari(() => show('sitar', null, 0.22)),
      onHarmoniumNote((r) => show('harmonium', label(r), 0.5)),
      onTablaBol((bol) => show('tabla', bolLabel(bol), 0.45)),
      onTanpuraPluck((i, str) => show('tanpura', str?.label ?? null, 0.4)),
      onJalTarang((r, index) => show('jaltarang', label(r), 0.5, index)),
    ];
    return () => offs.forEach((off) => off());
  }, [gl, inView]);

  // ── playing an instrument ──
  const openPanel = useCallback((id) => {
    if (!id) return;
    setAudioStatus(musicAudioStatus(audioContext())); // a controller press may leave the browser's audio suspended
    const s = sim.current;
    // (where you stood, to get up to again; not if you go straight from one seat to the next)
    if (!s.open) s.stood = { x: s.h.x, z: s.h.z, yaw: s.yaw, pitch: s.pitch };
    s.rising = null;
    s.open = id;
    padNotes.current.bank = 0;
    setNoteBank(0);
    s.held.clear();
    setOpen(id);
    setOpened((o) => (o.includes(id) ? o : [...o, id]));
  }, []);
  const closePanel = useCallback(() => {
    const s = sim.current;
    s.open = null;
    s.rising = s.stood && { ...s.stood, left: 1 };
    setOpen(null);
    wrap.current?.focus({ preventScroll: true });
  }, []);
  // Focus comes to the panel as it opens: to the instrument itself where it
  // takes keys, so they play at once, and to the heading otherwise.
  useEffect(() => {
    if (!open) return;
    const el = document.getElementById(`mw-panel-${open}`);
    (el?.querySelector('[data-keys]') ?? el?.querySelector('h3'))?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const ac = audioContext();
    const update = () => setAudioStatus(musicAudioStatus(ac));
    // A controller poll is not necessarily browser user activation. Retry
    // synchronously on a real click or key press if autoplay held audio back.
    const unlock = (e) => { if (e.isTrusted) { audioContext(); update(); } };
    update();
    ac?.addEventListener('statechange', update);
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return () => {
      ac?.removeEventListener('statechange', update);
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, [open]);

  // ── each frame ──
  useFrameLoop((ms) => {
    const s = sim.current;
    const a = api.current;
    if (!a) return;
    const dt = Math.min(0.05, ms / 1000);
    const anotherDialog = [...document.querySelectorAll('[aria-modal="true"], #guide-panel')].some((el) => el.getClientRects().length);
    const blocked = document.hidden || (document.hasFocus && !document.hasFocus()) || anotherDialog;
    const pad = padGate.current(readPad(), blocked);
    const tapped = edges(pad, padBefore.current);
    padBefore.current = pad;
    const notes = padNotes.current;
    const target = document.activeElement;
    const keys = !anotherDialog && s.open && target?.matches('[data-keys]') && document.getElementById(`mw-panel-${s.open}`)?.contains(target) ? target : null;
    for (const [button, held] of notes.held) {
      if (!keys || keys !== held.target || !pad?.[button]) {
        held.target.dispatchEvent(new KeyboardEvent('keyup', { key: held.key, bubbles: true }));
        notes.held.delete(button);
      }
    }
    if (keys && pad) {
      const bank = musicBank(s.open, notes.bank, (tapped.rb ? 1 : 0) - (tapped.lb ? 1 : 0));
      if (bank !== notes.bank) { notes.bank = bank; setNoteBank(bank); }
      for (const button of MUSIC_BUTTONS) {
        const key = musicKey(s.open, notes.bank, button);
        if (tapped[button] && key) {
          const status = musicAudioStatus(audioContext());
          if (status !== 'ready') { setAudioStatus(status); continue; }
          notes.held.set(button, { target: keys, key });
          keys.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        }
      }
    }
    const focused = wrap.current?.contains(document.activeElement);
    const uiCovered = [...document.querySelectorAll('[aria-modal="true"], #guide-panel, [data-pad-menu]')].some((el) => el.getClientRects().length);
    const input = courtyardPad(pad, tapped, { focused, covered: Boolean(uiCovered), open: Boolean(s.open), near: s.near });
    const padMoving = input?.move;
    if (input) {
      s.yaw -= input.lookX * TURN * dt;
      s.pitch = Math.max(PITCH.min, Math.min(PITCH.max, s.pitch - input.lookY * TURN * dt));
      if (input.action === 'instrument') openPanel(s.near);
      else if (input.action === 'menu') menu.openMenu();
      else if (input.action === 'leave') document.getElementById('music-title')?.focus();
    }
    const k = 1 - Math.exp(-dt * SIT);
    // sit down in its player's place, looking over it, turned aside so the panel doesn't hide it;
    // or get up again, back to where you stood
    const to = s.open ? seatFor(s.open) : s.rising;
    if (to) {
      const aside = s.open ? lookAside(covered(size.current.w, size.current.h), size.current.w / (size.current.h || 1)) : { yaw: 0, pitch: 0 };
      s.h = { ...s.h, x: s.h.x + (to.x - s.h.x) * k, z: s.h.z + (to.z - s.h.z) * k, vx: 0, vz: 0 };
      const dyaw = Math.atan2(Math.sin(to.yaw + aside.yaw - s.yaw), Math.cos(to.yaw + aside.yaw - s.yaw));
      s.yaw += dyaw * k;
      s.pitch += (Math.max(PITCH.min, to.pitch + aside.pitch) - s.pitch) * k;
      s.eye += ((to.eye ?? EYE) - s.eye) * k;
      s.bob *= 1 - k;
      // (by the clock, not the frame count, and never against your will: a step ends it)
      if (s.rising && ((s.rising.left -= ms / 900) <= 0 || s.stick || padMoving || moveFor(s.held, s.yaw).x || moveFor(s.held, s.yaw).z)) s.rising = null;
    } else {
      s.eye += (EYE - s.eye) * k;
      const turn = (s.held.has('turnR') ? 1 : 0) - (s.held.has('turnL') ? 1 : 0);
      s.yaw -= turn * TURN * dt;
      const stick = padMoving || s.stick;
      const move = stick ? stickMove(stick.x, -stick.y, s.yaw, Math.hypot(stick.x, stick.y) > 0.92) : moveFor(s.held, s.yaw);
      const h = walker.step(s.h, move, dt);
      const speed = Math.hypot(h.vx, h.vz);
      s.step += speed * dt * 3.1;
      s.bob = Math.sin(s.step) * 0.03 * Math.min(1, speed / 2);
      s.h = h;
      if (speed > 0.3 && !moved) setMoved(true);
    }
    const n = s.open || s.rising ? null : nearInstrument(s.h.x, s.h.z, s.yaw);
    if (n !== s.near) {
      s.near = n;
      setNear(n);
    }
    // others online: where you are to them, and where they are
    const tv = trav.ref.current;
    tv?.pose({ x: s.h.x, z: s.h.z, face: s.yaw, speed: Math.hypot(s.h.vx ?? 0, s.h.vz ?? 0) });
    a.render({ x: s.h.x, z: s.h.z, yaw: s.yaw, pitch: s.pitch, eye: s.eye, bob: s.bob, travellers: tv ? tv.list() : null }, ms);
  }, live);

  // ── keys ──
  const onKeyDown = (e) => {
    const s = sim.current;
    if (s.open) return; // the panel's own keys
    if (e.key === 'Escape') {
      menu.escape(e);
      return;
    }
    if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
      if (s.near && !e.repeat) {
        e.preventDefault();
        openPanel(s.near);
      }
      return;
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      s.held.add(e.code === 'ArrowLeft' ? 'turnL' : 'turnR');
      return;
    }
    const m = keyDown(s.held, e);
    if (m && m !== 'space') e.preventDefault();
  };
  const onKeyUp = (e) => {
    const s = sim.current;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      s.held.delete(e.code === 'ArrowLeft' ? 'turnL' : 'turnR');
      return;
    }
    keyUp(s.held, e);
  };
  const letGo = () => {
    sim.current.held.clear();
    sim.current.stick = null;
  };

  // ── looking: drag across the courtyard ──
  const onDown = (e) => {
    if (sim.current.open) return;
    wrap.current?.focus({ preventScroll: true });
    sim.current.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    if (e.pointerType !== 'touch') capturePointer(e);
  };
  const onMove = (e) => {
    const d = sim.current.drag;
    if (!d || d.id !== e.pointerId) return;
    const s = sim.current;
    s.yaw -= (e.clientX - d.x) * 0.0042;
    // on a touch screen an up-and-down swipe scrolls the page instead
    if (!d.touch) s.pitch = Math.max(PITCH.min, Math.min(PITCH.max, s.pitch - (e.clientY - d.y) * 0.0034));
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const onUp = (e) => {
    if (sim.current.drag?.id === e.pointerId) sim.current.drag = null;
  };

  // ── the thumb stick, on a touch screen: the HUD kit's, in the
  // courtyard's own ring (full tilt at the ring's edge, as before) ──
  const onStick = (x, y) => (sim.current.stick = x || y ? { x, y } : null);

  const toRoom = () => document.getElementById('music-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  if (!want)
    return (
      <div className="mw-off shell" ref={viewRef}>
        <div className="mw-off-card card">
          <p className="eyebrow">The music planet</p>
          <p className="mt-2 text-body">
            {three.held
              ? 'A courtyard to walk about in 3D, keeping the hour of the raga you tune to: the instruments laid out on a rug to play, a jal tarang by the pool, a codex of kirtans. It downloads about 6 MB.'
              : gl === 'failed' || gl === 'lost'
                ? 'The courtyard’s 3D couldn’t start on this device. Every instrument plays below, as ever.'
                : 'A courtyard to walk about in 3D, keeping the hour of the raga you tune to: the instruments laid out on a rug to play, a jal tarang by the pool, a codex of kirtans. It needs 3D, which is off.'}
          </p>
          {(three.held || (!three.on && three.can)) && (
            <button type="button" className="btn btn-primary mt-4" onClick={() => three.set('on')}>
              {three.held ? 'Load the courtyard' : 'Turn 3D on'}
            </button>
          )}
        </div>
      </div>
    );

  return (
    <div className="mw" ref={viewRef}>
      <div
        className="mw-stage"
        ref={wrap}
        tabIndex={0}
        role="application"
        aria-label="The music planet: a courtyard to walk about, at the hour of the raga the room is tuned to. W and S walk, A and D step aside, the arrows turn, drag to look; E plays the instrument in front of you. On a controller, the left stick walks, the right stick looks, Square or X plays an instrument and Options or Start opens the menu."
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={(e) => {
          if (!wrap.current?.contains(e.relatedTarget)) letGo();
        }}
      >
        <canvas ref={canvas} className="mw-canvas" data-on={gl === 'on' || undefined} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        <LoadingVeil shown={gl !== 'on'} progress={prep.value} step={prep.step} title="Landing on the music planet" />

        <div className="mw-hud mw-hud-top">
          <div>
            <p className="mw-eyebrow">The music planet</p>
            <h2 className="mw-title">{courtyardTitle(time)}</h2>
            {gl === 'on' && !open && (
              <p className="mw-raga">
                {raga.custom ? `${raga.name}, a raga of your own` : `Raga ${raga.name}, sung ${TIMES[time].when}`}
              </p>
            )}
            {gl === 'on' && !moved && !open && (
              <p className="mw-help">{touch ? 'The stick walks, a swipe across turns. Walk up to an instrument to play it. The sky keeps the hour of the raga you tune to.' : 'Click the courtyard, then W A S D to walk, ← → to turn, drag to look. Walk up to an instrument and press E. The sky keeps the hour of the raga you tune to.'}<GuideCue touch={touch} /></p>
            )}
            {gl === 'on' && !models && <p className="mw-help">Bringing in the instruments…</p>}
          </div>
          <div className="mw-chips">
            <Listeners trav={trav} />
            {gl === 'on' && !open && (
              <button type="button" className="mw-chip" onClick={() => {
                const id = nextOfHour(tuning.raga);
                setTuning({ raga: id, first: RAGAS[id].first });
              }} title="Tune the room to a raga of the hour it is where you are; press again for the next of that hour’s">
                This hour’s raga
              </button>
            )}
            <button type="button" className="mw-chip" onClick={toRoom}>
              The music room ↓
            </button>
            {gl === 'on' && !open && (
              <button type="button" className="mw-chip" onClick={() => menu.openMenu()} aria-haspopup="dialog" aria-keyshortcuts="Escape">
                Menu {!touch && <kbd>Esc</kbd>}
              </button>
            )}
          </div>
        </div>

        {near && !open && (
          <div className="mw-hud mw-hud-bottom">
            {/* key first, as in every world's prompt; on touch the pill itself is the button, so no key */}
            <button type="button" className="mw-prompt" onClick={() => openPanel(near)}>
              {!touch && <kbd>E</kbd>}
              {verbFor(near)}
            </button>
          </div>
        )}

        {touch && !open && gl === 'on' && (
          <Stick className="mw-stick" onMove={onStick} reach={56} label="Walk" />
        )}

        {opened.map((id) => (
          <section
            key={id}
            id={`mw-panel-${id}`}
            className="mw-panel"
            hidden={open !== id}
            aria-labelledby={`mw-panel-${id}-title`}
            data-pad-menu={open === id ? '' : undefined}
            onKeyDown={(e) => {
              // Esc goes back to the courtyard, unless an instrument used it up (the sitar's neck stops a sounding string first)
              if (e.key === 'Escape') {
                e.stopPropagation();
                closePanel();
              }
            }}
          >
            <header className="mw-panel-head">
              <h3 id={`mw-panel-${id}-title`} tabIndex={-1}>
                {INSTRUMENTS[id].name}
              </h3>
              <button type="button" className="btn btn-ghost" onClick={closePanel}>
                Back to the courtyard
              </button>
            </header>
            {['sitar', 'tabla', 'harmonium', 'jaltarang'].includes(id) && <p className="mw-help">Controller: focus the instrument, play with Cross/A, Square/X and Triangle/Y; L1/LB and R1/RB change the group of notes (group {noteBank + 1}). D-pad moves between controls, Circle/B goes back.</p>}
            {open === id && audioStatus !== 'ready' && <p className="mw-help" role="status">{audioStatus === 'unavailable' ? 'Sound is not available in this browser.' : 'Sound is waiting for your browser. Click or press a keyboard key once to enable it, then play again.'}</p>}
            <div className="mw-panel-body">{panel(id)}</div>
          </section>
        ))}
      </div>
      <WorldMenu menu={menu} title="The music planet" sub={courtyardTitle(time)} chip={false} />
    </div>
  );
}

// Others online in the courtyard: how many, or a way to see them (going
// online is the site's own switch, with your callsign, as on the universe map).
function Listeners({ trav }) {
  if (!trav.available) return null;
  if (!trav.on)
    return (
      <button type="button" className="mw-chip" onClick={trav.join} title="Go online, and see everyone else in the courtyard as a lamp with their name over it">
        See other listeners
      </button>
    );
  return (
    <span className="mw-chip" data-allies={trav.allies > 0 ? trav.allies : undefined} title="Everyone else online in the courtyard shows as a floating lamp: they hear their own instruments, you yours">
      <b>{trav.count}</b> {trav.count === 1 ? 'listener' : 'listeners'} here
      {trav.allies > 0 && <em className="town-allies"> · {alliesText(trav.allies, trav.count)}</em>}
    </span>
  );
}

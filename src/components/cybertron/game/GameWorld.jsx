import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { use3D } from '../../../lib/gpu';
import { audioContext } from '../../../lib/audio';
import { local, useInView, useMediaQuery } from '../../../lib/hooks';
import { device } from '../../../lib/device';
import { readPad, typing } from '../../games/pad';
import { useAchievements } from '../../Achievements';
import { AREAS } from './areas';
import { createSim } from './sim';
import { record } from '../record';
import { JUMP, crossPoint, setJump } from './rules';
import { createSounds } from './sounds';
import { stepOf } from './ghosts';
import { useTravellers } from '../../middleearth/shared/travellers';
import { useVoiced } from '../../../lib/useVoiced';
import { Exit, Menu, Prompt, Stick, Toast, TouchButton, ViewItem } from '../../../runtime/hud';
import { VIEW_CODE, VIEW_WORDS } from '../../../lib/viewMode';
import { wayOut } from '../../worlds/worlds';
import { Keys } from '../../guide/KeyTable';
import GuideCue from '../../guide/GuideCue';
import { CYBERTRON_KEYS } from '../../guide/cybertron';
import './game.css';
import { debugOn, debugPanel } from '../../../lib/debugPanel';
import { WorldMenuItem, useWorldMenu } from '../../universe/shared/afoot';

// Cybertron, the world: Iacon at war, and Team Prime's base and Jasper on
// Earth, joined by bridges, walked and driven as Optimus Prime. This keeps
// the controls (keys and the mouse, a gamepad, a phone's thumbs), the HUD
// over the world and the crossing of a bridge; what's been done is kept in
// Cybertron's record (../record.js), which the page reads too; sim.js is
// what happens and scene.js draws it.
//
// Without 3D it isn't drawn at all, and the page shows what it showed
// before (`fallback`).

const STEP = 'tp-cybertron-step'; // { active, step }: the mission that was on as the last visit ended, and the step it had reached
const LOOK = 0.0024; // radians a pixel of mouse

const KEYS = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  Space: 'jump',
  KeyF: 'fire',
  KeyQ: 'transform',
  KeyE: 'use',
  KeyM: 'missions',
  [VIEW_CODE]: 'view',
};

// (`menuFrame(menu, area)`: the page's menu every world has, drawn from the page's own import,
// universe/shared/menu.js, so the world's folder keeps one art: universe/shared/afoot.js)
export default function GameWorld({ fallback = null, side = 'autobot', menuFrame = null }) {
  const three = use3D();
  const [gl, setGl] = useState('loading'); // loading | on | failed | lost
  const world = three.on && gl !== 'failed' && gl !== 'lost';
  return world ? <World gl={gl} setGl={setGl} side={side} menuFrame={menuFrame} /> : fallback;
}

// where each side's campaign is played, and who you are there
const SIDES = {
  autobot: { area: 'iacon', name: 'Optimus', title: 'Roll out, Optimus', lede: 'Walk Iacon at war as Optimus Prime, transform and drive, hold the line against the Decepticons, and bridge to Team Prime’s base on Earth.' },
  decepticon: { area: 'kaon', name: 'Megatron', title: 'Decepticons, attack', lede: 'Rule Kaon as Megatron: fight in the pits, fuel the war machine, run the Autobots down in your tank and break Zeta Prime at your fortress’s gate.' },
};
const sideOf = (areaId) => (AREAS[areaId]?.side === 'decepticon' ? 'decepticon' : 'autobot');

// others online (middleearth/towns/useTravellers), as pale heroes of the
// area you're both in (./ghosts.js): each area's its own (only those in it
// are listed), Jasper's desert the furthest out at 600 m from its middle; a
// section of a page you scroll, so the page's pointers stay
const ROOM = { bound: Math.max(...Object.values(AREAS).map((a) => Math.max(a.bounds.maxX, a.bounds.maxZ))) + 20, motion: true, pointers: true };
const LORE = { off: 'Go online, and see everyone else in the area you’re in as a pale Optimus or Megatron, with their name over him', on: 'Everyone else online in the area you’re in, as pale heroes: nothing passes between you but where each of you is' };

function World({ gl, setGl, side, menuFrame }) {
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const { pathname } = useLocation();
  const [box, inView] = useInView({ rootMargin: '0px', threshold: 0.2 });
  const trav = useTravellers('cybertron', gl === 'on', ROOM);
  const canvas = useRef(null);
  const api = useRef(null);
  const { unlock } = useAchievements();
  const sounds = useRef(null);
  const sim = useRef(null);
  if (!sim.current) {
    // (where your side was, its capital the first time, with the energon you
    // carried; and the mission that was on, at the step it had reached:
    // sim.js checks them)
    const kept = record.get();
    const on = local.get(STEP, null) ?? {};
    sim.current = createSim({ area: kept.area, done: kept.done, active: on.active, step: on.step, energon: kept.energon });
  }
  const ctl = useRef({ held: new Set(), edges: new Set(), view: { yaw: 0, pitch: -0.12, zoom: 1, firing: false }, lastLook: -1e9, mouseFire: false, stick: { x: 0, y: 0 }, look: null, pad: null, aimAt: [0, 0, 0] });
  // (in development, #…?autoplay starts it playing, for screenshots)
  const [playing, setPlaying] = useState(() => import.meta.env.DEV && typeof location !== 'undefined' && location.hash.includes('autoplay'));
  const [hud, setHud] = useState(() => sim.current.hud());
  useVoiced(hud.talk?.id, hud.talk?.line); // in their own voice where it's been made (lib/voiced.js)
  const hudKey = useRef('');
  const playingSide = sideOf(sim.current.area.id);
  // (the crosshair's tick when a shot lands, the screen's red edge when hit:
  // straight on the elements, every frame they happen, not through React)
  const crossEl = useRef(null);
  const hurtEl = useRef(null);
  const flash = (el, cls) => {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth; // (restarts the animation)
    el.classList.add(cls);
  };
  const [toast, setToast] = useState(null);
  const [fade, setFade] = useState(null); // a bridge crossed: its colour while the next place loads
  const [list, setList] = useState(false);
  const crossing = useRef(false);
  // the menu every world has (universe/menu/WorldMenu.jsx: your crew, your cargo, the ways on): Esc's last stop.
  // Playing, Esc (or the browser's, letting the pointer go) stops play first, as it did; then, with no missions
  // list up, the next Esc opens it
  const menu = useWorldMenu({ enabled: gl === 'on' && inView });
  const toMenu = menu.escape;
  useEffect(() => {
    if (gl !== 'on' || !inView || playing || list) return undefined;
    const esc = (e) => e.key === 'Escape' && toMenu(e);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [gl, inView, playing, list, toMenu]);

  // the missions close on Esc too, as every panel does (playing, Esc also
  // lets go: the list is a glance, not a place)
  useEffect(() => {
    if (!list) return undefined;
    const esc = (e) => e.key === 'Escape' && setList(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [list]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.long ? 5200 : 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // the world: made once
  useEffect(() => {
    let dead = false;
    const fit = () => {
      const c = canvas.current;
      if (!c || !api.current) return;
      const r = c.getBoundingClientRect();
      api.current.resize(r.width, r.height);
    };
    sounds.current = createSounds();
    const s = sim.current;
    ctl.current.view.yaw = s.player.yaw;
    import('./scene')
      .then(({ createGame }) => (dead || !canvas.current ? null : createGame(canvas.current, { tier: device().tier, onLost: () => !dead && setGl('lost') })))
      .then(async (a) => {
        if (!a) return;
        if (dead) return a.dispose();
        api.current = a;
        fit();
        await a.setArea(s.area);
        if (dead) return;
        await Promise.race([a.precompile(), new Promise((r) => setTimeout(r, 4000))]);
        if (!dead) setGl('on');
      })
      .catch((e) => {
        if (import.meta.env.DEV) console.error(e);
        if (!dead) setGl('failed');
      });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (ro && canvas.current) ro.observe(canvas.current);
    if (import.meta.env.DEV) window.__CY__ = { sim: s, api, ctl };
    return () => {
      dead = true;
      ro?.disconnect();
      api.current?.dispose();
      api.current = null;
      sounds.current?.dispose();
    };
  }, [setGl]);

  // keeping what's been done, where you are, who you've met and the energon
  // you carry: the record tells the page, and writes only what changed
  const save = useCallback(() => {
    const s = sim.current;
    const k = s.keep();
    record.world({ done: k.done, area: k.area, met: [...Object.keys(s.lines), s.talk?.id], energon: k.energon });
    // (the mission under way is the world's own to keep: the record holds what is done)
    local.set(STEP, { active: k.active, step: k.step });
  }, []);
  // (and as the page goes, so a cube picked up since the last mission isn't lost)
  useEffect(() => {
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [save]);

  // ── input ──
  // V, or the Menu's own item: out of his eyes and back (lib/viewMode; the
  // scene blends the camera and stops drawing him)
  const [first, setFirst] = useState(false);
  const turnView = useCallback(() => {
    const v = ctl.current.view;
    v.first = !v.first;
    setFirst(v.first);
    setToast({ title: 'View', text: VIEW_WORDS[v.first ? 'first' : 'third'] });
  }, []);

  const stopPlaying = useCallback(() => {
    setPlaying(false);
    ctl.current.held.clear();
    ctl.current.mouseFire = false;
    if (document.pointerLockElement === canvas.current) document.exitPointerLock?.();
  }, []);

  const startPlaying = useCallback(() => {
    audioContext(); // in the click, so the world can be heard
    sounds.current?.wake();
    setPlaying(true);
    if (!touch) canvas.current?.requestPointerLock?.()?.catch?.(() => {});
    canvas.current?.focus({ preventScroll: true });
  }, [touch]);

  // (the page knows, so the guide's ? keeps clear of the touch buttons)
  useEffect(() => {
    if (!playing) return undefined;
    const root = document.documentElement;
    root.dataset.playing = 'cybertron';
    return () => {
      if (root.dataset.playing === 'cybertron') delete root.dataset.playing;
    };
  }, [playing]);

  useEffect(() => {
    if (!playing) return undefined;
    const c = ctl.current;
    const down = (e) => {
      if (typing(e.target)) return;
      if (e.code === 'Escape') return stopPlaying();
      const k = KEYS[e.code];
      if (!k) return;
      e.preventDefault();
      if (!c.held.has(k)) c.edges.add(k);
      c.held.add(k);
    };
    const up = (e) => {
      const k = KEYS[e.code];
      if (k) c.held.delete(k);
    };
    const blur = () => {
      c.held.clear();
      c.mouseFire = false;
    };
    const move = (e) => {
      if (document.pointerLockElement !== canvas.current) return;
      c.view.yaw -= e.movementX * LOOK;
      c.view.pitch = Math.max(-0.7, Math.min(0.55, c.view.pitch - e.movementY * LOOK));
      c.lastLook = performance.now();
    };
    // (Esc with the mouse held is the browser's: it lets the pointer go and
    // no key is heard. Let go as Esc does, keys and all: one held then stayed
    // held, its keyup unheard, and he walked on by himself at the next click)
    const lockChange = () => {
      if (!document.pointerLockElement && !touch) stopPlaying();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('mousemove', move);
    document.addEventListener('pointerlockchange', lockChange);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('mousemove', move);
      document.removeEventListener('pointerlockchange', lockChange);
    };
  }, [playing, stopPlaying, touch]);

  // the mouse on the world: buttons fire, the wheel zooms, a drag looks
  // round (where the pointer can't be locked)
  const onPointerDown = (e) => {
    if (!playing) return;
    if (e.pointerType === 'mouse' && e.button === 0) ctl.current.mouseFire = true;
    if (e.pointerType !== 'mouse' || document.pointerLockElement !== canvas.current) ctl.current.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerMove = (e) => {
    const d = ctl.current.drag;
    if (!d || d.id !== e.pointerId) return;
    const v = ctl.current.view;
    v.yaw -= (e.clientX - d.x) * LOOK * 1.4;
    v.pitch = Math.max(-0.7, Math.min(0.55, v.pitch - (e.clientY - d.y) * LOOK * 1.4));
    d.x = e.clientX;
    d.y = e.clientY;
    ctl.current.lastLook = performance.now();
  };
  const onPointerUp = (e) => {
    if (e.pointerType === 'mouse' && e.button === 0) ctl.current.mouseFire = false;
    if (ctl.current.drag?.id === e.pointerId) ctl.current.drag = null;
  };
  // (heard on the canvas itself, not through React, whose wheel is passive:
  // playing, the wheel is the camera's, and the page under the world stays
  // where it is; it scrolled the world out of sight and stopped it)
  useEffect(() => {
    const el = canvas.current;
    if (!playing || !el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const v = ctl.current.view;
      v.zoom = Math.max(0.55, Math.min(1.8, v.zoom * (1 + Math.sign(e.deltaY) * 0.08)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [playing]);

  // ── a bridge crossed ──
  const cross = useCallback(
    async (to, at) => {
      if (crossing.current) return;
      crossing.current = true;
      const s = sim.current;
      sounds.current?.bridge();
      setFade(to === 'iacon' || to === 'kaon' || s.area.id === 'iacon' || s.area.id === 'kaon' ? 'space' : 'ground');
      await new Promise((r) => setTimeout(r, 650));
      s.enter(to, at);
      ctl.current.view.yaw = s.player.yaw;
      save();
      // (whatever the far side's load does, the world is let go again: it holds while this is set)
      try {
        await api.current?.setArea(s.area);
        setToast({ title: s.area.name, text: { iacon: 'Iacon, in the last days of the war', kaon: 'Kaon, the Decepticons’ capital', base: 'Omega One, outside Jasper, Nevada' }[to] ?? 'The desert outside Jasper' });
      } catch (e) {
        if (import.meta.env.DEV) console.error(e);
        setGl('failed');
      } finally {
        setFade(null);
        crossing.current = false;
      }
    },
    [save, setGl],
  );

  // one side (../record.js): joined on the page or on the card here, the
  // world crosses to where that side was (once a crossing under way is over)
  useEffect(() => {
    if (gl === 'on' && !fade && sideOf(sim.current.area.id) !== side) cross(record.get().area, 'start');
  }, [side, gl, fade, cross]);

  // (in development: window.__CY__.go('base') crosses to a place)
  useEffect(() => {
    if (import.meta.env.DEV && window.__CY__) window.__CY__.go = (to, at = 'start') => cross(to, at);
  }, [cross]);

  // ?debug: the feel's numbers (the shake, the hitstop, the hit law) and the
  // jump's forgiveness, on the one tuning panel; nothing without it
  useEffect(() => {
    const a = api.current;
    if (gl !== 'on' || !a?.tune || !debugOn()) return undefined;
    const item = (key) => ({ key, label: `${key} (s)`, type: 'range', min: 0, max: 0.3, step: 0.005, get: () => JUMP[key], set: (v) => setJump(sim.current.player, { [key]: v }) });
    const panel = debugPanel({ title: 'Cybertron' });
    panel.open([...a.tune(), { name: 'jump', items: Object.keys(JUMP).map(item) }], { title: 'Cybertron', id: 'cybertron' });
    return () => panel.dispose();
  }, [gl]);

  // ── a frame ──
  const loop = useRef(null);
  useEffect(() => {
    const active = gl === 'on' && inView;
    if (!active) return undefined;
    let raf = 0;
    let last = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const s = sim.current;
      const c = ctl.current;
      const a = api.current;
      if (!a) return;
      const held = playing ? c.held : new Set();
      const pad = playing ? readPad() : null;
      const p = s.player;
      // the pad's right stick looks round
      if (pad && (Math.abs(pad.rx) > 0.15 || Math.abs(pad.ry) > 0.15)) {
        c.view.yaw -= pad.rx * dt * 2.6;
        c.view.pitch = Math.max(-0.7, Math.min(0.55, c.view.pitch - pad.ry * dt * 1.8));
        c.lastLook = now;
      }
      // a phone's look pad
      if (c.look) {
        c.view.yaw -= c.look.dx * LOOK * 1.6;
        c.view.pitch = Math.max(-0.7, Math.min(0.55, c.view.pitch - c.look.dy * LOOK * 1.6));
        c.look.dx = 0;
        c.look.dy = 0;
        c.lastLook = now;
      }
      // the camera swings round behind the truck when you're not looking about
      if (p.mode === 'vehicle' && now - c.lastLook > 1400 && Math.abs(p.speed) > 4) {
        const behind = p.speed >= 0 ? p.yaw : p.yaw + Math.PI;
        c.view.yaw += Math.atan2(Math.sin(behind - c.view.yaw), Math.cos(behind - c.view.yaw)) * Math.min(1, dt * 2.2);
      }
      let mx = (held.has('right') ? -1 : 0) + (held.has('left') ? 1 : 0);
      let mz = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
      if (pad && (Math.abs(pad.lx) > 0.15 || Math.abs(pad.ly) > 0.15)) {
        mx = -pad.lx;
        mz = -pad.ly;
      }
      if (Math.hypot(c.stick.x, c.stick.y) > 0.1) {
        mx = -c.stick.x;
        mz = -c.stick.y;
      }
      // keys are relative to where the camera faces (+x is to the left)
      const fy = Math.sin(c.view.yaw);
      const fz = Math.cos(c.view.yaw);
      const moveX = fy * mz + fz * mx;
      const moveZ = fz * mz - fy * mx;
      const edge = (k) => c.edges.has(k);
      const firing = playing && (held.has('fire') || c.mouseFire || c.touchFire || !!pad?.rt);
      // (a bridge being crossed: the world holds until the far side is drawn,
      // so nothing there fires on him through the light)
      const held2 = crossing.current;
      const input = {
        moveX,
        moveZ,
        run: held.has('run') || !!pad?.lb || c.touchRun,
        jump: edge('jump') || (pad?.a && !c.pad?.a) || c.touchJump,
        throttle: mz,
        steer: mx,
        boost: held.has('run') || !!pad?.lb || c.touchRun,
        fire: firing,
        transform: edge('transform') || (pad?.y && !c.pad?.y) || c.touchShift,
        use: false,
        aimYaw: c.view.yaw,
        aimPitch: c.view.pitch + 0.08,
        // (the point the crosshair is on, by the camera as the last frame left it)
        aimAt: firing && p.mode === 'robot' && a.camera ? crossPoint(c.aimAt, a.camera.matrixWorld.elements, Math.tan((a.camera.fov * Math.PI) / 360), s.enemies) : null,
        muzzle: api.current?.muzzle?.() ?? null,
      };
      c.touchJump = false;
      c.touchShift = false;
      if (edge('missions') || (pad?.start && !c.pad?.start)) setList((v) => !v);
      if (edge('view') || (pad?.up && !c.pad?.up)) turnView();
      const wantUse = edge('use') || (pad?.x && !c.pad?.x) || c.touchUse;
      c.touchUse = false;
      c.pad = pad;
      c.edges.clear();
      // (a ram or a kill holds the game a moment: the feel's hitstop, by its dt)
      const events = held2 ? [] : s.step(input, a.feel ? a.feel.step(dt) : dt);
      if (wantUse && !held2) events.push(...s.use());
      // what it sounds like
      const snd = sounds.current;
      for (const e of events) {
        if (e.type === 'fire') snd?.blaster(true);
        else if (e.type === 'enemyFire') e.heavy ? snd?.boom(false) : snd?.blaster(false);
        else if (e.type === 'enemyShift') snd?.transform();
        else if (e.type === 'ram') snd?.boom(false);
        else if (e.type === 'hit' || e.type === 'hitMe') {
          snd?.hit();
          if (e.type === 'hit') flash(crossEl.current, 'cyw-hitmark');
          else flash(hurtEl.current, 'cyw-hurt-on');
        }
        else if (e.type === 'kill') snd?.boom(e.boss);
        else if (e.type === 'transform') snd?.transform();
        else if (e.type === 'pickup') {
          snd?.pickup();
          save(); // (his energon, kept)
        } else if (e.type === 'step') {
          snd?.step();
          save(); // (the mission's place, kept)
        }
        else if (e.type === 'jump') snd?.jump();
        // a wall, or the ground from a height: a thud by how hard, a puff, a jolt
        else if (e.type === 'bump') a.knock?.(e.force, [e.x, e.y, e.z]);
        else if (e.type === 'land') a.knock?.(e.force, [p.x, p.y + 0.3, p.z]);
        else if (e.type === 'start') {
          snd?.start();
          setToast({ title: e.title, text: 'Mission started' });
          save();
        } else if (e.type === 'gate') snd?.gate();
        else if (e.type === 'talk') {
          snd?.talk();
          save(); // (someone met)
        } else if (e.type === 'respawn') snd?.up();
        else if (e.type === 'failed') {
          snd?.failed();
          setToast({ title: 'Out of time', text: 'The step starts over' });
        }
        else if (e.type === 'complete') {
          snd?.done();
          if (e.id === 'wake-metroplex') snd?.boss(); // (Metroplex, waking on the skyline)
          if (e.achievement) unlock(e.achievement);
          setToast({ title: e.title, text: 'Mission complete', long: true });
          save();
        } else if (e.type === 'dead') {
          snd?.down();
          setToast({ title: 'Down', text: 'Back on your feet in a moment' });
        }
        else if (e.type === 'exit' && s.exit) cross(s.exit.to, s.exit.at);
      }
      if (s.exit && !crossing.current) cross(s.exit.to, s.exit.at);
      // (the last ten seconds of a step against the clock, counted aloud; the boost as it comes in)
      const left = s.missions.active && s.missions.timer > 0 && s.missions.timer <= 10 ? Math.ceil(s.missions.timer) : 0;
      if (left && left !== c.left) snd?.tick();
      c.left = left;
      const boosting = input.boost && p.mode === 'vehicle' && p.boost > 0 && input.throttle > 0;
      if (boosting && !c.boosting) snd?.boost();
      c.boosting = boosting;
      snd?.engine({ speed: p.mode === 'vehicle' ? Math.abs(p.speed) / 40 : Math.hypot(p.vx, p.vz) / 30, robot: p.mode === 'robot', boost: input.boost && p.mode === 'vehicle' && p.boost > 0, on: playing });
      a.events(events);
      const h = s.hud();
      const step = s.missions.active ? s.hud().mission : null;
      const m = s.missions.active ? s.area.missions.concat(...Object.values(AREAS).map((x) => x.missions)).find((x) => x.id === s.missions.active) : null;
      const st = m?.steps[s.missions.step];
      const drive = st?.type === 'drive' && (st.area ?? m.area ?? s.area.id) === s.area.id ? { gates: st.gates, next: s.missions.count } : null;
      // others online: where you are to them (only those in the same area
      // see you), and where they are
      const tv = trav.ref.current;
      if (tv) tv.pose(...stepOf(p, s.area.id));
      a.render(s, { ...c.view, firing, throttle: input.throttle, hud: { target: h.target, drive }, travellers: tv?.list() ?? [] }, dt, now);
      // the HUD, redrawn only when something on it changes
      const key = JSON.stringify([h, step, Math.round(h.hp * 50), Math.round(h.boost * 20)]);
      if (key !== hudKey.current) {
        hudKey.current = key;
        setHud({ ...h, yaw: c.view.yaw, px: p.x, pz: p.z });
      }
      loop.current = { yaw: c.view.yaw };
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [gl, inView, playing, cross, save, unlock, trav.ref, turnView]);

  // the compass: which way the target is from where the camera looks
  const bearing = hud.target ? Math.atan2(hud.target.x - hud.px, hud.target.z - hud.pz) : null;
  const rel = bearing === null ? 0 : Math.atan2(Math.sin(bearing - (loop.current?.yaw ?? hud.yaw)), Math.cos(bearing - (loop.current?.yaw ?? hud.yaw)));
  const dist = hud.target ? Math.round(Math.hypot(hud.target.x - hud.px, hud.target.z - hud.pz)) : 0;
  // (the key first, as every prompt; Q where the talk needs the robot)
  const prompt = hud.near ? (hud.near.type === 'talk' ? { k: 'E', verb: `Talk to ${hud.near.label}` } : hud.near.type === 'shift' ? { k: 'Q', verb: `Transform to talk to ${hud.near.label}` } : { k: 'E', verb: hud.near.label }) : null;

  // a phone's thumbs: the kit's stick on the left (Optimus's knobless ring),
  // looking on the right, the buttons under the right thumb
  const onStick = (x, y) => (ctl.current.stick = { x, y });
  const lookRef = useRef(null);
  const press = (flag) => ({ onPress: () => (ctl.current[flag] = true) });
  const hold = (flag) => ({ onPress: () => (ctl.current[flag] = true), onRelease: () => (ctl.current[flag] = false) });

  return (
    <section ref={box} className="cyw" data-travellers data-playing={playing ? '' : undefined} aria-label={`Cybertron: walk and drive as ${SIDES[playingSide].name}`}>
      <canvas ref={canvas} className="cyw-canvas" tabIndex={-1} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onContextMenu={(e) => e.preventDefault()} />
      {gl !== 'on' && (
        <div className="cyw-loading" role="status">
          <span className="cyw-spinner" aria-hidden="true" />
          Bridging to Cybertron…
        </div>
      )}
      {gl === 'on' && !playing && (
        <div className="cyw-start">
          <p className="cyw-kicker">{hud.area}</p>
          <h2 className="cyw-title">{SIDES[playingSide].title}</h2>
          <p className="cyw-lede">
            {SIDES[playingSide].lede}
            <GuideCue touch={touch} />
          </p>
          <div className="cyw-sides" role="group" aria-label="Who you play">
            {Object.entries(SIDES).map(([id, s]) => (
              <button key={id} type="button" className="cyw-side" data-side={id} aria-pressed={playingSide === id} onClick={() => record.setSide(id)}>
                {s.name} <span>· {AREAS[s.area].name}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={startPlaying}>
            {touch ? 'Play' : 'Click to play'}
          </button>
          {!touch && (
            // (the guide's rows for the world, drawn as its key caps: written once, guide/cybertron.js)
            <dl className="cyw-keys">
              {CYBERTRON_KEYS.map(([keys, does]) => (
                <div key={keys}>
                  <dt>
                    <Keys keys={keys} />
                  </dt>
                  <dd>{does}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="cyw-progress">
            {hud.done} of {hud.total} missions done
          </p>
        </div>
      )}
      {gl === 'on' && (
        <div className="cyw-hud" aria-live="polite">
          <div className="cyw-mission">
            {hud.mission ? (
              <>
                <p className="cyw-mission-title">{hud.mission.title}</p>
                <p className="cyw-mission-text">
                  {hud.mission.place && <span className="cyw-place">In {hud.mission.place} · </span>}
                  {hud.mission.text}
                  {hud.mission.count && <span className="cyw-count"> {hud.mission.count}</span>}
                  {hud.mission.timer !== null && <span className="cyw-timer"> {Math.ceil(hud.mission.timer)}s</span>}
                </p>
              </>
            ) : hud.offers.length ? (
              <p className="cyw-mission-text">
                {hud.offers[0].giver} has something for you: <strong>{hud.offers[0].title}</strong>
              </p>
            ) : (
              <p className="cyw-mission-text">{hud.area}</p>
            )}
          </div>
          {hud.target && (
            <div className="cyw-compass" style={{ '--rel': `${(-rel * 180) / Math.PI}deg` }}>
              <span className="cyw-arrow" aria-hidden="true" />
              <span className="cyw-compass-label">
                {hud.target.label} · {dist} m
              </span>
            </div>
          )}
          {/* top right: the one Menu, a way out while the world has the whole screen, the energon (on a phone, stacked the other way up, so the Menu opens under them all) */}
          <div className="cyw-tools">
            <Menu className="cyw-menu" todo={{ label: 'Missions', done: hud.done, total: hud.total, onOpen: () => setList(true) }} players={{ available: trav.available, on: trav.on, count: trav.count, allies: trav.allies, onJoin: trav.join }} lore={LORE} way={wayOut(pathname)}>
              <ViewItem view={first ? 'first' : 'third'} onToggle={turnView} />
              <WorldMenuItem menu={menu} />
            </Menu>
            {playing && touch && <Exit className="cyw-leave" onLeave={stopPlaying} touch />}
            <div className="cyw-stats">
              <span className="cyw-energon" title="Energon">◆ {hud.energon}</span>
            </div>
          </div>
          <div className="cyw-bars">
            <div className="cyw-bar" aria-label="Health">
              <span style={{ width: `${Math.round(hud.hp * 100)}%` }} />
            </div>
            {hud.mode === 'vehicle' && (
              <div className="cyw-bar cyw-boost" aria-label="Boost">
                <span style={{ width: `${Math.round(hud.boost * 100)}%` }} />
              </div>
            )}
          </div>
          {hud.boss && (
            <div className="cyw-boss">
              <p>
                {hud.boss.name}
                {hud.boss.form === 'tank' ? ' · tank' : ''}
              </p>
              <div className="cyw-bar">
                <span style={{ width: `${Math.round(hud.boss.hp * 100)}%` }} />
              </div>
            </div>
          )}
          {playing && hud.mode === 'robot' && <span ref={crossEl} className="cyw-cross" aria-hidden="true" />}
          <div ref={hurtEl} className="cyw-hurt" aria-hidden="true" />
          {playing && prompt && <Prompt className="cyw-prompt" k={prompt.k} verb={prompt.verb} touch={touch} />}
          {hud.talk && (
            <div className="cyw-talk">
              <p className="cyw-talk-name">{hud.talk.name}</p>
              <p>{hud.talk.line}</p>
            </div>
          )}
          <Toast
            className={toast?.long ? 'cyw-toast cyw-toast-long' : 'cyw-toast'}
            toast={
              toast && {
                key: toast.title,
                text: (
                  <>
                    <span className="cyw-toast-title">{toast.title}</span>
                    <span>{toast.text}</span>
                  </>
                ),
              }
            }
          />
          {list && <Missions sim={sim.current} touch={touch} onClose={() => setList(false)} />}
          {hud.down && <div className="cyw-down">Down</div>}
        </div>
      )}
      {fade && <div className={`cyw-fade cyw-fade-${fade}`} aria-hidden="true" />}
      {gl === 'on' && playing && touch && (
        <div className="cyw-touch">
          <Stick className="cyw-stick" onMove={onStick} label="Walk or drive" />
          <div
            ref={lookRef}
            className="cyw-lookpad"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              ctl.current.touchLook = { x: e.clientX, y: e.clientY };
              ctl.current.look = { dx: 0, dy: 0 };
            }}
            onPointerMove={(e) => {
              const t = ctl.current.touchLook;
              if (!t) return;
              ctl.current.look.dx += e.clientX - t.x;
              ctl.current.look.dy += e.clientY - t.y;
              t.x = e.clientX;
              t.y = e.clientY;
            }}
            onPointerUp={() => (ctl.current.touchLook = null)}
            onPointerCancel={() => (ctl.current.touchLook = null)}
          />
          <div className="cyw-buttons">
            <TouchButton className="cyw-fire" {...hold('touchFire')}>
              Fire
            </TouchButton>
            <TouchButton size={52} className="cyw-transform" {...press('touchShift')}>
              Transform
            </TouchButton>
            <TouchButton size={52} className="cyw-jump" {...press('touchJump')}>
              Jump
            </TouchButton>
            <TouchButton size={52} className="cyw-use" {...press('touchUse')}>
              Use
            </TouchButton>
            <TouchButton size={52} className="cyw-boost-btn" {...hold('touchRun')}>
              Boost
            </TouchButton>
          </div>
        </div>
      )}
      {menuFrame?.(menu, hud.area)}
    </section>
  );
}

// M: every mission, where it's played and whether it's done
function Missions({ sim, touch, onClose }) {
  const all = Object.values(AREAS).flatMap((a) => a.missions.map((m) => ({ ...m, place: AREAS[m.area ?? a.id].name })));
  return (
    <div className="cyw-list" role="dialog" aria-label="Missions">
      <div className="cyw-list-head">
        <p className="cyw-list-title">Missions</p>
        {/* (M shuts it as it opened it: the key beside the ×, not in the word) */}
        <button type="button" className="cyw-list-close" onClick={onClose} aria-label="Close the missions" aria-keyshortcuts="M Escape">
          {!touch && <kbd className="hud-cap">M</kbd>}
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <ul>
        {all.map((m) => (
          <li key={m.id} data-state={sim.missions.done.includes(m.id) ? 'done' : sim.missions.active === m.id ? 'active' : 'open'}>
            <span>{m.title}</span>
            <span className="cyw-list-place">{m.place}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

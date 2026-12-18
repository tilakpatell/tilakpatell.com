import { useCastConversation } from '../../games/useCastConversation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { use3D } from '../../../lib/gpu';
import { audioContext } from '../../../lib/audio';
import { local, useInView, useMediaQuery } from '../../../lib/hooks';
import { readPad, typing } from '../../games/pad';
import { activePadModal } from '../../games/padModal';
import { createPadRest } from '../../../lib/padRest';
import { useAchievements } from '../../Achievements';
import { AREAS } from './areas';
import { createSim } from './sim';
import { record } from '../record';
import { JUMP, crossPoint, setJump } from './rules';
import { createSounds } from './sounds';
import { holdsStill } from './still';
import { stepOf } from './ghosts';
import { useTravellers } from '../../middleearth/shared/travellers';
import { useVoiced } from '../../../lib/useVoiced';
import { createWorldCast } from '../../../lib/npc/world';
import { WORLD as CAST_WORLD, newVisit, notesOf } from './remember';
import { VIEW_CODE, VIEW_WORDS } from '../../../lib/viewMode';
import { wayOut } from '../../worlds/worlds';
import { Keys } from '../../guide/KeyTable';
import GuideCue from '../../guide/GuideCue';
import { CYBERTRON_KEYS } from '../../guide/cybertron';
import GameHud from './GameHud';
import { hudEls, writeHud } from './hudWrite';
import './game.css';
import { debugOn, debugPanel } from '../../../lib/debugPanel';
import { WorldMenuItem, useWorldMenu } from '../../universe/shared/afoot';
import { letGo, onLost } from '../../../runtime/look';
import { useWorld } from '../../../runtime/useWorld';
import WorldHost from '../../../runtime/WorldHost';
import cybertron from './module';

// Cybertron, the world: Iacon at war, and Team Prime's base and Jasper on
// Earth, joined by bridges, walked and driven as Optimus Prime. This keeps
// the controls (keys and the mouse, a gamepad, a phone's thumbs), the frame
// (which writes the HUD's numbers into GameHud.jsx's elements, never into
// React's state) and the crossing of a bridge; what's been done is kept in
// Cybertron's record (../record.js), which the page reads too; sim.js is
// what happens and scene.js draws it. The world is a module on the world
// runtime (./module.js, through runtime/useWorld): its canvas is the
// runtime's, in the box this draws, and the frame here is run from the
// runtime's loop (`frame`, handed to the world in its props).
//
// Without 3D it isn't drawn at all, and the page shows what it showed
// before (`fallback`).

const NONE = new Set(); // (no key held: not playing)
const NOBODY = []; // (nobody else online)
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
  // the world on the runtime: its frame (set below while it's played), and
  // its setting up, awaited from the world's prepare (./module.js)
  const frameRef = useRef(null);
  const setup = useRef(null);
  const [worldProps] = useState(() => ({ frame: frameRef, setup }));
  const run = useWorld(cybertron, { props: worldProps });
  // (the box the runtime's canvas is in: what's clicked, locked and focused)
  const canvas = run.host;
  const api = useRef(null);
  const { unlock } = useAchievements();
  const sounds = useRef(null);
  const sim = useRef(null);
  // the living cast: its bots and bosses remember earlier visits (./remember.js), written with the rest of the visit
  const cast = useRef(null);
  const visit = useRef(null);
  if (!cast.current) {
    cast.current = createWorldCast({ world: CAST_WORLD });
    visit.current = newVisit();
  }
  if (!sim.current) {
    // (where your side was, its capital the first time, with the energon you
    // carried; and the mission that was on, at the step it had reached:
    // sim.js checks them)
    const kept = record.get();
    const on = local.get(STEP, null) ?? {};
    sim.current = createSim({ area: kept.area, done: kept.done, active: on.active, step: on.step, energon: kept.energon, cast: cast.current });
  }
  const ctl = useRef({ held: new Set(), edges: new Set(), view: { yaw: 0, pitch: -0.12, zoom: 1, firing: false, throttle: 0, hud: { target: null, drive: null }, travellers: NOBODY }, lastLook: -1e9, mouseFire: false, stick: { x: 0, y: 0 }, look: null, pad: null, aimAt: [0, 0, 0], drive: { gates: null, next: 0 } });
  // (in development, #…?autoplay starts it playing, for screenshots)
  const [playing, setPlaying] = useState(() => import.meta.env.DEV && typeof location !== 'undefined' && location.hash.includes('autoplay'));
  // (the HUD's words, as a copy of sim.hud(): set when sim.gauge().rev
  // moves, never for a number. The numbers go into `els`, GameHud's
  // elements, found again after every render)
  const [hud, setHud] = useState(() => sim.current.hud());
  useVoiced(hud.talk?.id, hud.talk?.line); // in their own voice where it's been made (lib/voiced.js)
  const rev = useRef(-1);
  const els = useRef({});
  useLayoutEffect(() => {
    hudEls(box.current, els.current);
  });
  const playingSide = sideOf(sim.current.area.id);
  // (the crosshair's tick when a shot lands, the screen's red edge when hit:
  // straight on the elements, every frame they happen, not through React)
  const flash = (el, cls) => {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth; // (restarts the animation)
    el.classList.add(cls);
  };
  // (numbered, so the same words said twice are shown twice)
  const [toast, say] = useState(null);
  const said = useRef(0);
  const setToast = useCallback((t) => say(t && { ...t, n: (said.current += 1) }), []);
  const [fade, setFade] = useState(null); // a bridge crossed: its colour while the next place loads
  const [list, setList] = useState(false);
  const [ownPad] = useState(() => createPadRest());
  const crossing = useRef(false);
  // the menu every world has (universe/menu/WorldMenu.jsx: your crew, your cargo, the ways on): Esc's last stop.
  // Playing, Esc (or the browser's, letting the pointer go) stops play first, as it did; then, with no missions
  // list up, the next Esc opens it
  const menu = useWorldMenu({ enabled: gl === 'on' && inView });
  const [conversation, socialHint] = useCastConversation(playing && !menu.open && !list && inView);
  const toMenu = menu.escape;
  // under that menu with nobody else here, the world holds still (./still.js): the sim isn't stepped (a step's
  // clock waits) and no frame is asked for. The engine is quiet under it. (The menu opens only once play has
  // stopped, so no key or button is held for the world to wake to)
  const still = holdsStill({ menu: menu.open, others: trav.count });
  useEffect(() => {
    if (still) sounds.current?.engine({ on: false });
  }, [still]);
  // (the pointer lost unasked, the browser's Esc: play stops, and with no missions list up the menu opens, in that
  // one press: runtime/look.js's rule)
  const openMenu = menu.openMenu;
  useEffect(() => {
    if (gl !== 'on' || !inView || list) return undefined;
    return onLost(document, (el) => {
      if (el !== canvas.current) return;
      stopPlaying();
      if (!document.querySelector('[aria-modal="true"]')) openMenu();
    });
  }, [gl, inView, list, canvas, stopPlaying, openMenu]);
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
  }, [toast, setToast]);

  // the world: made once by the runtime, which sizes it and lets it go;
  // set up here, in its prepare: the area it starts in, ready on the chip
  // (the runtime's canvas sized to the box first)
  useEffect(() => {
    let dead = false;
    sounds.current = createSounds();
    const s = sim.current;
    ctl.current.view.yaw = s.player.yaw;
    setup.current = async (a) => {
      if (dead) return;
      api.current = a;
      try {
        await a.setArea(s.area);
        if (dead) return;
        await Promise.race([a.precompile(), new Promise((r) => setTimeout(r, 4000))]);
        if (!dead) setGl('on');
      } catch (e) {
        if (import.meta.env.DEV) console.error(e);
        if (!dead) setGl('failed');
      }
    };
    if (import.meta.env.DEV) window.__CY__ = { sim: s, api, ctl };
    return () => {
      dead = true;
      api.current = null;
      sounds.current?.dispose();
    };
  }, [setGl]);
  // (the runtime's word on it: its context lost, or it failed to come up;
  // only once this page's world has been asked for, not a world before it)
  const asked = useRef(false);
  useEffect(() => {
    if (run.status === 'loading') asked.current = true;
    if (!asked.current) return;
    if (run.status === 'lost') setGl('lost');
    else if (run.status === 'failed') setGl('failed');
    // (a world this page adopted made already, whose prepare it never saw: set up now)
    const made = run.world.current?.api;
    if (run.status === 'on' && made && !api.current) setup.current?.(made);
  }, [run.status, run.world, setGl]);

  // keeping what's been done, where you are, who you've met and the energon
  // you carry: the record tells the page, and writes only what changed
  const save = useCallback(() => {
    const s = sim.current;
    const k = s.keep();
    record.world({ done: k.done, area: k.area, met: [...Object.keys(s.lines), s.talk?.id], energon: k.energon });
    // (the mission under way is the world's own to keep: the record holds what is done)
    local.set(STEP, { active: k.active, step: k.step });
    cast.current?.flush();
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
  }, [setToast]);

  const stopPlaying = useCallback(() => {
    setPlaying(false);
    ownPad(null, true);
    ctl.current.held.clear();
    ctl.current.edges.clear();
    ctl.current.mouseFire = false;
    if (document.pointerLockElement === canvas.current) letGo(document); // (asked: no menu opens for it)
  }, [canvas, ownPad]);

  const startPlaying = useCallback(() => {
    audioContext(); // in the click, so the world can be heard
    sounds.current?.wake();
    setPlaying(true);
    if (!touch) canvas.current?.requestPointerLock?.()?.catch?.(() => {});
    canvas.current?.focus({ preventScroll: true });
  }, [touch, canvas]);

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
      if (typing(e.target) || activePadModal()) return;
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
      ownPad(null, true);
      c.edges.clear();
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
  }, [playing, stopPlaying, touch, canvas, ownPad]);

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
  }, [playing, canvas]);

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
    [save, setGl, setToast],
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

  // ── a frame ── (run from the runtime's loop: the world's draw)
  const rt = run.rt;
  useEffect(() => {
    const active = gl === 'on' && inView && !still;
    if (!active) return undefined;
    let last = 0;
    const frame = (now) => {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const s = sim.current;
      const c = ctl.current;
      const a = api.current;
      if (!a) return;
      const covered = document.hidden || !document.hasFocus() || Boolean(activePadModal());
      const rawPad = ownPad(playing ? readPad() : null, covered);
      if (playing && covered) { c.held.clear(); c.edges.clear(); c.pad = null; c.mouseFire = false; return; }
      const held = playing ? c.held : NONE;
      const social = conversation.sample(rawPad, s.near?.type === 'talk' ? s.near.id : null, !crossing.current && !s.player.dead);
      const pad = social.pad;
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
      if (pad?.b && !c.pad?.b) { stopPlaying(); return; }
      if (pad?.left && !c.pad?.left) c.view.zoom = Math.max(0.55, c.view.zoom / 1.1);
      if (pad?.right && !c.pad?.right) c.view.zoom = Math.min(1.8, c.view.zoom * 1.1);
      const wantUse = edge('use') || (pad?.x && !c.pad?.x) || c.touchUse;
      c.touchUse = false;
      c.pad = pad;
      c.edges.clear();
      // (a ram or a kill holds the game a moment: the feel's hitstop, by its dt)
      const events = held2 ? [] : s.step(input, a.feel ? a.feel.step(dt) : dt);
      if (social.action && !held2) events.push(...s.use(social.action, social.target));
      else if (wantUse && !held2) events.push(...s.use());
      // what it sounds like
      const snd = sounds.current;
      const kindOf = (id) => s.enemies.find((x) => x.id === id)?.kind ?? null;
      for (const e of events) {
        for (const [id, note] of notesOf(visit.current, e, kindOf)) cast.current?.note(id, { authored: true }, note);
        if (e.type === 'fire') snd?.blaster(true);
        else if (e.type === 'enemyFire') e.heavy ? snd?.boom(false) : snd?.blaster(false);
        else if (e.type === 'enemyShift') snd?.transform();
        else if (e.type === 'ram') snd?.boom(false);
        else if (e.type === 'hit' || e.type === 'hitMe') {
          snd?.hit();
          if (e.type === 'hit') flash(els.current.cross, 'cyw-hitmark');
          else flash(els.current.hurt, 'cyw-hurt-on');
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
      // the HUD: its numbers into its elements, its words to React only
      // when one of them has changed
      const g = s.gauge();
      const st = s.now();
      const drive = c.drive;
      drive.gates = st?.type === 'drive' && !g.place ? st.gates : null;
      drive.next = s.missions.count;
      // others online: where you are to them (only those in the same area
      // see you), and where they are
      const tv = trav.ref.current;
      if (tv) tv.pose(...stepOf(p, s.area.id));
      // (what the scene is told, on the one object the camera's turn is kept in)
      const v = c.view;
      v.firing = firing;
      v.throttle = input.throttle;
      v.hud.target = g.target.on ? g.target : null;
      v.hud.drive = drive.gates ? drive : null;
      v.travellers = tv?.list() ?? NOBODY;
      a.render(s, v, dt, now);
      writeHud(els.current, g, v.yaw, p.x, p.z);
      if (g.rev !== rev.current) {
        rev.current = g.rev;
        setHud(s.hud());
      }
    };
    frameRef.current = frame;
    rt?.invalidate();
    return () => {
      if (frameRef.current === frame) frameRef.current = null;
    };
  }, [gl, inView, still, playing, cross, save, unlock, trav.ref, turnView, setToast, rt, conversation, ownPad, stopPlaying]);

  // a phone's thumbs: the kit's stick on the left (Optimus's knobless ring),
  // looking on the right, the buttons under the right thumb
  const onStick = (x, y) => (ctl.current.stick = { x, y });
  const press = (flag) => ({ onPress: () => (ctl.current[flag] = true) });
  const hold = (flag) => ({ onPress: () => (ctl.current[flag] = true), onRelease: () => (ctl.current[flag] = false) });

  return (
    <section ref={box} className="cyw" data-travellers data-playing={playing ? '' : undefined} aria-label={`Cybertron: walk and drive as ${SIDES[playingSide].name}`}>
      <WorldHost world={run} className="cyw-canvas" data-pad-game-owner={playing || undefined} tabIndex={-1} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onContextMenu={(e) => e.preventDefault()} />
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
      {/* a phone's look pad: the right of the screen, under the HUD (whose own buttons take their touches first) */}
      {gl === 'on' && playing && touch && (
        <div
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
      )}
      {gl === 'on' && (
        <GameHud
          socialHint={socialHint}
          hud={hud}
          sim={sim.current}
          playing={playing}
          touch={touch}
          first={first}
          toast={toast}
          list={list}
          menu={{ players: { available: trav.available, on: trav.on, count: trav.count, allies: trav.allies, onJoin: trav.join }, lore: LORE, way: wayOut(pathname) }}
          yaw={() => ctl.current.view.yaw}
          others={() => trav.ref.current?.list() ?? null}
          onStick={onStick}
          press={press}
          hold={hold}
          onLeave={stopPlaying}
          onView={turnView}
          onList={setList}
          more={<WorldMenuItem menu={menu} />}
        />
      )}
      {fade && <div className={`cyw-fade cyw-fade-${fade}`} aria-hidden="true" />}
      {menuFrame?.(menu, hud.area)}
    </section>
  );
}

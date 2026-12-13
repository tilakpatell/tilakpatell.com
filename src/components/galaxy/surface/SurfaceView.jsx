import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { onPadInUse, padInUse } from '../../../lib/padInUse';
import { useReducedMotion } from '../../../lib/hooks';
import { WorldHost, useWorld } from '../../../runtime';
import { TouchButton } from '../../../runtime/hud';
import { Prompt } from '../../../runtime/hud';
import SocialChoices from './SocialChoices';
import { surfaceFor } from './module';
import { heroById, heroSpec } from '../heroes';
import { ABILITIES, abilitiesOf, kindOf } from './abilityRules';
import LoadingVeil from '../../worlds/LoadingVeil';
import { Film } from '../../../runtime/hud';
import { filmFor } from '../../../lib/bf2017/films';
import { loadingTips } from '../../../lib/bf2017/strings';
import '../../../lib/bf2017/fonts.css';
import { usePrepareWait } from '../../worlds/usePrepareWait';
import { FIGHT_MS, labelsFor, setsOf, thumbsOut } from './thumbs';
import './thumbs.css';

// (shorter names for the thumbs)
// (a touch button's word: by the card, else by the kind it plays as)
const TOUCH = { detonator: 'Bomb', overcharge: 'Charge', fulminate: 'Bomb', rocket: 'Rocket', jetpack: 'Jet', medpack: 'Heal', hop: 'Hop', push: 'Push', pull: 'Pull', repulse: 'Repulse', choke: 'Choke', rage: 'Rage', rush: 'Rush', electrocute: 'Stun', weaken: 'Weaken', lightning: 'Lightning', chainLightning: 'Chain' };
const touchWord = (id) => TOUCH[id] ?? TOUCH[kindOf(id)] ?? ABILITIES[id].name;

// A world's 3D (scene.js, a world module on the world runtime:
// ./module.js) and the controls over it on a
// touch screen: a stick on the left to walk (pushed all the way, you run),
// the rest of the screen to look round, and under the right thumb the
// attack and the jump, the fight's five out only for a fight (./thumbs.js:
// `fight` is the page's word that one is on), and one button with the
// prompt's own words while there is something to do (E on a keyboard).
// While the 3D loads the box says so; without 3D, a note that the world
// needs it.

// A world outside the galaxy (the Rick and Morty planets) hands in its own
// `site` (made whole), `missionSpec`, and its books of `models`, `rides`,
// `props`, `scatter` and `figures` (scene.js's header) in place of `system`.
// A page may also set, both off unless given: `buttons` = { core, fight,
// labels }, the right thumb's sets and words in place of ./thumbs.js's (ids
// of the scene's presses), and `talkAt`, a ref the scene writes where who's
// talking stands on the screen ({ x, y } in the canvas's pixels, or null).
export default function SurfaceView({ landingShip = null, landed = false, arrivalPlaying = false, system = null, site = null, mission = null, missionSpec = null, models = null, rides = null, props: built = null, scatter = null, figures = null, ship, hero = null, loadout, build = null, found, finds = null, far = null, done, compass, net = null, handle, onEvent, onLive = null, effects = null, skillFx = null, frozen = false, padBlocked = false, fight = false, buttons = null, talkAt = null }) {
  const surfaceModule = surfaceFor(site);
  const saber = Boolean(hero && heroById(hero.id)?.weapon === 'saber');
  // (the hero's own two abilities, on the buttons: abilityRules.js)
  const powers = abilitiesOf(hero ? heroSpec(hero) : null);
  const events = useRef(onEvent);
  events.current = onEvent;
  // (the veil plays the planet's loading film from the game, with one of
  // its loading hints, while the world streams in)
  const [tip] = useState(() => {
    const tips = loadingTips();
    return tips.length ? tips[Math.floor(Math.random() * tips.length)] : '';
  });
  const film = system ? filmFor({ system }) : null;
  const [coarse] = useState(() => (typeof window !== 'undefined' ? (window.matchMedia?.('(pointer: coarse)').matches ?? false) : false));
  const reduced = useReducedMotion();
  const padActive = useSyncExternalStore(onPadInUse, padInUse, padInUse);
  // the lock-on (./surfaceLockOn.js): whether it's on, for the Lock button
  const [lockOn, setLockOn] = useState(false);
  // what E does now and where the landing has got to, for the touch screen's one button for it (the page draws the words for a keyboard)
  const [doing, setDoing] = useState(null);
  const [socialOffer, setSocialOffer] = useState(null);
  const [socialPanel, setSocialPanel] = useState(null);
  const [phase, setPhase] = useState('landing');
  // the fight's buttons (./thumbs.js): when one was last pressed, and how many are held
  const [foughtAt, setFoughtAt] = useState(-Infinity);
  const [held, setHeld] = useState(0);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(foughtAt)) return undefined;
    const t = setTimeout(() => setTick((n) => n + 1), FIGHT_MS + 60); // (looked at again once the eight seconds are up)
    return () => clearTimeout(t);
  }, [foughtAt]);
  // (a hero picked goes on in the world as it is: scene.js's setHero; another
  // mission is another world, made again)
  const { host, on, meant, rt, progress } = useWorld(surfaceModule, {
    // (`finds`: what's been found out in the free roam, finds.js; `far`: a ref the compass writes how far what you're on is into)
    props: { landingShip, landed, system, site, mission, missionSpec, models, rides, props: built, scatter, figures, ship, hero, loadout, build, found, finds, far, done, compass, net, reduced, effects, skillFx, frozen, padBlocked, talkAt },
    // (another of the world's maps, a district, is another world, made again)
    rebuild: `${missionSpec?.id ?? mission ?? 'explore'}${site?.district ? `@${site.district}` : ''}`,
    onEvent: (e) => {
      if (e.type === 'lockOn') setLockOn(e.on);
      else if (e.type === 'prompt') setDoing(e.text ?? null);
      else if (e.type === 'phase') setPhase(e.phase);
      else if (e.type === 'socialOffer') setSocialOffer(e.person ? e : null);
      else if (e.type === 'socialChoices') setSocialPanel(e.person ? e : null);
      events.current?.(e);
    },
  });
  // (a step that holds: the veil says why, then offers the way in)
  const patience = usePrepareWait(surfaceModule, progress, meant && !on);
  // the scene itself, while it's the world on the runtime
  const view = { get current() { return rt?.current?.module === surfaceModule ? rt.current.world.scene : null; } };
  useEffect(() => {
    if (handle) handle.current = { live: on, host: () => host.current, takeOff: () => view.current?.takeOff?.() ?? false, input: (name, ...a) => view.current?.input?.[name]?.(...a), debug: () => view.current?.debug?.() };
  }, [handle, on]); // eslint-disable-line react-hooks/exhaustive-deps
  // (how far the 3D has got, for the page: 'loading', 'live', or 'flat' with none; the site's nav is put away over a
  // world that is or will be drawn, as over a flight, so it doesn't lie over the loading film and go as the world comes)
  useEffect(() => {
    onLive?.(meant ? (on ? 'live' : 'loading') : 'flat');
  }, [onLive, meant, on]);
  // (for the page's own tests, in development)
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    // (the scene's effects hooks, fx and gameFx, kept on it if the scene came first)
    window.__surface = Object.assign(() => view.current?.debug?.(), { fx: window.__surface?.fx, gameFx: window.__surface?.gameFx });
    window.__surfaceDo = (name, ...a) => view.current?.[name]?.(...a);
    return () => {
      delete window.__surface;
      delete window.__surfaceDo;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // L on a keyboard: the lock-on, as the Lock button (Tab here is the
  // crewmate swap, scene.js's; not while a field of the page's has the keys)
  useEffect(() => {
    if (!on) return undefined;
    const key = (e) => {
      if (e.key.toLowerCase() !== 'l' || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      (rt?.current?.module === surfaceModule ? rt.current.world.scene : null)?.input?.lockOn?.();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [on, rt, surfaceModule]);

  // the stick: where the thumb is from where it came down
  const stick = useRef({ id: null, x: 0, y: 0 });
  const knob = useRef(null);
  const send = (x, y) => view.current?.input?.stick(x, y);
  const stickDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    stick.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
    stickMove(e);
  };
  const stickMove = (e) => {
    const s = stick.current;
    if (s.id !== e.pointerId) return;
    let dx = (e.clientX - s.x) / s.r;
    let dy = (e.clientY - s.y) / s.r;
    const m = Math.hypot(dx, dy);
    if (m > 1) {
      dx /= m;
      dy /= m;
    }
    if (knob.current) knob.current.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
    send(dx, -dy);
  };
  const stickUp = (e) => {
    if (stick.current.id !== e.pointerId) return;
    stick.current.id = null;
    if (knob.current) knob.current.style.transform = '';
    send(0, 0);
  };
  // the look pad: a drag turns the camera
  const lookAt = useRef(new Map());
  const padDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    lookAt.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const padMove = (e) => {
    const was = lookAt.current.get(e.pointerId);
    if (!was) return;
    view.current?.input?.look((e.clientX - was[0]) * 1.5, (e.clientY - was[1]) * 1.5);
    lookAt.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const padUp = (e) => lookAt.current.delete(e.pointerId);
  useEffect(() => {
    if (!socialPanel) return;
    stick.current.id = null;
    lookAt.current.clear();
    (rt?.current?.module === surfaceModule ? rt.current.world.scene : null)?.input?.stick(0, 0);
    setHeld(0);
  }, [socialPanel, rt, surfaceModule]);
  const press = (name) => (e) => {
    e.preventDefault();
    view.current?.input?.press(name);
  };
  const toggleLock = (e) => {
    e.preventDefault();
    view.current?.input?.lockOn?.();
  };
  // the right thumb's buttons (./thumbs.js): each by the scene's own name for
  // it, held or tapped as the scene takes it; a fight's button pressed brings
  // the fight's set out, and keeps it out while it's held
  const SCENE = { guard: saber ? 'block' : 'aim' };
  const HELD = new Set(['fire', 'power', ...(saber ? ['guard'] : [])]);
  const out = thumbsOut({ now: performance.now(), foughtAt, held, lockOn, fight });
  const { core, fight: fightSet, words } = setsOf(buttons, labelsFor({ saber, power: touchWord(powers.power), second: touchWord(powers.second) }));
  const thumb = (id, set) => {
    const name = SCENE[id] ?? id;
    const fights = id !== 'jump';
    const shown = set === 'core' || out;
    return (
      <TouchButton
        key={id}
        className="surface-thumb"
        data-id={id}
        data-set={set}
        tabIndex={shown ? undefined : -1}
        aria-hidden={shown ? undefined : true}
        onPress={(e) => {
          e.preventDefault();
          view.current?.input?.press(name);
          if (!fights) return;
          setFoughtAt(performance.now());
          if (HELD.has(id)) setHeld((n) => n + 1);
        }}
        onRelease={
          HELD.has(id)
            ? () => {
                view.current?.input?.release(name);
                setHeld((n) => Math.max(0, n - 1));
                setFoughtAt(performance.now());
              }
            : null
        }
      >
        {words[id]}
      </TouchButton>
    );
  };

  return (
    <WorldHost world={{ host }} className="surface-map">
      {arrivalPlaying && patience.onSkip && createPortal(
        <button type="button" className="btn surface-arrival-skip" onClick={patience.onSkip}>Go in anyway</button>,
        document.body,
      )}
      {meant ? (
        // (until it's drawing: on a flown landing it's up before the page is, so this is a direct visit's)
        <LoadingVeil shown={!on && !arrivalPlaying} progress={progress.value} step={progress.step} title="Coming down through the atmosphere" waiting={patience.waiting} onSkip={patience.onSkip} line={film ? tip : ''} backdrop={film ? <Film film={film} className="surface-veil-film" /> : null} />
      ) : (
        <p className="surface-loading" role="status">
          Landing needs 3D, and this browser has it turned off.
        </p>
      )}
      {on && coarse && !socialPanel && (
        <div className="surface-touch">
          <div className="surface-pad" onPointerDown={padDown} onPointerMove={padMove} onPointerUp={padUp} onPointerCancel={padUp} />
          <div className="surface-stick" onPointerDown={stickDown} onPointerMove={stickMove} onPointerUp={stickUp} onPointerCancel={stickUp} aria-hidden="true">
            <span ref={knob} />
          </div>
          <div className="surface-thumbs" data-fight={out || undefined}>
            {core.map((id) => thumb(id, 'core'))}
            {fightSet.map((id) => thumb(id, 'fight'))}
            {/* what E does, as its own button, the prompt's words on it: there only while there is something to do */}
            {doing && phase !== 'landing' && phase !== 'leaving' && (
              <TouchButton className="surface-use" onPress={press('act')}>
                {doing}
              </TouchButton>
            )}
          </div>
          {/* the lock-on (L on a keyboard) comes on by itself near a hostile: its button is there only to let go */}
          {lockOn && (
            <TouchButton className="surface-unlock" aria-pressed="true" aria-label="Locked on: let go" onPress={toggleLock}>
              Unlock
            </TouchButton>
          )}
        </div>
      )}
      {on && socialOffer && !socialPanel && !frozen && !padBlocked && (
        <div className="hud surface-social-open" data-npc-social-open>
          <Prompt k={padActive ? 'Y / △' : 'N'} verb="Speak" thing={socialOffer.person.name} touch={coarse} onClick={() => view.current?.input?.socialOpen()} />
        </div>
      )}
      {on && socialPanel && (
        <SocialChoices
          person={socialPanel.person}
          options={socialPanel.options}
          touch={coarse}
          backKey={padActive ? 'B / ○' : 'Esc'}
          onChoose={(intent, key) => view.current?.input?.socialChoose(intent, key)}
          onClose={() => view.current?.input?.socialClose()}
        />
      )}
    </WorldHost>
  );
}

import { fireWords } from './fireWords';
import { useSyncExternalStore } from 'react';
import { Hud, LookPad, Menu, MenuItem, Objective, PlayersChip, Prompt, Stick, TouchButton, ViewItem, far } from '../../../runtime/hud';
import { WorldMenuItem } from '../../universe/shared/afoot';
import { SEAT_WORDS, VIEW_WORDS } from '../../../lib/viewMode';
import { firstNow, listen as onView, turn as turnView } from './viewNews';
import { FOOT_WORDS } from '../../universe/shared/foot';
import EventLine from './EventLine';
import FlightToast from './FlightToast.jsx'; // (named in full: ./flightToast.js is beside it)
import FlightMap from './FlightMap';
import { TOUCH_WORDS } from './landing';

// The flight's HUD, from the kit, and a clean picture while flying: the
// speed and the height over the ground in one small chip at the foot's left
// (written by the page into the refs it holds: numbers through refs, not
// state), the one landing cue (L to land) where landing applies, the one
// toast top centre, and the one Menu top right. Nothing else sits over the
// picture (the owner, 2026-12-15: "Get rid of the annoying ass non ux
// designed gui for planet flight"). The planet's name is the page's h1 for
// a screen reader and the world menu's title (Esc); the map is M or the Menu's Map; the
// shared world's turret, B and X or the Menu; the planet's events and its
// life's news come through the one toast (./FlightToast); the controls are
// said once, as a toast (pages/Fly.jsx, ./controlsOnce.js), and kept in the
// Menu's Controls and on ?. On touch the kit's stick flies it and two
// buttons work the throttle, nothing more. `map`: { spec, source, open,
// onOpenChange } for the planet map (./FlightMap).
//
// Landing (./landing.js's info, `landing`): one prompt at the foot, with at
// most one more beside it, by phase. Flying low and slow over a generated
// planet, L to land; parked, G to get out with T to take off; on foot, G to
// get back in by the ship, and the way back to it as the objective; none
// while the ship sets down, lifts off or leaves. Where it can go back to its
// orbit, the Menu has Take off. On touch the prompts are the buttons;
// parked, + lifts off and flies on, and on foot the stick walks (named so)
// and the throttle is put away. On foot the gauge is put away (the ship's
// speed and height are no one's then).
//
// A generated planet's way in (phase 'arrive', ./arrive/) holds the stick and,
// a crash, the camera: till the hand-over (the stick may be had, `can.take`, or
// the phase moves on) the thumbs are gone and the gauge put away
// (`data-arriving` on the HUD, flight.css), back in 0.3 s; the Menu stays.
//
// The view (V: the chase or the cockpit, on foot over the shoulder or out of
// their eyes) is the Menu's too: the world and the item turn the one store
// (./viewNews.js), read in a part of its own (ViewSwitch) so the HUD itself
// keeps no state (and calls no hook: its test calls it as a function).
//
//   <FlightHud name way planets onPlanet toast numbers touch onStick onLook onThrottle map shared onShared online landing onLanding />
//   shared: { build, unbuild, others, allies } | null; onShared('build' | 'unbuild'); online: { on, onJoin }
//   landing: { phase, can: { land, out, in, takeoff, leave }, back: { dist } | null, ship,
//     crew: { who, mate, armed, weapon } | null (on foot: X Play the other one, F their own weapon: fireWords) } | null;
//   onLanding('land' | 'out' | 'board' | 'takeoff' | 'swap' | 'fire');
//   harvest: { onClick } | null, walking a generated planet: H Harvest, beside boarding (the
//   ships session's: the page's useGroundHarvest, the one market)
function ViewSwitch({ walking }) {
  const first = useSyncExternalStore(onView, firstNow, () => false);
  return <ViewItem view={first ? 'first' : 'third'} onToggle={turnView} words={walking ? VIEW_WORDS : SEAT_WORDS} />;
}

export default function FlightHud({ name, way, planets = [], onPlanet, toast, contact = null, numbers, touch = false, onStick, onLook = null, onThrottle, map = null, shared = null, onShared, online = null, landing = null, onLanding, harvest = null, menu = null, seismic = false }) {
  const phase = landing?.phase ?? 'fly';
  const can = landing?.can ?? {};
  const press = (k, verb, what, alt = null) => <Prompt k={k} verb={verb} touch={touch} onClick={() => onLanding(what)} alt={alt} />;
  let prompt = null;
  // (flying, the landing cue alone: the shared world's turret is B and X, and the Menu's)
  if (phase === 'fly') prompt = can.land ? press('L', FOOT_WORDS.land, 'land') : null;
  else if (phase === 'down') prompt = press('G', FOOT_WORDS.out, 'out', can.rise ? press('S', TOUCH_WORDS.rise, 'rise', press('T', FOOT_WORDS.takeoff, 'takeoff')) : press('T', FOOT_WORDS.takeoff, 'takeoff'));
  else if (phase === 'walk') {
    // (each the next one's `alt`: boarding first when the ship's near, then the harvest, the swap, the gun)
    const crew = landing?.crew;
    const shoot = crew?.armed ? press('F', fireWords(crew.weapon), 'fire') : null;
    const other = crew?.mate ? press('X', FOOT_WORDS.swap(crew.mate), 'swap', shoot) : shoot;
    const reap = harvest ? <Prompt k="H" verb={FOOT_WORDS.harvest} thing={name} touch={touch} onClick={harvest.onClick} alt={other} /> : other;
    prompt = can.in ? press('G', FOOT_WORDS.in(landing.ship), 'board', reap) : reap;
  }
  const back = phase === 'walk' && landing?.back ? FOOT_WORDS.back(landing.ship, far(landing.back.dist)) : null;
  // (while the way in flies itself nothing on the gauge is the pilot's: put away till the hand-over,
  // `data-arriving`, flight.css; the Menu, the way out, stays)
  const arriving = phase === 'arrive' && !can.take;
  const key = (k) => (touch ? '' : ` (${k})`);
  const flying = phase === 'fly';
  return (
    <Hud
      className="fly-hud"
      data-arriving={arriving || undefined}
      touch={touch}
      brand={
        <>
          {/* (the planet's name for a screen reader; the eye has it in the world menu's title, Esc) */}
          <h1 className="sr-only">{name}</h1>
          {back && <Objective text={back} />}
          <EventLine />
        </>
      }
      tools={
        <Menu className="fly-menu" way={way}>
          {online && <PlayersChip item count={shared?.others ?? 0} allies={shared?.allies ?? 0} on={online.on} onJoin={online.onJoin} noun="pilots" />}
          <ViewSwitch walking={phase === 'walk'} />
          {map && <MenuItem onClick={() => map.onOpenChange?.(true)} aria-keyshortcuts="M">Map{key('M')}</MenuItem>}
          {flying && shared?.build && <MenuItem onClick={() => onShared('build')} aria-keyshortcuts="B">Build turret{key('B')}</MenuItem>}
          {flying && shared?.unbuild && <MenuItem onClick={() => onShared('unbuild')} aria-keyshortcuts="X">Take down your turret{key('X')}</MenuItem>}
          {menu && <WorldMenuItem menu={menu} />}
          {seismic && <MenuItem onClick={() => onLanding('quake')} aria-keyshortcuts="Y">Simulate earthquake{key('Y')}</MenuItem>}
          {can.leave && <MenuItem onClick={() => onLanding('takeoff')}>{FOOT_WORDS.takeoff}</MenuItem>}
          {planets.map((p) => (
            <MenuItem key={p.id} onClick={() => onPlanet(p.id)}>
              Fly over <b>{p.name}</b>
            </MenuItem>
          ))}
        </Menu>
      }
      foot={
        <>
          {/* (the speed and the height, one small chip, always the foot's first: gone on foot) */}
          {phase !== 'walk' && (
            <p className="hud-chip fly-gauge" aria-hidden="true">
              <span ref={(el) => (numbers.current.speed = el)}>0</span>
              <small>m/s</small>
              <span ref={(el) => (numbers.current.alt = el)}>0</span>
              <small>m</small>
            </p>
          )}
          {phase === 'walk' && contact && <p role="status">{contact}</p>}
          {prompt}
        </>
      }
      thumbs={
        // (none while the way in flies itself: they come as the stick may be had, `can.take`, a touch of
        // them handing it over)
        arriving ? null : (
        <div className="fly-thumbs">
          <Stick className="fly-stick" label={phase === 'walk' ? FOOT_WORDS.walk : 'Fly'} onMove={onStick} />
          {/* (on foot, the look pad beside the stick: the thumb turns you as the mouse does, lib/footCamera.js) */}
          {phase === 'walk' && onLook && <LookPad className="fly-lookpad" onLook={onLook} />}
          {/* (gone on foot: a button held as you step out lets go as it goes) */}
          {phase !== 'walk' && (
            <div className="fly-throttle">
              <TouchButton size={52} onPress={() => onThrottle(1)} onRelease={() => onThrottle(0)} aria-label="Faster">
                +
              </TouchButton>
              <TouchButton size={52} onPress={() => onThrottle(-1)} onRelease={() => onThrottle(0)} aria-label="Slower">
                −
              </TouchButton>
            </div>
          )}
        </div>
        )
      }
    >
      <FlightToast toast={toast} />
      {map && <FlightMap {...map} />}
    </Hud>
  );
}

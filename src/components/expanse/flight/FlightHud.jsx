import { fireWords } from './fireWords';
import { useSyncExternalStore } from 'react';
import { Hud, LookPad, Menu, MenuItem, Objective, PlayersChip, Prompt, Stick, Toast, TouchButton, ViewItem, far } from '../../../runtime/hud';
import { WorldMenuItem } from '../../universe/shared/afoot';
import { SEAT_WORDS, VIEW_WORDS } from '../../../lib/viewMode';
import { firstNow, listen as onView, turn as turnView } from './viewNews';
import { FOOT_WORDS } from '../../universe/shared/foot';
import LifeLine from './LifeLine';
import EventLine from './EventLine';
import FlightMap from './FlightMap';
import { TOUCH_WORDS } from './landing';

// The flight's HUD, from the kit: the planet's name top left, the one Menu
// top right (the way out, and the planets to fly to next), the toast under
// the top row, and at the foot the speed and the height over the ground,
// written by the page into the refs it holds (numbers through refs, not
// state). On touch, the kit's stick flies it and two buttons work the
// throttle. Beside the speed and height: the heading, the climb rate, a tag
// while the ship hovers or burns, and, where climbing out of the air leaves
// for orbit, how far up that is (a bar filling as the ship climbs). `map`: { spec, source } for the planet map (./FlightMap). The
// shared world (./shared.js) adds its prompt at the foot, B to build or X by
// one of your own (the button itself on touch), and the other pilots near
// you in the Menu.
//
// Landing (./landing.js's info, `landing`): one prompt at the foot, with at
// most one more beside it, by phase. Flying low and slow over a generated
// planet, L to land, beside the shared world's one action if it offers one
// (offering both, its own prompt stands, and L still lands); parked, G to get
// out with T to take off; on foot, G to get back in by the ship, and the
// way back to it as the objective; none while the ship sets down, lifts off
// or leaves. Where it can go back to its orbit, the Menu has Take off. On
// touch the prompts are the buttons; parked, + lifts off and flies on, and
// on foot the stick walks (named so) and the throttle is put away.
//
// A generated planet's way in (phase 'arrive', ./arrive/) holds the stick and,
// a crash, the camera: till the hand-over (the stick may be had, `can.take`, or
// the phase moves on) the thumbs are gone and the gauge and the map put away
// (`data-arriving` on the HUD, flight.css), back in 0.3 s; the brand and the
// Menu stay.
//
// The view (V: the chase or the cockpit, on foot over the shoulder or out of
// their eyes) is the Menu's too, for a phone: the world and the item turn
// the one store (./viewNews.js), read in a part of its own (ViewSwitch) so
// the HUD itself keeps no state.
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
  const take = shared?.unbuild ? <Prompt k="X" verb="Take down" thing="your turret" touch={touch} onClick={() => onShared('unbuild')} /> : null;
  const build = (alt) => (shared?.build ? <Prompt k="B" verb="Build turret" touch={touch} onClick={() => onShared('build')} alt={alt} /> : null);
  const press = (k, verb, what, alt = null) => <Prompt k={k} verb={verb} touch={touch} onClick={() => onLanding(what)} alt={alt} />;
  let prompt = null;
  if (phase === 'fly') {
    const own = build(take) ?? take;
    prompt = can.land && !(shared?.build && shared?.unbuild) ? press('L', FOOT_WORDS.land, 'land', build(null) ?? take) : own;
  } else if (phase === 'down') prompt = press('G', FOOT_WORDS.out, 'out', can.rise ? press('S', TOUCH_WORDS.rise, 'rise', press('T', FOOT_WORDS.takeoff, 'takeoff')) : press('T', FOOT_WORDS.takeoff, 'takeoff'));
  else if (phase === 'walk') {
    // (each the next one's `alt`: boarding first when the ship's near, then the harvest, the swap, the gun)
    const crew = landing?.crew;
    const shoot = crew?.armed ? press('F', fireWords(crew.weapon), 'fire') : null;
    const other = crew?.mate ? press('X', FOOT_WORDS.swap(crew.mate), 'swap', shoot) : shoot;
    const reap = harvest ? <Prompt k="H" verb={FOOT_WORDS.harvest} thing={name} touch={touch} onClick={harvest.onClick} alt={other} /> : other;
    prompt = can.in ? press('G', FOOT_WORDS.in(landing.ship), 'board', reap) : reap;
  }
  const back = phase === 'walk' && landing?.back ? FOOT_WORDS.back(landing.ship, far(landing.back.dist)) : null;
  // (while the way in flies itself nothing on the gauge or the map is the pilot's: both put away till
  // the hand-over, `data-arriving`, flight.css; the brand and the Menu, the way out, stay)
  const arriving = phase === 'arrive' && !can.take;
  return (
    <Hud
      className="fly-hud"
      data-arriving={arriving || undefined}
      touch={touch}
      brand={
        <div className="fly-brand">
          <p className="fly-eyebrow">Planet flight</p>
          <h1 className="fly-title">{name}</h1>
          {back && <Objective text={back} />}
          <EventLine />
        </div>
      }
      tools={
        <Menu className="fly-menu" way={way}>
          {online && <PlayersChip item count={shared?.others ?? 0} allies={shared?.allies ?? 0} on={online.on} onJoin={online.onJoin} noun="pilots" />}
          <ViewSwitch walking={phase === 'walk'} />
          {menu && <WorldMenuItem menu={menu} />}
          {seismic && <MenuItem onClick={() => onLanding('quake')}>Simulate earthquake{touch ? '' : ' (Y)'}</MenuItem>}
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
          {phase === 'walk' && contact && <p role="status">{contact}</p>}
          {prompt}
          <p className="fly-gauge" aria-hidden="true">
            <span ref={(el) => (numbers.current.speed = el)}>0</span>
            <small>m/s</small>
            <span ref={(el) => (numbers.current.alt = el)}>0</span>
            <small>m up</small>
            <span ref={(el) => (numbers.current.climb = el)}>0</span>
            <small>m/s climb</small>
            <span ref={(el) => (numbers.current.heading = el)}>0</span>
            <small>° heading</small>
            <b className="fly-mode" ref={(el) => (numbers.current.mode = el)} hidden />
            <span className="fly-orbit" ref={(el) => (numbers.current.orbit = el)} hidden>
              <i ref={(el) => (numbers.current.orbitBar = el)} />
            </span>
          </p>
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
      <Toast toast={toast} className="fly-toast" />
      <LifeLine />
      {map && <FlightMap {...map} touch={touch} />}
    </Hud>
  );
}

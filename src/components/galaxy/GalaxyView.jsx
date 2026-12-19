import { Activity, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RiShieldLine } from 'react-icons/ri';
import { local, useMediaQuery, useReducedMotion } from '../../lib/hooks';
import { WorldHost, useWorld } from '../../runtime';
import galaxyModule from './module';
import FlightSettings from '../universe/FlightSettings';
import Hangar from '../universe/Hangar';
import { goalsOf, lightYears, systemById } from './systems';
import { placesOf } from './places';
import { skyOthers, wildsSeen } from './skyBeacons';
import { wildsNear } from './wilds';
import { HOME_GATE } from './homeGate';
import { LANDMARKS } from './landmarks';
import '../universe/universe.css';
import './flight.css';
import '../../lib/bf2017/fonts.css';
import GuideCue from '../guide/GuideCue';
import { letHandedGo, setHeldProgress } from '../hyperspace3d/timeline';
import { letsJumpGo } from './jumpIn';
import WarHud from './WarHud';
import StarfighterHud from './StarfighterHud';
import LoadingVeil from '../worlds/LoadingVeil';
import BattleEnd from './BattleEnd';
import KeysCard from './KeysCard';
import { FLOWN_KEY, hasFlown, keysUp } from './keyRows';
import { FlightHud, GameIcon } from '../../runtime/hud';
import { PowerBar } from '../universe/shared/powerBar';
import { useWallet, useWalletValue } from '../universe/shared/wallet';
import { tiersOf } from '../universe/shared/fit';
import { ShipBrief, crewById } from '../universe/shared/loading';
import { flightStages } from '../worlds/loadingSteps';

// The galaxy's 3D view (scene.js, a world module on the world runtime:
// ./module.js) and everything over it:
// the names of what's in the system you're in (buttons: a click flies you
// there), the other systems' names over their stars as the nose comes near
// them, the nearest uncharted ones' too (a click jumps you there) and,
// with the nose on one, the button to
// jump to it, the other pilots' callsigns, the targeting HUD and the stick ring
// (the universe map's own, UniverseMap.jsx's classes, the scene moves them),
// the flight HUD (the HUD kit's FlightHud, the universe map's own: the
// radar, the shields, speed, kills, the target and the crew's powers in the
// cluster, the pickups' effects over it, the overlay), the touch buttons, the flight settings and a line on how to
// fly until you do, the Shipyard's button beside the settings' (its yard is the
// page's: Galaxy.jsx), and the war's battle on here in a line (WarHud.jsx) with
// its end card when it's decided (BattleEnd.jsx).
// While the 3D loads, the universe map's loading screen (its stages, and
// your ship's brief beside them) till the ship's own model is in; without 3D, a note
// that the galaxy needs it, and the panel and the map still work.

// the loading screen's brief: the galaxy's keys after the throttle and the
// stick, and its words for the thumbs (universe/ShipBrief.jsx)
const BRIEF_KEYS = [
  [['F'], 'Fire'],
  [['J'], 'Jump to a star'],
  [['M'], 'Galaxy map'],
];
const BRIEF_TOUCH = 'Drag to fly · hold Boost and Fire · point at a star and tap Jump';

export default function GalaxyView({ system, here, handle, holo = null, quiet = false, controls, onControls, onLive = null, homeNew = false, ship, loadout, net = null, frozen, onEvent, onArrive, onAt, onBoard, onCrash, onMap, oath = null, found = [], course = null, hangar = false, onHangar = null, skillFx = null, powerPicks = null }) {
  const labels = useRef({});
  const stars = useRef({});
  const [aim, setAim] = useState(null); // the star the nose is on
  const tags = useRef(null);
  const stick = useRef(null);
  const buffs = useRef(null); // (the row of effects over it)
  const powers = useRef(null); // (the crew's ship powers' bar, inside it: the scene writes that too)
  const hud = useRef(null);
  const aids = useRef(null); // (a fight's aids on touch, chips beside the powers: the scene writes them, aids.js)
  // the crew's tiers, Mk I to V, as the wallet owns them (ships/tiers.js), flown here as on the universe map
  // (UniverseMap.jsx's: Mk I everywhere till it's loaded, and only what it owns changing re-renders this)
  const { economy, market } = useWallet({ ask: false }); // (and the market, whose hold a fight's aids come from)
  const ownedAt = useWalletValue((w) => w.economy?.ownedAt ?? -1, { ask: false });
  const tiers = useMemo(() => (ownedAt >= 0 && economy && ship ? tiersOf(economy.owns, ship) : null), [economy, ownedAt, ship]);
  const flier = ship ? crewById(ship) : null; // (who flies it, for the loading screen's brief)
  // (flown here before, on this device: the keys card and the line on how to fly wait to be asked for)
  const [flown, setFlownState] = useState(() => hasFlown(local.get(FLOWN_KEY)));
  const setFlown = useCallback(() => {
    setFlownState(true);
    local.set(FLOWN_KEY, true);
  }, []);
  const [keysOpen, setKeysOpen] = useState(false); // (the keys card, over the first flight and again from its chip)
  // (the flight settings are the page's, kept there: the flight menu's Settings tab changes them too)
  const setControls = onControls;
  const [settingsOpen, setSettingsOpen] = useState(false);
  // (the flight settings and the Shipyard's door are in the same corner: one at a time, the yard opened by its key as well as by its button)
  const openSettings = useCallback(
    (on) => {
      setSettingsOpen(on);
      if (on) onHangar?.(false);
    },
    [onHangar],
  );
  useEffect(() => {
    if (hangar) setSettingsOpen(false);
  }, [hangar]);
  const events = useRef(onEvent);
  events.current = onEvent;
  const reduced = useReducedMotion();
  const coarse = useMediaQuery('(pointer: coarse)'); // (a touch screen: the powers are round buttons in the thumbs' grid)
  // (whether the galaxy is up and its veil gone, for the scene: the gate home opens as you come out once it's seen)
  const [live, setLive] = useState(false);
  const { host, on, meant, rt, progress } = useWorld(galaxyModule, {
    props: {
      system,
      live,
      reduced,
      ship,
      loadout,
      tiers,
      skillFx, // (the skill tree's effects and the powers picked: hangar/skills's, the page's)
      powerPicks,
      controls,
      labels,
      stars,
      stick,
      buffs,
      powers,
      aids,
      market,
      hud,
      net,
      tags,
      frozen,
      course,
      holo, // (the map in 3D: holo/link.js)
      allegiance: oath,
      onArrive,
      onAt,
      onBoard,
      onCrash,
    },
    onEvent: (e) => {
      if (e.type === 'launch') setFlown();
      if (e.type === 'aim') {
        setAim(e.id);
        return;
      }
      events.current?.(e);
    },
  });
  useEffect(() => setLive(on), [on]);
  // (how far the 3D has got, for the page, as the universe map says it: 'loading', 'live', or 'flat' with none; the quiet HUD is a flight's)
  useEffect(() => {
    onLive?.(meant ? (on ? 'live' : 'loading') : 'flat');
  }, [onLive, meant, on]);
  // the scene itself, while it's the world on the runtime: its own calls (jump, goTo, fire…)
  const view = { get current() { return rt?.current?.module === galaxyModule ? rt.current.world.scene : null; } };
  // (the war's battle here as the scene has it, for the line over the galaxy and its end card)
  const warInfo = useCallback(() => (rt?.current?.module === galaxyModule ? (rt.current.world.scene?.warInfo?.() ?? null) : null), [rt]);

  // The universe map's jump in holds its tunnel for the galaxy
  // (hyperspace3d/timeline.js's handJump): let go once the galaxy has drawn,
  // or as soon as it won't, or while it's frozen (./jumpIn.js says when; the
  // runtime read as it is now, since this page's first status can be an
  // earlier world's failure), and when this page goes (a tick later:
  // React's second run of an effect in development comes straight back).
  useEffect(() => {
    const making = rt?.loading === galaxyModule || rt?.current?.module === galaxyModule;
    if (letsJumpGo({ drawn: on, meant, frozen, making })) letHandedGo();
  }, [on, meant, frozen, rt]);
  // (and how far the galaxy has got, for the held tunnel's thin line: a long load reads as one that's moving)
  useEffect(() => {
    setHeldProgress(on ? 1 : progress.value);
  }, [on, progress.value]);
  const up = useRef(false);
  useEffect(() => {
    up.current = true;
    return () => {
      up.current = false;
      setTimeout(() => {
        if (!up.current) letHandedGo();
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (!handle) return;
    handle.current = {
      live: on,
      jump: (id) => view.current?.jump?.(id) ?? false,
      goTo: (id) => view.current?.goTo?.(id) ?? false,
      flyTo: (id) => view.current?.flyTo?.(id) ?? false, // (another pilot here: the roster's “Fly to”)
      starfighter: (id, o) => view.current?.starfighter?.(id, o) ?? false, // (a space level's Starfighter Assault here: ?battle=starfighter)
      escape: () => view.current?.escape?.() ?? false,
      dive: () => view.current?.dive?.() ?? false,
      seat: () => view.current?.seat?.(), // (the cockpit's view: a touch screen's, from the flight menu)
      useAid: (good) => view.current?.useAid?.(good) ?? null, // (a fight's aid from the hold: the Cargo tab's)
      host: () => host.current,
    };
  }, [handle, on]); // eslint-disable-line react-hooks/exhaustive-deps

  // the names of what's here, in the system the scene's in (`here`; `system`
  // is the one wanted, which a jump is on its way to)
  const hereSys = systemById(here) ?? systemById('tatooine');
  // (and the places to find out in the open: by what they are till found, then by name)
  // (and the gate home, in every system: homeGate.js)
  // (and its black hole, if it has one: holes.js)
  const goals = [...goalsOf(hereSys), ...placesOf(hereSys).map((p) => ({ id: p.id, kind: 'place', name: found.includes(p.id) ? p.name : p.hint })), ...LANDMARKS.filter((l) => l.sys === hereSys.id).map((l) => ({ id: l.id, kind: 'blackhole', name: l.name })), { id: HOME_GATE.id, kind: 'home', name: HOME_GATE.name, title: `Fly into ${HOME_GATE.line.replace(/^The/, 'the').replace(' · ', ', ')}` }];
  // (the sky's stars, the same list it draws: skyBeacons.js)
  const others = useMemo(() => skyOthers(hereSys, wildsSeen(hereSys, wildsNear)), [hereSys]);
  const aimed = aim && aim !== hereSys.id ? systemById(aim) : null;
  // (the course plotted on the map, if it's not where you are: a touch screen has no J for it, so a button, while no star's under the nose)
  const courseSys = course && course !== hereSys.id ? systemById(course) : null;
  const jump = (id) => view.current?.jump?.(id);
  const onPower = (slot) => view.current?.power?.(slot);
  // (the card is open over the first flight on this device, and from its chip after; the chip shuts it either way)
  const showKeys = keysUp({ flown, asked: keysOpen });
  const closeKeys = useCallback(() => (setFlown(), setKeysOpen(false)), [setFlown]);
  const toggleKeys = () => (showKeys ? closeKeys() : setKeysOpen(true));

  // the touch buttons (FlightHud's grid, as the universe map's: the held ones keep the finger till it lifts)
  const buttons = {
    fire: (x) => view.current?.fire?.(x),
    boost: (x) => view.current?.boost?.(x),
    climb: (x) => view.current?.climb?.(x),
    strafe: controls?.ad === 'strafe' ? (x) => view.current?.strafe?.(x) : null,
    target: (down, at) => view.current?.target?.(down, at), // (the Target button, as the universe map's)
    view: () => view.current?.seat?.(),
    autoFire: () => view.current?.autoFire?.(), // (the Auto button, beside Fire: N's)
    countermeasure: () => view.current?.countermeasure?.(), // (the Flare button, beside Boost: Y's)
    weapon: () => view.current?.weapon?.(), // (the next line of the armoury, as the universe map's: a keyboard has R and 1 2 3)
  };
  // the one jump button: the star the nose is on, else the course plotted (a touch screen's: it has no J)
  const jumpTo = aimed ? { className: 'galaxy-jumpbtn', name: aimed.name, accent: aimed.accent, onPress: () => jump(aimed.id) } : courseSys ? { className: 'galaxy-jumpbtn', name: courseSys.name, accent: courseSys.accent, course: true, onPress: () => jump(courseSys.id) } : null;

  return (
    <WorldHost world={{ host }} className="universe-map galaxy-map" data-ship={ship || undefined}>
      {meant ? (
        <>
          {/* (the universe map's veil, its stages and its brief, the ship's own model in before it lifts: scene.js's prepare) */}
          <LoadingVeil className="universe-loading" shown={!on} progress={progress.value} step={progress.step} title="Plotting a course to a galaxy far, far away" stages={flightStages('The system', Boolean(flier))} brief={flier ? <ShipBrief ship={ship} flier={flier} keys={BRIEF_KEYS} touch={BRIEF_TOUCH} /> : null} />
          {on && oath && <BattleEnd front={warInfo} />}
          <ul className="universe-labels galaxy-labels" aria-label="In this system">
            {goals.map((g) => (
              <li key={g.id}>
                <button
                  ref={(el) => {
                    if (el) labels.current[g.id] = el;
                    else delete labels.current[g.id];
                  }}
                  type="button"
                  className="universe-label galaxy-label"
                  data-kind={g.kind}
                  onClick={() => view.current?.goTo?.(g.id)}
                  title={g.title ?? `Fly to ${g.name}`}
                >
                  {g.name}
                </button>
              </li>
            ))}
          </ul>
          {ship && on && (
            <ul className="galaxy-stars" aria-label="Other systems' stars">
              {others.map((o) => (
                <li key={o.id}>
                  <button
                    ref={(el) => {
                      if (el) stars.current[o.id] = el;
                      else delete stars.current[o.id];
                    }}
                    type="button"
                    className="galaxy-star"
                    style={{ '--star': o.accent }}
                    onClick={() => jump(o.id)}
                    title={`Jump to ${o.name}`}
                  >
                    <span className="galaxy-star-name">{o.name}</span>
                    <span className="galaxy-star-more">
                      {o.wild && !o.listed ? 'Uncharted · ' : ''}
                      {lightYears(hereSys, o).toLocaleString('en-US')} ly · <kbd className="hud-cap">J</kbd> to jump
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div ref={tags} className="universe-tags" aria-hidden="true" />
          {/* Mount the speed dial’s actual SVG once under the veil. The HUD’s
              controls and measurement effects wait until it is visible. */}
          <Activity mode={on ? 'visible' : 'hidden'}>
            <FlightHud
              flying={Boolean(ship)}
              hudRef={hud}
              quiet={quiet}
              stickRef={stick}
              vitalsIcon={<RiShieldLine className="fc-shield-icon" aria-hidden="true" />}
              speedIcon={<GameIcon name="hud:speed" className="fc-speed-icon" />}
              over={<div ref={buffs} className="fc-buffs" aria-hidden="true" />}
              // (the crew's powers: in the cluster, or round buttons in the thumbs' grid on a touch screen)
              powers={!coarse && <PowerBar ship={ship} reduced={reduced} barRef={powers} onPress={onPower} placement="cluster" picks={powerPicks} carry={skillFx?.carry} />}
              thumbs={
                coarse && (
                  <>
                    <PowerBar ship={ship} reduced={reduced} barRef={powers} onPress={onPower} picks={powerPicks} carry={skillFx?.carry} />
                    <div ref={aids} className="universe-aids" hidden />
                  </>
                )
              }
              overlay={
                <>
                  {oath && <WarHud sys={here} oath={oath} front={warInfo} />}
                  <StarfighterHud front={warInfo} />
                </>
              }
              after={
                !quiet && (
                  <button type="button" className="galaxy-mapbtn" onClick={onMap}>
                    Galaxy map
                  </button>
                )
              }
              jump={jumpTo}
              // (the way back to the universe: U, this mark, or the gate itself)
              home={{ name: HOME_GATE.short, wide: homeNew ? HOME_GATE.wide : null, label: HOME_GATE.line, accent: HOME_GATE.accent, onPress: () => view.current?.goTo?.(HOME_GATE.id) }}
              controls={coarse ? buttons : null}
            />
          </Activity>
          {ship && on && (
            <>
              {/* (quiet: the settings, the keys and the map's button are the flight menu's; the Hangar's door stays, hidden, as H's) */}
              {!quiet && <FlightSettings controls={controls} onChange={setControls} open={settingsOpen} onOpen={openSettings} />}
              {onHangar && <Hangar open={hangar} onOpen={onHangar} />}
              {!quiet && (
                <button type="button" className="galaxy-keysbtn" onClick={toggleKeys} aria-expanded={showKeys}>
                  Keys
                </button>
              )}
              {!quiet && <KeysCard open={showKeys} onClose={closeKeys} />}
              {!flown && (
                <p className="universe-hint galaxy-hint">
                  <span className="universe-hint-keys">
                    <kbd className="hud-cap map-key">W</kbd> <kbd className="hud-cap map-key">S</kbd> throttle, <kbd className="hud-cap map-key">A</kbd> <kbd className="hud-cap map-key">D</kbd> roll, arrows to steer, <kbd className="hud-cap map-key">Space</kbd> boost, hold <kbd className="hud-cap map-key">F</kbd> to fire, <kbd className="hud-cap map-key">G</kbd> your crew’s power and <kbd className="hud-cap map-key">X</kbd> the big one once it’s charged, <kbd className="hud-cap map-key">V</kbd> cockpit. The named stars are other systems: put the nose on one and <kbd className="hud-cap map-key">J</kbd> to jump, or <kbd className="hud-cap map-key">M</kbd> for the galaxy map; <kbd className="hud-cap map-key">U</kbd> flies you into the gate home, back to the universe{quiet ? <>; <kbd className="hud-cap map-key">Esc</kbd> the menu</> : null}
                    <GuideCue />
                  </span>
                  <span className="universe-hint-touch">Drag to fly, hold Boost and Fire, tap your crew’s power; point at a star and tap Jump to go to lightspeed; Home flies you into the gate back to the universe<GuideCue touch menu={quiet} /></span>
                </p>
              )}
            </>
          )}
        </>
      ) : (
        <div className="universe-flat galaxy-flat">
          <p>The galaxy is drawn in 3D, and 3D is off here. The galaxy map still works: plot a course from the panel, and read about every system on the way.</p>
        </div>
      )}
    </WorldHost>
  );
}

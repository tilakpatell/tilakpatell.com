import { useCastConversation } from '../../games/useCastConversation';
import { residentPad } from './residentFocus';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import '../../../lib/faces/luckiest-guy.css';
import { useAchievements } from '../../Achievements';
import { WorldHost, useWorld } from '../../../runtime';
import { audioContext } from '../../../lib/audio';
import { use3D } from '../../../lib/gpu';
import { local, useInView, useMediaQuery, usePageVisible } from '../../../lib/hooks';
import { readPad } from '../../games/pad';
import {
  AREAS,
  CRUISER,
  cruiserOf,
  LINKS,
  MEMORIES,
  PEOPLE,
  PLANET_TASKS,
  START,
  TASKS,
  behindYaw,
  cameraMove,
  canLand,
  dropAt,
  exitCruiser,
  floorAt,
  FLY,
  inArea,
  nextTarget,
  targets,
  newMorty,
  progress,
  stepCruiser,
  stepMorty,
} from './rules';
import { onTail, shipSays, stepFedShip } from './ship';
import { DIAL, DUEL_PLACES, PICKS, destinationById, isWayHome, linkTarget, portalTarget, readDial, writeDial } from './dimensions/destinations';
import { useAdventure } from '../adventure/useAdventure';
import { usePurse } from '../adventure/purse';
import { perksOf } from '../adventure/perks';
import { flickPellet } from './pellet';
import { EPISODES } from '../adventure/episodes';
import { dialItems, dialLead, leaveHold, markedTask, newsOf, objectiveLine, showNews } from '../adventure/hud';
import { arriveAt } from '../adventure/ways';
import { backLink, boundOf, inLine, planetOf, planetProgress, playOf, relabel } from './planetMode';
import { dialledNote, portalName, rickAside } from './portalGun';
import Cards from './WorldCards';
import RmHud from './RmHud';
import { useRmEarn } from '../useRmEarn';
import { seedsOf } from '../earn';
import { ROOMS, newTrial, pick as pickRoom, retry as retryRooms } from './dimensions/vindicatorsRules';
import { speak, stopSpeaking } from './shipVoice';
import { ROOMS_SAY, SAY } from './say';
import { POSTERS } from './town/plan';
import { useRmToast } from './useRmToast';
import { stopVoiced } from '../../../lib/voiced';
import { useLooks } from '../wardrobe/useLooks';
import './world.css';
import { useTravellers } from '../../middleearth/towns/useTravellers';
import { createEmoteWheel, emotePacket, keepEmote, readEmote } from '../../../lib/emote';
import { pressGroups } from '../../../lib/press';
import { lineHold } from './living';
import { createWorldCast } from '../../../lib/npc/world';
import { WORLD as CAST_WORLD, barkLine, caughtLine, idOf as castId, newVisit, notesOf, spottedLine } from './remember';
import LoadingVeil from '../../worlds/LoadingVeil';
import { useGroundArrival, useGroundFrame } from '../arrivalContext';
import { rmWorldModule } from './module';
import { createFlightCluster } from '../../../runtime/hud';
import { METER_OFF } from './games/meter';
import { chaseCalls, chaseGoal, chaseReadout, chaseStart, shaken, stepChase } from './games/chase';
import { createLockOn } from '../../../lib/combat/lockOn';
import { SEAT_WORDS, VIEW_WORDS } from '../../../lib/viewMode';
import { stepRmLockOn } from './rmLockOn';
import { MORTY_BEST } from './roy/rules';
import { POSTERS_READ, saved } from './saved';
import { padActs, padFiring, sampleRmPad, stickCurve } from './padActs';
import { dialPad } from './dimensions/dialKey';
import { madeIt } from './escape';
import { newsHeard } from './news';
import { MAP_H, MAP_PX, MAP_W, drawMap } from './mapDraw';
import { ACTS, AREA_NAME, COLLECT, ESCAPES, FREEZE_SPOTS, PLACES, PROMPT, TALK_DONE, TALK_TO, TALK_UNLOCK, CANT_LAND, FIGHT_SAYS, LATE, goalOf, roomAt } from './goals';
import { arrive, BOARD_R, CHAIR_R, CLIMB_MS, FADE_MS, LIFT, MEMORY_S, PITCH, RECALL_MS, SHIP_WAIT, TALK_MS, clamp1, crowdOf, newSim } from './sim';
import { showFlight, usePadHands, useRmHands } from './hands';
import { canAct, canFire, footInput, stepPresses } from './presses';
import { DT_CAP, STICK, moveGroups } from './move';
import { installDevHook } from './devHook';
import { rmKeys } from './keys';
import Place from './Place';
import { useRickall } from './useRickall';
import { sound } from './sound';
import { footsteps, rmFeedback } from './feedback';

// Dimension C-137, the world: walk about the Smiths' street as Morty, go into
// the house, Rick's garage and Harry Herpson High, fly Rick's space cruiser
// over the roofs, and step through the garage's portal to the alien street and
// Blips and Chitz. The rules are in ./rules.js and the drawing in ./scene.js;
// this is the controls, the camera's yaw, the HUD, the doors and the things to
// do. Each toy opens over the page (the page's own components, the pop quiz,
// Roy); close it and you're back in the room. Without 3D, the places are
// cards that open the same things. The egg on the living room's bookcase
// starts Total Rickall there (./interiors/rickall.js, loaded then): Morty
// kept in the room with the crowd, a crosshair, E for a memory of whoever's
// in it, F or a click to shoot them, and a card for how it ended. B (held)
// is a wheel of emotes for Morty (lib/emote.js: wave, cheer, dance, taunt,
// sit; tap it for the last again), seen by the others online; anything he
// does, or walking off, ends one.
// Started on a planet of the universe map's Rick and Morty sector (`start`),
// it's that planet alone, its portal the way back to space (./planetMode.js).

// (the town map, N or a tap on the corner map: nothing to show if it won't load)
const TownMap = lazy(() => import('./TownMap.jsx').catch(() => ({ default: () => null })));

// what C-137 keeps between visits (./saved.js): the things done, kept over
// what another tab's kept since; Roy's; the missing-cat posters read
const POSTER_IDS = new Set(POSTERS.map((p) => p.id));
const TASK_IDS = new Set(TASKS.map((t) => t.id));
const { addDone, startDone, royDone, readBest, postersRead, keepBest } = saved(local);

// `start`: a planet of the universe map's Rick and Morty sector, played on its
// own (./planetMode.js), its portal home calling `onLeave`; else C-137
// (`frozen`: the page's Hangar is open over it; `onHangar(tab?)`: the page
// opens its Hangar, which then has the C key and the chip that was the
// Wardrobe's; `cruiser`: the ship's numbers as fitted and skilled, the
// universe's statsOf, for the street's cruiser to fly on: rules.js's cruiserOf;
// `loadout`, `skillFx` and `powerPicks`: its guns and its powers, for the street's fight;
// `menu`: the page's useWorldMenu(), the menu every world has (universe/shared/menu.js), opened by an Esc
// nothing else here took, and from the HUD's Menu chip)
export default function RmWorld({ start = null, space = null, onLeave = null, frozen = false, onHangar = null, menu = null, cruiser = null, loadout = null, skillFx = null, powerPicks = null }) {
  const planet = useMemo(() => planetOf(start), [start]);
  const back = backLink(planet, space);
  const three = use3D();
  const { unlock } = useAchievements();
  const [done, setDone] = useState(startDone);
  const doneRef = useRef(done);
  // (another tab's ticks, as they're kept: this one's list follows)
  useEffect(() => {
    const on = (e) => {
      if (e.key !== 'tp-c137-done') return;
      doneRef.current = addDone(doneRef.current);
      setDone(doneRef.current);
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
  // (what Morty's deeds pay into the one wallet: a task once, a fight won each time)
  const { earn, note: earned } = useRmEarn(() => seedsOf('task', doneRef.current));
  const [open, setOpen] = useState(null);
  const openRef = useRef(null);
  const [gl, setGl] = useState('loading'); // loading | on | failed | lost
  const { toast, say, due, pending: waiting, drop: dropWaiting, reading } = useRmToast();
  const pending = useRef([]); // tasks done while something's open over the page, told on the way out
  const api = useRef(null);

  // the adventure told what's happened (../adventure/), and what it says
  // back: an episode's closing line, and the next one's card as that line
  // goes up (a new visitor's first, once C-137's world is live). While
  // something's open over the page what it says waits, and is said as that
  // closes.
  const { feed, intro, takeUnsaid } = useAdventure();
  const [card, setCard] = useState(null);
  const closeCard = useCallback(() => setCard(null), []);
  const held = useRef([]);
  const openCard = useCallback((n) => {
    setCard(n);
    if (n === EPISODES.length) sound('showMe'); // (the story's end card: the show's chord)
  }, []);
  const show = useCallback((out) => showNews(newsOf(out), say, openCard, out), [say, openCard]);
  const tell = useCallback(
    (e) => {
      const out = feed(e);
      if (openRef.current) held.current.push(...out);
      else show(out);
      return out;
    },
    [feed, show],
  );
  // (World's, once the world's live and seen: C-137's card for the visit, and on every page what one left unsaid)
  const onLive = useCallback(() => {
    const n = planet ? null : intro();
    if (n != null) setCard(n);
    show(takeUnsaid()); // (what the Citadel, or a planet's page, left before it could say it)
  }, [planet, intro, show, takeUnsaid]);
  const tellDone = useCallback((ids) => {
    const names = ids.map((id) => TASKS.find((t) => t.id === id)?.name).filter(Boolean);
    const p = progress(doneRef.current);
    say({ kind: 'done', who: names.join(' and '), text: p.next ? `${p.count} of ${p.total} done` : `All ${p.total} done. Wubba lubba dub dub.` }, { after: true });
  }, [say]);

  // A thing to do, done: kept straight away (not only when the page is left),
  // sparks over Morty, and a toast now or when what's open closes.
  const complete = useCallback(
    (id) => {
      if (!TASK_IDS.has(id) || doneRef.current.includes(id)) return;
      const next = addDone(doneRef.current, id);
      doneRef.current = next;
      setDone(next);
      earn('task', id);
      api.current?.fx('done', { id });
      sound('gadget');
      // (and Morty's pleased with himself: on his upper half if he's walking)
      api.current?.play('cheer', { hold: 0.2, layer: 'auto' });
      if (openRef.current) pending.current.push(id);
      else tellDone([id]);
      return tell({ type: 'task', id });
    },
    [tellDone, earn, tell],
  );

  const openPlace = useCallback(
    (id) => {
      if (!PLACES[id]) return;
      audioContext();
      openRef.current = id;
      setOpen(id);
    },
    [],
  );
  const close = useCallback(() => {
    openRef.current = null;
    setOpen(null);
    if (pending.current.length) {
      tellDone(pending.current);
      pending.current = [];
    }
    if (held.current.length) show(held.current.splice(0));
  }, [tellDone, show]);
  const quizDone = useCallback(
    (pass) => {
      if (!pass) return;
      complete('quiz');
      unlock('goldstar');
    },
    [complete, unlock],
  );
  // Roy's headset off: a life lived (and past Morty's 55), and the arcade's board shows the best
  const royLeft = useCallback(
    (age) => {
      const ids = age != null ? ['roy', ...(age > MORTY_BEST ? ['roy55'] : [])] : [];
      for (const id of new Set([...ids, ...royDone()])) complete(id);
      close();
      api.current?.act?.('arcade', 'setBoard', readBest());
    },
    [complete, close],
  );

  // up the hole from the sewer: the run counts when the far drain was made
  const sewerLeft = useCallback(
    (won) => {
      close();
      if (won) complete('sewer');
    },
    [complete, close],
  );
  // a walkway cabinet's target beaten (told as it's beaten, said when it closes)
  const cabinetWon = useCallback(() => tell({ type: 'win', game: 'cabinet' }), [tell]);

  const world = three.on && gl !== 'failed' && gl !== 'lost';
  const arrival = useGroundArrival(world ? 'loading' : 'flat');
  return (
    <section className="rm-world" aria-labelledby="rm-world-title" data-mode={world ? '3d' : 'cards'}>
      {world ? (
        <World back={back} arrival={arrival?.showing} api={api} done={done} open={open} openPlace={openPlace} complete={complete} unlock={unlock} gl={gl} setGl={setGl} toast={toast} say={say} due={due} waiting={waiting} dropWaiting={dropWaiting} reading={reading} planet={planet} onLeave={onLeave} earn={earn} earned={earned} frozen={frozen || arrival?.showing} onHangar={onHangar} menu={menu} cruiser={cruiser} loadout={loadout} skillFx={skillFx} powerPicks={powerPicks} tell={tell} card={card} closeCard={closeCard} onLive={onLive} />
      ) : (
        <Cards back={back} done={done} openPlace={openPlace} three={three} gl={gl} toast={toast} retry={() => setGl('loading')} planet={planet} />
      )}
      {open && <Place id={open} onClose={close} onQuiz={quizDone} onRoy={royLeft} onSewer={sewerLeft} onWin={cabinetWon} onTask={complete} />}
    </section>
  );
}

// others online (middleearth/towns/useTravellers), as Mortys from other
// dimensions, in the street or whichever room you're in (each its own area:
// the places past the portal are built out to some 4.4 km from the street,
// hence the reach)
const ROOM = { bound: boundOf(AREAS), motion: true };

function World({ back, arrival, api, done, open, openPlace, complete, unlock, gl, setGl, toast, say, due, waiting, dropWaiting, reading, planet, onLeave, earn, earned, frozen, onHangar, menu, cruiser, loadout, skillFx, powerPicks, tell, card, closeCard, onLive }) {
  const { owns, won } = usePurse(); // (what's owned at Rick's bench: the place games' perks, ../adventure/perks.js; won: a replay's pay)
  // (the cruiser's numbers, read by the frame loop)
  const fitted = useMemo(() => cruiserOf(cruiser), [cruiser]);
  const fittedRef = useRef(fitted);
  fittedRef.current = fitted;
  // the street's fight (./streetFight.js: the cruiser's guns, the patrol's
  // laser, the deflectors), its code fetched once the street's up, and the
  // flight cluster the frame loop writes (the HUD kit's: RmHud.jsx's)
  const fightRef = useRef(null);
  const clusterRef = useRef(null);
  const [cluster] = useState(createFlightCluster);
  const [vitals] = useState(() => ({ value: 100, max: 100, low: false }));
  const powersRef = useRef(null); // (its power tiles, in the cluster: PowerBar's)
  // a place run on power: the world's charge and the cells carried, the same kit's cluster
  const chargeRef = useRef(null);
  const chargeLine = useRef(null);
  const [chargeMeter] = useState(createFlightCluster);
  // the cruiser's chase: the hits it can still take, in the cruiser's cluster
  const chaseRef = useRef(null);
  const chaseLine = useRef(null);
  const [chaseMeter] = useState(createFlightCluster);
  const armsFor = useRef({ loadout, skillFx, powerPicks });
  armsFor.current = { loadout, skillFx, powerPicks };
  useEffect(() => {
    if (gl !== 'on' || planet || fightRef.current) return undefined;
    let gone = false;
    import('./streetFight').then((m) => {
      if (!gone && !fightRef.current) fightRef.current = m.createStreetFight({ loadout: armsFor.current.loadout, fx: armsFor.current.skillFx, picks: armsFor.current.powerPicks });
    });
    return () => {
      gone = true;
    };
  }, [gl, planet]);
  useEffect(() => fightRef.current?.refit(loadout, skillFx), [loadout, skillFx]);
  useEffect(() => fightRef.current?.setPowers(powerPicks, skillFx), [powerPicks, skillFx]);
  // G or X in the cruiser: the power, if it can be (./streetFight.js); the
  // portal brings the cruiser out where it says, else a refusal's word on its tile
  const playPower = (slot) => {
    const s = sim.current;
    const r = s.flying ? fightRef.current?.power(slot, s.t, s.c, s.fed) : null;
    if (!r) return;
    if (r.portal) {
      const x = Math.max(FLY.x0 + 2, Math.min(FLY.x1 - 2, r.portal.x));
      const z = Math.max(FLY.z0 + 2, Math.min(FLY.z1 - 2, r.portal.z));
      s.c = { ...s.c, x, z, y: Math.max(floorAt(x, z), Math.min(CRUISER.ceiling, r.portal.y)), yaw: r.portal.yaw };
      sound('portalHop');
    } else if (!r.ok) s.denied = { slot, why: r.why, until: performance.now() + 2000 };
  };
  const playPowerRef = useRef(playPower);
  playPowerRef.current = playPower;
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const touchRef = useRef(touch);
  touchRef.current = touch;
  const trav = useTravellers('c137', gl === 'on', ROOM);
  const [box, inView] = useInView({ rootMargin: '0px', threshold: 0.35 });
  const map = useRef(null);
  const brand = useRef(null); // (the title and what to do: Total Rickall's memory card keeps off it)
  const sim = useRef(null);
  // The living cast: the places' hunters and duellists remember Morty from earlier
  // visits (./remember.js), each callback once a visit, written as the page goes
  const cast = useRef(null);
  const castVisit = useRef(null);
  if (!cast.current) {
    cast.current = createWorldCast({ world: CAST_WORLD });
    castVisit.current = { ...newVisit(), memory: {} };
  }
  useEffect(() => {
    const over = () => cast.current?.flush();
    window.addEventListener('pagehide', over);
    return () => {
      window.removeEventListener('pagehide', over);
      over();
    };
  }, []);
  const remember = useCallback((name, e) => {
    for (const [id, note] of notesOf(castVisit.current, name, e)) cast.current?.note(id, { authored: true }, note);
  }, []);
  const recalled = (e) => (e?.area && e.who ? cast.current?.recall(castId(e.area, e.who)) : null) ?? {};
  // (home through a portal, from the Citadel or a planet: by the garage's portal)
  const home = arriveAt(useLocation().state);
  const navigate = useNavigate();
  if (!sim.current) sim.current = newSim(planet ?? home ?? START, !!planet || !!home);
  // (C-137's next is never a planet's: they're played as planets, landed on or, the sector's four, dialled; on touch, said with its buttons)
  const prog = planet ? planetProgress(planet, done) : progress(done, { skip: PLANET_TASKS, touch });
  const progRef = useRef(prog);
  progRef.current = prog;
  // the story's objective first, and its task for the map's marker (C-137's; a planet keeps its own)
  const story = useAdventure();
  const { dialOpen, lockNote, keepUnsaid } = story;
  // (the same list while the story stands still, so the dial keeps its place in it)
  const dialList = useMemo(() => dialItems(DIAL, story.state), [story.state]);
  const doneRef = useRef(done);
  doneRef.current = done;
  const [hud, setHud] = useState({ area: (planet ?? home ?? START).area, room: null, flying: false, landing: false, near: null, moved: false });
  const altRef = useRef(null); // (the cruiser's height and speed, written straight in each frame: no render for them)
  const kmhRef = useRef(null);
  // (on a sector planet, dialled or landed on, its part of the story's `all`)
  const objective = objectiveLine(story.objective, prog, { planet, here: hud.area, state: story.state, ended: card === EPISODES.length });
  const markRef = useRef(null);
  markRef.current = planet ? prog.next : markedTask(story.state, prog.next, { here: hud.area });
  const hudKey = useRef('');
  // the emote wheel (B, held; on a touch screen its button): what it shows
  const wheel = useRef(null);
  wheel.current ??= createEmoteWheel();
  const [wheelUi, setWheelUi] = useState(null); // { hover } while B holds it open
  const [looking, setLooking] = useState(null); // the look (runtime/look.js): its mode, and whether the pointer's locked
  const [touchWheel, setTouchWheel] = useState(false);
  const wheelKey = useRef('');
  // an emote struck: on Morty from this frame (scene.js plays it), and on the wire
  const strike = useCallback((id) => {
    const s = sim.current;
    setTouchWheel(false);
    if (!id || s.flying || s.fading || s.rickall) return;
    audioContext();
    s.emote = { id, at: s.t };
    s.acted = false;
  }, []);
  const [list, setList] = useState(false);
  const listRef = useRef(list);
  listRef.current = list;
  const cardRef = useRef(card);
  cardRef.current = card;
  const menuRef = useRef(null); // (the page's menu, every world's: Esc with nothing else up; the keys' listener isn't made again for it)
  menuRef.current = menu?.escape ?? null;
  // the wardrobe: how Morty looks here (and Rick, wherever he turns up)
  const [looks, setLook] = useLooks();
  const looksRef = useRef(looks);
  // the world: the runtime's (./module.js, one a landing), its frame the
  // page's (below), handed in as `frame` while the world's live
  const frame = useRef(null);
  const view = useWorld(rmWorldModule(planet), { props: { looks: looksRef.current, home, frame }, enabled: gl !== 'failed' && gl !== 'lost' });
  const canvas = view.host; // (the world's box, where the canvas was)
  looksRef.current = looks;
  const [wardrobe, setWardrobe] = useState(false);
  // the portal gun's dial, open at its stand in the garage (it holds Morty still, as the wardrobe does)
  const [dialing, setDialing] = useState(false);
  // (the dial, wherever it's read, only on a place the story has opened)
  const dialRef = useRef(portalTarget(readDial(), dialOpen));
  // Rick's rooms on the Vindicators' ship, asked one at a time (it holds him still too)
  const [trial, setTrial] = useState(null);
  const trialRef = useRef(newTrial());
  // the town map (N, or a tap on the corner map: ./TownMap.jsx), which holds him still too
  const [townMap, setTownMap] = useState(false);
  const wardrobeRef = useRef(wardrobe);
  wardrobeRef.current = wardrobe || dialing || !!trial || townMap;
  const dialPadRef = useRef(false); // (the dial's up: the pad's presses are its keys)
  dialPadRef.current = dialing || !!trial;
  const overRef = useRef(open); // (a place open over the page, the sewer's or a cabinet's: the pad's for it)
  overRef.current = open;
  const closeWardrobe = useCallback(() => setWardrobe(false), []);
  const closeDial = useCallback(() => setDialing(false), []);
  const pickDial = useCallback(
    (id) => {
      setDialing(false);
      if (!dialOpen(id)) return say({ kind: 'note', text: lockNote(id) });
      writeDial(id);
      dialRef.current = portalTarget(id, dialOpen);
      api.current?.setDial?.(dialRef.current, { fetch: true }); // (its place fetched now: ./boot.js)
      say({ kind: 'note', text: dialledNote(dialRef.current, sim.current.area) });
    },
    [say, dialOpen, lockNote, api],
  );
  const closeTrial = useCallback(() => setTrial(null), []);
  const pickTrial = useCallback(
    (id) => {
      const t = trialRef.current;
      const r = pickRoom(t, id);
      if (r === 'next') {
        setTrial({ ...t });
        say({ kind: 'note', text: 'Right. The door slides open on the next room.' });
      } else if (r === 'lost') {
        setTrial(null);
        say({ kind: 'say', ...ROOMS_SAY.lost });
      } else if (r === 'won') {
        setTrial(null);
        say({ kind: 'say', ...ROOMS_SAY.won });
        complete('vindicators');
        unlock('vindicators');
      }
    },
    [say, complete, unlock],
  );
  // (the same list for as long as he's in one room, so the overlay keeps its place in it)
  const room = trial?.room ?? null;
  const trialItems = useMemo(() => (room == null ? [] : ROOMS[room].choices.map((c) => ({ id: c.id, name: c.text }))), [room]);
  useEffect(() => {
    api.current?.setLooks?.(looks);
  }, [api, looks]);
  const chip = useRef(null);
  const listBox = useRef(null);
  // closing the list: if the focus was in it, back to the chip that opened it
  const closeList = useCallback(() => {
    const inside = listBox.current?.contains(document.activeElement);
    setList(false);
    if (inside) chip.current?.focus({ preventScroll: true });
  }, []);
  // the portal gun's dial (the bench, P or the chip), the list shut: not over something else, mid-trip, in a game or a fight, nor flying
  const openDial = useCallback(() => {
    const s = sim.current;
    if (wardrobeRef.current || s.fading || s.rickall || s.duel || s.flying) return;
    s.keys.clear();
    dialRef.current = portalTarget(readDial(), dialOpen);
    closeList();
    setDialing(true);
  }, [closeList, dialOpen]);
  const [fade, setFade] = useState(null);
  const [duel, setDuel] = useState(null); // the fight's hearts, for the HUD
  const [clock, setClock] = useState(null); // a place left in a hurry: seconds left to the portal
  const clockRef = useRef(null); // null, or the kind of link being gone through
  const [opening, setOpening] = useState(null); // the place a portal's waiting on while it loads
  const [shipLine, setShipLine] = useState(null); // what the cruiser last said, captioned
  const [memory, setMemory] = useState(null); // the memory playing in the Mind Blowers chair
  // the cruiser says something, if it's the time for it (./ship.js decides)
  // (held back only because it's just spoken: asked again for a few seconds)
  const shipTalk = useCallback((event) => {
    const s = sim.current;
    const r = shipSays(s.voice, event, s.t);
    s.voice = r.v;
    if (r.held) s.shipNext = { event, until: s.shipNext?.event === event ? s.shipNext.until : s.t + SHIP_WAIT };
    if (!r.line) return;
    if (s.shipNext?.event === event) s.shipNext = null;
    setShipLine({ text: r.line, at: performance.now() });
    speak(r.line);
  }, []);
  // the ship goes quiet when the world does, and it and whoever was talking when something opens over it
  useEffect(() => stopSpeaking, []);
  useEffect(() => {
    if (open) {
      stopSpeaking();
      stopVoiced();
    }
  }, [open]);
  useEffect(() => {
    if (!shipLine) return undefined;
    const t = setTimeout(() => setShipLine(null), 2600 + shipLine.text.length * 55);
    return () => clearTimeout(t);
  }, [shipLine]);
  // a memory, from the chair: the room flashes its colour
  const playMemory = useCallback(
    (i) => {
      const s = sim.current;
      if (i >= MEMORIES.length) {
        s.mind = null;
        setMemory(null);
        return;
      }
      s.mind = { ...s.mind, i, next: s.t + MEMORY_S };
      setMemory({ i, ...MEMORIES[i], at: performance.now() });
      if (i === 1) complete('mindblowers');
      api.current?.act?.('mindblowers', 'play', MEMORIES[i].color);
      sound('zap');
    },
    [api, complete],
  );
  const timers = useRef(new Set());
  const later = useCallback((fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);
  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach(clearTimeout);
      all.clear();
    };
  }, []);

  // ── Total Rickall (./useRickall.js) ──
  const looker = useRef(null); // (the look: ./hands.js sets it up; the shot reads its mode)
  const { showRickall, rkRules, shots, lockOn, locked, setLocked, toggleLock, loadShots, game, recall, stopRickall, startRickall, shootRickall, landRickall, tellRickall, endRickall } = useRickall({ sim, api, say, complete, unlock, earn, touchRef, looker });

  // ── what E does ──
  // through a door, up the stairs or through the portal: a fade to black (or
  // green), and out the other side, the camera behind him; down the hatch or
  // up the ladder, a slower one, the lid clanking. A place not built yet (one
  // that loads when it's first entered) starts loading as the fade begins,
  // and the swirl holds till it's there; if the page is left, or the world
  // lost, meanwhile, the trip's off and what loaded is let go.
  const go = useCallback(
    (via) => {
      const s = sim.current;
      if (s.fading) return;
      // a planet's own portal: out of the game, back to space (a place left in
      // a hurry counted first, and a moment longer for it to be seen; an
      // episode it ends, its closing line read before the fade covers it)
      if (planet && onLeave && isWayHome(via, planet.id)) {
        s.fading = true;
        const e = s.escape;
        const made = madeIt(e, via.id, s.t);
        s.escape = null; // (through the portal: its clock stops, under any line it holds for)
        const out = made ? complete(e.task) : null;
        if (made) unlock(e.task);
        const leave = () => {
          // (the story's line still waiting behind another goes with him, for the next page to say)
          keepUnsaid(waiting()?.out ?? []);
          dropWaiting();
          setFade('portal');
          sound('portalOpen');
          later(onLeave, FADE_MS + (made ? 900 : 0));
        };
        // (held for the closing line: from when it goes up, if it waits behind a line still being read)
        const hold = leaveHold(out ?? []);
        if (hold) later(leave, hold + due());
        else leave();
        return;
      }
      // (the garage's portal goes where the dial is set: read fresh, in case another tab's set it)
      dialRef.current = portalTarget(readDial(), dialOpen);
      const l = linkTarget(via, dialRef.current);
      s.fading = true;
      // a place that's a page of its own (the Citadel): through the portal to it
      if (l.page) {
        setFade('portal');
        sound('portalOpen');
        complete('portal');
        later(() => navigate(l.page, { state: { from: 'c137' } }), FADE_MS);
        return;
      }
      const climb = l.kind === 'hatch';
      setFade(l.kind === 'portal' ? 'portal' : climb ? (l.to === 'basement' ? 'down' : 'up') : 'door');
      if (l.kind === 'portal') sound('portalOpen');
      else if (climb) sound('splat');
      else rmFeedback('door', api.current, touchRef.current);
      const w = api.current;
      const loading = w && !w.hasArea(l.to) ? w.ensureArea(l.to) : null;
      // home from a place left in a hurry, inside the time it gave him: judged at the press (its clock stops under the swirl)
      const e = s.escape;
      const made = madeIt(e, l.id, s.t);
      if (made) s.escape = null;
      later(async () => {
        if (loading) {
          if (l.kind === 'portal') setOpening(AREA_NAME[l.to] ?? null);
          await loading.catch(() => {});
          setOpening(null);
          if (api.current !== w || !w.hasArea(l.to)) {
            s.fading = false;
            setFade(null);
            return;
          }
        }
        stopRickall(); // (a trip anywhere is the end of Total Rickall)
        if (DUEL_PLACES.has(l.to)) loadShots(); // (the bolts, ready before the fight's first F)
        // (out the other side, the keys he's holding still held: ./sim.js)
        arrive(s, l);
        tell({ type: 'enter', area: s.area });
        s.fading = false;
        if (l.kind === 'portal') {
          // the portal on this side, swirling open behind him
          const far = LINKS.find((x) => x.area === l.to && x.kind === 'portal' && x.to === l.area);
          api.current?.fx('portal', { at: far ? { x: far.x, z: far.z } : { x: l.arrive.x, z: l.arrive.z } });
          sound('portalHop');
          // (Rick's portal, to Blips and Chitz: the President's is a thing to do of its own)
          if (l.id === 'garage-portal') complete('portal');
        }
        if (l.id === 'garage-hatch') complete('basement');
        if (l.id === 'garage-oval') complete('oval');
        if (made) {
          complete(e.task);
          unlock(e.task);
        }
        if (s.escape?.area === l.area) s.escape = null;
        // (what he's used is for this visit, the place he's left settles, and a fight he walked out of is over)
        s.used = new Set();
        s.duel = null;
        setDuel(null);
        api.current?.act(l.area, 'calm');
        setFade(null);
      }, climb ? CLIMB_MS : FADE_MS);
    },
    [api, complete, unlock, later, stopRickall, planet, onLeave, tell, dialOpen, navigate, due, waiting, dropWaiting, keepUnsaid, loadShots],
  );
  const boardRef = useRef(null);
  const board = useCallback(() => {
    const s = sim.current;
    s.flying = true;
    s.landing = false;
    s.tookOff = false;
    s.fastT = 0;
    s.leftFrom = null;
    api.current?.fx('board');
    sound('boost');
    shipTalk('board');
  }, [api, shipTalk]);
  const touchDown = useCallback(() => {
    const s = sim.current;
    s.flying = false;
    s.landing = false;
    s.c = { ...s.c, y: CRUISER.hover, vy: 0, speed: 0, bank: 0, bankV: 0 };
    const out = exitCruiser(s.c, { motorcade: !doneRef.current.includes('president') });
    s.m = newMorty(out);
    s.yaw = behindYaw(out.face);
    s.pitch = PITCH;
    s.dragAt = -1e9;
    api.current?.fx('land');
    sound('powerDown');
    s.landedAt = s.t;
    s.leftFrom = { x: s.c.x, z: s.c.z };
    shipTalk('land');
  }, [api, shipTalk]);
  // a chase lost: a blink, and the cruiser's before the first ring again, still
  const chaseAgain = useCallback(() => {
    const s = sim.current;
    s.fading = true;
    setFade('door');
    later(() => {
      s.c = { ...s.c, ...chaseStart(s.chase), speed: 0, vy: 0, bank: 0, bankV: 0 };
      s.fading = false;
      setFade(null);
    }, FADE_MS);
  }, [later]);
  const [conversation, socialHint] = useCastConversation(gl === 'on' && inView && !open && !frozen && !list && !wardrobe && !dialing && !trial && !townMap && card == null && !menu?.open);
  const act = useCallback((action = 'talk') => {
    const s = sim.current;
    if (!api.current) return;
    // (mid-fade or setting down: E waits for it to end, ./presses.js)
    if (!canAct(s)) {
      s.presses.act.press();
      return;
    }
    rmFeedback('use', api.current, touchRef.current);
    audioContext();
    s.acted = true; // (an emote's over: he's doing something)
    // (in Total Rickall, E is a memory of whoever's in the sights)
    if (s.rickall) {
      tellRickall();
      return;
    }
    if (s.flying) {
      if (canLand(s.c, { motorcade: !doneRef.current.includes('president') })) {
        // straight down from here: no drift into a roof's edge on the way
        s.landing = true;
        s.landT = 0;
        s.c = { ...s.c, speed: 0 };
      } else {
        say({ kind: 'note', bad: true, text: CANT_LAND });
        shipTalk('refuse');
      }
      return;
    }
    const n = s.near;
    if (!n) return;
    if (n.kind === 'link') go(n.link);
    else if (n.kind === 'cruiser') board();
    else if (n.spot?.kind === 'rickall') startRickall();
    else if (n.spot?.kind === 'trial') {
      // (from the first room, however the last go ended)
      s.keys.clear();
      if (trialRef.current.state !== 'on') retryRooms(trialRef.current);
      setTrial({ ...trialRef.current });
    }
    else if (PLACES[n.id]) {
      s.keys.clear();
      openPlace(n.id);
    } else if (n.id === 'chair') {
      // sat in the chair, the helmet on: the memories, one after another, till
      // he gets up (E again: the next one)
      s.keys.clear();
      if (s.mind) playMemory(s.mind.i + 1);
      else {
        s.mind = { x: s.m.x, z: s.m.z, i: 0, next: 0 };
        playMemory(0);
      }
    } else if (n.id === 'dial') {
      if (!tell({ type: 'use', id: 'dial' }).some((o) => o.type === 'end')) openDial(); // (the press that ends the story puts the gun back: Rick's last line read in the clear, not under the dial)
    } else if (n.id === 'pond') {
      // a stone picked up, or thrown (the street's: ./town/skip.js)
      api.current?.act('street', 'skip');
    }
    else if (SAY[n.id]) {
      // (a place's clock starts only once what comes first is done: the
      // scanner finds nothing on him till he's taken the seeds)
      const who = PEOPLE.find((p) => p.id === (TALK_TO[n.id] ?? n.id) && p.area === s.area);
      if (who) {
        const reply = conversation.respond(s.area + '/' + who.id, action, s.t);
        if (reply) {
          say({ kind: 'say', who: SAY[n.id].who, text: reply });
          s.talk = { id: who.id, n: ++s.talkN, hold: lineHold(reply), x: who.x, z: who.z, at: s.t, area: s.area };
          return;
        }
      }
      const e = ESCAPES[n.id];
      const early = e?.after && !s.used?.has(e.after);
      const line = early ? e.before : SAY[n.id];
      // (a jump into a freeze's vat that'll be caught says nothing of its own: the catch is what's said)
      if (!(FREEZE_SPOTS.has(n.id) && api.current?.act(s.area, 'freeze-takes') === false)) say({ kind: 'say', ...line });
      // (Rick says Blips and Chitz is through the portal: where it goes now, once that's read)
      const aside = !early && rickAside(n.id, portalTarget(dialRef.current, dialOpen));
      if (aside) say({ kind: 'note', text: aside }, { after: true });
      (s.used ??= new Set()).add(n.id);
      // someone to talk to: their head turns to him and their hands go while
      // the line plays (state.talk), his head on them; a wave from him first,
      // unless they're after him
      if (who) {
        s.talkN += 1;
        s.talk = { id: who.id, n: s.talkN, hold: lineHold(line?.text), x: who.x, z: who.z, at: s.t, area: s.area };
        if (!who.ai?.hunt && !n.spot?.anim) api.current?.play('wave', { layer: 'upper' });
        tell({ type: 'talk', who: who.id });
      }
      if (!early && n.spot?.anim) api.current?.play(n.spot.anim, n.spot.anim === 'dance' ? { loop: false, hold: 0.2 } : {});
      if (!early && ACTS[n.id]) api.current?.act(...ACTS[n.id]);
      // the siren, the scanner, the toast: the clock starts for the portal home
      if (e && !early && !s.escape) {
        s.escape = { ...e, at: s.t };
        sound('siren');
      }
      // (done once they've had their say: the President gets in his car then; what's told of it waits till a long one's read)
      if (TALK_DONE[n.id]) later(() => complete(TALK_DONE[n.id]), TALK_MS);
      // a missing-cat poster read: kept, and the last of them is the thing done
      if (POSTER_IDS.has(n.id) && !postersRead().includes(n.id)) {
        const read = [...postersRead(), n.id];
        local.set(POSTERS_READ, read);
        // (at once: what's told of it waits behind the poster's own line, and a page left now can't lose it)
        if (POSTER_IDS.size === read.length) complete('posters');
        else say({ kind: 'note', text: `${read.length} of ${POSTER_IDS.size} posters read` }, { after: true });
      }
      if (COLLECT[n.id] && COLLECT[n.id].spots.every((id) => s.used.has(id))) {
        const c = COLLECT[n.id];
        // (the last one found: the place is told, and either it's done or the clock starts)
        api.current?.act(c.area, 'collected');
        if (c.escape) {
          if (!s.escape) s.escape = { area: c.area, task: c.task, s: c.escape.s, at: s.t };
          sound('siren');
        } else if (!c.start) later(() => complete(c.task), TALK_MS);
      }
      if (TALK_UNLOCK[n.id]) later(() => unlock(TALK_UNLOCK[n.id]), TALK_MS);
    }
  }, [api, go, board, openPlace, openDial, say, complete, unlock, playMemory, shipTalk, later, startRickall, tellRickall, tell, dialOpen, conversation]);
  // what a place's people do to Morty (stage.js's NPC behaviour, through the
  // render state's emit): caught, he's put back at the way in with what the
  // catcher said, and the place settles; a bark is a line said in passing
  const npc = useCallback(
    (name, e) => {
      const s = sim.current;
      if (!newsHeard(name, s, e)) return; // (a win's heard through a fade: ./news.js)
      // (what each meeting was, to the one in it; and the lines remembered from earlier visits)
      const memory = castVisit.current.memory;
      if (name === 'caught') e = { ...e, text: caughtLine(e, recalled(e), memory) };
      else if (name === 'spotted') e = { ...e, text: spottedLine(e, recalled(e), memory) };
      else if (name === 'bark') e = { ...e, text: barkLine(e, recalled(e), memory) ?? e.text };
      remember(name, e);
      // (what the places' people said, for the browser checks: one line shows at a time)
      if (import.meta.env.DEV && e.text && ['caught', 'spotted', 'bark'].includes(name)) (window.__C137_SAID__ ??= []).push({ name, area: e.area, who: e.who, text: e.text });
      if (name === 'caught') {
        const d = destinationById(e.area);
        if (!d) return;
        stopVoiced(); // (a line still being said, the vat's say, is cut: the catch is what's said)
        say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text ?? d.caught ?? 'Caught.' });
        sound('grab');
        api.current?.shake?.(0.3); // (the Citadel's caught, the same grab)
        api.current?.play('scared', { hold: 0.4, layer: 'auto' });
        // a blink, and he's back at the way in
        s.fading = true;
        setFade('door');
        later(() => {
          s.m = newMorty(d.arrive);
          s.yaw = behindYaw(d.arrive.face);
          s.pitch = PITCH;
          s.dragAt = -1e9;
          s.used = new Set();
          s.escape = null;
          s.fading = false;
          api.current?.act(e.area, 'calm');
          setFade(null);
        }, FADE_MS);
      } else if (name === 'bark') {
        if (conversation.respond(e.area + '/' + e.who, 'talk', s.t)) return;
        if (s.t - (s.barkAt ?? -1e9) < 6) return;
        // (nor over what someone's saying to him while it's still being said,
        // nor over a line on the toast still being read: an episode's closing one)
        if (s.talk && s.talk.area === s.area && s.t - s.talk.at < s.talk.hold) return;
        if (reading()) return;
        s.barkAt = s.t;
        say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text });
      } else if (name === 'miss') sound('ouch');
      else if (name === 'won') e.again && won(e.area);
      else if (name === 'note') {
        // what the street's stone said as it landed, and Morty's throw (`after`: behind the line that's up, a duellist who didn't load)
        say({ kind: 'note', text: e.text, bad: e.bad }, { after: e.after });
        if (e.sound) sound(e.sound);
      } else if (name === 'throw') api.current?.play('wave', { layer: 'upper' });
      else if (name === 'done') {
        complete(e.task);
        if (e.unlock) unlock(e.unlock); // (a game whose win is an achievement: the vat's)
      }
      else if (name === 'spotted') {
        // someone's seen him: a word and a sound, not too often
        if (s.t - (s.spottedAt ?? -1e9) < 8) return;
        s.spottedAt = s.t;
        sound('alarm');
        say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text ?? 'They’ve seen you.' });
      } else if (name === 'duel') {
        // the fight's on: the hearts show, and F fires (its bolts loaded now)
        loadShots();
        s.duel = { who: e.who, name: e.name ?? null, hp: e.hp, max: e.max, mortyHp: e.mortyHp, mortyMax: e.mortyMax };
        setDuel({ ...s.duel });
        sound('zap');
      } else if (name === 'strike') {
        s.duel = { who: e.who, name: e.name ?? null, hp: e.hp, max: e.max, mortyHp: e.mortyHp, mortyMax: e.mortyMax };
        setDuel({ ...s.duel });
        sound('thud');
        if (e.beaten) {
          // beaten: he goes down, and comes round at the way in; the fight's off till the next try
          api.current?.play('fall', { hold: 1.2 });
          say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text ?? 'Beaten.' });
          const d = destinationById(e.area);
          s.fading = true;
          later(() => {
            setFade('door');
            later(() => {
              if (d) {
                s.m = newMorty(d.arrive);
                s.yaw = behindYaw(d.arrive.face);
                s.pitch = PITCH;
                s.dragAt = -1e9;
              }
              s.used = new Set();
              s.escape = null;
              s.duel = null;
              setDuel(null);
              s.fading = false;
              api.current?.act(e.area, 'calm');
              setFade(null);
            }, FADE_MS);
          }, 1400);
        } else api.current?.play('hit', { layer: 'auto' });
      }
    },
    [api, say, reading, complete, unlock, later, loadShots, won, conversation, remember],
  );
  boardRef.current = board;
  // Morty's shot in a duel (F): a bolt at the hunter if he's in the cone
  // (the place says where), else along his facing; the arena's walls stop
  // it, and landDuel hears what it did if it gets to him. Outside one, the Pause Pellet (./pellet.js)
  const pelletUsed = useRef(false);
  const fire = useCallback(() => {
    const s = sim.current;
    const p = flickPellet(s, { perks: perksOf(owns), used: pelletUsed.current, act: (...a) => api.current?.act(...a) });
    if (p) (pelletUsed.current = true), sound('zap'), say({ kind: 'note', text: p.text });
    if (!s?.duel || s.fading || !shots.current) return;
    // (too soon after the last: it fires as the gap ends, ./presses.js)
    if (!canFire(s)) {
      s.presses.fire.press();
      return;
    }
    s.firedAt = s.t;
    s.acted = true;
    // (his arm comes up with the shot; his feet keep doing what they were)
    api.current?.play('shoot', { hold: 0, layer: 'upper' });
    sound('zap');
    const r = api.current?.act(s.area, 'fire', { x: s.m.x, z: s.m.z, face: s.m.face });
    shots.current.shots.duel({ m: s.m, at: r?.at ?? null });
  }, [api, shots, owns, say]);
  const landDuel = useCallback(
    (r) => {
      const s = sim.current;
      if (!r || !s?.duel) return;
      s.duel = { ...s.duel, hp: r.hp, max: r.max };
      setDuel({ ...s.duel });
      if (r.down) {
        remember('won', { area: s.area, who: r.who });
        sound('splat');
        earn('duel');
        // (his line first, the thing done waiting behind it till it's read)
        if (r.won) say({ kind: 'say', ...r.won });
        if (r.task) complete(r.task);
        later(() => {
          s.duel = null;
          setDuel(null);
        }, 2500);
      }
    },
    [complete, say, later, earn, remember],
  );
  // V, or its chip: out of Morty's eyes (from the cruiser's seat) and back
  // (lib/viewMode; the scene blends the camera and stops drawing him). A
  // fight is fought from behind him, so there the key waits.
  const [first, setFirst] = useState(false);
  const turnView = useCallback(() => {
    const s = sim.current;
    if (!s || s.duel || s.rickall) return;
    s.first = !s.first;
    setFirst(s.first);
    say({ kind: 'note', text: (s.flying ? SEAT_WORDS : VIEW_WORDS)[s.first ? 'first' : 'third'] });
  }, [say]);
  // Q, or right on the pad: the next thing in reach (rules.js's nextTarget)
  const cycle = useCallback(() => {
    const s = sim.current;
    const next = nextTarget(s.targets ?? [], s.near ? `${s.near.kind}:${s.near.id}` : null);
    if (next) s.picked = next;
  }, []);
  const { padEmote, padWardrobe } = usePadHands({ sim, wheel, strike, onHangar, setWardrobe });
  const fns = useRef({});
  fns.current = { act, cycle, emote: padEmote, wardrobe: padWardrobe, go, shoot: shootRickall, landRickall, stop: stopRickall, start: startRickall, end: endRickall, npc, fire, landDuel, gun: openDial, view: turnView };

  // ── the world: made by the runtime, kept while something's open over it ──
  const status = view.status;
  const made = view.world.current;
  // (the runtime's status is the last world's until this one's mount
  // reports: a world that failed before, then Retry, read as failed again)
  const heard = useRef(false);
  if (status === 'loading' || status === 'ready' || status === 'on') heard.current = true;
  useEffect(() => {
    if (!heard.current) return;
    if (status === 'failed' || status === 'slow') setGl('failed');
    else if (status === 'lost') setGl('lost');
  }, [status, setGl]);
  useEffect(() => {
    const a = made?.api;
    // (only the runtime's current world, and this page's: a planet changed to
    // is still drawing as the old one this render, which the mount lets go)
    const rt = view.rt;
    if (!a || status !== 'on' || api.current === a || rt?.current?.world !== made || rt.current.module !== rmWorldModule(planet)) return;
    api.current = a;
    a.tune?.([...pressGroups(sim.current.press), ...moveGroups()]); // (behind ?debug: the feel's numbers, the jump's and Morty's feet's, ./move.js)
    a.act?.('arcade', 'setBoard', readBest());
    a.setLooks?.(looksRef.current); // (a look picked while it loaded)
    a.setDial?.(dialRef.current); // (the garage portal's place, fetched as he nears it)
    if (import.meta.env.DEV) installDevHook({ a, s: sim.current, api, fns, complete, boardRef, fightRef, shots, rkRules, dialRef, dialOpen });
    // a planet's portal, opened behind him as the world was made (./module.js)
    if (planet) sound('portalHop');
    setGl('on');
  }, [made, status, api, setGl, complete, planet, view.rt, dialOpen, rkRules, shots]);
  // (another landing: its own world, loading until it's up)
  useEffect(
    () => () => {
      api.current = null;
      setGl((g) => (g === 'on' ? 'loading' : g));
    },
    [api, setGl, planet],
  );

  // keys and the frame loop only while the world's on screen and nothing's
  // open over it (closing the effect lets go of every key held)
  const live = gl === 'on' && inView && !open && !frozen;
  const hasHangar = Boolean(onHangar);
  // (and seen, not in a hidden tab: the visit's card and what a page left unsaid, as the Citadel waits for its own)
  const showing = usePageVisible();
  useEffect(() => {
    if (live && showing) onLive();
  }, [live, showing, onLive]);
  useEffect(() => {
    if (!live) return undefined;
    const s = sim.current;
    const { down, up, blur, aim } = rmKeys({ s, wardrobeRef, hasHangar, setWardrobe, wheel, strike, planet, fns, toggleLock, listRef, playPowerRef, fightRef, closeList, setList, setTownMap, cardRef, menuRef, canvas });
    window.addEventListener('pointermove', aim);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      window.removeEventListener('pointermove', aim);
      wheel.current.cancel();
      s.keys.clear();
      s.firing = false; // (F let go while something's over the world isn't heard)
    };
  }, [live, closeList, strike, planet, toggleLock, canvas, hasHangar]);

  // ── every frame (the runtime's: the module's draw runs it while live) ──
  const tick = (ms) => {
    const a = api.current;
    if (!a || a.lost) return;
    const s = sim.current;
    // the world waits while the list of things to do, the wardrobe, the dial
    // or an episode's card is open over it: no clock runs (an escape's, a
    // game's, the chase's), no hunter moves and nor does he, and the scene
    // draws it once and then not again till it differs (./rest.js)
    const held = Boolean(listRef.current || wardrobeRef.current || overRef.current || dialPadRef.current || townMap || cardRef.current != null);
    const dt0 = held ? 0 : Math.min(DT_CAP, ms / 1000);
    const dt = dt0 * (api.current?.timeScale ? api.current.timeScale(dt0) : 1); // (a hitstop slows the sim: lib/three/feel.js)
    s.t += dt;
    const k = s.keys;
    const raw = arrival ? null : sampleRmPad(s, readPad(), { blocked: wardrobeRef.current || overRef.current || townMap || menu?.open, card: cardRef.current != null, list: Boolean(listRef.current), dial: dialPadRef.current });
    const before = s.padBefore;
    s.padBefore = raw ?? {};
    // (the wardrobe or a place open over him: the pad's for it; the dial's, it's the dial's keys: ./dimensions/dialKey.js)
    const worldPad = dialPadRef.current ? null : raw;
    const available = !held && !overRef.current && !s.fading && !s.flying && !s.rickall && !s.duel && !dialPadRef.current && !wheel.current.open;
    const pad = residentPad({ worldPad, available, scene: a, s, done: doneRef.current, conversation, act: fns.current.act, say });
    if (dialPadRef.current) for (const key of dialPad(raw, before)) window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    // (./padActs.js: A uses, X jumps, Y and B the list, in a fight RT fires and LT locks on, any press shuts a card)
    for (const a of padActs(pad, before, { card: cardRef.current != null, list: Boolean(listRef.current), duel: Boolean(s.duel), rickall: Boolean(s.rickall), flying: Boolean(s.flying) })) {
      if (a === 'jump') {
        s.jump = true;
        s.press.press();
      } else ({ closeCard, act: () => fns.current.act(), cycle: () => fns.current.cycle(), view: () => fns.current.view(), gun: () => !planet && fns.current.gun(), emote: () => fns.current.emote(), wardrobe: () => fns.current.wardrobe(), power1: () => playPowerRef.current('primary'), power2: () => playPowerRef.current('ultimate'), weapon: () => fightRef.current?.cycle(1), shoot: () => fns.current.shoot(), fire: () => fns.current.fire(), lock: toggleLock, openList: () => setList(true), closeList })[a]();
    }
    s.padFiring = !held && padFiring(pad, { flying: Boolean(s.flying) });
    stepPresses(s, dt, { act: () => fns.current.act(), fire: () => fns.current.fire() });

    // the emote wheel's look, when it changes; Morty's emote, over once its
    // clip is, once he walks off (but for a wave), or once he does anything
    const wq = wheel.current.tick(s.t);
    const wk = wq.open ? `open|${wq.hover}` : '';
    if (wk !== wheelKey.current) {
      wheelKey.current = wk;
      setWheelUi(wq.open ? { hover: wq.hover } : null);
    }
    s.emote = keepEmote(s.emote, s.t, { moving: (s.m.speed ?? 0) > 0.4, acted: s.acted || s.jump || s.flying || s.fading });
    s.acted = false;
    // out of his eyes (V) the lift is his look, up as well as down; back
    // behind him (the key, a fight's begun, or he's in the cruiser, whose
    // seat looks along its nose) it's the walking camera's again
    const eyes = Boolean(s.first) && !s.duel && !s.rickall && !s.flying;
    if (s.eyes && !eyes) s.pitch = Math.max(LIFT.low, s.pitch);
    s.eyes = eyes;

    if (s.flying) {
      let throttle = (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0) - s.stick.y;
      let steer = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0) - s.stick.x;
      let lift = (k.has('space') || k.has('rise') ? 1 : 0) - (k.has('run') || k.has('sink') ? 1 : 0) + s.lift;
      if (pad) {
        throttle += (pad.rt ? 1 : 0) - (pad.lt ? 1 : 0) - pad.ly;
        steer -= pad.lx;
        lift += (pad.rb ? 1 : 0) - (pad.lb ? 1 : 0) - pad.ry;
      }
      if (s.landing) throttle = steer = lift = 0;
      // (the deflectors gone: its engines out a while, and it sinks)
      if (fightRef.current?.grounded(s.t)) {
        throttle = steer = 0;
        lift = -1;
      }
      s.c = stepCruiser(s.c, { throttle: clamp1(throttle), steer: clamp1(steer), lift: clamp1(lift) }, dt, fittedRef.current);
      // a bump (the edge, a roof, the ground) knocks as hard as the speed it
      // took, by the hit law, with its shake; a set-down sinks onto its
      // hover height on purpose and isn't one
      if (s.c.bump > 0 && !s.landing) api.current?.hit?.(s.c.bump * 20, [s.c.x, s.c.y, s.c.z]);
      if (Math.abs(throttle) + Math.abs(steer) + Math.abs(lift) > 0.1) s.moved = true;
      // set down: it sinks to its hover height, quicker the higher it is; if
      // the ground under it isn't open after all (or it takes too long), it
      // stays up and the controls come back
      if (s.landing) {
        s.landT += dt;
        if (floorAt(s.c.x, s.c.z) > CRUISER.hover + 0.01 || !inArea('street', s.c.x, s.c.z) || s.landT > 6) {
          s.landing = false;
          say({ kind: 'note', bad: true, text: CANT_LAND });
          shipTalk('refuse');
        } else {
          s.c.y = Math.max(CRUISER.hover, s.c.y - Math.max(4, (s.c.y - CRUISER.hover) * 2.6) * dt);
          s.c.vy = -2;
          if (s.c.y <= CRUISER.hover + 0.01) touchDown();
        }
      }
      // the cruiser has something to say: up, fast, at the ceiling, the Federation behind
      if (s.flying && !s.landing) {
        if (!s.tookOff && s.c.y > CRUISER.hover + 2) {
          s.tookOff = true;
          shipTalk('takeoff');
        }
        s.fastT = Math.abs(s.c.speed) > fittedRef.current.top * 0.85 ? s.fastT + dt : 0;
        if (s.fastT > 1.2) shipTalk('fast');
        if (s.c.y > CRUISER.ceiling - 0.5) shipTalk('ceiling');
        if (onTail(s.fed, s.c)) shipTalk('tail');
      }
    } else {
      const { fwd, side, run } = footInput(k, s.stick, pad, s.fading);
      // (the right stick, bent by its curve: yaw, and pitch within the lift's reach)
      if (pad?.rx || pad?.ry) {
        s.yaw -= stickCurve(pad.rx) * dt * STICK.yaw;
        s.pitch = Math.max(s.eyes ? LIFT.eyes : LIFT.low, Math.min(LIFT.high, s.pitch + stickCurve(pad.ry) * dt * STICK.pitch));
        s.dragAt = s.t;
      }
      const mv = cameraMove(s.yaw, clamp1(fwd), clamp1(side));
      // (a press made while the screen's fading is let go: he's being put somewhere else)
      if (s.fading) s.press.reset();
      const around = s.area === 'street' ? { cruiser: { x: s.c.x, z: s.c.z }, motorcade: !doneRef.current.includes('president') } : s.rickall?.game ? { crowd: crowdOf(s.rickall) } : {};
      // (and whoever's walking about there: into them, not through them)
      s.m = stepMorty(s.m, { x: mv.x, z: mv.z, run }, dt, s.area, { ...around, people: api.current?.act?.(s.area, 'people'), press: s.press });
      if (!s.m.air && !s.fading) footsteps(s, (s.m.speed ?? 0) * dt);
      s.jump = false;
      // a landing harder than his own jump's (off a roof, a counter, the
      // stoop): a knock by the hit law, and the shake it says. His own jump
      // lands at 5.4 m/s, under the 6 that starts it, so a hop is quiet.
      if (s.m.land > 6) api.current?.hit?.((s.m.land - 6) * 20, [s.m.x, s.m.y, s.m.z]);
      if (Math.hypot(mv.x, mv.z) > 0.1) s.moved = true;
      // in Total Rickall, stood still, he turns to face the way he's aiming
      if (s.rickall?.game && s.m.speed < 0.5) {
        const d = Math.atan2(Math.cos(s.yaw), -Math.sin(s.yaw)) - s.m.face;
        s.m.face += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 10);
      }
      // out over the open hatch: down it
      const drop = s.fading ? null : dropAt(s.area, s.m.x, s.m.z, s.m.y);
      if (drop) go(drop);
      // up out of the Mind Blowers chair: the memories stop; sat, they go on
      if (s.mind && (s.area !== 'mindblowers' || Math.hypot(s.m.x - s.mind.x, s.m.z - s.mind.z) > CHAIR_R)) {
        s.mind = null;
        setMemory(null);
      } else if (s.mind && s.t > s.mind.next) playMemory(s.mind.i + 1);
      // the cruiser, parked: a word as he walks off, a hello as he comes back, and now and then a thought
      if (s.area === 'street') {
        const d = Math.hypot(s.m.x - s.c.x, s.m.z - s.c.z);
        if (s.leftFrom && d > 7) {
          s.leftFrom = null;
          shipTalk('leave');
        } else if (d < 4.5 && s.t - s.landedAt > 12 && s.t > 6) shipTalk('hello');
        else if (d < 14 && s.t > 30) shipTalk('idle');
      }
      // the camera drifts round behind him as he walks, unless it's just been
      // turned (out of his eyes it's his look, and stays where he puts it)
      if (!s.eyes && s.m.speed > 0.5 && s.t - s.dragAt > 1.4) {
        const d = behindYaw(s.m.face) - s.yaw;
        s.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 1.6);
        s.pitch += (PITCH - s.pitch) * Math.min(1, dt * 0.8);
      }
    }

    // what he's next to: a door, then a thing to touch, then the cruiser; or, flying, somewhere to land
    let near = null;
    const motorcade = !doneRef.current.includes('president');
    s.motorcade = motorcade;
    if (s.flying) near = !s.landing && canLand(s.c, { motorcade }) ? 'land' : null;
    else if (!s.fading && !s.rickall) {
      // (the best of what's in reach, by distance and facing, or the one Q or the pad's right went to: rules.js's targets)
      s.targets = targets(s.area, s.m, doneRef.current, (id) => PICKS.has(id) && s.used?.has(id));
      if (s.picked && !s.targets.includes(s.picked)) s.picked = null;
      near = s.picked ?? s.targets[0] ?? (s.area === 'street' && Math.hypot(s.m.x - s.c.x, s.m.z - s.c.z) < BOARD_R ? 'cruiser' : null);
    } else s.targets = [];
    s.near = near ? PROMPT[near] : null;
    s.view.link = s.near?.kind === 'link' ? s.near.id : null;
    s.view.hotspot = s.near?.kind === 'spot' ? s.near.id : null;
    // the Federation's patrol ship, round its loop or on the cruiser's tail (kept off a while once shaken)
    s.fed = stepFedShip(s.fed, s.c, s.flying && !shaken(s.chase), dt, fightRef.current?.ring() ?? null);
    // the fight over the street: the cruiser's guns (held F), the patrol's
    // laser, the deflectors, and the cluster that shows them
    const fight = planet ? null : fightRef.current;
    let fightHits = null;
    if (fight) {
      let hurt = 0;
      if ((s.firing || s.padFiring) && s.flying) fight.fire(s.t, s.c, s.fed, cruiser?.cadence ?? 1);
      for (const e of fight.step(dt, s.t, { cruiser: s.c, at: s.fed, flying: s.flying, stats: cruiser })) {
        if (e.type === 'hit') (fightHits ??= []).push(e.at);
        else if (e.type === 'down') {
          earn('patrol');
          rmFeedback('down', api.current, touchRef.current);
          say({ kind: 'say', who: 'Rick', text: FIGHT_SAYS.down });
        } else if (e.type === 'provoked') say({ kind: 'say', who: 'Rick', text: FIGHT_SAYS.provoked });
        else if (e.type === 'grounded') say({ kind: 'note', bad: true, text: FIGHT_SAYS.grounded });
        else if (e.type === 'hurt') {
          hurt += 1;
          rmFeedback('hit', api.current, touchRef.current);
        }
      }
      s.fed.down = fight.patrol.mode === 'down';
      // the cruiser's chase through the rings, on the patrol's hits (./games/chase.js)
      s.chase = stepChase(s.chase, { at: s.c, flying: s.flying && !s.landing, hit: hurt, down: s.fed.down, grounded: fight.grounded(s.t) }, dt);
      for (const e of s.chase.events) if (e.type === 'ring' && e.n > 0) rmFeedback('ring', api.current, touchRef.current);
      if (s.chase.events.length) chaseCalls(s.chase.events, { fight, now: s.t, ship: shipTalk, note: (text) => say({ kind: 'note', bad: true, text }), complete, tell, again: chaseAgain, keep: keepBest });
      vitals.value = fight.shield;
      vitals.low = fight.shield < 25;
      cluster.place(clusterRef.current, { on: s.flying, vitals, arms: fight.view() });
      fight.placeTiles(powersRef.current, s.flying, s.denied ?? null, performance.now());
    }
    // the clock of a place left in a hurry, for the HUD (whole seconds, so it rarely redraws)
    const left = s.escape && s.area === s.escape.area ? Math.max(0, Math.ceil(s.escape.s - (s.t - s.escape.at))) : null;
    if (left !== clockRef.current) {
      // (its last ten seconds tick, and it's heard running out)
      if (left != null && left <= 10) sound(left === 0 ? 'timeUp' : 'tick');
      clockRef.current = left;
      setClock(left);
    }
    // (out of time before its task's done: the run's lost, as a catch is: back
    // at the way in, the place settled, and a fresh go from the start)
    if (s.escape && left === 0) {
      const late = !doneRef.current.includes(s.escape.task) && !s.fading;
      const area = s.escape.area;
      s.escape = null;
      if (late) fns.current.npc?.('caught', { area, who: null, text: LATE });
    }
    // what the cruiser was about to say when it'd only just spoken
    if (s.shipNext) {
      if (s.t > s.shipNext.until || s.area !== 'street') s.shipNext = null;
      else shipTalk(s.shipNext.event);
    }

    // others online: where you are to them (on foot, in the street or a room:
    // only those in the same one see you), and where they are
    const tv = trav.ref.current;
    // (and what he's doing: his emote, and how he moves, for their figure of him)
    const turn = s.lastFace == null ? 0 : Math.atan2(Math.sin(s.m.face - s.lastFace), Math.cos(s.m.face - s.lastFace)) / Math.max(dt, 1e-3);
    s.lastFace = s.m.face;
    tv?.pose(s.m, { inside: Boolean(s.flying), area: s.area, emote: s.flying ? null : emotePacket(s.emote, s.t), move: s.flying ? null : { speed: s.m.speed ?? 0, side: 0, turn } });

    // Total Rickall: off, if he's somehow out of the house; the clock; the
    // line the camera's put on, how far back along it, and who's too close
    // to it to be seen; and who's in the sights along it
    // the lock-on: on by itself near a duel's hunter on touch; the camera (or
    // Morty, in a duel) kept on who it's on
    lockOn.current ??= createLockOn({ coarse: touchRef.current });
    const hunter = s.duel ? ((a.act(s.area, 'bodies') || [])[0] ?? null) : null;
    stepRmLockOn(lockOn.current, s, dt, { R: rkRules.current, hunter });
    if (lockOn.current.on !== s.lockShown) {
      s.lockShown = lockOn.current.on;
      setLocked(s.lockShown);
    }

    let sightLine = null;
    if (s.rickall && (s.area !== 'house' || s.flying)) fns.current.stop();
    const run = s.rickall;
    if (run?.game) {
      const R = rkRules.current;
      if (run.phase === 'on' && R.stepRickall(run.game, dt)) fns.current.end(run);
      sightLine = R.sight(s.m, s.yaw, s.pitch);
      const v = R.view(run.game, sightLine);
      sightLine.back = v.back;
      run.hide = v.hide;
      run.aim = run.phase === 'on' ? R.aimAt(run.game, sightLine) : null;
      if (run.told && (performance.now() - run.told.at > RECALL_MS || run.game.shot.includes(run.told.id))) run.told = null;
    }

    // Morty's bolts in flight (./rmShots.js): the room's solids, the crowd
    // and a duel's hunter as bodies; where each ends, and what it did
    const sh = shots.current;
    let boltHits = null;
    if (sh && sh.area !== s.area) {
      sh.shots.clear();
      sh.area = s.area;
    }
    if (sh?.shots.live().length) {
      const bodies = [...(run?.game ? sh.mod.rickallBodies(run.game, run.hide) : []), ...((s.duel && a.act(s.area, 'bodies')) || [])];
      for (const e of sh.shots.step(dt, { solids: sh.mod.roomSolids(s.area), bodies })) {
        if (e.type === 'hit' || e.type === 'solid') (boltHits ??= []).push(e.at);
        if (e.type !== 'hit') continue;
        if (e.bolt.tag === 'rickall') fns.current.landRickall(e.body.ref.id);
        else if (e.body.ref === 'duel') fns.current.landDuel(a.act(s.area, 'hit', e.body.id));
      }
    }

    s.emit ??= (name, e) => s.events.push([name, e]);
    try {
      a.render(
        {
          area: s.area,
          held,
          morty: s.m,
          flying: s.flying,
          cruiser: s.c,
          camYaw: s.yaw,
          camPitch: s.pitch,
          first: s.first && !s.duel,
          near: s.view,
          done: doneRef.current,
          fed: s.fed,
          chase: s.chase,
          travellers: tv ? tv.list() : null,
          sight: sightLine,
          rickall: run?.game ? { game: run.game, aim: run.aim, hide: run.hide } : null,
          fading: s.fading,
          emit: s.emit,
          perks: perksOf(owns),
          // (Morty's word to someone, while it plays, in the area he said it in; his emote)
          talk: s.talk && s.talk.area === s.area && s.t - s.talk.at < s.talk.hold ? s.talk : null,
          emote: readEmote(s, s.t),
          bolts: s.flying && fight ? fight.live() : sh ? sh.shots.live() : null,
          boltHits: fightHits ?? boltHits,
        },
        ms,
      );
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      api.current = null;
      setGl('failed'); // (the world goes with it: useWorld lets it go)
      return;
    }

    // what the place's people did this frame (stage.js's NPC behaviour)
    if (s.events.length) {
      const evs = s.events.splice(0);
      for (const [name, e] of evs) fns.current.npc?.(name, e);
    }

    // its HUD, when what it shows changes, and the memory card over whoever it's about (./useRickall.js)
    showRickall(run, a, canvas.current, [brand.current, map.current?.parentElement]);

    // the HUD, when what it shows changes
    const room = s.flying ? null : roomAt(s.area, s.m.x, s.m.z);
    // (and, at a game's thing, its game as the prompt reads it: a look over, then a take, ./planetMode.js)
    const play = playOf(s.near, (area, name) => api.current?.act(area, name));
    showFlight(s, altRef.current, kmhRef.current); // (./hands.js)
    const shown = !s.fading && Boolean(a.hasArea?.(s.area)) && (a.loading?.() ?? 0) === 0; // (the world behind an episode's card: its clock waits for it, ../adventure/hud.js)
    const key = `${s.area}|${room}|${s.flying}|${s.landing}|${near}|${s.moved}|${relabel(s.near, { done: doneRef.current, ...play })?.verb}|${s.meterKind}|${(s.targets?.length ?? 0) > 1}|${shown}`;
    if (key !== hudKey.current) {
      hudKey.current = key;
      s.hudSets = (s.hudSets ?? 0) + 1; // (how often the HUD's rendered: __C137__.sim.hudSets)
      setHud({ area: s.area, room, flying: s.flying, landing: s.landing, near, moved: s.moved, play, meter: s.meterKind, more: (s.targets?.length ?? 0) > 1, shown });
    }
    if (++s.frame % 3 === 0) {
      // the place's people, for the map (stage.js's NPC layer says where they are)
      s.npcs = api.current?.act(s.area, 'npcs') ?? null;
      // (the Mega Seed rush's seeds still out, for the map)
      s.seeds = s.area === 'street' ? (api.current?.act('street', 'seedsLeft') ?? null) : null;
      // (kept on the sim, where the checks read it)
      s.goal = goalOf(markRef.current, s, planet, (area, name) => api.current?.act(area, name), doneRef.current, planet ? null : dialRef.current) ?? (s.flying && !planet ? chaseGoal(s.chase) : null);
      drawMap(map.current, s, s.goal, s.t, doneRef.current);
      // (and a place's game, its meter: ./dimensions/stage.js's `meter`)
      const charge = api.current?.act(s.area, 'meter') ?? METER_OFF;
      s.meterKind = charge.kind ?? null; // (the street's two: the HUD names its meter by it)
      chargeMeter.place(chargeRef.current, { on: charge.on, vitals: charge.vitals, arms: null });
      if (chargeLine.current) chargeLine.current.textContent = charge.line;
      // (and the cruiser's chase, its hits left)
      const run = chaseReadout(s.flying ? s.chase : null);
      chaseMeter.place(chaseRef.current, { on: run.on, vitals: run.vitals, arms: null });
      if (chaseLine.current) chaseLine.current.textContent = run.line;
    }
  };
  const tickRef = useRef(tick);
  tickRef.current = tick;
  useGroundFrame(frame, tickRef, view.rt, live, gl === 'on' && arrival);

  // something open over the world: let go of the stick and the up and down buttons
  useEffect(() => {
    if (!open) return;
    const s = sim.current;
    s.stick = { x: 0, y: 0 };
    s.lift = 0;
    // (the kit's stick, in RmHud: its knob back to the middle)
    const knob = canvas.current?.parentElement?.querySelector('.hud-stick');
    knob?.style.removeProperty('--sx');
    knob?.style.removeProperty('--sy');
  }, [open, canvas]);

  // ── the pointer, the touch stick, jump and lift (./hands.js) ──
  const { onPointer, onStick, onStickStart, onJump, onLift } = useRmHands({ sim, canvas, looker, fns, frozen, setLooking });

  // (the garage portal says where it's dialled; a planet's own portal is the way back to space; a game's thing what its press does now)
  const here = relabel(hud.near ? PROMPT[hud.near] : null, { planet, portal: planet ? null : portalName(portalTarget(dialRef.current, dialOpen)), bench: !planet && markRef.current?.id === 'dial', done, ...hud.play });
  const placeName = hud.flying ? 'Over the Smiths’ street' : (hud.room ?? AREA_NAME[hud.area]);
  return (
    <div ref={box} className="rm-world-stage" data-touch={touch || undefined} data-flying={hud.flying || undefined} data-area={hud.area}>
      <WorldHost
        world={view}
        className="rm-world-canvas"
        data-on={gl === 'on' || undefined}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onPointerUp={onPointer}
        onPointerCancel={onPointer}
        onLostPointerCapture={onPointer}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div className="rm-fade" data-on={fade || undefined} data-kind={fade ?? undefined} aria-hidden="true" />
      {opening && (
        <div className="rm-loading rm-opening" role="status">
          <span className="rm-swirl" aria-hidden="true" />
          <p>Opening a portal to {inLine(opening)}…</p>
        </div>
      )}
      <LoadingVeil shown={gl === 'loading' && !arrival} progress={view.progress.value} step={view.progress.step} title={`Opening a portal${planet ? ` to ${planet.name}` : ''}`} />
      {townMap && (
        <Suspense fallback={null}>
          <TownMap sim={sim} done={done} onClose={() => setTownMap(false)} />
        </Suspense>
      )}

      <RmHud
        socialHint={socialHint}
        onMap={planet ? null : () => setTownMap(true)}
        earned={earned}
        touch={touch}
        gl={gl}
        hud={hud}
        altRef={altRef}
        kmhRef={kmhRef}
        planet={planet}
        game={game}
        prog={prog}
        objective={objective}
        card={card}
        closeCard={closeCard}
        duel={duel}
        clock={clock}
        placeName={placeName}
        list={list}
        done={done}
        trav={trav}
        wardrobe={wardrobe}
        looks={looks}
        dialing={dialing}
        dialValue={dialRef.current}
        dialItems={dialList}
        dialLead={dialLead(story.state, DIAL.length)}
        trial={trial}
        trialItems={trialItems}
        toast={toast}
        shipLine={shipLine}
        memory={memory}
        here={here}
        back={back}
        wheelUi={wheelUi}
        touchWheel={touchWheel}
        mapSize={[MAP_W * MAP_PX, MAP_H * MAP_PX]}
        brand={brand}
        map={map}
        chip={chip}
        listBox={listBox}
        recall={recall}
        onStickStart={onStickStart}
        stopRickall={stopRickall}
        onToggleList={() => setList((v) => !v)}
        view={first ? 'first' : 'third'}
        onView={turnView}
        onWardrobe={() => setWardrobe(true)}
        onHangar={onHangar ? () => onHangar() : null}
        onMenu={menu ? () => menu.openMenu() : null}
        clusterRef={clusterRef}
        chargeRef={chargeRef}
        chargeLine={chargeLine}
        chaseRef={chaseRef}
        chaseLine={chaseLine}
        onShipFire={(on) => {
          sim.current.firing = on;
        }}
        onWeapon={() => fightRef.current?.cycle(1)}
        powersRef={powersRef}
        onPower={(slot) => playPowerRef.current(slot)}
        powerPicks={powerPicks}
        carry={skillFx?.carry ?? null}
        closeWardrobe={closeWardrobe}
        setLook={setLook}
        openDial={openDial}
        pickDial={pickDial}
        closeDial={closeDial}
        pickTrial={pickTrial}
        closeTrial={closeTrial}
        act={act}
        onCycle={hud.more ? cycle : null}
        tellRickall={tellRickall}
        shootRickall={shootRickall}
        locked={locked}
        onLock={toggleLock}
        startRickall={startRickall}
        onPickEmote={(id) => strike(wheel.current.choose(id))}
        onCloseWheel={() => {
          wheel.current.cancel();
          setTouchWheel(false);
        }}
        onToggleWheel={() => setTouchWheel((v) => !v)}
        onStick={onStick}
        looking={looking}
        onLookLock={() => looker.current?.request()}
        onJump={onJump}
        onLift={onLift}
        onFire={() => fns.current.fire()}
        closeList={closeList}
      />
    </div>
  );
}

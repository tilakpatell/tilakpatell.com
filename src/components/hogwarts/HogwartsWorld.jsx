import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useMediaQuery, useReducedMotion } from '../../lib/hooks';
import { use3D } from '../../lib/gpu';
import { WorldHost, useWorld } from '../../runtime';
import { cutscene, onCutscene } from '../cutscene/store';
import { Bubble, Hud, Letterbox, Menu, MenuItem, Objective, Prompt, QuestList, Stick, Toast, TouchButton, ViewItem, letterbox } from '../../runtime/hud';
import { wayOut } from '../worlds/worlds';
import hogwartsModule from './module';
import { ROOM } from './rules/online';
import { useTravellers } from '../middleearth/shared/travellers';
import SortingCard from './hud/SortingCard';
import WandCard, { Scarf } from './hud/WandCard';
import WordCard from './hud/WordCard';
import SpellWheel from './hud/SpellWheel';
import { houseColours } from './rules/sorting';
import { spellById } from './rules/spells';
import './hud/match.css';
import Night from './hud/Night';
import Binder from './hud/Binder';
import MaraudersMap from './hud/MaraudersMap';
import PointsChip from './hud/PointsChip';
import Feast from './hud/Feast';
import { useAchievements } from '../Achievements';
import { parseWeek } from './rules/term';
import { hogwartsVoice } from './voicelines';
import { openParty } from '../../lib/palette';
import LoadingVeil from '../worlds/LoadingVeil';
import { usePrepareWait } from '../worlds/usePrepareWait';
import WorldFallback from '../worlds/WorldFallback';
import './hud/veil.css';
import { WorldMenu, WorldMenuItem, useWorldMenu } from '../universe/shared/menu';
// the spellbook: the spells found, the duels, the unlocks (loaded when it’s first opened)
const Spellbook = lazy(() => import('./hud/Spellbook'));
// (a duel between students: the site’s duel pack joined to the world, loaded once the world is up)
const DuelLink = lazy(() => import('./hud/DuelLink'));
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import './hogwarts.css';

// What the shore says: the way in at the boats, and what it says back for
// now (the castle and its rooms are the next lanes': the toast, one
// sentence, the site's own words)
const TOAST_FOR = 4000; // ms
const WAND_FOR = 9000; // ms the wand's card stays after the Sorting
const SORTED_FOR = 11000; // ms the house's card stays
// a line's time on screen: long enough to read slowly
const lineFor = (text) => Math.max(2800, 900 + text.length * 52);

// Hogwarts' face: the HUD from the kit over the world (module.js), skinned
// as parchment and ink (hogwarts.css). The title, the one Menu (Things to
// do, empty until the term starts; the arrival again; Controls, the site's
// guide; the way out by the view you came from), the one Prompt (at the
// boats, Enter to skip the arrival once it has been seen, Esc out of a
// room; on touch it is the button itself, as the kit has it), a toast, and
// on touch the stick. The wand's card at the foot and its wheel over the
// view (hud/SpellWheel.jsx), its toasts in the one toast, and on touch a
// Cast button and a Spells one, out on the grounds. The arrival (Lane D)
// adds the letterbox, its subtitles, the Sorting's card and the wand's;
// once sorted, the frame takes the house's colours and its scarf hangs in
// the corner.
// On a broom: the Menu's Snitch practice and a match, the match's line
// under the title (the score, or how far the Snitch is), the commentator in
// the kit's Bubble over his box, and on touch Up, Down and Catch.
// The Marauder’s Map (hud/MaraudersMap.jsx) is the minimap, opened on M,
// from the Menu or with a tap of its disc; it reads the world’s night every
// frame through `map()`, never through React.
const SAID_FOR = 5000; // ms a commentator's line stays up
// (the Menu's players line, in the school's words)
const STUDENTS_LORE = { off: 'Go online, and see the other students here: each in their own house’s robes, their name over them', on: 'Every other student where you are, the grounds or the room you’re in: open your party to invite them, chat or say a quick line' };
// the classes on the Menu, until the term's lane sends you to them in their rooms
const LESSON_ITEMS = [
  ['charms', 'Charms: the feather'],
  ['potions', 'Potions: a Cure for Boils'],
  ['herbology', 'Herbology: the Mandrakes'],
  ['buckbeak', 'Buckbeak'],
  ['duel', 'The duelling club'],
  ['boggart', 'The boggart'],
  ['patronus', 'The Patronus'],
];
// the quests a lesson is, for Things to do’s “Go there” (until the term sends you to their rooms)
// the wheel's spells whose keys cast what you carry in a duel (play/duelists.js, play/lessons/duel.js)
const CARRIED_KEYS = ['lumos', 'leviosa', 'alohomora'];
// (the lessons whose “Go there” is their classroom: module.js's goTo)
const IN_CLASSROOM = new Set(['charms', 'potions', 'boggart']);
const LESSON_FOR = { flying: 'flying', feather: 'charms', potion: 'potions', mandrakes: 'herbology', buckbeak: 'buckbeak', duel: 'duel', boggart: 'boggart' };
// the veil's row under its bar (LoadingVeil's `stages`): the grounds built (module.js's create), what stands
// round where you start brought in, then every shader made out of sight (its prepare)
const BOOT_ROW = [
  { id: 'grounds', label: 'The grounds', at: 0 },
  { id: 'near', label: 'Trees and stones', at: 0.9 },
  { id: 'shaders', label: 'Its shaders', at: 0.93 },
];
export default function HogwartsWorld() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const reduced = useReducedMotion();
  const three = use3D();
  const [attempt, setAttempt] = useState(0);
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const portrait = useMediaQuery('(orientation: portrait)');
  // (the address is read once: ?at= an arrival’s beat (?at=hall opens it in the Great Hall), an hour or a
  // place to stand at on the grounds; ?week= the term’s week: module.js reads both)
  const narrow = useMediaQuery('(max-width: 639px)');
  // (?week= sets the term’s week for the visit; without it, the week the save has)
  // (?skip= leaves parts of the grounds out, for the checks that measure what each costs: world/grounds.js)
  // (cue: an entry cutscene playing over the page into here holds the arrival on its first frame till its dissolve, cutscene/store.js)
  const [props] = useState(() => ({ reduced, at: params.get('at'), week: parseWeek(params), skip: params.get('skip'), cue: () => (cutscene()?.to === '/hogwarts' ? 'held' : null), landing: () => (cutscene()?.to === '/hogwarts' ? cutscene().landing : null) ?? params.get('landing') }));
  const [door, setDoor] = useState(null);
  const [toast, setToast] = useState(null);
  const [list, setList] = useState(false);
  const [focusName, setFocusName] = useState(null);
  const [arrival, setArrival] = useState(null);
  // (the world has said everything it held while it loaded: whether the arrival is playing, the house.
  // Until then the HUD is not shown: a first visit had the grounds' HUD over its whole load, then the ride's)
  const [heard, setHeard] = useState(false);
  const [caption, setCaption] = useState(null);
  const [word, setWord] = useState(null);
  const [ask, setAsk] = useState(null);
  const [sorted, setSorted] = useState(null);
  const [house, setHouse] = useState(null);
  const [wand, setWand] = useState(null);
  const [wandFull, setWandFull] = useState(false);
  const [room, setRoom] = useState(null);
  const lines = useRef([]);
  const saying = useRef(null);
  const [spell, setSpell] = useState('lumos');
  const [wheel, setWheel] = useState(false);
  const [riding, setRiding] = useState(false);
  const [wings, setWings] = useState(false); // (your own broom, to call with B: play/air.js)
  const [coursing, setCoursing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [said, setSaid] = useState(null);
  const [next, setNext] = useState(1);
  const [lessonAction, setLessonAction] = useState(false);
  const [objective, setObjective] = useState(null);
  // the night’s (Lane F): who half sees you, the cloak, the dementors’ cold, the cut back to bed
  const [watched, setWatched] = useState(null);
  const [cloaked, setCloaked] = useState(false);
  const [seen, setSeen] = useState('third'); // (behind you, or your own eyes: play/you.js)
  const [cold, setCold] = useState(0);
  const [cut, setCut] = useState(0);
  // Hogsmeade’s (Lane F): the binder of cards, the card just found, a butterbeer’s warmth
  const [binderOpen, setBinderOpen] = useState(false);
  const [newCard, setNewCard] = useState(null);
  const [warm, setWarm] = useState(0);
  // the term's view (play/school.js): the week, the quests, the points; it changes now and then, not every frame
  const [term, setTerm] = useState(null);
  const [cup, setCup] = useState(null);
  const chip = useRef(null);
  const { unlock, unlocked } = useAchievements();
  const [bookOpen, setBookOpen] = useState(false);
  const [grim, setGrim] = useState(null);
  const [duelKeys, setDuelKeys] = useState(null); // (the spells carried into a duel running now, for their touch buttons) // (play/grimoire.js’s view: what’s found, carried, worn)
  const unlockRef = useRef(unlock);
  unlockRef.current = unlock;
  // (an achievement won or a toast said while the house's card is up waits for it to go: both came down over it)
  const afterCard = useRef(null);
  const [choices, setChoices] = useState(null);
  const [ride, setRide] = useState(false);
  // (the ship coming down out of the sky, world/landing.js: the HUD kept off it as off the arrival)
  const [landing, setLanding] = useState(false);
  const menu = useRef(null);
  // (the brand column's foot, measured: the toast hangs under it, not across it. The kit hangs it under the
  // top row's buttons, and a room's long name with an objective under it reached lower than they do)
  useEffect(() => {
    const hud = menu.current?.closest('.hud');
    const brand = hud?.querySelector('.hud-brand');
    if (!brand || typeof ResizeObserver !== 'function') return undefined;
    const fit = () => hud.style.setProperty('--hp-brand-b', `${Math.round(brand.getBoundingClientRect().bottom - hud.getBoundingClientRect().top)}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(brand);
    return () => ro.disconnect();
  }, []);
  const line = useRef(null);
  const bubble = useRef(null);
  const card = useRef(null);
  const ring = useRef(null);
  const map = useRef(null);

  // the menu every world has (universe/menu/WorldMenu.jsx: your crew, your cargo, the ways on), on the module's
  // Esc (out of doors: in a room, Esc leaves it). The map, the binder, the spellbook and the feast keep their own
  // Esc and the module never hears it; the list and the word's card are put away first
  const worldMenu = useWorldMenu();
  const toMenu = worldMenu.told;
  const up = useRef({ list: false, word: false });
  up.current = { list, word: Boolean(word) };
  const onEvent = useCallback((e) => {
    if (e.type === 'near') setDoor(e.door);
    else if (e.type === 'social-focus') setFocusName(e.name);
    else if (e.type === 'board') setList(true);
    else if (e.type === 'menu') {
      if (up.current.list) setList(false);
      else if (!up.current.word) toMenu();
    }
    else if (e.type === 'toast') {
      const show = () => setToast({ key: Date.now(), text: e.text });
      if (afterCard.current) afterCard.current.push(show);
      else show();
    }
    else if (e.type === 'heard') setHeard(true);
    else if (e.type === 'arrival') {
      setArrival(e.on ? e : null);
      if (!e.on) setAsk(null);
    } else if (e.type === 'line' && e.text) {
      // (queued: one line read after another)
      const line = { who: e.who ?? null, name: e.name, text: e.text, key: `${Date.now()}-${lines.current.length}` };
      if (saying.current) lines.current.push(line);
      else {
        saying.current = line;
        setCaption(line);
      }
    } else if (e.type === 'ask') setAsk(e.q);
    else if (e.type === 'answered') setAsk(null);
    else if (e.type === 'sorted') {
      afterCard.current = afterCard.current ?? [];
      setAsk(null);
      setSorted(e);
      setHouse(e.house);
      setWand(e.wand);
      setWandFull(true);
    } else if (e.type === 'house') {
      setHouse(e.house);
      setWand(e.wand);
    } else if (e.type === 'room') {
      setRoom(e.id ? e : null);
      setWord(null);
    } else if (e.type === 'word') setWord(e.title ? e : null);
    else if (e.type === 'wheel') setWheel(e.open);
    else if (e.type === 'broom') setRiding(e.riding);
    else if (e.type === 'wings') setWings(Boolean(e.on));
    else if (e.type === 'course') {
      // (a ring course’s line, written straight in like the match’s; only its coming and going re-renders)
      setCoursing(Boolean(e.name));
      if (e.name && line.current) line.current.textContent = e.text;
    }
    else if (e.type === 'objective') {
      setObjective(e.text);
      setLessonAction(Boolean(e.action));
    } else if (e.type === 'watched') setWatched(e.k > 0 ? e : null);
    else if (e.type === 'cloak') setCloaked(Boolean(e.on));
    else if (e.type === 'view') setSeen(e.seen);
    else if (e.type === 'cold') setCold(e.k);
    else if (e.type === 'cut') setCut((n) => n + 1);
    else if (e.type === 'card') setNewCard(e.id);
    else if (e.type === 'grimoire') setGrim(e);
    else if (e.type === 'duelkeys') setDuelKeys(e.spells?.length ? e.spells : null);
    else if (e.type === 'butterbeer') setWarm((n) => n + 1);
    else if (e.type === 'school') {
      setTerm(e);
      chip.current?.readout(e);
    } else if (e.type === 'cup') {
      chip.current?.flash(e.delta);
      chip.current?.readout({ ...e, standings: null });
    } else if (e.type === 'achievement') {
      // (the term hears the Sorting before the page does: its achievement comes just ahead of the card)
      if (e.id === 'hp-sorted') afterCard.current = afterCard.current ?? [];
      const win = () => unlockRef.current?.(e.id);
      if (afterCard.current) afterCard.current.push(win);
      else win();
    }
    else if (e.type === 'choices') setChoices(e.title ? e : null);
    else if (e.type === 'ride') setRide(e.on);
    else if (e.type === 'landing') setLanding(Boolean(e.on));
    else if (e.type === 'said') setSaid({ key: Date.now(), name: e.who, line: e.text });
    else if (e.type === 'match') {
      // (the score written straight in, a few times a second; only its coming and going re-renders)
      setPlaying(Boolean(e));
      if (e && line.current) line.current.textContent = e.practice ? `Catch the Snitch · ${e.near} m off` : `${e.home} ${e.us} · ${e.away} ${e.them} · catch the Snitch`;
    } else if (e.type === 'result') setNext((n) => (n % 3) + 1);
    else if (e.type === 'wand') {
      // (the rings are written straight in; only a change of spell re-renders)
      card.current?.readout(e);
      ring.current?.readout(e);
      setSpell(e.active);
    }
  }, [toMenu]);
  const { host, status, rt, progress, meant } = useWorld(hogwartsModule, { props, onEvent, attempt });
  // (shown once the world has said what it held and its first frame is drawn, every shader made behind the
  // veil first: until both, the veil, and no HUD over the grounds still coming in)
  const drawn = heard && status === 'on';
  const waiting = meant ? !drawn : Boolean(three.held);
  const patience = usePrepareWait(hogwartsModule, progress, meant && !drawn);
  const api = useCallback(() => (rt?.current?.module === hogwartsModule ? rt.current.world : null), [rt]);
  // the entry cutscene’s dissolve lets the held arrival go (cutscene/Cutscene.jsx), and so does a scene that ends
  // any other way (its thread failed, a skip, gone); a world that comes on after the scene has gone isn’t held
  useEffect(() => {
    const go = () => api()?.release?.();
    const dissolve = (e) => e.detail?.to === '/hogwarts' && go();
    const ended = () => cutscene()?.to !== '/hogwarts' && go();
    window.addEventListener('cutscene:dissolve', dissolve);
    const off = onCutscene(ended);
    if (status === 'on') ended();
    return () => {
      window.removeEventListener('cutscene:dissolve', dissolve);
      off();
    };
  }, [api, status]);
  const night = useCallback(() => api()?.map?.() ?? null, [api]);
  // the other students online: the room is held here, and the world says
  // where you are into it and draws them (play/others.js)
  const trav = useTravellers('hogwarts', status === 'on', ROOM);
  const travRef = trav.ref;
  useEffect(() => {
    if (status === 'on') api()?.online?.(() => travRef.current);
  }, [status, api, travRef]);
  // the menu every world has, up with nobody else here: the world holds still under it (the module’s still():
  // the frame on screen stands and no more are drawn, on the arrival’s ride too; its wind and water sound on, and
  // nothing new is played).
  // Online it goes on, the other students with it. Let go, the runtime is asked for a frame and the world
  // steps on from where it stood
  const stilled = status === 'on' && worldMenu.open && !trav.on;
  useEffect(() => {
    if (status !== 'on') return undefined;
    const world = api();
    world?.still?.(stilled);
    if (!stilled) return undefined;
    return () => {
      world?.still?.(false);
      rt?.invalidate?.();
    };
  }, [status, api, rt, stilled]);
  // the spellbook as the save has it, and the wand dressed in what the achievements have opened
  useEffect(() => {
    if (status !== 'on') return;
    const g = api()?.grimoire;
    if (g) setGrim(g.dress({}, unlocked));
  }, [status, api, unlocked]);
  // the term as it stands when the world comes on (after that, its 'school' events)
  useEffect(() => {
    if (status !== 'on') return;
    const v = api()?.school?.();
    if (!v) return;
    setTerm(v);
    chip.current?.readout(v);
  }, [status, api]);
  const choose = useCallback((id) => {
    api()?.choose(id);
    setSpell(id);
    if (touch) setWheel(false);
  }, [api, touch]);

  useEffect(() => {
    if (!said) return undefined;
    const t = setTimeout(() => setSaid(null), SAID_FOR);
    return () => clearTimeout(t);
  }, [said]);
  // the commentator's bubble, handed to the world to move over his box
  const onBubble = useCallback(
    (el) => {
      bubble.current = el;
      api()?.bubble?.(el);
    },
    [api],
  );
  const press = useCallback((name, down) => api()?.press(name, down), [api]);

  // (a card just found shows for a few seconds on its own)
  useEffect(() => {
    if (!newCard) return undefined;
    const t = setTimeout(() => setNewCard(null), 5000);
    return () => clearTimeout(t);
  }, [newCard]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), TOAST_FOR);
    return () => clearTimeout(t);
  }, [toast]);
  // each of the arrival's lines its time, then the next
  useEffect(() => {
    if (!caption) return undefined;
    const t = setTimeout(() => {
      saying.current = lines.current.shift() ?? null;
      setCaption(saying.current);
    }, lineFor(caption.text));
    return () => clearTimeout(t);
  }, [caption]);
  useEffect(() => {
    if (!sorted) {
      for (const later of afterCard.current ?? []) later();
      afterCard.current = null;
      return undefined;
    }
    const t = setTimeout(() => setSorted(null), SORTED_FOR);
    return () => clearTimeout(t);
  }, [sorted]);
  useEffect(() => {
    if (!wandFull) return undefined;
    const t = setTimeout(() => setWandFull(false), WAND_FOR);
    return () => clearTimeout(t);
  }, [wandFull]);

  const onRide = Boolean(arrival) || landing;
  const lessonButton = lessonAction && (
    <TouchButton key="lesson-action" size={76} onPress={() => api()?.lessons.act(true)} onRelease={() => api()?.lessons.act(false)} aria-label="Lesson action (E)">
      E
    </TouchButton>
  );
  // In a duel, show one button for each carried spell.
  const carriedButtons = duelKeys?.map((id, i) => (
    <TouchButton key={id} size={52} onPress={() => api()?.wand?.cast(CARRIED_KEYS[i])} aria-label={`Cast ${spellById(id)?.word ?? id}`}>
      {spellById(id)?.word.split(' ')[0] ?? id}
    </TouchButton>
  ));
  // the leaving feast: the world takes you into the Great Hall for it, then the Cup’s card
  const holdFeast = () => {
    Promise.resolve(api()?.feast?.()).then((c) => c && setCup(c));
  };
  const canGo = (q) => !onRide && !room && q.open && (Boolean(LESSON_FOR[q.id]) || q.id === 'patronus' || (q.id === 'cup' && term?.leaving));
  const goTo = (q) => {
    setList(false);
    if (q.id === 'cup') holdFeast();
    // (the Patronus: the lesson until it’s learnt, then the shore after dark; a classroom's lesson in its room)
    else if (q.id === 'patronus') api()?.goTo?.('patronus');
    else if (IN_CLASSROOM.has(LESSON_FOR[q.id])) api()?.goTo?.(LESSON_FOR[q.id]);
    else api()?.lesson(LESSON_FOR[q.id]);
  };
  const foot = onRide ? (
    arrival?.skippable ? <Prompt k="Enter" verb="Straight to the castle" touch={touch} onClick={() => api()?.skip()} /> : null
  ) : room ? (
    <Prompt k="Esc" verb="Leave" thing={room.name} touch={touch} onClick={() => api()?.leave()} alt={door ? <Prompt k="E" verb={door.verb ?? 'Go in'} thing={door.label} touch={touch} onClick={() => api()?.go?.()} /> : null} />
  ) : door ? (
    <Prompt k="E" verb={door.verb ?? 'Go in'} thing={door.label} touch={touch} onClick={() => api()?.go()} />
  ) : null;

  return (
    <WorldHost world={{ host }} className="hogwarts-stage">
      <LoadingVeil
        className="hp-veil"
        shown={waiting}
        progress={drawn ? 1 : progress.value}
        step={progress.step}
        kicker="The shore of the Black Lake"
        title="Hogwarts"
        line="The lamps are being lit along the shore"
        stages={BOOT_ROW}
        waiting={patience.waiting}
        onSkip={patience.onSkip}
      />
      {!meant && !three.held && (
        <WorldFallback
          name="Hogwarts"
          status={status}
          three={three}
          way={wayOut(pathname)}
          onRetry={() => {
            setHeard(false);
            setAttempt((a) => a + 1);
          }}
        />
      )}
      <Letterbox on={drawn && letterbox({ holding: Boolean(arrival) && ask == null && !sorted, portrait, reduced })} />
      <Hud
        className="hogwarts-hud"
        touch={touch}
        style={drawn ? houseColours(house) : !meant && !three.held ? { ...houseColours(house), display: 'none' } : { ...houseColours(house), visibility: 'hidden' }}
        data-house={house ?? undefined}
        brand={
          // (none on the arrival’s rails: the letterbox is the frame there)
          onRide ? null : (
            <>
              <p className="hogwarts-brand">
                {/* (out of doors the Map's caption says where you are: no fixed line here) */}
                {room && <span className="hogwarts-brand-eyebrow">Hogwarts</span>}
                <span className="hogwarts-brand-name">{room ? room.name : 'Hogwarts'}</span>
              </p>
              {playing || coursing ? <Objective ref={line} className="hogwarts-objective" /> : (objective ?? term?.objective?.text) && <Objective className="hogwarts-objective" text={objective ?? term.objective.text} />}
            </>
          )
        }
        tools={
          <div ref={menu} className="hp-tools">
            <div className="hogwarts-tools">
            {!onRide && <PointsChip ref={chip} house={term?.house ?? 'gryffindor'} />}
            <Menu className="hogwarts-menu" way={wayOut(pathname)} players={{ available: trav.available, on: trav.on, count: trav.count, allies: trav.allies, onJoin: trav.join }} noun="students" lore={STUDENTS_LORE} todo={{ onOpen: () => setList(true), done: term?.done ?? 0, total: term?.total ?? 0 }}>
              {!onRide && <ViewItem view={seen} onToggle={() => api()?.turnView?.()} />}
              {!onRide && term?.leaving && <MenuItem onClick={holdFeast}>The leaving feast</MenuItem>}
              {!onRide && (
                <MenuItem onClick={() => map.current?.open()} aria-keyshortcuts="M">
                  The Marauder’s Map
                </MenuItem>
              )}
              {!onRide && <MenuItem onClick={() => api()?.arrive()}>The arrival</MenuItem>}
              {/* (the Hat’s questions again, from the stool: a new house’s trait and colours follow, the points stay where they were won) */}
              {!onRide && term?.house && <MenuItem onClick={() => api()?.arrive('stool')}>Ask the Hat again</MenuItem>}
              {/* (up the road to the village on a Hogsmeade weekend, until the grounds’ road reaches it) */}
              {!onRide && [term?.list?.find((q) => q.id === 'hogsmeade')].some((q) => q?.open || q?.done) && room?.id !== 'hogsmeade' && <MenuItem onClick={() => api()?.enter('hogsmeade')}>Hogsmeade</MenuItem>}
              {!onRide && <MenuItem onClick={() => api()?.wait?.(21.5)}>Wait for nightfall</MenuItem>}
              {!onRide && <MenuItem onClick={() => setBinderOpen(true)}>Chocolate Frog cards</MenuItem>}
              {!onRide && <MenuItem onClick={() => setBookOpen(true)}>The spellbook</MenuItem>}
              {!onRide && trav.on && <MenuItem onClick={() => openParty({ tab: 'play' })}>Duel a student near you</MenuItem>}
              {/* (the passage to the Shack from the Willow’s roots, until the grounds’ Willow stands to climb down by) */}
              {!onRide && [term?.list?.find((q) => q.id === 'hogsmeade')].some((q) => q?.open || q?.done) && !room && <MenuItem onClick={() => api()?.enter('tunnel')}>The passage under the Willow</MenuItem>}
              {!onRide && term?.cloak && <MenuItem onClick={() => api()?.cloak?.()} aria-keyshortcuts="I">{cloaked ? 'Take the cloak off' : 'Put the cloak on'}</MenuItem>}
              {/* (the broom and the classes are the shore's, until the term's lane sends you to them in their rooms) */}
              {!onRide && !room && !riding && wings && (
                <MenuItem onClick={() => api()?.summon()} aria-keyshortcuts="B">
                  Fly
                </MenuItem>
              )}
              {!onRide && !room && <MenuItem onClick={() => api()?.lesson('flying')}>The flying lesson</MenuItem>}
              {!onRide &&
                !room &&
                LESSON_ITEMS.map(([id, name]) => (
                  <MenuItem key={id} onClick={() => api()?.lesson(id)}>
                    {name}
                  </MenuItem>
                ))}
              {!onRide && !room && <MenuItem onClick={() => api()?.practice()}>Snitch practice</MenuItem>}
              {!onRide && !room && <MenuItem onClick={() => api()?.match(next)}>Quidditch: match {next} of 3</MenuItem>}
              <WorldMenuItem menu={worldMenu} />
            </Menu>
            </div>
            {house && !wandFull && <WandCard wand={wand} />}
          </div>
        }
        foot={
          focusName && !onRide ? (
            <span className="hp-social-prompt" role="status">{focusName} · A / × / 1 Talk · X / □ / 2 Greet · Y / △ / 3 Challenge</span>
          ) : onRide || room ? (
            foot
          ) : (
            <>
              <SpellWheel part="card" ref={card} active={spell} touch={touch} />
              {door ? <Prompt k={door.key ?? 'E'} verb={door.verb ?? 'Go in'} thing={door.label} touch={touch} onClick={() => api()?.go()} /> : <span />}
            </>
          )
        }
        thumbs={
          onRide ? null : room ? (
            <>
              <Stick className="hogwarts-stick" onMove={(x, y) => api()?.stick(x, y)} label="Walk" />
              <div className="hud-buttons">
                {lessonButton}
                {carriedButtons}
              </div>
            </>
          ) : riding ? (
            <>
              <Stick className="hogwarts-stick" onMove={(x, y) => api()?.stick(x, y)} label="Fly" />
              {/* (the buttons one column on the right, the kit's: not a third child mid-screen) */}
              <div className="hud-buttons">
                {playing && (
                  <TouchButton size={76} onPress={() => press('catch', true)} onRelease={() => press('catch', false)} aria-label="Catch the Snitch">
                    Catch
                  </TouchButton>
                )}
                <TouchButton size={64} onPress={() => press('rise', true)} onRelease={() => press('rise', false)} aria-label="Up">
                  Up
                </TouchButton>
                <TouchButton size={52} onPress={() => press('sink', true)} onRelease={() => press('sink', false)} aria-label="Down">
                  Down
                </TouchButton>
                {!playing && (
                  <TouchButton size={52} onPress={() => api()?.summon()} aria-label="Come down and get off">
                    Land
                  </TouchButton>
                )}
              </div>
            </>
          ) : (
            <>
              <Stick className="hogwarts-stick" onMove={(x, y) => api()?.stick(x, y)} label="Walk" />
              <div className="hud-buttons">
                {lessonButton || (
                  <TouchButton size={76} onPress={() => api()?.press('cast', true)} onRelease={() => api()?.press('cast', false)} aria-label="Cast the spell on the wand">
                    Cast
                  </TouchButton>
                )}
                <TouchButton size={52} onPress={() => setWheel((w) => !w)} aria-label="Spells">
                  Spells
                </TouchButton>
                {wings && (
                  <TouchButton size={52} onPress={() => api()?.summon()} aria-label="Call your broom and fly">
                    Broom
                  </TouchButton>
                )}
                {carriedButtons}
              </div>
            </>
          )
        }
      >
        <Scarf house={house} />
        <Toast toast={toast} className="hogwarts-toast" />
        {!onRide && <Night watched={watched} cloaked={cloaked} cold={cold} cut={cut} warm={warm} reduced={reduced} />}
        {newCard && !binderOpen && <Binder card={newCard} found={term?.cards ?? [newCard]} />}
        {binderOpen && <Binder found={term?.cards ?? []} onClose={() => setBinderOpen(false)} />}
        {status === 'on' && (
          <Suspense fallback={null}>
            <DuelLink api={api} on unlocked={unlocked} />
          </Suspense>
        )}
        {bookOpen && (
          <Suspense fallback={null}>
            <Spellbook view={grim} unlocked={unlocked} onCarry={(ids) => setGrim(api()?.grimoire?.carry(ids) ?? grim)} onDress={(pick) => setGrim(api()?.grimoire?.dress(pick, unlocked) ?? grim)} onClose={() => setBookOpen(false)} />
          </Suspense>
        )}
        {!onRide && <MaraudersMap ref={map} source={night} touch={touch} narrow={narrow} reduced={reduced} onOpen={() => unlock('hp-map')} />}
        {/* (the Sorting's cards, what is said and the wand's card in one column, so none of them
            lies over another however short the screen) */}
        {ask != null || sorted || (wandFull && wand) ? (
          <div className="hp-stack">
            {ask != null && <SortingCard q={ask} tall={portrait} onAnswer={(i) => api()?.answer(i)} />}
            {sorted && ask == null && <SortingCard result={sorted} />}
            {caption && <Bubble key={caption.key} voice={hogwartsVoice(caption.who, caption.name)} name={caption.name} line={caption.text} className="hp-said" />}
            {wandFull && wand && <WandCard wand={wand} size="full" />}
          </div>
        ) : (
          caption && <Bubble key={caption.key} voice={hogwartsVoice(caption.who, caption.name)} name={caption.name} line={caption.text} className="hp-said" />
        )}
        {word && <WordCard ask={word} onSay={(text) => api()?.word(text)} onClose={() => setWord(null)} />}
        {said && <Bubble key={said.key} ref={onBubble} className="hogwarts-bubble" voice={hogwartsVoice(null, said.name)} name={said.name} line={said.line} />}
        {choices && (
          <div className="hogwarts-choices" role="group" aria-label={choices.title}>
            <p className="hogwarts-choices-title">{choices.title}</p>
            {choices.options.map((o) => (
              <button key={o.n} type="button" className="hogwarts-choice" onClick={() => api()?.pick(o.n)}>
                <kbd className="hud-cap">{o.n}</kbd> {o.text}
              </button>
            ))}
          </div>
        )}
        <Letterbox on={ride} />
        {!onRide && !room && <SpellWheel part="wheel" ref={ring} open={wheel} active={spell} onChoose={choose} touch={touch} />}
        {list && <QuestList className="hogwarts-list" title="Things to do" sub={term ? `${term.label}: ${term.done} of ${term.total} done.` : 'The term begins once you’re across the lake.'} quests={term?.list ?? []} next={term?.objective?.id ?? null} onClose={() => setList(false)} canGo={canGo} onGo={goTo} />}
        {cup && (
          <Feast
            cup={cup}
            onClose={() => setCup(null)}
            onNextYear={() => {
              api()?.nextYear();
              setCup(null);
            }}
          />
        )}
      </Hud>
      <WorldMenu menu={worldMenu} title="Hogwarts" sub={room ? 'Inside the castle' : 'The grounds'} where="hogwarts" chip={false} />
    </WorldHost>
  );
}

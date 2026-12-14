import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { local, useDocumentTitle, useReducedMotion } from '../lib/hooks';
import { detailLevel } from '../lib/detail';
import { FULL, heroFile } from '../lib/heroFile';
import { onPadInUse, padInUse } from '../lib/padInUse';
import { CREWS, SHIP_KEY, crewById, parseShip } from '../components/universe/crews';
import { CONTROLS_KEY, readControls } from '../components/universe/controls';
import { LOADOUT_KEY, loadoutOf, readLoadouts } from '../components/universe/outfit';
import { useWallet, useWalletValue } from '../components/universe/shared/wallet';
import { HULL_KEY, TUNE_KEY, readHulls, readTunes } from '../components/universe/shipyard/build';
import { useAchievements } from '../components/Achievements';
import Comms from '../components/universe/Comms';
import Online from '../components/universe/online/Online';
import { useOnline } from '../components/universe/online/useOnline';
import { eraOf, parseSystem, systemById } from '../components/galaxy/systems';
import { galaxyCrew } from '../components/galaxy/lines';
import { SURFACES, siteOf, withDistrict } from '../components/galaxy/surface/sites';
import { surfaceTo } from '../components/galaxy/gameLevels';
import { surfaceUrl } from '../components/galaxy/surface/catalog';
import { CREW, filesOf } from '../components/galaxy/surface/crewList';
import { surfaceCrew } from '../components/galaxy/surface/lines';
import { voiceFor } from '../components/galaxy/surface/voicelines';
import { sayVoiced, stopVoiced } from '../lib/voiced';
import SurfaceView from '../components/galaxy/surface/SurfaceView';
import surfaceModule from '../components/galaxy/surface/module';
import galaxyModule from '../components/galaxy/module';
import { FOUND_KEY, LAUNCH_KEY, QUESTS_KEY, readDone, readFound } from '../components/galaxy/travel';
import { runtime } from '../runtime';
import { detailToast } from '../runtime/hud/hud';
import { thud } from '../lib/sfx';
import { createImpacts } from '../lib/impact';
import ChaseHud from '../components/galaxy/surface/ChaseHud';
import AssaultHud from '../components/galaxy/surface/AssaultHud';
import HvvHud from '../components/galaxy/surface/HvvHud';
import BlastHud from '../components/galaxy/surface/BlastHud';
import DeployPanel from '../components/galaxy/surface/DeployPanel';
import { ABILITIES, abilitiesOf } from '../components/galaxy/surface/abilityRules';
import { GameIcon } from '../runtime/hud';
import { HERO_KEY, heroById, heroSpec, loadoutLine, readHero, writeHero } from '../components/galaxy/heroes';
import { keepHeroStyle, readCrewStyle } from '../components/galaxy/heroStyle';
import { localSaves } from '../runtime/local';
import { useSkills } from '../components/hangar/skills/useSkills';
import { standInLine } from '../components/galaxy/surface/standIn';
import HitMarker from '../components/galaxy/surface/HitMarker';
import { reticleLock, reticleShape } from '../components/galaxy/surface/reticleFor';
import { missionOf } from '../components/galaxy/surface/missions';
import { missionForMode } from '../components/galaxy/surface/modes';
import { useModeMenu } from '../components/galaxy/surface/useModeMenu';
import ModeMenu from '../components/galaxy/surface/ModeMenu';
import WorldTab from '../components/galaxy/surface/WorldTab';
import JobBoard from '../components/galaxy/surface/JobBoard';
import QuestLine from '../components/galaxy/surface/QuestLine';
import { FINDS_KEY, POOL as WAY_MARKS, aboutOf, keptFinds, nameOf, readFinds } from '../components/galaxy/surface/finds';
import { JOBS_KEY, keptJobs, paysOf, readJobs, standingOf, warPointsOf } from '../components/galaxy/surface/jobRank';
import GroundMenu from '../components/universe/menu/GroundMenu';
import { readGroundTab } from '../components/universe/menu/dress';
import { useFlightMode } from '../components/universe/menu/useFlightMenu';
import { sideFor, warSideOf } from '../components/galaxy/surface/missions/assault';
import { deployPick } from '../components/galaxy/surface/missions/deployPick';
import { SIDE_KEY, current as currentOath, readAllegiance, swear } from '../components/galaxy/allegiance';
import { GCW, campaignAt, scoresAt } from '../components/galaxy/gcw';
import { SIDES, warOfSide } from '../components/galaxy/sides';
import { groundEffects } from '../components/galaxy/siteWar';
import { addPoints, addWin, warNow, warVersion } from '../components/galaxy/warState';
import ModelCredits from '../components/ModelCredits';
import EarnNote from '../components/universe/EarnNote';
import { usePay } from '../components/universe/useEarn';
import { EARN } from '../components/universe/economy';
import { createCarry, createPayLedger } from '../components/universe/earnRules';
import { wornFiles } from '../components/rickmorty/wardrobe/looks';
import { useLooks } from '../components/rickmorty/wardrobe/useLooks';
import { toggleGuide } from '../lib/palette';
import { RiHeartPulseLine } from 'react-icons/ri';
import { Abilities, Arms, Cluster, Menu, MenuItem, Prompt, Reticle, Vitals, createFlightCluster, reticleState } from '../runtime/hud';
import { wayOut } from '../components/worlds/worlds';
import GuideCue from '../components/guide/GuideCue';
import { EMOTES, wheelAngle } from '../lib/emote';
import '../components/universe/universe.css';
import '../components/galaxy/galaxy.css';
import '../components/galaxy/surface/surface.css';
import '../components/galaxy/surface/roamHud.css'; // (after surface.css, whose classes it extends)

// a ride's knock, by the hit law (lib/impact.js): its force is the speed into
// what it hit × BUMP_MASS, so a scrape at 6 m/s is quiet and 20 m/s is full
const BUMP_MASS = 6;
const bumpLaw = createImpacts();

const LANDED_KEY = 'tp-galaxy-landed'; // the worlds you've set foot on
const CLIMB = 3400; // ms of the climb out seen before space takes over: the ship lifting, then shooting up under the sky's glare (surface.css .surface-exit rises from 2.5 s to here)
// the mission kinds fought as a battle, each with its own HUD (AssaultHud, HvvHud, BlastHud)
const BATTLES = new Set(['assault', 'hvv', 'blast']);
export const MISSIONS_KEY = 'tp-galaxy-missions'; // { 'system/id': { t, stars } }: your best at each mission played down on a world

// the emote wheel's slices, by name (lib/emote.js's EMOTES, clockwise from the top)
const EMOTE_NAME = { wave: 'Wave', cheer: 'Cheer', dance: 'Dance', taunt: 'Taunt', sit: 'Sit' };

const readBests = () => {
  const all = local.get(MISSIONS_KEY);
  return all && typeof all === 'object' ? all : {};
};

// A world, from the ground (/galaxy/tatooine/surface): you land, you get
// out, you walk (or ride) about it finding its places, you talk to whoever's
// there, and when you're done you get back in your ship and take off (back
// to the system, /galaxy/tatooine). What's over the 3D: where you are and
// how much of the world you've found, the compass with what's left to find
// on it, what E does, who's talking, what you've just found and what it is.
// A world with no surface of its own goes before any of this runs: one
// bf2-web's engine plays on into the engine, one built on a level the engine
// doesn't play yet back to its system (an old link, a bookmark: the decision,
// docs/decisions/2026-12-08-the-battlefront-worlds-go-to-the-engine.md)
export default function GalaxySurface() {
  const to = surfaceTo(parseSystem(useParams().system));
  return to ? <Navigate to={to} replace /> : <SurfacePage />;
}

function SurfacePage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // come down from space, flown (the galaxy's page handed its world over to
  // this one before the route changed): the air's glow going as you come out of it
  const [entry] = useState(() => runtime().current?.module === surfaceModule);
  // (the way back up: the galaxy page's code comes ahead, so the route changes under the glare at once)
  useEffect(() => void import('./Galaxy').catch(() => {}), []);
  const id = parseSystem(useParams().system);
  // a mission played down here (?mission=chase, or the mode it is: ?mode=galacticAssault, modes.js): you start in it;
  // another of the game's maps on this world (?district=jabba: sites/index.js's districts)
  const [params] = useSearchParams();
  const district = params.get('district');
  const site = useMemo(() => (id ? withDistrict(siteOf(id), district) : null), [id, district]);
  const sys = systemById(id);
  const mission = useMemo(() => missionOf(id, params.get('mission') ?? missionForMode(id, params.get('mode'))), [id, params]);
  const missionKey = mission ? `${id}/${mission.id}` : null;
  // the scene's view of it, as the page needs it (how it stands, the count,
  // the scouts left, the result: these change now and then); the clock and
  // the leader's progress come ten times a second, and go straight to the
  // HUD through `chaseFeed`, so the rest of the page isn't drawn again for them
  const [chase, setChase] = useState(null);
  const chaseFeed = useRef(new Set());
  const chaseShown = useRef('');
  const [best, setBest] = useState(() => (missionKey ? (readBests()[missionKey] ?? null) : null));
  const bestRef = useRef(best);
  bestRef.current = best;
  const [fresh, setFresh] = useState(false); // the last win was a new best
  // another mission here (or none): its own view and best
  useEffect(() => {
    setChase(null);
    chaseShown.current = '';
    setFresh(false);
    setBest(missionKey ? (readBests()[missionKey] ?? null) : null);
  }, [missionKey]);
  useDocumentTitle(site ? (mission ? `${mission.name} · ${sys.name}` : `${site.place} · ${sys.name}`) : 'A galaxy far, far away');
  const reduced = useReducedMotion();
  const [ship] = useState(() => parseShip(local.get(SHIP_KEY)) ?? 'xwing');
  // the skill tree (the Hangar's): its unique guns opened, for the hero's hand; its ground branch on your perks, below
  const { fx: skills } = useSkills();
  // who you play as down here (heroes.js), kept across worlds, in the crew's own style (the Hangar's: heroStyle.js)
  const [hero, setHero] = useState(() => readHero(local.get(HERO_KEY), parseShip(local.get(SHIP_KEY)) ?? 'xwing', readCrewStyle(localSaves(), local.get(HERO_KEY)), skills.arms));
  // (the skill tree read again, once the wallet's in or a node's taken or reset: a unique gun kept, or put back as the hero's own)
  const armsKey = skills.arms.join();
  useEffect(() => {
    setHero((h) => {
      const again = readHero(local.get(HERO_KEY), parseShip(local.get(SHIP_KEY)) ?? 'xwing', readCrewStyle(localSaves(), local.get(HERO_KEY)), armsKey ? armsKey.split(',') : []);
      return again.gun === h.gun ? h : { ...h, gun: again.gun };
    });
  }, [armsKey]);
  const [picking, setPicking] = useState(false);
  // (what's on in the world: the scene says so as a pick goes on, its
  // 'hero' event; a pick whose figure wouldn't load goes back to this)
  const heroNow = useRef(hero);
  heroNow.current = hero;
  const worn = useRef(hero);
  const saidStood = useRef(new Set()); // (the stand-ins already told of)
  const [stood, setStood] = useState(null); // (and the one on now, for the deploy screen's note)
  const pickHero = (next) => {
    setHero(next);
    local.set(HERO_KEY, writeHero(next));
    keepHeroStyle(localSaves(), next);
    setPicking(false);
  };
  const crew = crewById(ship);
  const { unlocked, unlock } = useAchievements();
  // the galaxy's war (allegiance.js): the side you swore to, and who holds
  // this world (warEffects.js: the troopers you meet are theirs); an assault
  // here is that war's, fought for one of its sides
  const [oathKept, setOathKept] = useState(() => readAllegiance(local.get(SIDE_KEY)));
  // (and, for the people's talk: the side you swore to, and your rank in it, as a step up its ladder)
  // (in the ground's war, its film's: siteWar.js)
  const effects = useMemo(() => groundEffects(id, oathKept, Date.now()), [id, oathKept]);
  const assaultWar = mission?.kind === 'assault' ? warOfSide(warSideOf(mission, 'attack')) : null;
  const sworn = assaultWar ? sideFor(mission, oathKept.oaths[assaultWar]?.side ?? null) : null;
  const onAssaultSide = (k) => {
    const side = warSideOf(mission, k);
    if (warOfSide(side)) {
      const next = swear(oathKept, side);
      if (next !== oathKept) {
        setOathKept(next);
        local.set(SIDE_KEY, next);
        window.dispatchEvent(new Event('tp:oath')); // (your hello says it: useOnline.js)
        unlock('gcwSworn');
        if (currentOath(next).turncoat) unlock('gcwTurncoat');
      }
    }
    view.current?.input?.('side', k);
  };
  // who you come on as, from the spawn screen (deployPick.js): a class or an
  // enforcer kept as your loadout, as a Loadout pick is; a hero bought for
  // Battle Points worn for that life only, the last class back on after
  const lastClass = useRef(null);
  const onLoan = useRef(false);
  const onAssaultDeploy = (offer, postId) => {
    const { next, keep } = deployPick(offer, heroNow.current, ship);
    setHero(next);
    if (keep) local.set(HERO_KEY, writeHero(next));
    if (keep) keepHeroStyle(localSaves(), next);
    if (keep) lastClass.current = next;
    onLoan.current = !keep;
    view.current?.input?.('deploy', postId, offer);
  };
  // the ground battle's result, counted in the war once: the posts your side
  // took while you were up, and the battle if you won it
  const posted = useRef(false);
  const build = useMemo(() => (ship && readHulls(local.get(HULL_KEY), CREWS.map((c) => c.id))[ship]) || null, [ship]);
  // the skill tree's ground branch (the Hangar's), on your perks: not in the
  // Battlefront battles, which stay as the game has them
  const skillFx = BATTLES.has(mission?.kind) ? null : skills;
  const tune = useMemo(() => (ship && readTunes(local.get(TUNE_KEY), CREWS.map((c) => c.id))[ship]) || null, [ship]); // (the crew's own ship, tuned: its parts must still be ones its plant runs)
  // (the hero's two abilities by id, for the game's icons on the HUD's buttons)
  const powerIds = useMemo(() => abilitiesOf(hero ? heroSpec(hero) : null), [hero]);
  // (a part an achievement gives flies too when it's bought: the wallet's, read if a page has loaded it)
  // (read by what's owned alone, ownedAt: a kill's credits change no part, and needn't re-render the page)
  const { economy } = useWallet({ ask: false });
  const ownedAt = useWalletValue((w) => w.economy?.ownedAt ?? -1, { ask: false });
  const loadout = useMemo(() => loadoutOf(readLoadouts(local.get(LOADOUT_KEY), CREWS.map((c) => c.id)), ship, unlocked, build, tune, null, ownedAt >= 0 && economy ? (k) => economy.owns(k) : null), [ship, unlocked, build, tune, economy, ownedAt]);
  // online: the other pilots down here with you
  const online = useOnline();
  const { setKind, setLoadout, setBuild: tellBuild } = online;
  useEffect(() => setKind(ship), [setKind, ship]);
  useEffect(() => setLoadout(loadout), [setLoadout, loadout]);
  useEffect(() => tellBuild?.(build), [tellBuild, build]);
  const [found, setFound] = useState(() => readFound()[id] ?? []);
  // what you've found out in the free roam, past the world's own places (surface/finds.js), and the jobs you've done here (jobRank.js: your standing)
  const [finds, setFinds] = useState(() => readFinds(local.get(FINDS_KEY), id));
  const [jobsDone, setJobsDone] = useState(() => readJobs(local.get(JOBS_KEY), id));
  const jobsDoneRef = useRef(jobsDone);
  const [phase, setPhase] = useState('landing');
  // what to play, from the Menu's Change mode: you land in free roam (modes.js, ModeMenu.jsx)
  const modes = useModeMenu({ system: id });
  const playMode = (card, option = null) => {
    modes.setOpen(false);
    // (free roam from a mission is a way out of it: the world as it is)
    if (card.id !== 'free' || mission) navigate(option?.to ?? card.to);
  };
  const [prompt, setPrompt] = useState(null);
  const padActive = useSyncExternalStore(onPadInUse, padInUse, padInUse);
  const [here, setHere] = useState(null);
  const [talk, setTalk] = useState(null); // { who, text, voice?, n }
  const [toast, setToast] = useState(null); // { title, text, n }
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState(() => readDone()[id] ?? []); // the quests done here
  // the wallet (economy.js): a place found and a quest done pay, the first
  // time only (what was found or done before this visit is paid for already)
  const { pay, notes: earned } = usePay({ client: online.client });
  const [paid] = useState(() => createPayLedger([...found.map((x) => `found:${x}`), ...finds.map((x) => `found:way:${x}`), ...done.map((x) => `quest:${x}`)]));
  const payOnce = useCallback(
    (key, what) => {
      if (paid.once(key)) pay(what, 1, 'galaxy');
    },
    [paid, pay],
  );
  // (an assault's points come in fractions: the wallet pays whole ones, the
  // rest carried to the next, as the war front in the sky does)
  const [warCarry] = useState(createCarry);
  const [quest, setQuest] = useState(null); // { id, name, text, left, shoot }
  const [list, setList] = useState(false); // the things-to-do list, open
  const [jobs, setJobs] = useState([]); // free roam's board (scene.js's 'jobs' event: jobs.js's), paid each time
  // (J opens the list at the board, under the world's quests: list is 'jobs' then; JobBoard.jsx)
  const jobsRef = useRef(jobs);
  const openJobs = () => setList((l) => (l ? false : 'jobs'));
  // (what you're on: how far it is and the seconds left, written into these and not into the page's state: QuestLine.jsx)
  const questFar = useRef(null);
  const questTime = useRef(null);
  const questShown = useRef('');
  const [health, setHealth] = useState(100);
  const [zone, setZone] = useState(null); // { id, name } inside somewhere
  const [fade, setFade] = useState(0); // a moment's black, going in or out
  const [aiming, setAiming] = useState(false);
  const [combat, setCombat] = useState(null); // the fight's numbers (scene.js's 'combat' event): guard or heat, abilities, the lock
  // the cluster on foot, the kit's (runtime/hud's Cluster, Vitals and Arms), as the universe map's planets have it: your health, the gun in your hand and its heat
  const cluster = useRef(null);
  const clusterWriter = useMemo(() => createFlightCluster(), []);
  const [hitMark, setHitMark] = useState(null); // { n, kill }
  const [looking, setLooking] = useState(null); // the look's mode and lock (scene.js's 'look' event, runtime/look.js)
  // The quiet HUD on the ground, as over a flight (docs/superpowers/specs/2026-11-30-quiet-ground-design.md): while the
  // world's 3D draws or is on its way, the site's nav, the Multiplayer pill and the guide's corner are put away (useFlightMode), and the corner's
  // buttons, the list's chips and the credits are the ground menu's (Esc, or its chip: GroundMenu.jsx, the flight menu's own frame)
  const [drawn, setDrawn] = useState('loading'); // (how far the 3D has got: SurfaceView's onLive; 'flat' with none)
  const quiet = drawn !== 'flat';
  const [menu, setMenu] = useState({ open: false, tab: 'world' });
  const menuOk = quiet && !leaving && !picking && !modes.open;
  const openMenu = useCallback((tab) => setMenu((m) => ({ open: true, tab: readGroundTab(tab ?? m.tab) })), []);
  const closeMenu = useCallback(() => setMenu((m) => ({ ...m, open: false })), []);
  const menuOn = useRef(false);
  menuOn.current = menuOk && !list;
  useFlightMode(quiet && !leaving);
  const [hurtFlash, setHurtFlash] = useState(0);
  const [parryNote, setParryNote] = useState(0);
  // the emote wheel, as the scene says it is (its 'emote' event: open, the
  // slice pointed at, the last struck, the one on); a phone has no keys to show
  const [emote, setEmote] = useState(null);
  const wheelOpen = useRef(false);
  const [coarse] = useState(() => (typeof window !== 'undefined' ? (window.matchMedia?.('(pointer: coarse)').matches ?? false) : false));
  const lastHealth = useRef(100);
  const lines = useRef([]); // what's to be said, in turn
  const view = useRef({ live: false });
  const compass = useRef(null);
  const comms = useRef(null);
  const landed = useRef(false);
  const timers = useRef({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  const later = (key, ms, fn) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  };
  // the line that's up goes (or the next comes) once it's been up long
  // enough to read; said aloud, once it's been said too
  const talkNext = useRef(null); // { at, fn }
  const holdTalk = (ms, fn) => {
    talkNext.current = { at: Date.now() + ms, fn };
    clearTimeout(timers.current.talk);
    timers.current.talk = setTimeout(fn, ms);
  };
  // each line in its speaker's own voice, where it's been made (lib/voiced.js;
  // voicelines.js says who sounds like whom): a new line stops the last
  useEffect(() => {
    if (!talk) return undefined;
    let on = true;
    sayVoiced(talk.voice ?? voiceFor(talk.who), talk.text).then((h) => {
      const t = talkNext.current;
      const said = h && h.length * 1000 + 600;
      if (on && said && t && Date.now() + said > t.at) holdTalk(said, t.fn);
    });
    return () => {
      on = false;
      stopVoiced();
    };
  }, [talk]);
  const [looks] = useLooks(); // (how the cruiser's Rick and Morty come out, for the credits)
  const talkCrew = useMemo(() => (crew && site ? surfaceCrew(galaxyCrew(crew), site) : null), [crew, site]);

  // Back up to the system. From the link as from E at the ship, the climb
  // out comes first (the scene's leaving phase). With the 3D on it's flown:
  // the galaxy's world (made with the ship climbing off this planet:
  // LAUNCH_KEY) is built behind the climb and takes over CLIMB ms in, under
  // the sky's glare, the route following with the glare still on
  // (pages/Galaxy.jsx takes it off). Without, or when the world can't, the
  // screen goes and the system's page comes.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // (set here, not at first render: React's second run of an effect in development cleans up and comes back)
    return () => void (alive.current = false);
  }, []);
  const leavingRef = useRef(false);
  const markLaunch = () => {
    try {
      window.sessionStorage.setItem(LAUNCH_KEY, id);
    } catch {
      /* storage unavailable */
    }
  };
  const goUp = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    markLaunch();
    later('leave', 700, () => navigate(`/galaxy/${id}`));
  }, [id, navigate]); // eslint-disable-line react-hooks/exhaustive-deps
  const flyOut = useCallback(() => {
    if (leavingRef.current) return;
    const host = view.current.live ? view.current.host?.() : null;
    if (!host) return goUp();
    leavingRef.current = 'fly';
    setLeaving('fly');
    markLaunch();
    const props = { system: id, reduced, ship, loadout, build, controls: readControls(local.get(CONTROLS_KEY)), net: online.client, frozen: false };
    const climb = new Promise((r) => later('climb', reduced ? 300 : CLIMB, r));
    runtime()
      .handover(galaxyModule, props, host, { fade: 1000, held: true, after: climb })
      .catch(() => false)
      .then((ok) => {
        if (!alive.current) return; // (gone elsewhere meanwhile: not this page's to steer)
        if (ok) return navigate(`/galaxy/${id}`);
        // not handed over: the old way, and the page makes its own
        setLeaving(true);
        later('leave', 700, () => navigate(`/galaxy/${id}`));
      });
  }, [goUp, id, navigate, reduced, ship, loadout, build, online.client]); // eslint-disable-line react-hooks/exhaustive-deps
  const takeOff = useCallback(() => {
    if (leavingRef.current) return;
    if (!(view.current.live && view.current.takeOff?.())) goUp();
  }, [goUp]);

  const onEvent = useCallback(
    (e) => {
      if (e.type === 'phase') {
        setPhase(e.phase);
        if (e.phase === 'out' || (e.phase === 'walk' && !landed.current)) {
          if (e.phase === 'out') comms.current?.handle({ type: 'event', id: 'surface:out' });
          // set foot on it: one more world
          landed.current = true;
          const worlds = new Set([...(Array.isArray(local.get(LANDED_KEY)) ? local.get(LANDED_KEY) : []), id]);
          local.set(LANDED_KEY, [...worlds]);
          unlock('groundside');
          if (SURFACES.every((w) => worlds.has(w))) unlock('wanderer');
        }
        if (e.phase === 'leaving') {
          comms.current?.handle({ type: 'event', id: 'surface:leave' });
          flyOut();
        }
        if (e.phase === 'ride') comms.current?.handle({ type: 'event', id: `surface:ride` });
      } else if (e.type === 'prompt') setPrompt(e.text);
      else if (e.type === 'here') setHere(e.id);
      else if (e.type === 'talk') {
        setTalk((t) => ({ who: e.who, text: e.text, voice: e.voice ?? null, n: (t?.n ?? 0) + 1 }));
        holdTalk(3500 + e.text.length * 45, () => setTalk(null));
      } else if (e.type === 'found') {
        const place = site?.places.find((p) => p.id === e.id);
        if (!place) return;
        payOnce(`found:${e.id}`, 'found');
        setFound((was) => {
          if (was.includes(e.id)) return was;
          const next = [...was, e.id];
          local.set(FOUND_KEY, { ...readFound(), [id]: next });
          if (site.places.every((p) => next.includes(p.id))) unlock('surveyor');
          return next;
        });
        setToast((t) => ({ title: place.name, text: place.about, n: (t?.n ?? 0) + 1 }));
        later('toast', 7000, () => setToast(null));
        comms.current?.handle({ type: 'event', id: `surface:${e.id}` });
      } else if (e.type === 'war') {
        // the ground war's news (ground/director.js): a raid, a post lost or held, a hunt, one line at a time
        setToast((t) => ({ title: SIDES[e.side]?.short ?? 'The ground war', text: e.text, n: (t?.n ?? 0) + 1 }));
        later('toast', 5000, () => setToast(null));
      } else if (e.type === 'detail') {
        // (lane N4) the level's finer rows held by the quality level's data budget: said once
        const t = detailToast(false, e.paused);
        if (t) {
          setToast((p) => ({ ...t, n: (p?.n ?? 0) + 1 }));
          later('toast', 6000, () => setToast(null));
        }
      } else if (e.type === 'edge') {
        setToast((t) => ({ title: 'Nothing out there', text: site?.edge ?? 'Just more of the same, as far as you can see. Better turn back.', n: (t?.n ?? 0) + 1 }));
        later('toast', 4000, () => setToast(null));
      } else if (e.type === 'fell') {
        setToast((t) => ({ title: 'Long way down', text: 'You’d still be falling. Back to the ship.', n: (t?.n ?? 0) + 1 }));
        later('toast', 4000, () => setToast(null));
      } else if (e.type === 'say') {
        // lines in turn, each up long enough to read
        const wasEmpty = !lines.current.length;
        lines.current.push(...e.lines);
        const next = () => {
          const l = lines.current.shift();
          if (!l) {
            setTalk(null);
            return;
          }
          setTalk((t) => ({ who: l.who, text: l.text, n: (t?.n ?? 0) + 1 }));
          holdTalk(2600 + l.text.length * 42, next);
        };
        if (wasEmpty) next();
      } else if (e.type === 'quest') {
        // (a timed step says the seconds left once a second: that number is written, and the page drawn only when its words change)
        const shown = e.id ? `${e.id}|${e.text}|${e.left != null}` : '';
        if (questTime.current) questTime.current.textContent = e.left != null ? `${e.left}s` : '';
        if (shown !== questShown.current) {
          questShown.current = shown;
          setQuest(e.id ? e : null);
        }
      } else if (e.type === 'jobs') {
        jobsRef.current = e.list;
        setJobs(e.list);
      } else if (e.type === 'wayside') {
        // (something the far ground holds, walked up to: kept, paid once, and on the compass by name from now on)
        local.set(FINDS_KEY, keptFinds(local.get(FINDS_KEY), id, e.key));
        setFinds((was) => (was.includes(e.key) ? was : [...was, e.key]));
        payOnce(`found:way:${e.key}`, 'found');
        setToast((t) => ({ title: nameOf(e.kind), text: aboutOf(e.kind), n: (t?.n ?? 0) + 1 }));
        later('toast', 6000, () => setToast(null));
      } else if (e.type === 'questDone' && e.job) {
        // (free roam's work: paid every time, and in no list of what's done; your standing here pays on top, and
        // a job against the war's holder is a point for your side where the war counts them: jobRank.js)
        const was = jobsDoneRef.current;
        const units = paysOf(e, was);
        pay('jobDone', units, 'galaxy');
        jobsDoneRef.current = was + 1;
        local.set(JOBS_KEY, keptJobs(local.get(JOBS_KEY), id));
        setJobsDone(was + 1);
        const up = standingOf(was + 1).rank > standingOf(was).rank ? standingOf(was + 1).name : null;
        const points = warPointsOf(jobsRef.current.find((j) => j.id === e.id), effects);
        let forSide = false;
        if (points) {
          const now = Date.now();
          const row = warNow(now, effects.war).systems.find((r) => r.id === id);
          if (row && scoresAt(row, effects.side)) {
            const before = warVersion();
            addPoints(effects.side, id, campaignAt(now).step, points, now);
            forSide = warVersion() !== before;
            const whole = forSide ? warCarry.add(points) : 0;
            if (whole) pay('warPoints', whole, 'galaxy');
          }
        }
        setToast((t) => ({ title: e.name ?? 'Job done', text: `${(e.reward ?? 'Paid.').replace(/\.$/, '')}: ${units * EARN.jobDone.credits} credits${forSide ? `, and a point for ${SIDES[effects.side]?.short ?? 'your side'}` : ''}.${up ? ` ${up} on ${sys.name} now.` : ''}`, n: (t?.n ?? 0) + 1, done: true }));
        later('toast', up ? 7000 : 5000, () => setToast(null));
      } else if ((e.type === 'questDone' || e.type === 'questFail') && e.id === mission?.quest?.id) {
        // (a quest mission's own quest: its card says how it went)
      } else if (e.type === 'questDone') {
        const q = site?.quests.find((x) => x.id === e.id);
        payOnce(`quest:${e.id}`, 'questDone');
        setDone((was) => {
          if (was.includes(e.id)) return was;
          const next = [...was, e.id];
          local.set(QUESTS_KEY, { ...readDone(), [id]: next });
          return next;
        });
        if (e.achievement) unlock(e.achievement);
        setToast((t) => ({ title: q?.name ?? 'Done', text: q?.reward ?? 'Done.', n: (t?.n ?? 0) + 1, done: true }));
        later('toast', 6000, () => setToast(null));
      } else if (e.type === 'questFail') {
        setToast((t) => ({ title: 'Not this time', text: e.why === 'time' ? 'Out of time. Back to the start of it: try again.' : 'Try that again.', n: (t?.n ?? 0) + 1 }));
        later('toast', 3500, () => setToast(null));
      } else if (e.type === 'health') {
        if (e.value < lastHealth.current - 0.5) {
          setHurtFlash((n) => n + 1);
          later('hurt', 450, () => setHurtFlash(0));
        }
        lastHealth.current = e.value;
        setHealth(e.value);
      } else if (e.type === 'combat') setCombat(e);
      else if (e.type === 'look') setLooking(e);
      else if (e.type === 'emote') {
        wheelOpen.current = Boolean(e.open);
        setEmote(e);
      }
      else if (e.type === 'hit') {
        setHitMark((m) => ({ n: (m?.n ?? 0) + 1, kill: e.kill }));
        later('hitmark', 260, () => setHitMark(null));
      } else if (e.type === 'parry') {
        setParryNote((n) => n + 1);
        later('parry', 900, () => setParryNote(0));
      } else if (e.type === 'vent') {
        if (e.perfect) {
          setParryNote((n) => n + 1);
          later('parry', 900, () => setParryNote(0));
        }
      }
      else if (e.type === 'down') {
        // (in a battle the HUD's deploy card says it; a hero bought for that life goes, the class you were back on)
        if (onLoan.current && lastClass.current) setHero(lastClass.current);
        onLoan.current = false;
        if (BATTLES.has(mission?.kind)) return;
        setToast((t) => ({ title: 'Knocked down', text: 'Back on your feet. Try that again.', n: (t?.n ?? 0) + 1 }));
        later('toast', 3500, () => setToast(null));
      } else if (e.type === 'zone') {
        setFade(1);
        later('fade', 350, () => setFade(0));
        setZone(e.id ? { id: e.id, name: e.name } : null);
      } else if (e.type === 'fire') {
        setAiming(true);
        later('aim', 3000, () => setAiming(false));
      } else if (e.type === 'leave') goUp();
      else if (e.type === 'go') navigate(e.to);
      else if (e.type === 'district') navigate(e.id === 'main' ? pathname : `${pathname}?district=${encodeURIComponent(e.id)}`);
      else if (e.type === 'bump') {
        comms.current?.handle({ type: 'bump', hard: e.hard });
        // and a thud as hard as the knock (the hit law: a scrape quiet, a tree head-on full)
        const k = bumpLaw.hit((e.speed ?? 0) * BUMP_MASS, 'ride');
        if (k) thud({ gain: k.gain, pitch: k.pitch });
      }
      else if (e.type === 'mission') {
        for (const f of chaseFeed.current) f(e.view);
        const v = e.view;
        const shown = v ? (v.key ?? `${v.phase}|${v.count}|${v.left}|${v.result ? 1 : 0}`) : '';
        if (shown !== chaseShown.current) {
          chaseShown.current = shown;
          setChase(v);
        }
        const ev = e.event;
        if (mission?.kind === 'assault' && v?.result && !posted.current) {
          posted.current = true;
          const side = warSideOf(mission, v.result.side);
          const now = Date.now();
          // (it counts where there's a battle on here, or this world's your side's to hold: gcw.js's scoresAt)
          const row = warOfSide(side) ? warNow(now, warOfSide(side)).systems.find((r) => r.id === id) : null;
          if (row && scoresAt(row, side)) {
            const step = campaignAt(now).step;
            const points = (v.result.posts?.[v.result.side] ?? 0) * GCW.points.objective;
            const before = warVersion();
            addPoints(side, id, step, points, now);
            const whole = warVersion() !== before ? warCarry.add(points) : 0; // (not counted: nothing to pay)
            if (whole) pay('warPoints', whole, 'galaxy');
            const was = warVersion();
            if (v.result.won) addWin(side, id, step, now);
            if (warVersion() !== was) pay('warWin', 1, 'galaxy'); // (a battle's win counts once)
          }
        } else if (mission?.kind === 'assault' && v && !v.result) posted.current = false;
        if (ev?.type === 'won' && mission && v?.result) {
          const run = { t: v.result.t, stars: v.result.stars };
          const was = bestRef.current;
          const isBest = !was || run.t < was.t;
          setFresh(isBest);
          if (isBest) {
            local.set(MISSIONS_KEY, { ...readBests(), [missionKey]: run });
            setBest(run);
          }
          if (mission.achievement) unlock(mission.achievement);
        } else if (ev?.type === 'knocked') {
          setToast((t) => ({ title: 'Thrown off', text: 'Back on the bike in a moment. The trees don’t move.', n: (t?.n ?? 0) + 1 }));
          later('toast', 2500, () => setToast(null));
        }
      } else if (e.type === 'hero') {
        // a pick on in the world, or one that wouldn't load (back to what was on)
        const now = heroNow.current;
        const name = (h) => heroById(h.id)?.name ?? '';
        if (e.ok) setStood(e.stoodIn ?? null);
        // (on, in another body than the game's: said once a hero, standIn.js)
        const standIn = e.ok && e.stoodIn && !saidStood.current.has(`${e.who}:${e.stoodIn}`) ? standInLine(heroById(e.who)?.name ?? '', e.stoodIn) : null;
        if (standIn) {
          saidStood.current.add(`${e.who}:${e.stoodIn}`);
          worn.current = now;
          setToast((t) => ({ title: name(now), text: standIn, kind: 'equipped', n: (t?.n ?? 0) + 1 }));
          later('toast', 4200, () => setToast(null));
          return;
        }
        if (e.ok && writeHero(now) === writeHero(worn.current)) return; // (what was on, back on)
        if (e.ok) worn.current = now;
        else {
          setHero(worn.current);
          local.set(HERO_KEY, writeHero(worn.current));
        }
        setToast((t) => (e.ok ? { title: name(now), text: loadoutLine(now), kind: 'equipped', n: (t?.n ?? 0) + 1 } : { title: name(now), text: `Didn’t load. Still ${name(worn.current)}: try again in a moment.`, kind: 'failed', n: (t?.n ?? 0) + 1 }));
        later('toast', 3200, () => setToast(null));
      }
    },
    [site, id, sys, unlock, mission, missionKey, flyOut, goUp, navigate, pathname, pay, payOnce, warCarry, effects],
  );
  const track = (qid) => {
    view.current?.input?.('track', qid);
    setList(false);
  };

  // H (or ?, the site's own key) opens the controls, in the site's guide,
  // and shuts them again (as Invincible's H does); Q
  // for the list of things to do, Escape shuts it; with the emote wheel
  // open (B held), 1 to 5 strike one
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (wheelOpen.current && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && e.key >= '1' && e.key <= String(EMOTES.length) && e.key.length === 1) {
        view.current?.input?.('emote', Number(e.key) - 1);
        return;
      }
      if (e.key === 'h' || e.key === 'H') toggleGuide();
      if (e.key === 'q' || e.key === 'Q') setList((l) => !l);
      if (e.key === 'j' || e.key === 'J') setList((l) => (l ? false : 'jobs'));
      if (e.key === 'Escape') {
        // (the list first; then, with nothing else to back out of and no dialog up, the menu)
        if (menuOn.current && !e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) {
          e.preventDefault();
          openMenu();
        } else setList(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu]);

  // the models on this world, for their credits (a person's crew figure as
  // well as its catalogue model: a duellist of the same kind uses the latter), what the cruiser's crew carry out, and the game's Luke, Han and Chewie, who walk out of the X-wing and the Falcon (universe/footFigures.js's PARTY) (kept, so the credits aren't drawn again with every change of the page)
  const kinds = useMemo(() => (site ? [...[...site.things_all, ...site.scatter, ...site.rides].map((t) => surfaceUrl(t.kind)), ...site.life.flatMap((t) => [surfaceUrl(t.kind), ...(CREW[t.kind] ? filesOf(CREW[t.kind]) : [])]), ...(ship === 'cruiser' ? wornFiles(looks) : []), ...(ship === 'xwing' ? filesOf(CREW.luke) : ship === 'falcon' ? [heroFile('falcon', FULL, detailLevel()), ...filesOf(CREW.han), ...filesOf(CREW.chewie)] : []), ...(heroById(hero.id)?.src.url ? [heroById(hero.id).src.url] : [])] : []), [site, ship, looks, hero.id]);
  // the abilities' tiles (the kit's Abilities, as the universe map's planets have them): G and V, the hero's own, the dodge and the emote
  const abilitySlots = [
    ['power', 'G', combat?.powers?.power ?? (combat?.saber ? 'Push' : 'Detonator'), powerIds.power],
    ['second', 'V', combat?.powers?.second ?? (combat?.saber ? 'Pull' : 'Overcharge'), powerIds.second],
    ['dodge', 'X', combat?.dashes != null ? `Dodge ×${combat.dashes}` : 'Dodge', null],
    ['emote', 'B', 'Emote', null],
  ].map(([slot, key, name, ability]) => ({ slot, key, name, icon: ability && ABILITIES[ability]?.name === name ? <GameIcon name={`ability:${ability}`} className="surface-game-icon" /> : null }));
  // (the fight's on: a gun up or warm, a lock, a Jedi's stamina spent; the cluster's up for that, or while you're hurt)
  const fighting = Boolean(combat && phase === 'walk' && (aiming || combat.lock || combat.broken || combat.locked || (combat.heat ?? 0) > 0.02 || (combat.guard ?? 1) < 0.99));
  useEffect(() => {
    clusterWriter.place(cluster.current, {
      on: fighting || (phase === 'walk' && health < 100),
      vitals: { value: health, max: 100, low: health < 35 },
      arms: fighting && !combat.saber ? { name: combat.locked ? 'Overheated' : combat.hot ? `${combat.weapon}: overcharged` : combat.weapon, line: 'hand', heat: combat.hot ? 0 : (combat.heat ?? 0), locked: Boolean(combat.locked), vent: combat.vent ?? null } : null,
      // (the abilities' cooldowns, in the tiles' order: G, V, the dodge, the emote)
      abilities: fighting ? abilitySlots.map((a) => ({ left: combat.cool?.[a.slot] ?? 0, full: combat.cools?.[a.slot] ?? 1, on: false, held: a.slot === 'power' && Boolean(combat.powers?.hold) })) : null,
    });
  });
  if (!site) return <Navigate to={id ? `/galaxy/${id}` : '/galaxy'} replace />;
  const place = site.places.find((p) => p.id === here);
  const accent = { '--accent': sys.accent, '--accent-text': sys.accent, '--btn-bg': sys.accent, '--btn-ink': '#03040a' };
  const left = site.places.filter((p) => !found.includes(p.id)).length;
  return (
    <div className="dark-scope surface-page" style={accent} data-phase={phase} data-quiet={quiet ? '' : undefined} data-leaving={leaving ? (leaving === 'fly' ? 'fly' : '') : undefined}>
      <h1 className="sr-only">
        {sys.name}: {site.place}
      </h1>
      <SurfaceView system={id} site={site.district ? site : null} mission={mission?.id ?? null} ship={ship} hero={hero} loadout={loadout} build={build} found={found} finds={finds} far={questFar} done={done} compass={compass} net={online.client} handle={view} onEvent={onEvent} onLive={setDrawn} effects={effects} skillFx={skillFx} frozen={menu.open && menuOk && !online.on} padBlocked={Boolean((menu.open && menuOk) || list || picking || modes.open)} fight={fighting || Boolean(mission)} />

      {/* where you are, and how much of it you've found */}
      <div className="surface-where">
        <Link to={`/galaxy/${id}`} className="surface-world" onClick={(e) => (e.preventDefault(), takeOff())} title="Take off, back to the system">
          <span className="surface-dot" aria-hidden="true" />
          {sys.name}
        </Link>
        <p className="surface-place">{zone?.name ?? place?.name ?? site.place}</p>
        {/* (quiet, the count comes for a moment as it changes and goes: surface.css; the World tab has it) */}
        <p className="surface-count" key={`${left}|${phase === 'landing' ? 'down' : 'in'}`}>
          {left ? `${site.places.length - left} of ${site.places.length} places found` : `All ${site.places.length} places found`}
        </p>
        {/* (quiet, the board says it's there as it comes, and goes: a new board is news, J's the key, and on a touch screen this is the button) */}
        {quiet && !quest && !list && !mission && phase === 'walk' && jobs.length > 0 && !menu.open && (
          <button type="button" key={jobs[0].id} className="surface-jobs-cue surface-comes" onClick={openJobs}>
            {!coarse && <kbd className="hud-cap">J</kbd>}
            Jobs · {jobs.length} on the board
          </button>
        )}
      </div>

      {/* the compass: the way to each place, and the ship */}
      <div className="surface-compass" ref={compass} aria-hidden="true">
        {['n', 'e', 's', 'w'].map((d) => (
          <span key={d} data-id={d} className="surface-mark surface-mark-dir">
            {d.toUpperCase()}
          </span>
        ))}
        <span data-id="quest" className="surface-mark surface-mark-quest">
          <i />
          <b>{quest ? '◆' : '!'}</b>
          <em className="d" />
        </span>
        <span data-id="ship" className="surface-mark surface-mark-ship">
          <i />
          <b>Ship</b>
          <em className="d" />
        </span>
        {site.places.map((p) => (
          <span key={p.id} data-id={p.id} className="surface-mark" data-found={found.includes(p.id) ? '' : undefined}>
            <i />
            <b>{found.includes(p.id) ? p.name : '?'}</b>
            <em className="d" />
          </span>
        ))}
        {/* (what the far ground holds, the nearest few: a pool the scene labels and places, finds.js and compassBar.js; hidden till it does) */}
        {Array.from({ length: WAY_MARKS }, (_, i) => (
          <span key={`way:${i}`} data-id={`way:${i}`} className="surface-mark surface-mark-way" style={{ opacity: 0 }}>
            <i />
            <b />
            <em className="d" />
          </span>
        ))}
      </div>

      {/* the quest you're on, and the things to do here */}
      {mission && !BATTLES.has(mission.kind) && <ChaseHud view={chase} feed={chaseFeed} mission={mission} best={best} fresh={fresh} onAgain={() => view.current?.input?.('restart')} onBack={takeOff} />}
      {mission?.kind === 'assault' && <AssaultHud view={chase} feed={chaseFeed} mission={mission} best={best} fresh={fresh} onSide={onAssaultSide} sworn={sworn} kept={hero.id} onDeploy={onAssaultDeploy} onAgain={() => view.current?.input?.('restart')} onBack={goUp} />}
      {mission?.kind === 'hvv' && <HvvHud view={chase} feed={chaseFeed} mission={mission} best={best} fresh={fresh} hero={hero?.id} onSide={(k) => view.current?.input?.('side', k)} onDeploy={() => view.current?.input?.('deploy')} onAgain={() => view.current?.input?.('restart')} onBack={goUp} />}
      {mission?.kind === 'blast' && <BlastHud view={chase} feed={chaseFeed} mission={mission} best={best} fresh={fresh} onSide={(k) => view.current?.input?.('side', k)} onDeploy={(pid) => view.current?.input?.('deploy', pid)} onAgain={() => view.current?.input?.('restart')} onBack={goUp} />}

      {/* (quiet, only a quest you're on is shown: the list's and the jobs' chips are the World tab's, and Q and J) */}
      {phase !== 'landing' && (quest || !quiet) && (site.quests.length > 0 || jobs.length > 0) && !((mission?.kind === 'chase' || BATTLES.has(mission?.kind)) && chase && !chase.result) &&
        (quest ? (
          <QuestLine name={quest.name} text={quest.text} far={questFar} time={questTime} left={quest.left} job={quest.id.startsWith('job:') ? 'job' : null} onDrop={quest.id !== mission?.quest?.id ? () => view.current?.input?.('drop') : null} />
        ) : (
          <div className="surface-quest">
            <div className="surface-quest-row">
              {site.quests.length > 0 && (
                <button type="button" className="surface-quest-open" onClick={() => setList((l) => !l)} aria-expanded={Boolean(list)}>
                  <kbd className="hud-cap surface-key">Q</kbd> Things to do · {done.length}/{site.quests.length}
                </button>
              )}
              {jobs.length > 0 && (
                <button type="button" className="surface-quest-open" onClick={openJobs} aria-expanded={Boolean(list)}>
                  <kbd className="hud-cap surface-key">J</kbd> Jobs · {jobs.length}
                </button>
              )}
            </div>
          </div>
        ))}
      {list && (
        <JobBoard
          world={sys.name}
          quests={site.quests.map((q) => ({ id: q.id, name: q.name, about: q.about, done: done.includes(q.id) }))}
          jobs={jobs}
          at={list}
          on={quest ? { name: quest.name, drop: quest.id !== mission?.quest?.id } : null}
          standing={standingOf(jobsDone)}
          credits={EARN.jobDone.credits}
          coarse={coarse}
          onTake={track}
          onDrop={() => view.current?.input?.('drop')}
          onClose={() => setList(false)}
        />
      )}
      {/* the fight: the kit's cluster, as on the universe map's planets (your health; the gun in your hand and its heat, R to vent it), with the galaxy's own in its row: the stamina a Jedi's block and strikes spend (the game's: lib/combat/saber2017.js), the abilities and their cooldowns, the dodge's charges; who you're squared up to over it */}
      <Cluster
        rootRef={cluster}
        className="surface-cluster"
        label="On foot"
        over={
          fighting && combat.lock ? (
            <p className="surface-lock">
              <span className="surface-lock-name">{combat.lock.name}</span>
              <span className="surface-lock-bar" role="meter" aria-label="Target health" aria-valuenow={combat.lock.hp} aria-valuemin={0} aria-valuemax={combat.lock.max}>
                <span style={{ width: `${(100 * combat.lock.hp) / Math.max(1, combat.lock.max)}%` }} />
                {combat.lock.shield > 0 && <i style={{ width: `${Math.min(100, combat.lock.shield * 34)}%` }} />}
              </span>
            </p>
          ) : null
        }
      >
        <Vitals label="Health" icon={<RiHeartPulseLine aria-hidden="true" />} />
        <Arms keys />
        <div className="surface-fight">
          {fighting && combat.saber && (
            <div className={combat.broken ? 'hud-glass surface-meter-block is-broken' : 'hud-glass surface-meter-block'} role="meter" aria-label="Stamina" aria-valuenow={Math.round((combat.stamina ?? combat.guard ?? 1) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="hud-line">
                <span className="hud-label">{combat.broken ? 'Out of stamina' : combat.stance}</span>
              </div>
              <span className="surface-meter surface-guard">
                <span style={{ width: `${(combat.stamina ?? combat.guard ?? 1) * 100}%` }} />
              </span>
            </div>
          )}
          {fighting && <Abilities slots={abilitySlots} />}
        </div>
      </Cluster>
      {hitMark && <HitMarker key={`hit-${hitMark.n}`} kill={hitMark.kill} />}
      {parryNote > 0 && (
        <p key={`parry-${parryNote}`} className="surface-parry" role="status">
          Perfect
        </p>
      )}
      {hurtFlash > 0 && <div key={`hurt-${hurtFlash}`} className="surface-hurt" aria-hidden="true" />}
      {/* the reticle (the world kit's, in the game's shape for a blaster: reticleFor.js): up whenever a gun is, or the sights, or a shot's just gone */}
      <Reticle
        className="surface-reticle"
        shape={reticleShape(hero)}
        state={reticleState(null, {
          gun: ((aiming || quest?.shoot || (combat && !combat.saber)) && phase === 'walk') || (mission?.kind === 'chase' && chase && !chase.result && phase === 'ride') || (BATTLES.has(mission?.kind) && !(mission.kind === 'hvv' && combat?.saber) && chase?.phase === 'run' && chase.you?.up && phase === 'walk'),
          sights: Boolean(combat?.ads && !combat.saber && phase === 'walk'),
          hitAt: hitMark ? 0 : null,
          lock: reticleLock(hero, combat),
        })}
      />
      {looking?.prompt && phase === 'walk' && !leaving && !emote?.open && <Prompt k="" verb={looking.prompt} className="surface-look" onClick={() => view.current?.input?.('lookLock')} />}
      {/* the emote wheel (B held, or the Emote button on a phone): the five
          round the middle of the view, clockwise from the top, the one pointed
          at lit; let go over it, or click or tap it, or its number */}
      {emote?.open && phase === 'walk' && !leaving && (
        <div className="surface-wheel" role="menu" aria-label="Emotes">
          <p className="surface-wheel-mid">{coarse ? 'Slide to one' : 'Let go of B over one'}</p>
          {EMOTES.map((eid, i) => {
            const a = wheelAngle(i);
            return (
              <button key={eid} type="button" role="menuitem" className="surface-wheel-slice" data-on={emote.hover === eid || undefined} data-last={emote.last === eid || undefined} style={{ '--sx': Math.sin(a).toFixed(3), '--sy': (-Math.cos(a)).toFixed(3) }} onClick={() => view.current?.input?.('emote', eid)}>
                <span>{EMOTE_NAME[eid]}</span>
                {!coarse && <kbd className="hud-cap surface-key">{i + 1}</kbd>}
              </button>
            );
          })}
        </div>
      )}
      <div className="surface-door" aria-hidden="true" style={{ opacity: fade }} />
      {/* (a touch screen has no E: there the prompt is the button itself, the view's: surface/thumbs.css) */}
      {prompt && !coarse && phase !== 'landing' && phase !== 'leaving' && (
        <p className="surface-prompt" role="status">
          <kbd className="hud-cap surface-key">{padActive ? 'X / Square' : 'E'}</kbd> {prompt}
        </p>
      )}
      {talk && (
        <p key={`talk-${talk.n}`} className="surface-talk" role="status">
          <b>{talk.who}</b> {talk.text}
        </p>
      )}
      <EarnNote notes={earned} />
      {toast && (
        <div key={`toast-${toast.n}`} className="surface-toast" data-done={toast.done ? '' : undefined} data-kind={toast.kind} role="status">
          <p className="surface-toast-title">{toast.title}</p>
          <p className="surface-toast-text">{toast.text}</p>
        </div>
      )}
      {phase === 'landing' && (
        <div className="surface-title" aria-hidden="true">
          <p className="surface-title-world">{sys.name}</p>
          <p className="surface-title-place">{site.place}</p>
          <p className="surface-title-line">
            {site.line}
            <GuideCue touch={coarse} />
          </p>
          <p className="surface-title-skip">Any key to skip</p>
        </div>
      )}

      {/* the corner: who you play as, the way back up, and the world's one
          Menu (the list, the controls in the site's guide, the way out of
          the world); the site's own "?" stays the one button for the guide.
          Quiet (the 3D drawing, or on its way), all of it is the ground menu's, below */}
      {!quiet && (
      <div className="surface-corner">
        <button type="button" className="surface-help-btn" onClick={() => setPicking((p) => !p)} aria-expanded={picking} aria-haspopup="dialog" aria-label={`Loadout: ${heroById(hero.id)?.name ?? heroSpec(hero).name}`} title="Who you play as, and what's in your hand">
          <span className="surface-help-k" aria-hidden="true">
            Loadout
          </span>
          {heroSpec(hero).name}
        </button>
        <button type="button" className="surface-help-btn" onClick={takeOff}>
          Back to orbit
        </button>
        <Menu className="surface-menu" todo={site.quests.length > 0 ? { onOpen: () => setList(true), done: done.length, total: site.quests.length } : null} way={wayOut(pathname)}>
          <MenuItem onClick={() => modes.setOpen(true)}>Change mode</MenuItem>
          {looking && looking.mode !== 'touch' && (
            <MenuItem keep onClick={() => view.current?.input?.('lookMode', looking.mode === 'lock' ? 'drag' : 'lock')}>
              Look: {looking.mode === 'lock' ? 'Click to lock' : 'Drag'}
            </MenuItem>
          )}
        </Menu>
        <ModelCredits where="galaxy-surface" only={kinds} className="surface-credits-corner" />
      </div>
      )}
      {quiet && !leaving && (
        <GroundMenu
          open={menu.open && menuOk}
          tab={menu.tab}
          onTab={(t) => setMenu((m) => ({ ...m, tab: readGroundTab(t) }))}
          onOpen={openMenu}
          onClose={closeMenu}
          enabled={menuOk}
          ship={ship}
          route={pathname}
          only={kinds}
          title={sys.name}
          sub={zone?.name ?? place?.name ?? site.place}
          stats={[
            [heroSpec(hero).name, 'on foot'],
            ...(online.on ? [[(online.room?.peers ?? []).filter((x) => !x.blocked).length + 1, 'online']] : []),
          ]}
          online={online}
          look={
            looking && looking.mode !== 'touch' ? (
              <section className="fm-set" aria-label="On foot">
                <h3 className="fm-h">On foot</h3>
                <label className="fm-toggle">
                  <span>Click to lock the pointer</span>
                  <input type="checkbox" role="switch" checked={looking.mode === 'lock'} onChange={(e) => view.current?.input?.('lookMode', e.target.checked ? 'lock' : 'drag')} />
                </label>
                <p className="fm-text fm-muted">Off, you drag to look round.</p>
              </section>
            ) : null
          }
          world={
            <WorldTab
              world={sys.name}
              place={zone?.name ?? place?.name ?? site.place}
              found={site.places.length - left}
              places={site.places.length}
              done={done.length}
              quests={site.quests.length}
              jobs={jobs.length}
              out={finds.length}
              standing={jobs.length > 0 || jobsDone > 0 ? standingOf(jobsDone) : null}
              quest={quest ? { name: quest.name, text: quest.text } : null}
              hero={heroSpec(hero).name}
              onList={site.quests.length > 0 ? () => (closeMenu(), setList(true)) : null}
              onJobs={jobs.length > 0 ? () => (closeMenu(), setList('jobs')) : null}
              onModes={() => (closeMenu(), modes.setOpen(true))}
              onLoadout={() => (closeMenu(), setPicking(true))}
              onOrbit={() => (closeMenu(), takeOff())}
              // (a touch screen has no B to hold for the wheel, and no button for it among the thumb's: the emotes are here)
              emotes={coarse && phase === 'walk' ? EMOTES.map((eid) => ({ id: eid, name: EMOTE_NAME[eid] })) : null}
              onEmote={(eid) => (closeMenu(), view.current?.input?.('emote', eid))}
            />
          }
        />
      )}
      {modes.open && !picking && <ModeMenu place={sys.name} cards={modes.cards} onPick={playMode} onDeploy={() => setPicking(true)} onClose={() => modes.setOpen(false)} />}
      {picking && <DeployPanel hero={hero} onChange={pickHero} onClose={() => setPicking(false)} system={id} era={eraOf(sys)} stoodIn={stood} arms={skills.arms} />}
      {crew && talkCrew && <Comms control={comms} crew={talkCrew} reduced={reduced} />}
      {!leaving && <Online online={online} ship={ship} />}
      <div className="surface-fade" aria-hidden="true" />
      {entry && <div className="surface-entry" aria-hidden="true" />}
      {leaving === 'fly' && <div className="surface-exit" aria-hidden="true" />}
    </div>
  );
}

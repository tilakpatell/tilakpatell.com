import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import SurfaceView from '../../galaxy/surface/SurfaceView';
import { activePadModal } from '../../games/padModal';
import ChaseHud from '../../galaxy/surface/ChaseHud';
import AssaultHud from '../../galaxy/surface/AssaultHud';
import { voiceFor } from '../../galaxy/surface/voicelines';
import { useOnline } from '../../universe/online/useOnline';
import { wayOut } from '../../worlds/worlds';
import { shouldOpenOnLockLoss } from '../../../lib/escapeLock';
import { Bubble, Exit, Hud, Menu, Objective, Prompt, QuestList, Toast, othersText } from '../../../runtime/hud';
import { letGo } from '../../../runtime/look';
import { useAchievements } from '../../Achievements';
import { ACCENT, planetAchievements, planetMission, planetSite } from '.';
import { readBests, readDone, readFound, writeBest, writeDone, writeFound } from './saves';
import { RIDES } from '../../galaxy/surface/rides';
import { PROPS as GALAXY_PROPS, SCATTER as GALAXY_SCATTER } from '../../galaxy/surface/props';
import { RM_MODELS } from './catalog';
import { createRmFigures } from './cast';
import { PROPS as RM_PROPS, SCATTER as RM_SCATTER } from './props';
import { RM_RIDES } from './rides';
import '../../galaxy/surface/surface.css';
import './planets.css';
import RmEarnNote from '../RmEarnNote';
import { useRmEarn } from '../useRmEarn';
import { seedsOf } from '../earn';
import { GroundMenu, readGroundTab, useFlightMode } from '../../universe/shared/menu';
import { WorldTab } from '../../galaxy/shared/hud';
import { useAdventure } from '../adventure/useAdventure';
import JobRows from './JobRows';
import MissionRow from './MissionRow';
import { planetWin } from './wins';
import { useGroundArrival } from '../arrivalContext';
import { useFrameLoop } from '../../../lib/hooks';

// The planets' kit laid over the galaxy's books (the scene keeps the
// galaxy's rocks and lamps, and the planets' own come first where both
// have a kind), and their people made by the scene's own Meshy cast
// (./cast.js): one set of books for the page's life.
const KIT = {
  models: RM_MODELS,
  rides: { ...RIDES, ...RM_RIDES },
  props: { ...GALAXY_PROPS, ...RM_PROPS },
  scatter: { ...GALAXY_SCATTER, ...RM_SCATTER },
  figures: (cast) => createRmFigures(cast).figure,
};

// a tablet's right thumb on the planets: the jump alone (none of the galaxy's
// fight: nothing here is fought on foot), and what E does as its own button
const BUTTONS = { core: ['jump'], fight: [] };

const CLIMB = 700; // ms after the cruiser's away before the page goes back to space (the end of the climb, as the galaxy's)

// A big planet of the Rick and Morty sector, landed on (#/c-137/<id>,
// pages/RmPlanet.jsx): the galaxy's surface engine on the planet's own site,
// the cruiser coming down and Rick and Morty climbing out, and over it the
// HUD kit's parts: the compass with the places to find, the objective, what
// E does, who's talking, the things to do on M, the mission's own HUD and
// the way back to space. None of the galaxy's war: no heroes, sides or
// ranks. Saves are the planets' own (./saves.js).
// Quiet, as the galaxy's ground (docs/superpowers/specs/2026-11-30-quiet-ground-design.md):
// while the 3D draws or is on its way the site's nav is put away, and the
// top row's buttons (Back to space, Hangar, Menu) are the ground menu's,
// the flight menu's own chip and frame in the cruiser's dress; Esc opens it
// (it took off, with nothing between a slip of the finger and space).
// (`frozen`: the page's Hangar is open over it; `onHangar(tab?)` opens it;
// `skillFx`: the skill tree's, on the crew's perks on foot, as the galaxy's
// worlds have it, but not in a battle)
export default function RmSurface({ id, landingShip, onLeave, frozen = false, onHangar = null, skillFx = null }) {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  // a mission played here (?mission=<id>): the planet's, when it has one by that name
  const mission = useMemo(() => {
    const m = planetMission(id);
    return m && m.id === params.get('mission') ? m : null;
  }, [id, params]);
  const onMission = Boolean(mission);
  const site = useMemo(() => planetSite(id, { mission: onMission }), [id, onMission]);
  const online = useOnline();
  const [found, setFound] = useState(() => readFound()[id] ?? []);
  const [done, setDone] = useState(() => readDone()[id] ?? []);
  // (what's saved as it happens, apart from what's drawn: an event's write
  // never waits on a render)
  const foundNow = useRef(found);
  const doneNow = useRef(done);
  // (a place found and a quest done pay into the one wallet, once each)
  const { earn, note: earned } = useRmEarn(() => [...seedsOf('found', found, id), ...seedsOf('quest', done, id)]);
  // (and a quest done and the mission won are the adventure's wins too: ./wins.js)
  const { feed } = useAdventure();
  // the cruiser's board of odd jobs (the scene's 'jobs' event, ./jobs.js's words), paid each time
  const [jobs, setJobs] = useState([]);
  // (and a place that's an achievement earns it as it's found, or on landing
  // for a save that found it before, and a quest that's one as it's done:
  // ./index.js's PLANET_ACHIEVE and QUEST_ACHIEVE)
  const { unlock } = useAchievements();
  useEffect(() => {
    for (const a of planetAchievements(id, found, done)) unlock(a);
  }, [id, found, done, unlock]);
  const [phase, setPhase] = useState('landing');
  const [prompt, setPrompt] = useState(null);
  const [here, setHere] = useState(null);
  const [zone, setZone] = useState(null);
  const [talk, setTalk] = useState(null); // { who, text, voice, n }
  const [toast, setToast] = useState(null); // { key, text, bad }
  const [quest, setQuest] = useState(null); // { id, name, text, left }
  const [list, setList] = useState(false); // (true, or 'jobs' as J opens it)
  const [chase, setChase] = useState(null); // the mission's view, when it changes
  const chaseFeed = useRef(new Set());
  const [best, setBest] = useState(() => readBests()[id] ?? null);
  const [fresh, setFresh] = useState(false);
  const view = useRef({ live: false });
  // where who's talking stands on the screen (the scene writes it: SurfaceView's
  // talkAt), and the bubble hung over them there while their line is up
  const talkAt = useRef(null);
  const bubble = useRef(null);
  const compass = useRef(null);
  const left = useRef(false);
  const lines = useRef([]);
  const timers = useRef({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  const later = useCallback((key, ms, fn) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  }, []);
  const [coarse] = useState(() => (typeof window !== 'undefined' ? (window.matchMedia?.('(pointer: coarse)').matches ?? false) : false));
  const [drawn, setDrawn] = useState('loading'); // (how far the 3D has got: SurfaceView's onLive; 'flat' with none)
  const arrival = useGroundArrival(drawn);
  const quiet = drawn !== 'flat';
  const [menu, setMenu] = useState({ open: false, tab: 'world' });
  const openMenu = useCallback((tab) => setMenu((m) => ({ open: true, tab: readGroundTab(tab ?? m.tab) })), []);
  const closeMenu = useCallback(() => setMenu((m) => ({ ...m, open: false })), []);
  const lockUi = useRef({});
  lockUi.current = { list, quiet, frozen, arriving: Boolean(arrival?.showing), open: menu.open };
  useEffect(() => {
    if (list) letGo(document);
  }, [list]);
  useFlightMode(quiet);

  // back to space, once: from the end of the cruiser's climb, or at once
  // when there's no 3D to climb in
  const leave = useCallback(
    (wait = CLIMB) => {
      if (left.current) return;
      left.current = true;
      if (wait) later('leave', wait, () => onLeave?.());
      else onLeave?.();
    },
    [onLeave, later],
  );
  const takeOff = useCallback(() => {
    if (left.current) return;
    if (!(view.current.live && view.current.takeOff?.())) leave(0);
  }, [leave]);
  const say = useCallback(
    (text, bad = false) => {
      setToast({ key: Date.now(), text, bad });
      later('toast', 5000, () => setToast(null));
    },
    [later],
  );

  const onEvent = useCallback(
    (e) => {
      if (e.type === 'phase') setPhase(e.phase);
      else if (e.type === 'prompt') setPrompt(e.text);
      else if (e.type === 'here') setHere(e.id);
      else if (e.type === 'zone') setZone(e.id ? { id: e.id, name: e.name } : null);
      else if (e.type === 'talk') {
        setTalk((t) => ({ who: e.who, text: e.text, voice: e.voice ?? null, n: (t?.n ?? 0) + 1, near: true }));
        later('talk', 3500 + e.text.length * 45, () => setTalk(null));
      } else if (e.type === 'say') {
        // lines in turn, each up long enough to read
        const wasEmpty = !lines.current.length;
        lines.current.push(...e.lines);
        const next = () => {
          const l = lines.current.shift();
          if (!l) return setTalk(null);
          setTalk((t) => ({ who: l.who, text: l.text, voice: null, n: (t?.n ?? 0) + 1 }));
          later('talk', 2600 + l.text.length * 42, next);
        };
        if (wasEmpty) next();
      } else if (e.type === 'found') {
        const place = site?.places.find((p) => p.id === e.id);
        if (!place || foundNow.current.includes(e.id)) return;
        foundNow.current = [...foundNow.current, e.id];
        writeFound(id, foundNow.current);
        setFound(foundNow.current);
        earn('found', e.id, id);
        say(`${place.name}. ${place.about}`);
      } else if (e.type === 'quest') setQuest(e.id ? e : null);
      else if (e.type === 'jobs') setJobs(e.list ?? []);
      else if (e.type === 'questDone' && e.job) {
        // an odd job: paid every time, never kept as one of the planet's quests
        earn('job', null, null, Math.max(1, e.pay ?? 1));
        say(e.reward ?? 'Job done.');
      } else if (e.type === 'questDone' && e.id !== mission?.quest?.id) {
        const q = site?.quests.find((x) => x.id === e.id);
        if (!doneNow.current.includes(e.id)) {
          doneNow.current = [...doneNow.current, e.id];
          writeDone(id, doneNow.current);
          setDone(doneNow.current);
          earn('quest', e.id, id);
        }
        if (q) feed({ type: 'win', game: planetWin(id, e.id) });
        say(q?.reward ?? `${q?.name ?? 'Done'}.`);
      } else if (e.type === 'questFail' && e.id !== mission?.quest?.id) say(e.why === 'time' ? 'Out of time. Back to the start of it: try again.' : 'Try that again.', true);
      else if (e.type === 'fell') say('Long way down. Back to the cruiser.', true);
      else if (e.type === 'edge') say(site?.edge ?? 'Nothing out there but more of it. Turn back.');
      else if (e.type === 'mission') {
        for (const f of chaseFeed.current) f(e.view);
        setChase(e.view);
        if (e.event?.type === 'won' && e.view?.result) {
          const run = { t: e.view.result.t, stars: e.view.result.stars };
          feed({ type: 'win', game: planetWin(id, 'mission') });
          const kept = writeBest(id, run);
          setFresh(kept);
          if (kept) setBest(run);
        }
      } else if (e.type === 'lookLost') {
        const cur = lockUi.current;
        if (cur.list) setList(false);
        else if (shouldOpenOnLockLoss({ enabled: cur.quiet && !cur.frozen && !cur.arriving, open: cur.open, otherDialog: Boolean(document.querySelector('[aria-modal="true"]')), hidden: Boolean(document.hidden) })) openMenu();
      } else if (e.type === 'leave') leave();
    },
    [site, id, mission, leave, later, say, earn, feed, openMenu],
  );

  // (a line said to you by someone stood there: its bubble over their head,
  // each frame, while it's up and they're in view; a crew's or a quest's line
  // stays over the foot, the middle. Each line is a new Bubble (its key), so
  // it starts over the foot until the frame places it; the house frame loop,
  // lib/hooks.js's, which rests while the tab is hidden)
  const near = Boolean(talk?.near);
  useFrameLoop(() => {
    const el = bubble.current;
    if (!el) return;
    const spot = talkAt.current;
    const host = view.current?.host?.();
    const box = spot && host && el.offsetParent ? [host.getBoundingClientRect(), el.offsetParent.getBoundingClientRect()] : null;
    if (box) {
      el.style.left = `${Math.round(spot.x + box[0].left - box[1].left)}px`;
      el.style.top = `${Math.round(spot.y + box[0].top - box[1].top)}px`;
      el.dataset.at = '';
    } else {
      el.style.left = el.style.top = '';
      delete el.dataset.at;
    }
  }, near);

  // M for the things to do, Esc to shut the list, or else the menu (quiet;
  // with no 3D, and so no menu, back to the cruiser and up as it was). H is
  // the Hangar's, and the controls are the site's guide, on ?
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (frozen || arrival?.showing) return;
      const modal = activePadModal();
      if (modal && !modal.matches('.rm-planet-list')) return;
      if (e.key === 'm' || e.key === 'M') setList((l) => !l);
      else if ((e.key === 'j' || e.key === 'J') && jobs.length) setList((l) => (l ? false : 'jobs'));
      else if (e.key === 'Escape') {
        if (list) setList(false);
        else if (!quiet) takeOff();
        else if (!e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) {
          e.preventDefault();
          openMenu();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list, takeOff, frozen, arrival?.showing, quiet, openMenu, jobs.length]);

  if (!site) return null;
  const place = site.places.find((p) => p.id === here);
  const unfound = site.places.filter((p) => !found.includes(p.id)).length;
  const objective = quest ? `${quest.name}: ${quest.text}${quest.left != null ? ` · ${quest.left}s` : ''}` : unfound ? `${site.places.length - unfound} of ${site.places.length} places found` : `All ${site.places.length} places found`;
  const others = online?.on ? online.room.peers.filter((p) => !p.blocked && p.where === online.where).length : 0;
  // (the Missions row plays the planet's mission: ?mission=<id>, as the galaxy's)
  const playMission = () => (closeMenu(), setParams((p) => ({ ...Object.fromEntries(p), mission: planetMission(id).id }), { replace: true }));
  // (a mission running has its own card, the chase's: no objective line under it, whatever its kind)
  const fighting = Boolean(mission) && chase && !chase.result;
  const accent = { '--accent': ACCENT, '--accent-text': ACCENT, '--btn-bg': ACCENT, '--btn-ink': '#03040a' };
  return (
    <div className="dark-scope surface-page rm-surface" style={accent} data-phase={phase} data-quiet={quiet ? '' : undefined}>
      <RmEarnNote note={earned} />
      <h1 className="sr-only">
        {site.name}: {site.place}
      </h1>
      <SurfaceView landingShip={landingShip} landed={Boolean(arrival)} arrivalPlaying={Boolean(arrival?.showing)} site={site} missionSpec={mission} {...KIT} ship="cruiser" loadout={null} found={found} done={done} compass={compass} talkAt={talkAt} buttons={BUTTONS} net={online?.client ?? null} handle={view} onEvent={onEvent} onLive={setDrawn} frozen={frozen || Boolean(arrival?.showing) || Boolean((list || menu.open) && !online?.on)} padBlocked={Boolean(list || menu.open)} skillFx={mission?.kind === 'assault' ? null : skillFx} />

      {/* the compass: the way to each place, the quest and the cruiser (the scene slides each mark by its data-id) */}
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
          <b>Cruiser</b>
          <em className="d" />
        </span>
        {site.places.map((p) => (
          <span key={p.id} data-id={p.id} className="surface-mark" data-found={found.includes(p.id) ? '' : undefined}>
            <i />
            <b>{found.includes(p.id) ? p.name : '?'}</b>
            <em className="d" />
          </span>
        ))}
      </div>

      <Hud
        className="rm-hud"
        brand={
          <>
            <p className="rm-hud-world">{site.name}</p>
            <p className="rm-hud-place">{zone?.name ?? place?.name ?? site.place}</p>
            {/* (quiet, the count of places comes for a moment as you land and as it changes, as the galaxy's: surface.css; a quest's line stays) */}
            {phase !== 'landing' && !fighting && <Objective key={quest ? 'quest' : `count|${unfound}`} className={quest ? 'rm-objective' : 'rm-objective surface-comes'} text={objective} />}
          </>
        }
        tools={
          <>
            <Exit label="Back to space" onLeave={takeOff} className="btn btn-ghost btn-sm rm-exit" />
            {onHangar && (
              <button type="button" className="btn btn-ghost btn-sm rm-exit rm-hangar-btn" onClick={() => onHangar()} aria-haspopup="dialog" aria-keyshortcuts="H" title="Hangar: the crew’s looks, and the cruiser’s arms, powers, skills and shipyard (H)">
                Hangar
              </button>
            )}
            <Menu className="rm-menu" todo={site.quests.length || jobs.length ? { onOpen: () => setList(true), done: done.length, total: site.quests.length } : null} players={online ? { available: true, on: Boolean(online.on), count: others, onJoin: null } : null} way={wayOut(pathname)} />
          </>
        }
        // (a touch screen has no E: there the prompt is the button itself, the view's own, with the thumb's)
        foot={prompt && !coarse && phase !== 'landing' && phase !== 'leaving' ? <Prompt verb={prompt} className="rm-prompt" /> : null}
      >
        <Toast toast={toast} className="rm-toast" />
        {talk && <Bubble key={talk.n} ref={bubble} className="rm-talk" name={talk.who} line={talk.text} voice={talk.voice ?? voiceFor(talk.who)} />}
        {list && (
          <QuestList padMenu className="rm-planet-list" title={`Things to do on ${site.name}`} quests={site.quests.map((q) => ({ id: q.id, name: q.name, done: done.includes(q.id), open: true, blurb: q.about }))} next={quest?.id} onClose={() => setList(false)} onGo={(q) => (view.current?.input?.('track', q.id), setList(false))} canGo={(q) => !q.done}>
            <JobRows jobs={jobs} busy={quest?.name ?? null} onTake={(jid) => (view.current?.input?.('track', jid), setList(false))} />
          </QuestList>
        )}
        {others > 0 && <p className="rm-others">{othersText(others)}</p>}
      </Hud>

      {quiet && (
        <GroundMenu
          open={menu.open && !frozen}
          tab={menu.tab}
          onTab={(t) => setMenu((m) => ({ ...m, tab: readGroundTab(t) }))}
          onOpen={openMenu}
          onClose={closeMenu}
          enabled={!frozen && !list}
          ship="cruiser"
          route={pathname}
          where="c-137"
          title={site.name}
          sub={zone?.name ?? place?.name ?? site.place}
          stats={others > 0 ? [[others, others === 1 ? 'other here' : 'others here']] : []}
          online={online}
          keys={`1–7 change tab${site.quests.length || jobs.length ? ' · M things to do' : ''}${jobs.length ? ' · J odd jobs' : ''}${onHangar ? ' · H the Hangar' : ''}`}
          world={
            <>
              <WorldTab
                world={site.name}
                place={zone?.name ?? place?.name ?? site.place}
                found={site.places.length - unfound}
                places={site.places.length}
                done={done.length}
                quests={site.quests.length}
                jobs={jobs.length}
                onJobs={jobs.length ? () => (closeMenu(), setList('jobs')) : null}
                quest={quest ? { name: quest.name, text: quest.text } : null}
                listKey="M"
                onList={site.quests.length ? () => (closeMenu(), setList(true)) : null}
                kit={{ label: 'Hangar', key: 'H', note: 'the crew and the cruiser' }}
                onLoadout={onHangar ? () => (closeMenu(), onHangar()) : null}
                orbit="Back to space"
                onOrbit={() => (closeMenu(), takeOff())}
              />
              <MissionRow mission={planetMission(id)} best={best} on={Boolean(mission)} onPlay={playMission} />
            </>
          }
        />
      )}

      {mission && mission.kind !== 'assault' && <ChaseHud view={chase} feed={chaseFeed} mission={mission} best={best} fresh={fresh} onAgain={() => view.current?.input?.('restart')} onBack={takeOff} />}
      {mission?.kind === 'assault' && <AssaultHud view={chase} feed={chaseFeed} mission={mission} best={best} fresh={fresh} onSide={(k) => view.current?.input?.('side', k)} sworn={null} onDeploy={(p) => view.current?.input?.('deploy', p)} onAgain={() => view.current?.input?.('restart')} onBack={takeOff} />}

      {phase === 'landing' && (
        <div className="surface-title" aria-hidden="true">
          <p className="surface-title-world">{site.name}</p>
          <p className="surface-title-place">{site.place}</p>
          <p className="surface-title-line">{site.line}</p>
          <p className="surface-title-skip">{coarse ? 'Tap to skip' : 'Any key to skip'}</p>
        </div>
      )}
    </div>
  );
}

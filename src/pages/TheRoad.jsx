import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useDocumentTitle, useMediaQuery, useReducedMotion } from '../lib/hooks';
import { use3D } from '../lib/gpu';
import { WorldHost, useWorld } from '../runtime';
import { Hud, Letterbox, Menu, MenuItem, Prompt, Toast, TouchButton, letterbox } from '../runtime/hud';
import { wayOut } from '../components/worlds/worlds';
import { useAchievements } from '../components/Achievements';
import roadModule from '../components/middleearth/road/module';
import { STAGES, stageById } from '../components/middleearth/road/stages/index';
import { BOOT_ROW } from '../components/middleearth/road/boot';
import LoadingVeil from '../components/worlds/LoadingVeil';
import { usePrepareWait } from '../components/worlds/usePrepareWait';
import WorldFallback from '../components/worlds/WorldFallback';
import SmokeRings from '../components/middleearth/SmokeRings';
import Ribbon from '../components/middleearth/road/Ribbon';
import { markAt } from '../components/middleearth/road/line';
import TitleCard from '../components/middleearth/road/TitleCard';
import LoreCard from '../components/middleearth/road/LoreCard';
import ResumeCard from '../components/middleearth/road/ResumeCard';
import DeedCard from '../components/middleearth/road/DeedCard';
import Said from '../components/middleearth/road/Said';
import { nameOf, saidFor } from '../components/middleearth/road/talk';
import { ROOM } from '../components/middleearth/road/riders.rules';
import { useTravellers } from '../components/middleearth/shared/travellers';
import { TALES } from '../components/middleearth/road/stages/tales';
import { MAP, bookPageForStage, playForStage } from '../components/middleearth/redbook/routes';
import Ways from '../components/middleearth/WaysGuide';
import { playLabel } from '../components/middleearth/ways';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '../styles/lazy/road.css';
import { WorldMenu, WorldMenuItem, useWorldMenu } from '../components/universe/shared/menu';

const TITLE_FOR = 7000; // ms a stage’s card stays (its tale to read)
const FIRST_FOR = 10000; // the Road’s own card, which says how to walk it
// (the Menu's players line, in the Road's words)
const RIDERS_LORE = { off: 'Go online, and see the others riding the Road: each a pale traveller on the verge, their name over them', on: 'Everyone else on this stage of the Road: H raises your staff to them, and they see each deed you do. Open your party to invite them, chat or say a quick line' };

// The Road through Middle-earth (/middle-earth/road, ?at=moria): one ride
// from Bag End to the Grey Havens on the world runtime, and the HUD over
// it from the kit: the prompt, the ribbon of stages, the title and lore
// cards, the Menu, the resume card and the letterbox; and the Road's own:
// what it waits for you to do (the deed card), what the company says (the
// subtitles, one line at a time) and a word with them (T, or Talk); and,
// online, the others riding: who rides with you (under the stage's name),
// a hail to them (H, or Hail) and theirs to you (the toast).
export default function TheRoad() {
  useDocumentTitle('The Road · Middle-earth');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduced = useReducedMotion();
  const three = use3D();
  const [attempt, setAttempt] = useState(0);
  const { unlock } = useAchievements();
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const portrait = useMediaQuery('(orientation: portrait)');
  // (the address is read once: the world keeps the ride after that)
  const [props] = useState(() => ({ at: params.get('at'), reduced }));
  const [title, setTitle] = useState(null);
  const [ways, setWays] = useState(false); // the guide to Middle-earth’s three parts
  const [lore, setLore] = useState(null);
  const [offer, setOffer] = useState(null);
  const [clock, setClock] = useState({ auto: !reduced, mode: 'idle', holding: false });
  const [at, setAt] = useState({ s: 0, stage: STAGES[0].id });
  const [bars, setBars] = useState(true);
  const [deed, setDeed] = useState(null);
  const [talk, setTalk] = useState(null);
  const [companyControls, setCompanyControls] = useState('');
  const [said, setSaid] = useState(null);
  const [riding, setRiding] = useState(''); // who rides with you now (road/company.js's line)
  const [toast, setToast] = useState(null); // a hail, yours or theirs
  const lines = useRef([]); // the lines waiting their turn
  const saying = useRef(null); // the one shown
  const mark = useRef(null);
  const menu = useRef(null);
  const lastLore = useRef(null);

  // the menu every world has (universe/menu/WorldMenu.jsx: your crew, your cargo, the ways on), on the module's Esc
  const worldMenu = useWorldMenu();
  const toMenu = worldMenu.told;
  const onEvent = useCallback((e) => {
    if (e.type === 'stage') setTitle({ key: `${e.id}-${Date.now()}`, ...e });
    else if (e.type === 'mode') setClock({ auto: e.auto, mode: e.mode, holding: e.holding });
    else if (e.type === 'resume') setOffer(e);
    else if (e.type === 'progress') {
      // (the mark through its element; React only hears a new stage)
      mark.current?.style.setProperty('--at', String(markAt(STAGES, e.s)));
      setAt((was) => (was.stage === e.stage ? was : { s: e.s, stage: e.stage }));
    } else if (e.type === 'lore') setLore(lastLore.current);
    else if (e.type === 'menu') toMenu(); // (the module's Esc: never while the offer to carry on is up, which keeps it)
    else if (e.type === 'end') {
      // (the end is the desk: Bag End's study, the book open, and play it yourself)
      if (e.ridden) unlock('lotrRoad');
      navigate('/middle-earth?from=road');
    }
    else if (e.type === 'deed') setDeed(e.label ? e : null);
    else if (e.type === 'talk') setTalk(e.who ? e : null);
    else if (e.type === 'company-controls') setCompanyControls(e.text);
    else if (e.type === 'company') setRiding(e.text);
    else if (e.type === 'hailed') setToast({ key: Date.now(), text: `${e.name} hails you` });
    else if (e.type === 'hail') setToast({ key: Date.now(), text: e.to === 1 ? 'You raise your staff to the rider here' : `You raise your staff to the ${e.to} riders here` });
    else if (e.type === 'line' && e.text) {
      // (queued: a beat's three voices are read one after another)
      const line = { who: e.who, text: e.text, key: `${e.who}-${Date.now()}-${lines.current.length}` };
      if (saying.current) lines.current.push(line);
      else {
        saying.current = line;
        setSaid(line);
      }
    }
  }, [navigate, unlock, toMenu]);
  const { host, status, rt, progress, meant } = useWorld(roadModule, { props, onEvent, attempt });
  // the wait behind the veil: the stage it opens on built, its shaders off the
  // frame (road/boot.js), smoke rings to blow meanwhile; the stage named when
  // the address names it (a save's is the world's to say)
  const on = status === 'on';
  const waiting = meant ? !on : Boolean(three.held);
  const patience = usePrepareWait(roadModule, progress, meant && !on);
  const bound = props.at ? stageById(String(props.at).split(':')[0]) : null;
  const api = useCallback(() => (rt?.current?.module === roadModule ? rt.current.world : null), [rt]);
  // the others riding the Road now: the room is held here, and the world
  // sends your step into it and draws them (road/riders.js)
  const trav = useTravellers('road', status === 'on', ROOM);
  const travRef = trav.ref;
  useEffect(() => {
    if (status === 'on') api()?.online?.(() => travRef.current);
  }, [status, api, travRef]);

  useEffect(() => {
    if (!title) return undefined;
    const t = setTimeout(() => setTitle(null), title.first ? FIRST_FOR : TITLE_FOR);
    return () => clearTimeout(t);
  }, [title]);
  // each line its time to read, then the next (none read while a stage's
  // card is up: they wait, so the two never sit over each other)
  useEffect(() => {
    if (!said || title) return undefined;
    const t = setTimeout(() => {
      saying.current = lines.current.shift() ?? null;
      setSaid(saying.current);
    }, saidFor(said.text));
    return () => clearTimeout(t);
  }, [said, title]);
  useEffect(() => {
    if (!lore) return undefined;
    lastLore.current = lore;
    const t = setTimeout(() => setLore(null), 12000);
    return () => clearTimeout(t);
  }, [lore]);

  const stage = STAGES.find((st) => st.id === at.stage) ?? STAGES[0];
  const holding = clock.holding;
  const prompt = reduced ? { k: 'Enter', verb: 'Next' } : clock.auto ? { k: 'Shift', verb: 'Run' } : { k: 'W', verb: 'Walk on' };
  const talkPrompt = talk && !deed ? <Prompt k="T" verb="Talk" thing={talk.name} touch={touch} onClick={() => api()?.talk()} /> : null;
  const walkAlt = !reduced && !clock.auto ? <Prompt k="Space" verb="Let the road walk" touch={touch} onClick={() => api()?.setAuto(true)} /> : null;
  // (only with someone in the stage to see it)
  const hailPrompt = trav.count > 0 && !deed ? <Prompt k="H" verb="Hail" thing={trav.count === 1 ? 'the rider here' : 'the riders here'} touch={touch} onClick={() => api()?.hail()} /> : null;
  const alt = walkAlt || talkPrompt || hailPrompt ? (
    <>
      {walkAlt}
      {talkPrompt}
      {hailPrompt}
    </>
  ) : null;

  return (
    <div className="pt-[var(--nav-h)]">
      <WorldHost world={{ host }} className="road-stage" data-holding={holding || undefined}>
        <LoadingVeil
          className="road-veil"
          shown={waiting}
          progress={on ? 1 : progress.value}
          step={progress.step}
          kicker={bound ? 'The Road' : 'Middle-earth'}
          title={bound ? bound.name : 'The Road goes ever on'}
          stages={BOOT_ROW}
          pastime={<SmokeRings active={waiting} />}
          waiting={patience.waiting}
          onSkip={patience.onSkip}
        />
        {!meant && !three.held && <WorldFallback name="The Road" status={status} three={three} way={wayOut(pathname)} onRetry={() => setAttempt((a) => a + 1)} />}
        <Letterbox on={on && letterbox({ holding, portrait, reduced, off: !bars })} />
        {(meant || three.held) && (
          <Hud
            className="road-hud"
            touch={touch}
            brand={
              <p className="road-brand">
                <span className="road-brand-eyebrow">The Road</span>
                <span className="road-brand-name">{stage.name}</span>
                {riding && trav.on && <span className="road-brand-with">{riding}</span>}
                {companyControls && <span className="road-brand-eyebrow">{companyControls}</span>}
              </p>
            }
            tools={
              <div ref={menu}>
                <Menu className="road-menu" way={wayOut(pathname)} players={{ available: trav.available, on: trav.on, count: trav.count, allies: trav.allies, onJoin: trav.join }} noun="riders" lore={RIDERS_LORE}>
                  {!reduced && (
                    <MenuItem keep aria-pressed={clock.auto} onClick={() => api()?.setAuto(!clock.auto)}>
                      Let the road walk itself · {clock.auto ? 'on' : 'off'}
                    </MenuItem>
                  )}
                  {!reduced && (
                    <MenuItem keep aria-pressed={bars} onClick={() => setBars((v) => !v)}>
                      Letterbox · {bars ? 'on' : 'off'}
                    </MenuItem>
                  )}
                  {playForStage(stage.id) && <MenuItem onClick={() => navigate(`/middle-earth/${playForStage(stage.id)}`)}>{playLabel(playForStage(stage.id))} · this place’s chapter</MenuItem>}
                  <MenuItem onClick={() => navigate(`/middle-earth?page=${bookPageForStage(stage.id)}`)}>Read it in the Red Book</MenuItem>
                  <MenuItem onClick={() => navigate(MAP)}>The map · pick a chapter to play</MenuItem>
                  <MenuItem onClick={() => setWays(true)}>The ways through Middle-earth</MenuItem>
                  <MenuItem onClick={() => api()?.restart()}>Start again</MenuItem>
                  <MenuItem onClick={() => api()?.skipToEnd()}>Skip to the end</MenuItem>
                  <WorldMenuItem menu={worldMenu} />
                </Menu>
              </div>
            }
            foot={
              <div className="road-foot">
                {!touch && <Prompt k={prompt.k} verb={prompt.verb} onClick={() => (reduced ? api()?.next() : api()?.setAuto(!clock.auto))} alt={alt} />}
                <Ribbon stages={STAGES} s={at.s} names={touch || portrait ? 'current' : 'all'} markRef={mark} onJump={(id) => api()?.goTo(id)} />
              </div>
            }
            thumbs={
              <div className="road-thumbs">
                {trav.count > 0 && !deed && (
                  <TouchButton size={52} onPress={() => api()?.hail()} aria-label="Hail the riders here">
                    Hail
                  </TouchButton>
                )}
                {talk && !deed && (
                  <TouchButton size={52} onPress={() => api()?.talk()} aria-label={`Talk to ${talk.name}`}>
                    Talk
                  </TouchButton>
                )}
                {/* (under reduced motion nothing walks on its own: Next, a still at a time, is the big thumb) */}
                {!reduced && (
                  <TouchButton size={52} onPress={() => api()?.press('run', true)} onRelease={() => api()?.press('run', false)} aria-label="Run">
                    Run
                  </TouchButton>
                )}
                <TouchButton size={reduced ? 52 : 76} onPress={() => api()?.press('walk', true)} onRelease={() => api()?.press('walk', false)} aria-label="Walk">
                  Walk
                </TouchButton>
                {reduced && (
                  <TouchButton size={76} onPress={() => api()?.next()} aria-label="Next">
                    Next
                  </TouchButton>
                )}
              </div>
            }
          >
            {title && !offer && <TitleCard key={title.key} name={title.name} date={title.date} tale={TALES[title.id]} first={title.first} />}
            {!offer && <DeedCard deed={deed} touch={touch} api={api} />}
            {!offer && !title && said && <Said key={said.key} line={{ name: nameOf(said.who, stage.id), text: said.text }} />}
            {lore && <LoreCard card={lore} />}
            {!offer && <Toast toast={toast} />}
            {offer && (
              <ResumeCard
                stage={offer.name}
                onCarryOn={() => {
                  setOffer(null);
                  api()?.carryOn();
                }}
                onRestart={() => {
                  setOffer(null);
                  api()?.restart();
                }}
              />
            )}
          </Hud>
        )}
      </WorldHost>
      {ways && <Ways here="road" onClose={() => setWays(false)} />}
      <WorldMenu
        menu={worldMenu}
        title="The Road through Middle-earth"
        sub={stage.name}
        where="middle-earth"
        chip={false}
        ways={[
          { label: 'The map', note: 'pick a chapter to play', to: MAP },
          { label: 'The Red Book', note: 'Bag End, the book open', to: '/middle-earth' },
        ]}
      />
    </div>
  );
}

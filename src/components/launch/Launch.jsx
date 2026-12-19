import { lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ErrorBoundary from '../ErrorBoundary';
import { useAchievements } from '../Achievements';
import { WORDS } from '../../lib/words';
import { local, prefersReducedMotion } from '../../lib/hooks';
import { gpu, mode3D, resolve3D } from '../../lib/gpu';
import { introPlaying } from '../../lib/stale';
import { isMapPath, readStart, saveStart } from '../../lib/view';
import { INTRO_EVENT, markSeen } from '../../lib/visit';
import { audioContext } from '../../lib/audio';
import { setAwayCover } from '../../lib/arrival';
import { mapMade, mapState, onMapState } from '../../lib/mapReady';
import { TOUR_KEY, writeProgress } from '../../lib/tour';
import { after, arrival, cardAfterFlash, covers, firstStage, mapAhead, readPath, visitOf, waysIn } from './rules';
import { useMapState } from './useLaunch';

// The launch: everything between arriving at the front door (/) and flying
// the universe, in one place (rules.js has its rules). index.html decides a
// visit gets one (html[data-intro], by lib/visit's doorFor: '1' a first
// visit, 'back' a return with no pick kept, 'go' a return who picked the
// universe, at the front door only) and covers the page until it starts. Then:
//
//   welcome → quick tour → opening crawl → cockpit → arrival → the universe
//
// any part skipped (Skip to the universe, Skip the intro, Esc) straight to
// the arrival. A return who picked the universe opens on the arrival, with
// nothing to press: its card greets them and has the intro and the classic
// site under its bar. A return who picked the classic site never gets here
// (index.html sends them to /home). A return with no pick kept meets the
// welcome's return face, the universe first with the intro beside it. And
// the intro asked for again (lib/visit's replayIntro: ⌘K, the settings)
// plays from the welcome wherever the visitor is, as a 'replay': it keeps
// nothing and changes nothing kept, its second button and Esc put it away,
// and it ends in the universe as the intro does. The whole time the page underneath
// is covered (html[data-covered]): the universe map is made behind the
// cover, a slice at a time in the page's idle moments (universe/
// prepFrame.js), so it isn't drawn, and nothing over it waits on it. The
// arrival keeps a cover up, with the map's bar, until the map is made
// (lib/mapReady), then holds its card over the map's first frame and fades
// off it, so whoever comes out early never sees it half made; the cockpit's
// white holds a while on it first. A launch that gets to its cruise with the
// map not made flies on in its tunnel (or the cruiser's flume) till it is
// (cockpit/scene.js), so the arrival's card is only for one that waited its
// longest, or was skipped out of. ⌘K's "Back to the cockpit" plays the
// cockpit again from anywhere, with the arrival after it.
//
// Rick's cruiser goes through his portal onto the Curve's own page
// (lib/arrival.js's awayPath), and the portal is its loading: as its cruise
// begins, down the flume, the launch takes the page straight to /curve under
// the cockpit, never by the map, and uncovers it once it's up, so the Curve
// is made and draws its first frame there (a world under html[data-covered]
// holds still, and the flume waits on that frame: curve/ready.js), its own
// loading card held down while the cockpit covers it (setAwayCover). Its
// flash clears onto the Curve, drawing; there's no arrival's card after it,
// which is the map's: a flume let go early (Esc, or CRUISE_MOST) clears onto
// the Curve's own.

const OpeningCrawl = lazy(() => import('../experience/OpeningCrawl'));
const Cockpit = lazy(() => import('../cockpit/Cockpit'));
// (the welcome and the tour in one frame, one file: Opening.jsx)
const Opening = lazy(() => import('./Opening'));
const Arrive = lazy(() => import('./Arrive'));

// (a chunk fetched ahead of need whose failure is nobody's: App.jsx's `ahead`)
const ahead = (p) => p.catch(() => {});

const cover = (on) => {
  const el = document.documentElement;
  if (on) el.dataset.covered = '';
  else if ('covered' in el.dataset) {
    delete el.dataset.covered;
    window.dispatchEvent(new Event('tp:uncover'));
  }
};
// (the page under it has the focus next, as the cockpit's launch gives it)
const focusMain = () => setTimeout(() => document.getElementById('main')?.focus({ preventScroll: true }), 0);
const made = () => mapMade(mapState().state);
// the path as the address has it now: a navigate() moves it at once, the
// location React gives a render later (a pick on the classic site's
// welcome goes to the map in the same click that starts the arrival)
const pathNow = () => window.location.hash.replace(/^#/, '').split('?')[0] || '/';
const UNCOVER_AFTER = 80; // ms: the arrival's card painted before the map under it draws

function Run() {
  const navigate = useNavigate();
  const [door] = useState(() => document.documentElement.dataset.intro);
  const [doorWays] = useState(() => waysIn({ visit: visitOf(door), start: readStart() }));
  const { notify } = useAchievements();
  // (read again as a replay starts: Settings' Motion may have changed since the page loaded)
  const [reduced, setReduced] = useState(prefersReducedMotion);
  // the intro asked for from the arrival's card, its first part still loading: the arrival stands down
  const asked = useRef(false);
  const [stage, setStage] = useState(() => firstStage(door));
  const [ride, setRide] = useState(null); // ⌘K's cockpit again: { vehicle }, or null for the front door's
  const [replay, setReplay] = useState(false); // the intro asked for again: nothing picked, nothing kept changed
  const [greet, setGreet] = useState(() => firstStage(door) === 'arrive'); // a return sent straight into the arrival: its card greets them
  const visit = replay ? 'replay' : visitOf(door);
  const ways = useMemo(() => (replay ? waysIn({ visit: 'replay' }) : doorWays), [replay, doorWays]);
  const [peaked, setPeaked] = useState(false); // the cockpit's flash has come: the arrival waits under its white
  const [cruising, setCruising] = useState(false); // the cockpit's launch flying on in the jump while the map is made
  // the page the cockpit's launch goes straight on to (Rick's portal: '/curve'), null for the map; and as
  // the callbacks read it, said a moment ago (a skip has the flash and the end in one go)
  const [away, setAway] = useState(null);
  const awayNow = useRef(null);
  const [arriveUp, setArriveUp] = useState(false); // the arrival mounted once it's wanted, and kept for its fade
  const arriveUpRef = useRef(false);
  const map = useMapState();

  // a visit had: the next one is a return (index.html)
  useEffect(() => {
    if (stage) markSeen();
    if (stage !== 'arrive') asked.current = false;
    // (any arrival after another part is the launch's own, not a greeting)
    if (stage && stage !== 'arrive') setGreet(false);
  }, [stage]);
  // what comes next, fetched while this part is up: the map's code behind a
  // welcome that leads to it, the intro's parts once it may be started
  useEffect(() => {
    // (and with no launch at all, a link straight to the map: rules.js's mapAhead)
    // (the 3D asked about only where it decides: the first asking makes a context to look)
    const path = pathNow();
    const onMap = isMapPath(path);
    if (mapAhead({ stage, ways, path, onMap, start: readStart(), three: !stage && onMap && resolve3D(mode3D(), gpu()) })) {
      ahead(import('../../pages/Front'));
      ahead(import('../universe/scene'));
    }
    // (the arrival, small, behind every part: whichever is left early needs it)
    if (stage) ahead(import('./Arrive'));
    // (and the tour's frame behind a greeting, whose card can ask for it)
    if (stage === 'arrive' && greet) ahead(import('./Opening'));
    const intro = stage === 'tour' || stage === 'crawl' || (stage === 'welcome' && ways.main === 'intro');
    if (intro && !reduced) {
      ahead(import('../experience/OpeningCrawl'));
      // (the crew, the biggest part, once the crawl's begun: the tour may yet be skipped)
      ahead(import('../cockpit/load').then((m) => m.preloadCockpit('falcon', { crew: stage === 'crawl' })));
      ahead(import('../cockpit/Cockpit'));
      ahead(import('../../runtime/browser'));
      ahead(import('../hyperspace3d/load').then((m) => m.preloadJump()));
    }
  }, [stage, ways, reduced, greet]);
  useEffect(() => {
    cover(covers(stage) && !(stage === 'arrive' && arriveUpRef.current && made()));
    if (stage !== 'cockpit') {
      setPeaked(false);
      setCruising(false);
      setAway(null);
      awayNow.current = null;
      setAwayCover(false);
    }
  }, [stage]);
  useEffect(
    () => () => {
      cover(false);
      setAwayCover(false);
    },
    [],
  );
  // (a reload for the new build in the middle of a first visit's launch plays it again: lib/stale;
  // a return's, or the intro asked for again, forgets nothing)
  useEffect(() => introPlaying(Boolean(stage) && !ride && !replay && door === '1'), [stage, ride, replay, door]);

  // ⌘K: back to the cockpit, from anywhere
  useEffect(() => {
    const again = (e) => {
      if (stage) return;
      ahead(import('../cockpit/load').then((m) => m.preloadCockpit(e.detail?.vehicle)));
      setRide({ vehicle: e.detail?.vehicle ?? null });
      setStage('cockpit');
    };
    window.addEventListener('tp:cockpit', again);
    return () => window.removeEventListener('tp:cockpit', again);
  }, [stage]);

  // the intro again, from anywhere (lib/visit's replayIntro)
  useEffect(() => {
    const again = () => {
      if (stage) return;
      setReduced(prefersReducedMotion());
      setReplay(true);
      setStage('welcome');
    };
    window.addEventListener(INTRO_EVENT, again);
    return () => window.removeEventListener(INTRO_EVENT, again);
  }, [stage]);

  const finish = useCallback(() => {
    cover(false);
    setStage(null);
    setRide(null);
    setReplay(false);
    focusMain();
  }, []);

  // The arrival (rules.js's `arrival`): uncovered once the map is made, so
  // it draws its first frame under the card; let go once that's drawn (or
  // the visitor isn't on the map). Checked as the map says, and a few times
  // a second for the waits with no word from it.
  useEffect(() => {
    if (stage !== 'arrive') return undefined;
    const since = performance.now();
    let uncoveredAt = null;
    let later = 0;
    let done = false;
    const check = () => {
      // (the intro asked for from its card: it is not let go under the tour that's coming)
      if (done || asked.current) return;
      const now = performance.now();
      const step = arrival({
        map: mapState(),
        since,
        now,
        uncoveredAt,
        onMap: isMapPath(pathNow()),
      });
      if (step === 'uncover' && uncoveredAt == null) {
        uncoveredAt = now;
        // (a moment after the card's first paint: the map's first frame can
        // hold the page a while on a weak chip, and the card is what shows)
        later = setTimeout(() => cover(false), UNCOVER_AFTER);
      }
      if (step !== 'done') return;
      done = true;
      finish();
    };
    check();
    const off = onMapState(check);
    const t = setInterval(check, 250);
    return () => {
      off();
      clearInterval(t);
      clearTimeout(later);
    };
  }, [stage, finish]);

  // the welcome's ways in (rules.js's waysIn): each is the front door's
  // choice too, kept (lib/view's saveStart), so a return opens on it
  const pick = (way) => {
    // the intro asked for again: put away, or played from where the visitor
    // is (the cockpit's launch takes them out to the map)
    if (way === 'back') return finish();
    if (replay) return setStage('tour');
    // (the classic site, or its résumé page for whoever came for that)
    const read = readPath(way);
    if (read) {
      saveStart('home');
      cover(false);
      setStage(null);
      if (pathNow() !== read) navigate(read, { replace: true });
      focusMain();
      return;
    }
    saveStart('universe');
    // (the front door may have sent a kept classic pick on to /home under the welcome)
    if (!isMapPath(pathNow())) navigate('/', { replace: true });
    setStage(way === 'intro' ? 'tour' : 'arrive');
  };
  // the quick tour seen (finished or skipped part way): the map's offer of a
  // longer tour isn't made over it as well (the guide has them)
  const toured = () => local.set(TOUR_KEY, writeProgress(local.get(TOUR_KEY, null), {}));
  // On to a part that loads (the crawl, the cockpit) in a transition: the
  // part on screen stays up until the next can draw, rather than a gap of
  // the cover between them while its file comes
  const onTo = useCallback((next) => startTransition(() => setStage(next)), []);
  // On to the page the cockpit's launch goes straight to (Rick's portal: the
  // Curve's), under the cockpit, which covers it whole, its loading card held
  // down while `over`; and uncovered once it's the page up, so it's made and
  // draws its first frame there (a world under html[data-covered] holds still,
  // and the flume waits on that frame). Not before: the page it leaves, up
  // still while the next one's code comes, would wake and draw under the flume
  const goAway = useCallback(
    (to, over) => {
      awayNow.current = to;
      setAway(to);
      setAwayCover(over);
      if (pathNow() !== to) navigate(to);
    },
    [navigate],
  );
  const { pathname } = useLocation();
  useEffect(() => {
    if (away && pathname === away) cover(false);
  }, [away, pathname]);
  const closeCrawl = useCallback(() => onTo('cockpit'), [onTo]);
  // the arrival's ways out, for a return sent straight into it: the intro
  // (the tour at once: the welcome's button has been pressed, in effect, and
  // the card stays up till the tour can draw) or the classic site, kept
  const greeted = {
    onIntro: () => {
      audioContext(); // inside the click, so the crawl's music may play
      asked.current = true;
      setReduced(prefersReducedMotion());
      startTransition(() => {
        setReplay(true);
        setStage('tour');
      });
    },
    onClassic: () => {
      // (the kept pick changes: said in the switch's one sentence, components/ViewSwitch)
      const changed = readStart() !== 'home';
      pick('classic');
      if (changed) notify(WORDS.classicSite, WORDS.opensHere);
    },
  };

  const arriving = stage === 'arrive' || (stage === 'cockpit' && peaked && cardAfterFlash({ away, map }));
  useEffect(() => {
    if (arriving) {
      arriveUpRef.current = true;
      setArriveUp(true);
    }
  }, [arriving]);
  // (made after the flash, the cockpit's white still up: uncovered under it then, as it is at the
  // flash when it's made by then. The arrival, which had it till now, steps down, and the cover
  // stayed up under the white with nothing on it till the cockpit had gone)
  useEffect(() => {
    if (stage === 'cockpit' && peaked && mapMade(map.state)) cover(false);
  }, [stage, peaked, map.state]);
  // (the map told it's waited on now, html[data-arriving]: its shaders as
  // fast as they go, where behind the welcome and the tour they go gently,
  // universe/prepFrame.js's readingIn; and so while the cockpit cruises)
  const waitedOn = arriving || cruising;
  useEffect(() => {
    const el = document.documentElement;
    if (waitedOn) el.dataset.arriving = '';
    else delete el.dataset.arriving;
    return () => delete el.dataset.arriving;
  }, [waitedOn]);
  // (one boundary for every part, already up from the welcome on: a part
  // that's still loading, asked for in a transition (onTo), leaves the one
  // on screen up until it can draw)
  return (
    <Suspense fallback={null}>
      {/* (one element for both, so the frame stays up from the welcome into the tour) */}
      {(stage === 'welcome' || stage === 'tour') && (
        <Opening
          stage={stage}
          visit={visit}
          ways={ways}
          reduced={reduced}
          map={map}
          onPick={pick}
          tour={{
            next: after('tour', { reduced }),
            onDone: () => {
              toured();
              const next = after('tour', { reduced });
              // (asked for again with reduced motion, there's no cockpit to take them out to the map)
              if (replay && next === 'arrive' && !isMapPath(pathNow())) navigate('/universe');
              onTo(next);
            },
            onSkipIntro: () => {
              toured();
              setStage('arrive');
            },
          }}
        />
      )}
      {stage === 'crawl' && <OpeningCrawl variant="intro" onClose={closeCrawl} />}
      {stage === 'cockpit' && (
        <Cockpit
          start={ride?.vehicle ?? undefined}
          // (uncovered under the flash only with the map made: else the arrival takes it)
          onReveal={() => made() && cover(false)}
          // flying on while the map's made: it's made now, on the way to it
          // (the cockpit opened from another page goes there under the jump);
          // Rick's portal, on to the Curve's page now, under its flume
          onCruise={(on, to) => {
            if (to) {
              if (on) goAway(to, true);
              return;
            }
            if (on && !/^\/(universe(\/|$)|$)/.test(pathNow())) navigate('/universe');
            setCruising(on);
          }}
          onPeak={(to = awayNow.current) => {
            // Rick's portal: out on the Curve's page (gone there in its
            // cruise, or now, skipped straight out), its card free to come
            // up from here if it hasn't drawn
            if (to) {
              goAway(to, false);
              setPeaked(true);
              return;
            }
            // out into the universe (the front door is it, unless a visitor
            // asked for the home page), flying the ship you launched in
            if (!/^\/(universe(\/|$)|$)/.test(pathNow())) navigate('/universe');
            setPeaked(true);
            if (made()) cover(false);
          }}
          // (out once the map's drawing; made but not yet drawn, the arrival's card holds over its first frame;
          // out on the Curve's page, straight out, whatever it's at)
          onDone={(to = awayNow.current) => (cardAfterFlash({ away: to, map: mapState() }) ? setStage('arrive') : finish())}
        />
      )}
      {/* (mounted with the launch, drawing nothing till it's wanted, so it's there the moment it is) */}
      {(stage || arriveUp) && <Arrive shown={arriving} map={map} onSkip={finish} ways={greet ? greeted : null} />}
    </Suspense>
  );
}

// The launch has a boundary of its own: a file of it gone after a deploy (the
// cockpit's, asked for as the crawl ends) reloads for the new build
// (ErrorBoundary), and anything else in it puts you in the site, uncovered,
// instead of blanking the page.
function Gone() {
  useEffect(() => {
    delete document.documentElement.dataset.intro;
    cover(false);
  }, []);
  return null;
}

export default function Launch() {
  return (
    <ErrorBoundary fallback={<Gone />}>
      <Run />
    </ErrorBoundary>
  );
}

import { memo, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { usePrepareProgress } from '../../runtime';
import { loadingShown, restoringShown } from '../../runtime/useWorld';
import { jumpHides, onJumpCover } from '../hyperspace3d/timeline';
import { localSaves } from '../../runtime/local';
import { mapProgress } from '../../lib/mapReady';
import LoadingVeil from '../worlds/LoadingVeil';
import { usePrepareWait } from '../worlds/usePrepareWait';
import LoadingChart, { ChartedCount } from './LoadingChart.jsx';
import ShipBrief from './ShipBrief.jsx';
import { chartFor, markOn } from './loadingChart';
import { loadingWhere, wordsOf } from './loadingWhere';
import { readSaved } from './arrival/where';
import { loadStages } from './loadSteps';

// The map's loading page (UniverseMap.jsx's, while the 3D gets ready):
// LoadingVeil over the chart of where the ship is going (loadingWhere.js
// says where, as the scene's spawn will: a pocket universe's own chart, a
// mark at the world a link names), how far
// along under it, and with a ship the brief beside them (ShipBrief.jsx).
//
// It watches the prepare itself (usePrepareProgress, the map's useWorld
// told `progress: false`) and tells the launch (lib/mapReady's mapProgress),
// so a step of the load re-renders this page alone: it re-rendered the
// whole map, its HUD and every label on it, a hundred and more times a
// load. What it shows updates when the universe or pocket changes, while
// keeping the saved position stable across ticks; the brief and the stages
// are made once, so a step re-renders neither.
//
// Not under a jump's dark (hyperspace3d/timeline.js's jumpHides): the
// crossing home from the Curve or the galaxy holds in its portal or tunnel
// till the map is up under it, and is the loading then; the card stays down
// under it, so it never fades out over the map as the jump opens, and comes
// up only if the jump lets go first. The launch is told how far all the same.
//
// Once the map has drawn in this universe or pocket (`hasDrawn`), the veil
// never comes up again: not for a lag spike, a quality step, a frame of the
// box's nearness, nor the context lost and the map made again behind the
// lost one's last picture (runtime.js's lost()). Then (`recovering`) a quiet
// word in a corner says so (useWorld's restoringShown), and the flight goes
// on where it was. Before 2026-12-19 a lost context brought "Charting the
// universe" up over the flight for seconds, the ship back at its spawn.
//
// <UniverseLoading module={universeModule} on={on} loading={meant && !on} ship="xwing" flier={crewById('xwing')}
//   selected={null} link={null} universe={seed} pocket={null} hasDrawn={false} recovering={false} />
//   on: the map is drawing (the page fades out into it); loading: it is being got ready (the launch is told how far)
//   pocket: a pocket universe's name, null in the shared one
//   hasDrawn: it has drawn here once (useWorld's); recovering: it is being made again after a lost context

// (the house notice, top left under the HUD's top row, on the 4 px grid: RULES.md's UI rule 10, a notice takes a
// corner; over the canvas and the held picture, z 1, and under every HUD row, which never waits on it)
const RESTORING = { position: 'absolute', top: 'var(--hud-under, calc(env(safe-area-inset-top) + 12px))', left: 'var(--hud-pad-l, calc(env(safe-area-inset-left) + 12px))', padding: '4px 12px', fontSize: 'var(--fs-xs)', pointerEvents: 'none', zIndex: 2 };

export default memo(function UniverseLoading({ module, on, loading, ship = null, flier = null, selected = null, link = null, universe, pocket = null, hasDrawn = false, recovering = false }) {
  const progress = usePrepareProgress(module);
  const covered = useSyncExternalStore(onJumpCover, jumpHides, jumpHides);
  const first = loadingShown({ on, hasDrawn });
  const patience = usePrepareWait(module, progress, Boolean(loading && first));
  useEffect(() => {
    if (loading && first) mapProgress(progress.value, progress.step);
  }, [loading, first, progress.value, progress.step]);

  const saved = useRef(null);
  if (saved.current === null) saved.current = readSaved(localSaves()) ?? false;
  const where = useMemo(() => loadingWhere({ selected, link, pocket, saved: pocket ? null : saved.current || null, universe }), [selected, link, pocket, universe]);
  const chart = useMemo(() => chartFor(where.chart, universe), [where.chart, universe]);
  const words = useMemo(() => wordsOf(where, pocket), [where, pocket]);
  const mark = useMemo(() => ({ ...markOn(chart, where.at), tag: words.tag }), [chart, where, words]);
  const stages = useMemo(() => loadStages(Boolean(flier)), [flier]);
  const brief = useMemo(() => (flier ? <ShipBrief ship={ship} flier={flier} /> : null), [ship, flier]);

  const k = first ? progress.value : 1;
  return (
    <>
      <LoadingVeil
        className="universe-loading"
        shown={first && !covered}
        progress={k}
        step={progress.step}
        kicker={words.kicker}
        title={words.title}
        backdrop={<LoadingChart k={k} chart={chart} mark={mark} />}
        stages={stages}
        line={<ChartedCount k={k} chart={chart} />}
        waiting={patience.waiting}
        onSkip={patience.onSkip}
        brief={brief}
      />
      {restoringShown({ on, hasDrawn, recovering }) && (
        <div className="notice universe-recovering" role="status" aria-live="polite" style={RESTORING}>
          Restoring graphics…
        </div>
      )}
    </>
  );
});

import { memo, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { usePrepareProgress } from '../../runtime';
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
// <UniverseLoading module={universeModule} on={on} loading={meant && !on} ship="xwing" flier={crewById('xwing')}
//   selected={null} link={null} universe={seed} pocket={null} />
//   on: the map is drawing (the page fades out into it); loading: it is being got ready (the launch is told how far)
//   pocket: a pocket universe's name, null in the shared one

export default memo(function UniverseLoading({ module, on, loading, ship = null, flier = null, selected = null, link = null, universe, pocket = null }) {
  const progress = usePrepareProgress(module);
  const covered = useSyncExternalStore(onJumpCover, jumpHides, jumpHides);
  const patience = usePrepareWait(module, progress, Boolean(loading && !on));
  useEffect(() => {
    if (loading) mapProgress(progress.value, progress.step);
  }, [loading, progress.value, progress.step]);

  const saved = useRef(null);
  if (saved.current === null) saved.current = readSaved(localSaves()) ?? false;
  const where = useMemo(() => loadingWhere({ selected, link, pocket, saved: pocket ? null : saved.current || null, universe }), [selected, link, pocket, universe]);
  const chart = useMemo(() => chartFor(where.chart, universe), [where.chart, universe]);
  const words = useMemo(() => wordsOf(where, pocket), [where, pocket]);
  const mark = useMemo(() => ({ ...markOn(chart, where.at), tag: words.tag }), [chart, where, words]);
  const stages = useMemo(() => loadStages(Boolean(flier)), [flier]);
  const brief = useMemo(() => (flier ? <ShipBrief ship={ship} flier={flier} /> : null), [ship, flier]);

  const k = on ? 1 : progress.value;
  return (
    <LoadingVeil
      className="universe-loading"
      shown={!on && !covered}
      progress={k}
      step={progress.step}
      kicker={words.kicker}
      title={words.title}
      backdrop={<LoadingChart k={k} chart={chart} mark={mark} />}
      stages={stages}
      line={<ChartedCount k={k} chart={chart} />}
      waiting={patience.waiting}
      brief={brief}
    />
  );
});

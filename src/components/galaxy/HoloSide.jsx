import { memo } from 'react';
import { Link } from 'react-router-dom';
import { RiArrowDownSLine, RiArrowGoBackLine, RiArrowUpSLine, RiRocket2Fill } from 'react-icons/ri';
import WarCard, { SystemWar } from './WarCard';
import { jumpTime, viaLanes } from './routes';
import { FILMS, eraById, eraOf, gridAt, jumpSeconds, lightYears } from './systems';
import { describeStars } from './wilds';

// The galaxy map's side panel (HoloMap.jsx): with a system picked, its name, the jump first, how far and how long and the route, then
// the rest folded (era, films, mission, its place in the war, who's online there); with none, where you are and the war's own card.
// A memo: a pan or a zoom of the map, which changes none of what it shows, doesn't draw it again. On a phone's 3D map (`fold`:
// { folded, toggle }) it's a sheet along the foot with a handle, folded to its first lines. An uncharted system (wilds.js: no
// film, era, moment or mission) says it's uncharted, or the official map's sector it's in, then its stars and world and what
// it is (`facts` and `about`).

// (an uncharted system's facts, its stars first: wilds.js's, and its stars said where they lack the row)
const factsOf = (sys) => [...(sys.facts?.some(([k]) => k === 'Stars') || !sys.stars?.length ? [] : [['Stars', describeStars(sys.stars.map((kind) => ({ kind }))).short]]), ...(sys.facts ?? [])];

const HoloSide = memo(function HoloSide({ picked, here, route, war, pickedWar, view, now, oath, viewOath, pilots, wide, seen, suggested, record, current, jumpBtn, onJump, onClose, onLeave, onSwear, onTheatre, onPick, onBack, fold = null }) {
  const away = picked && picked.id !== current;
  return (
    <aside className="holomap-side" data-folded={fold?.folded || undefined}>
      {/* (a phone's 3D map: the panel a sheet along the foot, folded to its first lines till it's opened) */}
      {fold && (
        <button type="button" className="holomap-fold" aria-expanded={!fold.folded} onClick={fold.toggle}>
          {fold.folded ? <RiArrowUpSLine aria-hidden="true" /> : <RiArrowDownSLine aria-hidden="true" />}
          {fold.folded ? 'More' : 'Less'}
        </button>
      )}
      {picked ? (
        <>
          <div aria-live="polite">
            <p className="holomap-kicker">{away ? 'Course plotted' : 'You are here'}</p>
            <h3 className="holomap-sys" style={{ color: picked.accent }}>
              {picked.name}
            </h3>
          </div>
          <p className="holomap-meta">
            {picked.wild && `${picked.listed ? (picked.sector ?? 'In the galactic atlas') : 'Uncharted'} · `}
            {picked.region} · Grid {picked.grid ?? gridAt(picked.pos)}
          </p>
          {/* the jump leads (a course away from here), then how far and how long; the rest folds (open on a wide screen) */}
          {away ? (
            <button ref={jumpBtn} type="button" className="btn btn-primary holomap-jump" onClick={() => onJump(picked.id)}>
              <RiRocket2Fill className="h-4 w-4" aria-hidden="true" /> Jump to lightspeed <kbd className="hud-cap ml-2 [@media(hover:none)]:hidden">J</kbd>
            </button>
          ) : (
            <button ref={jumpBtn} type="button" className="btn btn-primary holomap-jump" onClick={onBack}>
              Back to the war
            </button>
          )}
          {away && (
            <dl className="holomap-stats">
              <div>
                <dt>Distance</dt>
                <dd>{lightYears(here, picked).toLocaleString('en-US')} light-years</dd>
              </div>
              <div>
                <dt>In hyperspace</dt>
                <dd>{(route ? jumpTime(route) : jumpSeconds(here, picked)).toFixed(1)} s (the navicomputer’s fast)</dd>
              </div>
              {route && (
                <div>
                  <dt>Route</dt>
                  <dd>{viaLanes(route)}</dd>
                </div>
              )}
            </dl>
          )}
          {picked.wild && (
            <details className="holomap-more" open={wide}>
              <summary>More about {picked.name}</summary>
              <dl className="holomap-stats">
                {factsOf(picked).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {picked.about && <p className="holomap-meta">{picked.about}</p>}
            </details>
          )}
          {!picked.wild && (
          <details className="holomap-more" open={wide}>
            <summary>More about {picked.name}</summary>
            <p className="holomap-meta">
              {eraById(eraOf(picked)).name} · {picked.films.map((f) => FILMS[f].episode ?? FILMS[f].title).join(', ')}
            </p>
            <dl className="holomap-stats">
              <div>
                <dt>There now</dt>
                <dd>{picked.moment.title}</dd>
              </div>
              <div>
                <dt>Mission</dt>
                <dd>
                  {picked.game.title} {picked.game.status === 'live' ? '(play now)' : '(coming soon)'}
                </dd>
              </div>
              <SystemWar row={pickedWar} war={view} now={now} side={viewOath.side} yours={view === oath.war} />
              {pilots[picked.id] > 0 && (
                <div>
                  <dt>Online</dt>
                  <dd>
                    {pilots[picked.id]} {pilots[picked.id] === 1 ? 'pilot' : 'pilots'} there now
                  </dd>
                </div>
              )}
            </dl>
            <Link to={`/galaxy/${picked.id}/mission`} className="btn btn-ghost mt-2 w-full justify-center">
              Read its mission briefing
            </Link>
          </details>
          )}
        </>
      ) : (
        <>
          <p className="holomap-kicker">You are here</p>
          <h3 className="holomap-sys" style={{ color: here.accent }}>
            {here.name}
          </h3>
          <p className="holomap-meta">
            {here.wild && `${here.listed ? (here.sector ?? 'In the galactic atlas') : 'Uncharted'} · `}
            {here.region} · Grid {here.grid ?? gridAt(here.pos)}
          </p>
          {/* the war's own card: the oath, the major order, the battles on now, the areas */}
          <WarCard table={war} now={now} oath={oath} viewOath={viewOath} suggested={suggested} record={record} seen={seen[view] ?? null} onSwear={onSwear} onTheatre={onTheatre} onPick={onPick} onGo={(id) => (id === current ? onClose() : onJump(id))} current={current} />
        </>
      )}
      <button type="button" className="universe-back mt-5" onClick={onLeave}>
        <RiArrowGoBackLine className="mr-1 inline h-4 w-4" aria-hidden="true" /> Leave the galaxy, back to the universe
      </button>
    </aside>
  );
});

export default HoloSide;

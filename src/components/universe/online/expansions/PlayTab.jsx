import { Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { EXPANSIONS } from './registry';
import { UNIVERSE, isFlight } from '../where';
import './play.css';

// The party dialog's Play tab: every expansion the site has (./registry.js),
// a card each, in the registry's order. A card is the pack's name and blurb,
// what it's doing now (its view's `chip`), and its own panel, which reads
// its view and presses its acts. Nothing here knows any one pack: a new one
// in the registry is a new card. The panels load with the tab, each from its
// pack's folder (the manifest's `panel`).
//
// `online` is useOnline's (its `x`, the link's snapshot, and `xAct`); `onGo`
// shuts the dialog once a panel has sent you somewhere. A panel gets { view,
// act(name, …args) → whether it was taken, go(where, id) } and nothing else.
// PartyDialog.jsx shows the way online instead while there's no link.

const PANELS = new Map(EXPANSIONS.map((x) => [x.id, lazy(x.panel)]));
// to a place: the page, and after `id` once the ship's in, where you fly (the roster's Go)
const pathOf = (where) => (where === UNIVERSE ? '/universe' : where);

export default function PlayTab({ online, onGo }) {
  const navigate = useNavigate();
  const go = (where, id) => {
    if (id && isFlight(where)) online.follow?.(id);
    navigate(pathOf(where));
    onGo?.();
  };
  const packs = online.x ?? [];
  return (
    <>
      <p className="party-text">Things to do together, wherever you are on the site. Each is played live with whoever’s online, and nothing of it is kept after the visit.</p>
      <ul className="play-list">
        {packs.map((pack) => {
          const Panel = PANELS.get(pack.id);
          return (
            <li key={pack.id} className="play-card" data-pack={pack.id} data-active={pack.view.active || undefined}>
              <div className="play-head">
                <h3 className="party-title">{pack.name}</h3>
                {pack.view.chip && <span className="play-now">{pack.view.chip}</span>}
              </div>
              <p className="party-text">{pack.blurb}</p>
              {Panel && (
                <Suspense fallback={null}>
                  <Panel view={pack.view} act={(name, ...args) => online.xAct(pack.id, name, ...args)} go={go} />
                </Suspense>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

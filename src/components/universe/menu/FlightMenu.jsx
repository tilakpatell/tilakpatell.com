import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import PauseMenu from '../../../runtime/hud/PauseMenu.jsx';
import '../../../runtime/hud/pause.css'; // (the kit's parts by their files, as UniverseMap.jsx takes them)
import { Chev, edgeOf } from '../../../runtime/hud/menu/index.js';
import { crewById } from '../crews';
import { useEconomy } from '../EconomyProvider';
import { useYard } from '../shipyard/useYard';
import { useAchievements } from '../../Achievements';
import { HangarPage, TAB_LABEL, tabForKey, wantsKey } from '../../hangar';
import { useSkills } from '../../hangar/skills/useSkills';
import { headOf } from '../../hangar/hangarHead';
import { shipSheet } from '../ships/sheet';
import { coreOf } from '../ships/tiers';
import { manifestOf } from '../market/manifest';
import { applyPatch } from '../market/works';
import { aidOf } from '../market/aids';
import ViewSwitch, { useView } from '../../ViewSwitch';
import { WORDS } from '../../../lib/words';
import Face from '../Faces';
import { MENU_KEYS, MENU_OPEN_KEYS, MENU_TABS, dressFor } from './dress';
import { WORLD_SKINS } from '../hudSkin';
import ShipTab from './ShipTab';
import CargoTab from './CargoTab';
import { sectorAt } from '../../../lib/space/address.js';
import { useMenuSettings } from './useFlightMenu';
import HelpTab from './HelpTab';
import SiteTab from './SiteTab';
import { withIcons } from './tabIcons';
import { useShipComing } from './useShipComing';
import './menu.css';
import './dresses.css';
import { moneyName } from '../../../lib/money';
import { useMoney } from '../../../lib/useMoney';

// The flight menu, on the universe map and in the galaxy alike (the pages
// own its state: useFlightMenu.js): the HUD kit's frameless Cover PauseMenu,
// dressed as the crew flying (dresses.css + sheetLook), with seven single-row
// tabs (Ship, Cargo, Map, Online, Settings, Help, Site). On the Ship tab,
// overview renders the frameless two-column showcase + flat hairline rail
// (no stacked double-row tab bar); choosing a rail section opens its HangarPage
// with a single-level Back header ([data-pad-back]) for Esc / Backspace / B.
// H opens the Hangar's page last used and C opens Crew (hangarRules.js).
//
//   <FlightMenu skin open tab onTab onOpen onClose enabled ship shipName loadout picks carry fx route where map
//     controls onControls page onPage hangarTab onHangarTab live onApply
//     onShip online hold />

const loadSettingsTab = () => import('./SettingsTab');
const loadOnlineTab = () => import('./OnlineTab');
const SettingsTab = lazy(loadSettingsTab);
const OnlineTab = lazy(loadOnlineTab);
// (a tab whose code is still on its way: a hairline placeholder, not a blank box)
const WAIT = (
  <p className="fm-wait" role="status">
    One moment…
  </p>
);
const TABS = withIcons(MENU_TABS);
const PAGE_LABEL = { overview: 'Overview', ...TAB_LABEL };
const typingIn = (el) => el instanceof HTMLElement && (el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox'));

export default function FlightMenu({
  skin = null,
  onAid = null,
  dockMarket = null,
  here = null,
  leave = null,
  open,
  tab,
  onTab,
  onOpen,
  onClose,
  enabled = true,
  ship,
  shipName = '',
  loadout = null,
  picks = null,
  carry = null,
  fx = null,
  route,
  where = 'universe',
  map = null,
  controls = null,
  onControls = null,
  page = 'overview',
  onPage,
  hangarTab = 'shipyard',
  onHangarTab,
  live = null,
  onApply,
  onShip = null,
  online = null,
  hold = null,
  acts = null,
  onFly = null,
  mapKey = false,
  paused = true,
  pod = null,
}) {
  const money = useMoney(); // (the ship's money, lib/money.js: its name under the head drawn again as it changes)
  const settings = useMenuSettings(enabled, onOpen);
  const crew = crewById(ship);
  const shipDress = dressFor(ship);
  // At Home/Earth (or with no region skin) an active ship keeps its own iconic dress (e.g. Star Destroyer crimson);
  // in another world's region with a plain edge, preserve the ship's character edge across the Cover Menu.
  const dress = !skin || (crew && (skin === 'house' || skin === 'earth')) ? shipDress : skin;
  const coverEdge = edgeOf(dress) !== 'plain' ? edgeOf(dress) : edgeOf(shipDress);

  // Silently pre-warm lazy tabs once idle so Settings and Online open without a loading flash
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    const warm = () => {
      loadSettingsTab().catch(() => {});
      loadOnlineTab().catch(() => {});
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 2500 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(warm, 900);
    return () => window.clearTimeout(id);
  }, [enabled]);
  const { economy, market, record, version } = useEconomy({ ask: open });
  const { unlocked } = useAchievements();
  const { points } = useSkills();
  const head = headOf(economy?.record?.() ?? null, points);
  // the shipyard's draft and the slot it's on: here, mounted while the ship flies, so a draft outlives the menu shut (as the Hangar's did)
  const yard = useYard({ live, kind: ship, unlocked, economy, version, onApply });
  const [slot, setSlot] = useState(null); // (the shipyard's category open: null, its front door)
  // the ship as words and numbers (the ships session's read-out, ships/sheet.js): its systems' tiers for the Ship tab, the hold for the Cargo
  const room = open && crew && economy ? coreOf(economy, ship).hold : 0;
  const goods = open && crew && market && economy ? market.hold(ship, room).goods() : null;
  const manifest = open && crew && market && economy && version >= 0 ? manifestOf({ market, crew: ship, room }) : null;
  const onUse = (id) => {
    if (id === 'patches') return applyPatch({ market, crew: ship, room });
    if (!aidOf(id)) return null;
    return onAid?.(id) ?? { ok: false, why: 'map' };
  };
  const at = open && tab === 'cargo' ? here?.() : null;
  const from = at ? { sector: sectorAt(at.x, at.y, at.z), pocket: null } : null;
  const podHere = open && tab === 'cargo' ? (pod?.() ?? null) : null;
  const jobs = open && market?.jobs ? market.jobs() : [];
  const sheet = open && crew ? shipSheet({ crew: ship, economy, hold: goods ? { goods } : hold, record }) : null;
  const coming = useShipComing(crew ? ship : null);
  const pilots = online?.on ? (online.room?.peers ?? []).filter((x) => !x.blocked).length + 1 : null;
  const away = () => onClose?.();
  const { switchTo } = useView();
  // a page of the Ship tab; a Hangar page is the one H opens next time
  const toPage = (p) => {
    onPage?.(p);
    if (p !== 'overview') onHangarTab?.(p);
  };
  const openHangarPage = (p) => {
    if (p === 'shipyard') setSlot(null);
    toPage(p);
  };
  const openPaintPage = () => {
    setSlot('paint');
    toPage('shipyard');
  };

  // H and C, the Hangar's keys (hangarRules.js): H the menu on the Hangar's page last used, C on its crew; again, it shuts
  const now = useRef({});
  now.current = { open, tab, page, hangarTab, onOpen, onClose, onTab, toPage, crew };
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      const n = now.current;
      const other = document.querySelector('[aria-modal="true"]');
      const otherDialog = Boolean(other && !other.closest('.hud-pause'));
      if (!wantsKey(e, { open: n.open, typing: typingIn(e.target), otherDialog, door: true })) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const want = n.crew ? tabForKey(e.key, n.hangarTab) : 'overview'; // (no ship, no Hangar: the Ship tab's five to fly)
      if (n.open && n.tab === 'ship' && n.page === want) return n.onClose?.();
      n.toPage(want);
      if (n.open) n.onTab?.('ship');
      else n.onOpen?.('ship');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled]);

  // (with no ship: the five to fly, and the one picked comes in under the menu shut)
  const shipTab = !crew ? (
    <ShipTab ship={null} onShip={onShip ? (id) => (away(), onShip(id)) : null} />
  ) : page === 'overview' ? (
    <ShipTab
      ship={ship}
      dress={dress}
      edge={coverEdge}
      loadout={loadout}
      picks={picks}
      carry={carry}
      fx={fx}
      systems={sheet?.systems ?? []}
      skillPoints={head.points?.free ?? 0}
      onHangar={openHangarPage}
      onPaint={openPaintPage}
      onShip={onShip}
      coming={coming}
    />
  ) : (
    <div className="fm-shiptab fm-shiptab-sub">
      <div className="fm-subpage-bar">
        {/* (on a Hangar page, Back returns to the Ship rail first, before Esc or B shuts the menu) */}
        <button type="button" className="fm-subpage-back" onClick={() => toPage('overview')} data-pad-back="">
          <Chev left />
          <span>Ship</span>
        </button>
        <span className="fm-subpage-sep" aria-hidden="true">/</span>
        <span className="fm-subpage-title">{PAGE_LABEL[page]}</span>
        {head.points?.free > 0 && page !== 'skills' && (
          <button type="button" className="fm-subpage-points" onClick={() => toPage('skills')}>
            {head.points.free} {head.points.free === 1 ? 'skill point' : 'skill points'}
          </button>
        )}
      </div>
      {/* (the Hangar's own page: the yard's tokens on this box, in the dress's ink) */}
      <div className="hangar fm-hangar" data-ship={ship}>
        <div className="hangar-body" data-tab={page}>
          <HangarPage tab={page} onTab={toPage} ship={ship} shipName={shipName} live={live} yard={yard} slot={slot} onSlot={setSlot} onApplied={away} />
        </div>
      </div>
    </div>
  );
  const body = {
    ship: shipTab,
    cargo: (
      <CargoTab
        trade={dockMarket}
        crew={crew ? ship : null}
        room={room}
        from={from}
        hold={sheet?.hold ?? null}
        manifest={manifest}
        wear={crew && market ? market.wearOf(ship) : 0}
        onUse={market ? onUse : null}
        explored={sheet?.explored ?? null}
        data={sheet?.data ?? 0}
        jobs={jobs}
        podHere={podHere}
        onFly={onFly ? (to) => (away(), onFly(to)) : null}
      />
    ),
    map,
    online: (
      <Suspense fallback={WAIT}>
        <OnlineTab online={online} ship={crew ? ship : null} onLeave={away} />
      </Suspense>
    ),
    // (the flight settings and what the thumbs gave up are a ship's: with none, the tab says so)
    settings: (
      <Suspense fallback={WAIT}>
        <SettingsTab {...settings} skin={dress} defaultFight="flight" longJumps={where === 'universe'} controls={crew ? controls : null} onControls={onControls} onLeave={away} acts={crew ? acts : null} />
      </Suspense>
    ),
    help: <HelpTab route={route} onLeave={away} />,
    site: <SiteTab where={where} skin={dress} edge={coverEdge} onLeave={away} />,
  };
  const names = crew ? Object.keys(crew.speakers).slice(0, 2) : [];
  const menuNode = (
    <PauseMenu
      open={open}
      tab={tab}
      tabs={TABS}
      view={tab === 'ship' ? page : null} // (the Ship tab's pages each keep their own scroll)
      onTab={onTab}
      onOpen={onOpen}
      onClose={onClose}
      enabled={enabled}
      keys={open && mapKey ? MENU_OPEN_KEYS : MENU_KEYS}
      dress={dress}
      edge={coverEdge}
      live={!paused}
      resume={leave?.back ?? (crew ? 'Back to flying' : where === 'galaxy' ? 'Back to the galaxy' : 'Back to the map')}
      className={WORLD_SKINS.includes(dress) ? 'fm fm-skinned' : 'fm'}
      ownEscape=".yard-record, .yard-explorer[open], [data-rebinding]"
      head={
        <>
          <div className="fm-crew">
            {crew && (
              <span className="fm-faces" aria-hidden="true">
                {names.map((w) => (
                  <Face key={w} who={w} className="fm-face" />
                ))}
              </span>
            )}
            <div className="fm-crew-lines">
              <p className="hm-title fm-crew-ship">{crew ? crew.ship : 'No ship'}</p>
              <p className="hm-note fm-muted">{crew ? `with ${crew.label}` : 'The camera takes you'}</p>
            </div>
          </div>
          <p className="fm-head-stats">
            <span>
              <b>{head.credits.toLocaleString('en-GB')}</b> {moneyName(money)}
            </span>
            <span>
              Level <b>{head.level}</b> · {head.title}
            </span>
            {pilots !== null && (
              <span>
                <b>{pilots}</b> {pilots === 1 ? 'pilot' : 'pilots'} online
              </span>
            )}
          </p>
        </>
      }
      foot={
        <>
          {leave && (
            <button type="button" className="fm-btn fm-primary fm-foot-leave" onClick={() => (away(), leave.run())}>
              {leave.label}
            </button>
          )}
          <button type="button" className="fm-btn fm-foot-classic" onClick={() => (away(), switchTo('classic'))}>
            {WORDS.classicSite}
          </button>
        </>
      }
    >
      {body[tab] ?? body.ship}
    </PauseMenu>
  );
  return (
    <div className="universe-toprow">
      {menuNode}
      {!open && enabled && <ViewSwitch size="hud" dress={dress} />}
    </div>
  );
}

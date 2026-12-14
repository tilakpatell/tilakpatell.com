import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import PauseMenu from '../../../runtime/hud/PauseMenu.jsx';
import '../../../runtime/hud/pause.css'; // (the kit's parts by their files, as UniverseMap.jsx takes them)
import { crewById } from '../crews';
import { useEconomy } from '../EconomyProvider';
import { useYard } from '../shipyard/useYard';
import { useAchievements } from '../../Achievements';
import { HangarPage, TABS as HANGAR_TABS, TAB_LABEL, tabForKey, wantsKey } from '../../hangar';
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
// own its state: useFlightMenu.js): the HUD kit's PauseMenu, dressed as the
// crew flying (dresses.css), with seven tabs. The Ship (the inventory, and the
// Hangar in it: its overview, then the Crew, Arms, Systems, Powers, Skills and
// Shipyard, each the Hangar's own page, HangarPage.jsx), the Cargo (the money
// and the hold), the Map (the page's own, `map`: the universe's nav map, drawn
// in the tab; the galaxy's side panel), Online (multiplayer: the way online,
// and who's there, OnlineTab.jsx, loaded when it's first opened),
// the Settings, Help and the Site. Esc opens it (the page's, once it has
// nothing else to back out of), I and O on their tabs, H on the Hangar's
// page last used and C on its crew (hangarRules.js's rules: the Hangar's own
// panel isn't mounted while the menu is). The shipyard's draft is kept here,
// so it's there again when the menu opens. With no ship (the camera looking
// round, quiet as a flight is), the Ship tab is the four to fly, H opens it,
// and a pick shuts the menu so the ship's seen coming in.
// The design: docs/superpowers/specs/2026-11-18-quiet-hud-design.md.
//
//   <FlightMenu skin open tab onTab onOpen onClose enabled ship shipName loadout build picks carry fx route where map
//     controls onControls page onPage hangarTab onHangarTab live lastBuild saves dropped onApply onSell
//     onShip online hold />
//   skin: the universe's HUD skin (universe/hudSkin.js), worn by the chip, the menu and the view switch; else the crew's dress
//   page, onPage(p): the Ship tab's page ('overview' or a Hangar tab); hangarTab, onHangarTab(t): the Hangar's tab last used (kept by the page);
//   live … onSell: the shipyard's (useShipyardPage's), as HangarPanel takes them; onShip(id) | null: change ship;
//   online: useOnline()'s, for the head's count and the Online tab; hold: the ships session's sheet's hold, or null;
//   here() → the ship's { x, y, z } or null: where the Cargo tab's cards say the nearest area wanting a good is
//     from (market/wanted.js; the universe page's; none elsewhere, so the cards name the areas without a distance)
//   onAid(good) → market/aids.js's { ok, why, … }: a fight's aid taken from the hold and applied by the flight's scene (the universe page's and the galaxy's)
//   onFly(id): the page's way to a place (the universe's travel), for a delivery's Fly there in Cargo; none on a page that can't
//   dockMarket: { station | dest, name }, the market of the station the ship's parked at (the universe page's), first in
//     the Cargo tab as Trade here: the side panel's Market, where a controller can walk it (games/PadNavigation.jsx)
//   acts: [{ label, note, run }], what a touch screen's thumbs gave up to the Settings tab (the view, the portal gun), or null
//   leave: { label, back, run } | null: a way out of where you are on foot, in the foot beside the Classic site (the universe's Leave the station),
//     and `back` the menu's way back to where you are, in place of Back to flying
//   mapKey: the page's Map tab is its nav map, and M is its key (open, M goes to it, and M again shuts the menu)
//   paused: the world is frozen behind the menu (offline), or flies on (online): the head says which

const SettingsTab = lazy(() => import('./SettingsTab'));
const OnlineTab = lazy(() => import('./OnlineTab'));
// (a tab whose code is still on its way: a line where its body will be, not a blank panel)
const WAIT = (
  <p className="fm-wait" role="status">
    One moment…
  </p>
);
const TABS = withIcons(MENU_TABS); // (a phone's tab bar draws each tab's picture)
const PAGES = ['overview', ...HANGAR_TABS];
const PAGE_LABEL = { overview: 'Overview', ...TAB_LABEL };
const typingIn = (el) => el instanceof HTMLElement && (el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox'));

export default function FlightMenu({ skin = null, onAid = null, dockMarket = null, here = null, leave = null, open, tab, onTab, onOpen, onClose, enabled = true, ship, shipName = '', loadout = null, build = null, picks = null, carry = null, fx = null, route, where = 'universe', map = null, controls = null, onControls = null, page = 'overview', onPage, hangarTab = 'shipyard', onHangarTab, live = null, lastBuild = null, saves = null, dropped = null, onApply, onSell, onShip = null, online = null, hold = null, acts = null, onFly = null, mapKey = false, paused = true, pod = null }) {
  const money = useMoney(); // (the ship's money, lib/money.js: its name under the head drawn again as it changes)
  const settings = useMenuSettings(enabled, onOpen);
  const crew = crewById(ship);
  const dress = skin ?? dressFor(ship); // (the universe's HUD skin when it has one: a world's whose region you're in, universe/hudSkin.js)
  const { economy, market, record, version } = useEconomy({ ask: open });
  const { unlocked } = useAchievements();
  const { points } = useSkills();
  const head = headOf(economy?.record?.() ?? null, points);
  // the shipyard's draft and the slot it's on: here, mounted while the ship flies, so a draft outlives the menu shut (as the Hangar's did)
  const yard = useYard({ live, kind: ship, unlocked, economy, version, onApply });
  const [slot, setSlot] = useState(null); // (the shipyard's category open: null, its front door)
  // the ship as words and numbers (the ships session's read-out, ships/sheet.js): its systems' tiers for the Ship tab, the hold for the Cargo
  // (the hold's goods, the market's: market.hold(crew, room), the room the ship's hold tier's)
  const room = open && crew && economy ? coreOf(economy, ship).hold : 0;
  const goods = open && crew && market && economy ? market.hold(ship, room).goods() : null;
  // (the Cargo tab's cards: each good's look, story, worth and uses, market/manifest.js; a hull patch used from there, market/works.js)
  const manifest = open && crew && market && economy && version >= 0 ? manifestOf({ market, crew: ship, room }) : null;
  // (a patch mends the hull from the hold; a shield cell or an ammo pack goes to the scene, market/aids.js's rules, and is spent
  // from the hold only once it's worked; with no flight's scene up to take one, AIDS.why.map)
  const onUse = (id) => {
    if (id === 'patches') return applyPatch({ market, crew: ship, room });
    if (!aidOf(id)) return null;
    // (the map takes it from the hold, so its gauge says so at once)
    return onAid?.(id) ?? { ok: false, why: 'map' };
  };
  // (the ship's sector, for the cards' nearest want: read while the Cargo tab's open, in the universe)
  const at = open && tab === 'cargo' ? here?.() : null;
  const from = at ? { sector: sectorAt(at.x, at.y, at.z), pocket: null } : null;
  // (your cargo pod in this space, from the map: false for none here, null when there's no map to say)
  const podHere = open && tab === 'cargo' ? (pod?.() ?? null) : null;
  const jobs = open && market?.jobs ? market.jobs() : []; // (the deliveries taken on: the market's, version-led as the hold is)
  const sheet = open && crew ? shipSheet({ crew: ship, build, economy, hold: goods ? { goods } : hold, record }) : null;
  const coming = useShipComing(crew ? ship : null); // (after a change of ship: its own model still on its way in)
  const pilots = online?.on ? (online.room?.peers ?? []).filter((x) => !x.blocked).length + 1 : null; // (as the corner counts them: you too)
  const away = () => onClose?.();
  const { switchTo } = useView(); // (the classic site, a press away from every tab: the foot's)
  // a page of the Ship tab; a Hangar page is the one H opens next time
  const toPage = (p) => {
    onPage?.(p);
    if (p !== 'overview') onHangarTab?.(p);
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
      const want = n.crew ? tabForKey(e.key, n.hangarTab) : 'overview'; // (no ship, no Hangar: the Ship tab's four to fly)
      if (n.open && n.tab === 'ship' && n.page === want) return n.onClose?.();
      n.toPage(want);
      if (n.open) n.onTab?.('ship');
      else n.onOpen?.('ship');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled]);

  // (with no ship: the four to fly, and the one picked comes in under the menu shut)
  const shipTab = !crew ? (
    <ShipTab ship={null} onShip={onShip ? (id) => (away(), onShip(id)) : null} />
  ) : (
    <div className="fm-shiptab">
      <div className="fm-pages-strip" role="tablist" aria-label="The ship and the Hangar">
        {PAGES.map((p) => (
          // (on a Hangar page, the Overview's is a controller's B: back to it, before B shuts the menu, games/PadNavigation.jsx)
          <button key={p} type="button" role="tab" className="fm-chip fm-page-tab" aria-selected={p === page} onClick={() => toPage(p)} data-pad-back={p === 'overview' && page !== 'overview' ? '' : undefined}>
            {PAGE_LABEL[p]}
          </button>
        ))}
        {head.points?.free > 0 && (
          <button type="button" className="fm-chip fm-points" onClick={() => toPage('skills')}>
            {head.points.free} {head.points.free === 1 ? 'skill point' : 'skill points'}
          </button>
        )}
      </div>
      {page === 'overview' ? (
        <ShipTab ship={ship} loadout={loadout} picks={picks} carry={carry} fx={fx} systems={sheet?.systems ?? []} onHangar={toPage} onShip={onShip} coming={coming} />
      ) : (
        // (the Hangar's own page: the yard's tokens on this box, as the full-page one has them on .yard, in the dress's ink)
        <div className="hangar fm-hangar" data-ship={ship}>
          <div className="hangar-body" data-tab={page}>
            <HangarPage tab={page} onTab={toPage} ship={ship} shipName={shipName} live={live} lastBuild={lastBuild} saves={saves} dropped={dropped} onSell={onSell} yard={yard} slot={slot} onSlot={setSlot} onApplied={away} />
          </div>
        </div>
      )}
    </div>
  );
  const body = {
    ship: shipTab,
    cargo: <CargoTab trade={dockMarket} crew={crew ? ship : null} room={room} from={from} hold={sheet?.hold ?? null} manifest={manifest} wear={crew && market ? market.wearOf(ship) : 0} onUse={market ? onUse : null} explored={sheet?.explored ?? null} data={sheet?.data ?? 0} jobs={jobs} podHere={podHere} onFly={onFly ? (to) => (away(), onFly(to)) : null} />,
    map,
    online: (
      <Suspense fallback={WAIT}>
        <OnlineTab online={online} ship={crew ? ship : null} onLeave={away} />
      </Suspense>
    ),
    // (the flight settings and what the thumbs gave up are a ship's: with none, the tab says so)
    settings: (
      <Suspense fallback={WAIT}>
        <SettingsTab {...settings} longJumps={where === 'universe'} controls={crew ? controls : null} onControls={onControls} onLeave={away} acts={crew ? acts : null} />
      </Suspense>
    ),
    help: <HelpTab route={route} onLeave={away} />,
    site: <SiteTab where={where} onLeave={away} />,
  };
  const names = crew ? Object.keys(crew.speakers).slice(0, 2) : [];
  // The top row (styles/extras.css): the chip, and beside it the site's
  // view switch, which the nav (put away here) has everywhere else, so the
  // classic site is one press from the map as the map is from it; in the
  // galaxy too, as in every world. Not while something is over the map (a
  // dive, the nav map, the front door's choice).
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
      resume={leave?.back ?? (crew ? 'Back to flying' : where === 'galaxy' ? 'Back to the galaxy' : 'Back to the map')}
      className={WORLD_SKINS.includes(dress) ? 'fm fm-skinned' : 'fm'}
      ownEscape=".yard-record, .yard-explorer[open]"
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
            <div>
              <p className="fm-crew-ship">{crew ? crew.ship : 'No ship'}</p>
              <p className="fm-muted">{crew ? `with ${crew.label}` : 'The camera takes you'}</p>
            </div>
          </div>
          <p className="fm-head-stats">
            {/* (what the world behind the menu is doing: stopped for you, or flying on with the others in it) */}
            <span className="fm-state" data-live={paused ? undefined : ''}>
              {paused ? 'Paused' : 'Live'}
            </span>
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
          <span className="fm-muted fm-foot-keys">1–7 change tab · H the Hangar · I cargo{mapKey ? ' · M the map' : ''} · O settings</span>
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

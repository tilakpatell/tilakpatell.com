import { crewById } from '../crews';
import { useEconomy } from '../EconomyProvider';
import { shipSheet } from '../ships/sheet';
import { coreOf } from '../ships/tiers';
import { manifestOf } from '../market/manifest';
import { applyPatch } from '../market/works';
import { aidOf } from '../market/aids';
import CargoTab from './CargoTab';

// The ground menu's Cargo tab (GroundMenu.jsx): the money and the hold on
// foot, the same purse and the same hold the flight menu's Cargo has in the
// air (FlightMenu.jsx works it out the same way: the market's hold for the
// crew in the room its hold tier gives, as the Cargo tab's cards), so what
// you carry is there in every world. Mounted only while its tab is open.
// A fight's aid (market/aids.js) is the ship's, so on foot its use says
// so (AIDS.why.foot) rather than nothing.
// The orders at the stations you know are here too (CargoTab's OrdersPanel: the best
// paid first, as there's no ship's sector on foot, and Take only, as there's no flight
// from a menu on foot). With no crew flown yet, the purse and the record with an empty hold.
//
//   <CargoBody ship />   ship: the crew flown last (crews.js's ids), or null

export default function CargoBody({ ship = null }) {
  const crew = crewById(ship) ? ship : null;
  const { economy, market, record, version } = useEconomy();
  const room = crew && economy ? coreOf(economy, crew).hold : 0;
  const goods = crew && market && economy ? market.hold(crew, room).goods() : null;
  const manifest = crew && market && economy && version >= 0 ? manifestOf({ market, crew, room }) : null;
  const sheet = crew ? shipSheet({ crew, economy, hold: goods ? { goods } : null, record }) : null;
  const jobs = market?.jobs ? market.jobs() : [];
  return (
    <CargoTab
      crew={crew}
      room={room}
      hold={sheet?.hold ?? null}
      manifest={manifest}
      wear={crew && market ? market.wearOf(crew) : 0}
      onUse={crew && market ? (id) => (id === 'patches' ? applyPatch({ market, crew, room }) : aidOf(id) ? { ok: false, why: 'foot' } : null) : null}
      explored={sheet?.explored ?? null}
      data={sheet?.data ?? 0}
      jobs={jobs}
    />
  );
}

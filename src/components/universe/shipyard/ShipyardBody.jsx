import { useEffect, useMemo, useRef, useState } from 'react';
import { useAchievements } from '../../Achievements';
import { prefersReducedMotion } from '../../../lib/hooks';
import { useEconomy } from '../EconomyProvider';
import { crewById } from '../crews';
import { partById, readout } from '../outfit';
import { castOfCrew } from '../../rickmorty/wardrobe/looks';
import { coreOf } from '../ships/tiers';
import { useSkills } from '../../hangar/skills/useSkills';
import { setPart } from '../yardRules';
import { keptShowroom } from './showroom';
import FalconExplorer from './FalconExplorer';
import YardList from './YardList';
import YardStats from './YardStats';
import YardCart from './YardCart';
import Record from '../Record';
import './shipyard.css';

// The Shipyard's body, a game garage: the draft's ship on a turntable
// filling it (showroom.js, made while this is mounted); over it the list
// down the left (YardList.jsx: the paint, the record, the wardrobe), the card
// down the right (YardStats: what's pointed at, the ship's own performance)
// and the purchase bar along the foot (YardCart: what's staged, the total,
// Revert and Apply), and the
// flight record over it all when asked for. The draft itself is the
// holder's (`yard`, useYard.js's: kept while the yard's shut, so Escape
// keeps what's staged), and so is the category open (`slot`, null for the
// front door); the note and the record are this body's, gone when it is.
// The Hangar's Shipyard page holds it (components/hangar, through
// universe/shared/hangar.js), in its own panel or in the flight menu.
// `onApplied` is told when Apply has fitted the lot (the dialog shuts then).

export default function ShipyardBody({ ship, shipName = '', live, onCrew = null, yard, slot, onSlot, onApplied = null }) {
  const canvas = useRef(null); // (the box the page's showroom canvas is put in)
  // (what the canvas says it shows, kept up as the ship changes)
  const label = useRef('');
  label.current = `${shipName}, as staged: drag or use the arrow keys to turn it`;
  const room = useRef(null);
  const [still, setStill] = useState(false); // no WebGL: a card in the showroom's place
  const [note, setNote] = useState(null);
  const [record, setRecord] = useState(false);
  const box = useRef(null);
  const listEl = useRef(null);
  const statsEl = useRef(null);
  const { unlocked } = useAchievements();
  const { economy, version: walletVersion } = useEconomy();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const { draft, checked, changes, looking, setLooking } = yard;
  // (what the showroom shows, for it to show the moment it's made)
  const latest = useRef(null);
  // (where the camera goes: what's pointed at, else the category open; the front door, none)
  const aim = looking?.slot ?? slot;
  latest.current = { show: ship ? { kind: ship, loadout: draft.loadout } : null, focus: aim };

  // the showroom: the page's one (showroom.js's keptShowroom), put in this
  // box with the body and taken out with it, made the first time only: a
  // renderer made at every opening was a new context and its programs
  // linked again each time. Put in a moment after the body mounts, not as
  // it does: a mount that's undone at once (React's checks in development
  // do it) is put in and taken out again for nothing
  useEffect(() => {
    if (!canvas.current) return undefined;
    let gone = false;
    let held = null;
    queueMicrotask(() => {
      if (gone || !canvas.current) return;
      held = keptShowroom.adopt(canvas.current, { reduced });
      const r = held?.view ?? null;
      if (held) {
        held.canvas.className = 'yard-canvas';
        held.canvas.tabIndex = 0;
        held.canvas.setAttribute('aria-label', label.current);
      }
      room.current = r;
      setStill(!r);
      if (r && latest.current.show) r.show(latest.current.show);
      r?.focus(latest.current.focus);
    });
    return () => {
      gone = true;
      held?.release();
      room.current = null;
    };
  }, [reduced]);
  useEffect(() => {
    canvas.current?.querySelector('canvas')?.setAttribute('aria-label', label.current);
  }, [shipName]);
  // the try-on, as a garage's: the ship as it'd be in the paint pointed at (locked ones too, to see what's
  // to be had), the draft again once nothing is
  const tried = useMemo(() => (looking ? setPart(draft, looking.slot, looking.id) : draft), [draft, looking]);
  useEffect(() => {
    if (ship) room.current?.show({ kind: ship, loadout: tried.loadout });
  }, [ship, tried, still]);
  useEffect(() => {
    room.current?.focus(aim);
  }, [aim]);
  // the ship in the middle of what the list and the card leave of the showroom (nothing over it on a phone: none)
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver !== 'function') return undefined;
    const measure = () => {
      const b = el.getBoundingClientRect();
      const l = listEl.current?.getBoundingClientRect();
      const r = statsEl.current?.getBoundingClientRect();
      const over = l && r && l.right < r.left && l.top < b.top + b.height / 2;
      const middle = over ? (l.right + r.left) / 2 - b.left : b.width / 2;
      room.current?.frame({ shift: b.width ? Math.round(((middle - b.width / 2) / b.width) * 100) / 100 : 0, span: over && b.width ? (r.left - l.right) / b.width : 1 });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, [still]);

  // (the ship's own performance: with the crew's tiers, the wallet's, a version along so a tier bought
  // shows, and the skill tree's)
  const core = useMemo(() => (walletVersion >= 0 && ship ? coreOf(economy, ship) : null), [economy, walletVersion, ship]);
  const { fx } = useSkills();
  const now = useMemo(() => (ship ? readout(ship, core, fx) : []), [ship, core, fx]);
  const toBuyKeys = useMemo(() => new Set(checked.toBuy.map((i) => i.key)), [checked]);

  const apply = () => {
    const r = yard.apply();
    if (r.ok) {
      setNote(r.result?.text ?? 'Painted.');
      onApplied?.();
    } else setNote(r.result?.text ?? 'That didn’t go on: the yard has opened again on what’s flown.');
  };
  const wallet = economy?.record();
  const crew = crewById(ship);
  const changed = new Set(changes.map((c) => c.slot));
  const paintName = (id) => (id && id !== 'stock' ? `${partById('paint', id).name} paint` : 'Stock paint');

  return (
    <div ref={box} className="yz" data-home={!slot || undefined}>
      <div className="yard-stage">
        {still ? (
          <div className="yard-still">
            <b>{shipName}</b>
            <span>{paintName(draft.loadout.paint)}</span>
          </div>
        ) : (
          <div ref={canvas} className="yard-canvas-box" />
        )}
        {ship === 'falcon' ? (
          <FalconExplorer room={room} />
        ) : (
          <p className="yard-caption">
            {crew?.label ?? ''} · {paintName(draft.loadout.paint)}
          </p>
        )}
      </div>

      <div ref={listEl} className="yz-list">
      <YardList
        slot={slot}
        onSlot={(s) => {
          onSlot(s);
          setNote(null);
        }}
        draft={draft}
        live={live}
        unlocked={unlocked}
        economy={economy}
        onStage={yard.setPart}
        onLook={setLooking}
        onSay={setNote}
        changed={changed}
        wallet={wallet}
        onRecord={() => setRecord(true)}
        crew={castOfCrew(ship) ? crew?.label : null}
        onCrew={onCrew}
      />
      </div>

      <div ref={statsEl} className="yz-stats">
        <YardStats look={looking} now={now} />
      </div>

      <YardCart
        checked={checked}
        changes={changes}
        toBuyKeys={toBuyKeys}
        note={note}
        onApply={apply}
        onRevert={() => {
          yard.revert();
          setNote('Back to what’s flown.');
        }}
        ready={Boolean(economy)}
      />
      {record && (
        <div className="yard-record">
          <Record open={record} onClose={() => setRecord(false)} />
        </div>
      )}
    </div>
  );
}

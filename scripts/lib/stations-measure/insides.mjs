// The stations' measure: a walked inside's rooms, doors, props and panels as things to judge (table.mjs's
// measured), and the inside laid out to its footprint against the hull the map draws round it. Pure: the plans are
// the site's own (places/homePlan.js's homeInteriorOf and homeThingsOf, interior.js's interiorOf), read by the script.
//
//   insideRows(station, plan { rooms, doors }, things { props, panels }, where { room, door, prop, panel }) → [thing]
//     (a door's height alone: the gate's lying-down test is for a model's file, not an opening a plan states)
//     a room: its box held to the gate's room class (a hangar bay to a hangar, proposed), its height to a ceiling (proposed); a door: its height to the
//     door class, its width to a door's clear width (proposed); a prop or a panel: a furnishing at its metres
//   outsideFit(rooms, hull { across, along, high }) → { footprint { x, z, y }, fits }: the rooms' extent, either
//     way round, against the outside

const HOW = 'read from the plan the scene builds (metres: the walked place draws 1 unit a metre)';

export function insideRows(station, plan, things, where) {
  const rows = [];
  for (const r of plan.rooms) {
    const bay = r.id === 'bay' || r.kind === 'bay';
    rows.push({ station, thing: `room: ${r.name ?? r.id}`, ...(bay ? { proposed: 'hangar' } : { is: 'room' }), size: [r.w, r.h, r.d], where: where.room(r), how: HOW });
    rows.push({ station, thing: `ceiling: ${r.name ?? r.id}`, proposed: 'ceiling', metres: r.h, where: where.room(r), how: HOW });
  }
  for (const d of plan.doors) {
    // (a doorway its plan calls an arch is a hall's arch, not a person's door: held to the arch classes)
    if (d.kind === 'arch') {
      rows.push({ station, thing: `arch: ${d.id}`, proposed: 'arch', metres: d.h, where: where.door(d), how: `${HOW}; its plan calls it an arch` });
      rows.push({ station, thing: `arch width: ${d.id}`, proposed: 'archWidth', metres: d.w, where: where.door(d), how: `${HOW}; its plan calls it an arch` });
      continue;
    }
    rows.push({ station, thing: `door: ${d.id}`, is: 'door', metres: d.h, where: where.door(d), how: HOW });
    rows.push({ station, thing: `door width: ${d.id}`, proposed: 'doorWidth', metres: d.w, where: where.door(d), how: HOW });
  }
  const seen = new Map();
  for (const p of things.props ?? []) {
    const key = `${p.piece} (${p.room})@${p.size}`;
    const had = seen.get(key);
    if (had) {
      had.n += 1;
      continue;
    }
    const row = { station, thing: `prop: ${p.piece} (${p.room})`, is: 'furnishing', metres: p.size, where: where.prop(p), how: 'the size the scene fits the model to, metres along its own long axis', n: 1 };
    seen.set(key, row);
    rows.push(row);
  }
  for (const row of seen.values()) if (row.n > 1) row.thing += ` ×${row.n}`;
  for (const p of things.panels ?? []) rows.push({ station, thing: `panel: ${p.id}`, is: 'furnishing', size: [p.w, p.h, 0], where: where.panel(p), how: 'the panel’s stated width and height, metres' });
  for (const r of rows) delete r.n;
  return rows;
}

export function outsideFit(rooms, hull) {
  if (rooms.some((r) => !(Number.isFinite(r.x) && Number.isFinite(r.z)))) throw new Error('outsideFit wants rooms by their middles (x, z), as homeInteriorOf gives them');
  const xs = rooms.flatMap((r) => [r.x - r.w / 2, r.x + r.w / 2]);
  const zs = rooms.flatMap((r) => [r.z - r.d / 2, r.z + r.d / 2]);
  const ys = rooms.flatMap((r) => [r.y ?? 0, (r.y ?? 0) + r.h]);
  const footprint = { x: Math.max(...xs) - Math.min(...xs), z: Math.max(...zs) - Math.min(...zs), y: Math.max(...ys) - Math.min(...ys) };
  const flat = (a, b) => a <= hull.across && b <= hull.along;
  const fits = (flat(footprint.x, footprint.z) || flat(footprint.z, footprint.x)) && footprint.y <= hull.high;
  return { footprint, fits };
}

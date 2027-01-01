// The durable world's grid and its rows, as pure rules: which 2048 m cell a
// point is in, the cells round one (nearest first, so the ship's own cell is
// asked for before its corners), a cell's envelope for the database's query,
// and an entity as the client holds it against a row as the table does.
// CELL is the network's NET_CELL (the spec's decision 9), taken from
// src/lib/net/cells.js rather than said twice: a Nostr cell and a database
// cell are the same square.
// Design: docs/superpowers/specs/2026-10-09-planet-flight-and-shared-world-design.md (Pillar 2).
//
// CELL = NET_CELL (2048)
// cellOf(x, z) → [cx, cz]; cellsAround(cx, cz, r = 1) → 'cx,cz'[] nearest first
// bboxOf(cx, cz) → { minX, maxX, minZ, maxZ }; diffCells(prev, next) → { gone, came }
// rowToEntity(row) → { id, planetId, type, owner, x, y, z, rot: [rx, ry, rz], scale, hp, metadata, version, updatedAt, terrainVersion }
// entityToRow(entity) → the columns the client may set (never id, owner, version or the times)

import { NET_CELL, netCellOf, netCellsAround } from '../net/cells.js';

export const CELL = NET_CELL;
export const cellOf = netCellOf;
export const cellsAround = netCellsAround;

export const bboxOf = (cx, cz) => ({ minX: cx * CELL, maxX: (cx + 1) * CELL, minZ: cz * CELL, maxZ: (cz + 1) * CELL });

export function diffCells(prev, next) {
  const was = new Set(prev);
  const now = new Set(next);
  return { gone: prev.filter((k) => !now.has(k)), came: next.filter((k) => !was.has(k)) };
}

export const rowToEntity = (row) => ({
  id: row.id,
  planetId: row.planet_id,
  type: row.entity_type,
  owner: row.owner,
  x: row.x,
  y: row.y,
  z: row.z,
  rot: [row.rot_x, row.rot_y, row.rot_z],
  scale: row.scale,
  hp: row.hp,
  metadata: row.metadata,
  version: row.version,
  updatedAt: row.updated_at,
  // the ground it was put down on (planetSpec.js's TERRAIN_VERSION); a row
  // from before the column was the first ground
  terrainVersion: row.terrain_version ?? 1,
});

// what the entity does not say is left out, so the table's defaults (no
// turn, scale 1, full health) apply rather than a null the checks refuse
export function entityToRow(e) {
  const row = {
    planet_id: e.planetId,
    entity_type: e.type,
    x: e.x,
    y: e.y,
    z: e.z,
    rot_x: e.rot?.[0],
    rot_y: e.rot?.[1],
    rot_z: e.rot?.[2],
    scale: e.scale,
    hp: e.hp,
    metadata: e.metadata,
    terrain_version: e.terrainVersion,
  };
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));
}

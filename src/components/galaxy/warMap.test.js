import { describe, expect, it } from 'vitest';
import { GCW, NEIGHBOURS, WAR_SYSTEMS, warTable } from './gcw';
import { SIDES, WARS, WAR_IDS } from './sides';
import { systemById } from './systems';
import { CREST, NAME_LEFT, badgeOf, nearestBattle, opsOf, roomOf } from './warMap';

const H = 3600e3;
const posOf = (id) => systemById(id).pos;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// which way an arrow bends from its way, as the map shows it (z runs down it, so heading east,
// the left's north, where the cross product of the way and the fleet comes out negative)
const sideOf = (op) => {
  const [a, b] = [posOf(op.from), posOf(op.to)];
  return (b[0] - a[0]) * (op.token[1] - a[1]) - (b[1] - a[1]) * (op.token[0] - a[0]) < 0 ? 'left' : 'right';
};
// a crafted Civil War table: the Rebellion's to the west and south, the Empire's the rest
const REBEL = ['hoth', 'endor', 'sorgan', 'yavin', 'kashyyyk'];
const rowOf = (id, o = {}) => ({ id, owner: REBEL.includes(id) ? 'rebel' : id === 'tatooine' ? 'hutt' : 'empire', control: 1, front: false, attack: null, major: false, decisive: false, effRate: null, battle: null, ...o });
const tableOf = (rows = {}) => ({ war: 'gcw', systems: WAR_SYSTEMS.map((id) => rowOf(id, rows[id])) });

describe('the operations on the map', () => {
  it('one for each front and attack on a real war, from a system its side holds next to the target', () => {
    let seen = 0;
    for (const war of WAR_IDS)
      for (const h of [0.5, 6, 20, 40, 60, 69]) {
        const table = warTable(war, GCW.start + h * H);
        const rows = Object.fromEntries(table.systems.map((r) => [r.id, r]));
        const ops = opsOf(table);
        const wanted = table.systems.filter((r) => r.attack || (r.front && r.owner !== WARS[war].liberator)).map((r) => r.id);
        expect(ops.map((o) => o.to).sort(), `${war} ${h}h`).toEqual(wanted.sort());
        for (const op of ops) {
          const row = rows[op.to];
          expect(op.by).toBe(row.attack ? row.attack.by : WARS[war].liberator);
          expect(NEIGHBOURS[op.to]).toContain(op.from);
          expect(rows[op.from].owner, `${op.from} → ${op.to}`).toBe(op.by);
          expect(op.progress).toBeGreaterThanOrEqual(0);
          expect(op.progress).toBeLessThanOrEqual(1);
          expect(op.progress).toBeCloseTo(1 - row.control, 9);
          expect(op.colour).toBe(SIDES[op.by].colour);
          expect(op.width).toBeGreaterThanOrEqual(0.05);
          expect(op.width).toBeLessThanOrEqual(0.13);
          expect(op.major).toBe(row.major);
          seen += 1;
        }
      }
    expect(seen).toBeGreaterThan(30);
  });

  it('knows a front, the decisive battle, an attack, a counter-attack and a Hutt raid apart', () => {
    const ops = opsOf(
      tableOf({
        bespin: { front: true, control: 0.6, effRate: 5 },
        coruscant: { front: true, decisive: true, major: true, control: 0.5, effRate: 9 },
        hoth: { attack: { by: 'empire', origin: 'bespin', counter: false }, control: 0.4, effRate: 40 },
        kashyyyk: { attack: { by: 'empire', origin: 'coruscant', counter: true }, control: 0.8, effRate: 30 },
        // (on Geonosis, next to Tatooine: Naboo was too, till Sorgan went to the atlas's Q-17 and took its place among Tatooine's nearest)
        geonosis: { attack: { by: 'hutt', origin: 'tatooine', counter: false }, control: 0.9, effRate: 10 },
      }),
    );
    const kind = Object.fromEntries(ops.map((o) => [o.to, o.kind]));
    expect(kind).toEqual({ bespin: 'front', coruscant: 'decisive', hoth: 'attack', kashyyyk: 'counter', geonosis: 'raid' });
    const by = Object.fromEntries(ops.map((o) => [o.to, o.by]));
    expect(by).toEqual({ bespin: 'rebel', coruscant: 'rebel', hoth: 'empire', kashyyyk: 'empire', geonosis: 'hutt' });
    // (a faster push is a heavier arrow, up to a cap: 0.13, down from 0.16, which drew an attack's
    // arrow heavier than anything else on the holotable)
    const width = Object.fromEntries(ops.map((o) => [o.to, o.width]));
    expect(width.coruscant).toBeGreaterThan(width.bespin);
    expect(width.hoth).toBe(0.13);
  });

  // (on a tie, the nearest, not the first by name as at first: Coruscant's front came all the way from
  // Hoth, with Kashyyyk next door and as well held)
  it('brings a front from the liberator’s best-held neighbour of it (the nearest, on a tie)', () => {
    // (Bespin's neighbours: Endor, Hoth, Mustafar, Nevarro, the first two the Rebellion's; Endor held less, Hoth's the best)
    const [op] = opsOf(tableOf({ bespin: { front: true }, hoth: { control: 0.7 }, endor: { control: 0.5 } }));
    expect(op.from).toBe('hoth');
    // (give the Rebellion Nevarro whole and Hoth less)
    const rebelNevarro = tableOf({ bespin: { front: true }, hoth: { control: 0.7 }, endor: { control: 0.5 }, nevarro: { owner: 'rebel', control: 0.9 } });
    expect(opsOf(rebelNevarro)[0].from).toBe('nevarro');
    const tie = tableOf({ bespin: { front: true }, nevarro: { owner: 'rebel' } });
    expect(opsOf(tie)[0].from).toBe('hoth');
    // (Coruscant's next to Hoth and Kashyyyk of the Rebellion's, both whole: Kashyyyk's nearest)
    expect(opsOf(tableOf({ coruscant: { front: true } }))[0].from).toBe('kashyyyk');
  });

  it('brings an attack from where it was launched while that’s still the attacker’s, or else from its best-held neighbour, or not at all', () => {
    const launched = tableOf({ hoth: { attack: { by: 'empire', origin: 'mustafar' } } });
    expect(opsOf(launched)[0].from).toBe('mustafar');
    // (Mustafar's fallen to the Rebellion since: the attack's fleets are from Bespin now)
    const lost = tableOf({ hoth: { attack: { by: 'empire', origin: 'mustafar' } }, mustafar: { owner: 'rebel' }, bespin: { control: 0.8 }, nevarro: { control: 0.5 }, coruscant: { control: 0.6 } });
    expect(opsOf(lost)[0].from).toBe('bespin');
    // (an attack with nothing of its side next to it any more: no arrow to draw)
    const cut = tableOf({ endor: { attack: { by: 'hutt', origin: 'sorgan' } } });
    expect(opsOf(cut)).toEqual([]);
  });

  it('draws an arrow from clear of one system to clear of the other, and the fleet closes in as its side gains', () => {
    // (Naboo, the Empire's, from Sorgan, the Rebellion's, at the atlas's Q-17 beside it: Kashyyyk's as well held, but further)
    const at = (control) => opsOf(tableOf({ naboo: { front: true, control } }))[0];
    const far = at(0.9);
    const near = at(0.1);
    for (const op of [far, near]) {
      expect(op.from).toBe('sorgan');
      expect(op.d).toMatch(/^M-?[\d.]+ -?[\d.]+ Q-?[\d.]+ -?[\d.]+ -?[\d.]+ -?[\d.]+$/);
      expect(op.head.split(' ')).toHaveLength(3);
      // (the line drawn goes on from d, under the head: to a point nearer the tip than the head's base)
      expect(op.line.startsWith(`${op.d} L`)).toBe(true);
      const [bx, bz] = op.head.split(' ').slice(1).map((q) => q.split(',').map(Number)).reduce((m, q) => [m[0] + q[0] / 2, m[1] + q[1] / 2], [0, 0]);
      const [ex, ez] = op.line.split(' L')[1].split(' ').map(Number);
      expect(Math.hypot(ex - op.tip[0], ez - op.tip[1])).toBeLessThan(Math.hypot(bx - op.tip[0], bz - op.tip[1]));
      expect(dist(op.tip, posOf('naboo'))).toBeCloseTo(0.42, 6);
      expect(dist(op.start, posOf('sorgan'))).toBeCloseTo(0.42, 6);
    }
    expect(dist(near.token, posOf('naboo'))).toBeLessThan(dist(far.token, posOf('naboo')));
    expect(dist(far.token, posOf('sorgan'))).toBeLessThan(dist(far.token, posOf('naboo')));
    // (and a short one, Hoth to Bespin, still clears both dots)
    const short = opsOf(tableOf({ bespin: { front: true } }))[0];
    expect(dist(short.start, posOf('hoth'))).toBeCloseTo(0.42, 6);
    expect(dist(short.tip, posOf('bespin'))).toBeCloseTo(0.42, 6);
  });

  // (at first every arrow bent to the left of its way; drawn, the south's short ones swept over
  // Mustafar's and Nevarro's names with room to spare on the other side. Two along one lane still
  // bend each to its own left, so they part.)
  it('bends two arrows along one lane each to the left of its way, so they don’t lie on one another', () => {
    const ops = opsOf(
      tableOf({
        naboo: { front: true, control: 0.7 },
        sorgan: { attack: { by: 'empire', origin: 'naboo' }, control: 0.7 },
        kashyyyk: { control: 0.5 },
      }),
    );
    // (both fleets halfway: straight, they'd pass within a head's length of each other)
    const there = ops.find((o) => o.to === 'naboo');
    const back = ops.find((o) => o.to === 'sorgan');
    expect([there.from, back.from]).toEqual(['sorgan', 'naboo']);
    expect(dist(there.token, back.token)).toBeGreaterThan(0.5);
    expect([sideOf(there), sideOf(back)]).toEqual(['left', 'left']);
  });

  it('bends a lone arrow to whichever side has more room from the systems and their names', () => {
    // (Hoth and Bespin: to the south-west, Mustafar's name and Nevarro; to the north-east, nothing.
    // So either way along the lane, its arrow bends north-east: left going to Bespin, right coming back.)
    const there = opsOf(tableOf({ bespin: { front: true } }))[0];
    const back = opsOf(tableOf({ hoth: { attack: { by: 'empire', origin: 'bespin' } } }))[0];
    expect([there.from, back.from]).toEqual(['hoth', 'bespin']);
    expect([sideOf(there), sideOf(back)]).toEqual(['left', 'right']);
    // (and the fleet on it stays off every other system's dot and name as it closes in)
    for (const control of [0.95, 0.5, 0.05]) {
      const front = opsOf(tableOf({ bespin: { front: true, control } }))[0];
      expect(roomOf(front.token, ['hoth', 'bespin']), `${control}`).toBeGreaterThan(0);
    }
  });

  it('slides each fleet’s crest along its arrow to where there’s room, off other systems’ dots and names and other crests', () => {
    // (it sat where its progress put it: on 42% of the arrows in real wars it
    // was within a crest's width of another system's dot or name, the Clone
    // Wars' over the r of Endor, and 125 pairs of crests overlapped)
    let crests = 0;
    let crowded = 0;
    for (const war of WAR_IDS)
      for (const n of [0, 1, 2])
        for (let h = 0.5; h < 72; h += 7) {
          const ops = opsOf(warTable(war, GCW.start + n * GCW.campaign + h * H));
          for (const [i, op] of ops.entries()) {
            crests += 1;
            if (roomOf(op.token, [op.from, op.to]) < CREST) crowded += 1;
            // (two arrows side by side, as Kamino's to Tatooine and Geonosis, can leave two crests
            // touching, but never more than a third over one another)
            for (const other of ops.slice(i + 1)) expect(dist(op.token, other.token), `${war} c${n} ${h}h: ${op.id} and ${other.id}`).toBeGreaterThanOrEqual(1.4 * CREST);
          }
        }
    // (the arrows in the crowded south leave some nowhere better: 28% had nowhere along them with a
    // crest's room, and 20% are left short of it, down from 42%)
    expect(crests).toBeGreaterThan(100);
    expect(crowded / crests).toBeLessThan(0.25);
  });

  it('still closes a crest in as its side gains, never back', () => {
    // (Naboo, from Sorgan, where Sorgan from Endor was: Sorgan's neighbours are none of them the Rebellion's now)
    for (const [id, o] of [
      ['naboo', {}],
      ['bespin', {}],
      ['endor', { owner: 'empire' }],
      ['mustafar', {}],
    ]) {
      let was = 0;
      for (let control = 1; control >= 0; control -= 0.05) {
        const op = opsOf(tableOf({ [id]: { ...o, front: true, control } }))[0];
        expect(op.along, `${id} at ${control.toFixed(2)}`).toBeGreaterThanOrEqual(was);
        expect(op.along).toBeGreaterThanOrEqual(0.25);
        expect(op.along).toBeLessThanOrEqual(0.9);
        was = op.along;
      }
    }
  });

  it('knows how much room a point has from the systems’ dots and names', () => {
    const hoth = posOf('hoth');
    expect(roomOf(hoth)).toBeLessThan(0);
    // (Hoth's name is on the left of its dot)
    expect(roomOf([hoth[0] - 1, hoth[1]], ['hoth'])).toBe(0);
    expect(roomOf([hoth[0] + 0.6, hoth[1] - 0.6], ['hoth', 'bespin'])).toBeGreaterThan(0.2);
    // (out in the Unknown Regions, nothing for grid squares about)
    expect(roomOf([1, 10])).toBeGreaterThan(2);
  });
});

describe('the badge on a fought-over system’s ring (its + or −)', () => {
  it('goes under the ring where there’s room for it, or else wherever has the most', () => {
    for (const id of WAR_SYSTEMS) expect(['below', 'above', 'side']).toContain(badgeOf(id));
    // (under Hoth, Bespin's dot; over it, nothing)
    expect(badgeOf('hoth')).toBe('above');
    // (round Geonosis, since Sorgan went to the atlas's Q-17 beside it, room nowhere: under it Sorgan's name, over it Tatooine's
    // dot, and on the side away from its own name Trask's dot, a hair further off. Kamino, past the rim, has the room under it)
    expect(badgeOf('geonosis')).toBe('side');
    expect(badgeOf('kamino')).toBe('below');
    // (Scarif's was the side, till Arvala went to its square, S-15, just north-west of it: Arvala's dot is a little further off over
    // it than beside it, and under it is still Tatooine's name. And Coruscant shares L-9 with Vardos and Pillio: over it, by Pillio's
    // dot, is the least crowded)
    expect(badgeOf('scarif')).toBe('above');
    expect(badgeOf('coruscant')).toBe('above');
    expect(WAR_SYSTEMS.filter((id) => badgeOf(id) === 'below').length).toBeGreaterThan(WAR_SYSTEMS.length / 2);
  });
  it('goes clear of the ends of the arrows by it', () => {
    // (an arrowhead came in on the + under Coruscant: Coruscant's front, from Kashyyyk, and
    // an attack on Kashyyyk back from Coruscant end and start by it)
    const at = (id, b) => {
      const [x, z] = posOf(id);
      return { below: [x, z + 0.5], above: [x, z - 0.5], side: [NAME_LEFT.has(id) ? x + 0.5 : x - 0.5, z] }[b];
    };
    // (clear: its own width from the systems but its own, and from the arrows' ends)
    const clearAt = (id, p, ops) => Math.min(roomOf(p, [id]), ...ops.flatMap((o) => [o.start, o.tip, ...o.head.split(' ').map((q) => q.split(',').map(Number))]).map((e) => dist(e, p) - 0.1)) >= 0.3;
    // (and room from the systems alone, whatever the arrows: Bespin's never had it, Hoth's dot over and beside it and Mustafar's name
    // under it, and since the twelve worlds went to the atlas's squares Coruscant shares L-9 with Vardos and Pillio, Scarif S-15 with
    // Arvala, and Geonosis has Sorgan beside it: theirs goes wherever's least crowded, and they aren't counted here)
    const noRoom = WAR_SYSTEMS.filter((id) => !['below', 'above', 'side'].some((b) => roomOf(at(id, b), [id]) >= 0.3));
    expect(noRoom).toEqual(['bespin', 'coruscant', 'geonosis', 'scarif']);
    let checked = 0;
    let clear = 0;
    for (const war of WAR_IDS)
      for (const n of [0, 1, 2])
        for (let h = 0.5; h < 72; h += 7) {
          const table = warTable(war, GCW.start + n * GCW.campaign + h * H);
          const ops = opsOf(table);
          for (const r of table.systems.filter((x) => x.front || x.attack)) {
            if (noRoom.includes(r.id)) continue;
            const places = ['below', 'above', 'side'].filter((b) => clearAt(r.id, at(r.id, b), ops));
            checked += 1;
            if (!places.length) continue;
            clear += 1;
            expect(places, `${war} c${n} ${h}h ${r.id}`).toContain(badgeOf(r.id, ops));
          }
        }
    // (where every place is crowded, as at Hoth, between Bespin's dot and the arrows from the north,
    // it takes the least crowded; 84% of the time one's clear, where the systems leave it room at
    // all. Over ten campaigns of each war an arrow's end came within 0.3 of 634 of 2,931 badges,
    // and now of 194, nearly all Hoth's)
    expect(clear / checked).toBeGreaterThan(0.8);
    expect(badgeOf('coruscant', [])).toBe(badgeOf('coruscant'));
  });
});

describe('the nearest battle to join', () => {
  const battle = (attacker, defender) => ({ attacker, defender, fighting: true });
  const table = tableOf({
    hoth: { attack: { by: 'empire', origin: 'bespin' }, battle: battle('empire', 'rebel') },
    endor: { front: true, owner: 'empire', battle: battle('rebel', 'empire') },
    naboo: { attack: { by: 'hutt', origin: 'tatooine' }, battle: battle('hutt', 'empire') },
  });
  it('is the one your side’s in that’s the shortest jump away, the one where you are first of all', () => {
    expect(nearestBattle(table, 'bespin', 'rebel').id).toBe('hoth');
    // (from Jedha, out west where Sorgan was before it went to the atlas's Q-17: Endor's the shorter jump)
    expect(nearestBattle(table, 'jedha', 'rebel').id).toBe('endor');
    expect(nearestBattle(table, 'hoth', 'rebel')).toEqual({ id: 'hoth', seconds: 0 });
    expect(nearestBattle(table, 'tatooine', 'empire').id).toBe('naboo');
    expect(nearestBattle(table, 'kamino', 'rebel').seconds).toBeGreaterThan(0);
  });
  it('is nowhere for nobody’s side, or a side with no battle on', () => {
    expect(nearestBattle(table, 'hoth', null)).toBeNull();
    expect(nearestBattle(table, 'hoth', 'republic')).toBeNull();
    expect(nearestBattle(tableOf(), 'hoth', 'rebel')).toBeNull();
  });
});

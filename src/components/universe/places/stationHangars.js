// Each station's own hangar: the bay every station has (stationParts.js's bayHousing) fitted out for the
// work its station does, so no two kinds of station have the same shed. Pure, as the parts are.
//
// hangarBay(h, kind, opts) → its mouth, as bayHousing's; opts are bayHousing's. The mouth, its size and its
//   frame are the kit's, so docking (planMouth) is where it was; what changes is what is in the room and
//   round its mouth.
// HANGARS: { [kind]: (h, room, opts) }, the fit-outs, built in the bay's own frame: its mouth at the origin
//   opening down +z, the room behind it (−z), `room` the bay's { w, hgt, depth, light, lit, strip, accent }.
//   Inside, a part is in the bay's slot painted by `lit` (the strips' light where it stands, baked); a lamp is
//   glow; outside, the hull's own slots, lit by the star.
//
//   mining    blast doors run back into their pockets, an ore line down the deck with carts on it, a hoist
//   industry  a travelling crane on rails under the roof, containers stacked at the back, a roller door's drum
//   farming   a glazed gallery down one wall over the deck, produce crates on pallets, a lit air curtain
//   research  a mouth with its corners cut, a control room over the back door, a test ring on the wall
//   military  an armoured hood over the mouth, a launch rail down the deck, ordnance racked along the walls
//   frontier  a fuel line along the wall to a reel and a bowser, a door's leaves stacked under the roof
//   haven     scrap plate welded round the mouth, a sagging cable run, crates piled anyhow, a lamp out
//   grave     a cutting gantry over a hull section on the pad, salvaged plates leaned along the walls

import { LIGHT, PAINT, bayHousing } from "./stationParts";

const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// A run of hazard bars down a face (x by y looking down +z), raised a hair: `n` bars at a slant.
function chevrons(h, slot, w, hgt, n, color, at, lit) {
  for (let i = 0; i < n; i++) {
    const y = -hgt / 2 + (hgt * (i + 0.5)) / n;
    h.at([0, y, 0], [0, 0, 0.6], (q) =>
      q.box(slot, [w * 0.9, hgt / n / 2.2, 0.04], {
        bevel: 0,
        color: lit ? lit(at, [0, 0, 1], color) : color,
      }),
    );
  }
}

// A crate stack inside: `rows` by `high` of crates of `size`, each lit where it stands, a pallet under each column.
function stack(
  h,
  room,
  at,
  [cols, high],
  { size = 1.6, tones = [PAINT.bone, PAINT.steel], face = [0, 0.4, 1] } = {},
) {
  const { hgt, lit } = room;
  const floor = -hgt / 2;
  for (let i = 0; i < cols; i++) {
    const x = at[0] + (i - (cols - 1) / 2) * size * 1.08;
    const p = [x, floor + 0.08, at[2]];
    h.at(p, null, (q) =>
      q.box("bay", [size * 1.02, 0.16, size * 1.1], {
        bevel: 0.03,
        color: lit(p, [0, 1, 0], [0.26, 0.2, 0.14]),
      }),
    );
    const n = 1 + Math.floor(h.rand() * high);
    for (let k = 0; k < n; k++) {
      const c = [
        x + (h.rand() - 0.5) * 0.12,
        floor + 0.16 + size * (k + 0.5),
        at[2],
      ];
      const tone = tones[Math.floor(h.rand() * tones.length)];
      h.at(c, [0, (h.rand() - 0.5) * 0.08, 0], (q) => {
        q.box("bay", [size, size, size * 1.05], {
          bevel: 0.06,
          color: lit(c, face, times(tone, 1.5)),
        });
        // (its banding: two straps round it, darker)
        q.fine((f) => {
          for (const s of [-1, 1])
            f.at([s * size * 0.28, 0, 0], null, (m) =>
              m.box("bay", [0.08, size + 0.02, size * 1.05 + 0.02], {
                bevel: 0,
                color: lit(c, face, times(tone, 0.7)),
              }),
            );
        });
      });
    }
  }
}

// A lamp on a wall inside, its housing in the bay's slot and its face glow, looking down `n`.
function lamp(h, at, n, color) {
  h.at(at, [0, Math.atan2(n[0], n[2]), 0], (q) => {
    q.box("dark", [0.6, 0.4, 0.3], { bevel: 0.05, color: PAINT.dark });
    q.at([0, 0, 0.16], null, (m) =>
      m.box("glow", [0.44, 0.26, 0.04], { bevel: 0, color }),
    );
  });
}

export const HANGARS = Object.freeze({
  mining(h, room) {
    const { w, hgt, depth, lit, strip } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // the blast doors, run back into pockets inside the jambs: their thick leading edges, hazard-barred
    for (const s of [-1, 1])
      h.at([s * (hw - 0.45), 0, -1.3], null, (q) => {
        const p = [s * (hw - 0.45), 0, -1.3];
        q.box("bay", [0.9, hgt - 0.2, 2.2], {
          bevel: 0.12,
          color: lit(p, [-s, 0, 0], [0.3, 0.31, 0.33]),
        });
        q.fine((f) =>
          f.at([-s * 0.47, 0, 0], [0, (-s * Math.PI) / 2, 0], (m) =>
            chevrons(m, "bay", 2, hgt - 1, 7, PAINT.hazard, p, lit),
          ),
        );
      });
    // the ore line: two rails down the deck, sleepers under them, carts of ore on it
    const floor = -hh;
    for (const x of [-1.1, 1.1])
      h.beam(
        "bay",
        [x, floor + 0.12, -0.6],
        [x, floor + 0.12, -depth + 1],
        0.09,
        {
          square: true,
          color: lit([x, floor, -depth / 2], [0, 1, 0], [0.55, 0.55, 0.58]),
        },
      );
    h.fine((f) => {
      for (let z = -1; z > -depth + 1; z -= 1.4)
        f.at([0, floor + 0.04, z], null, (q) =>
          q.box("bay", [3, 0.08, 0.36], {
            bevel: 0,
            color: lit([0, floor, z], [0, 1, 0], [0.2, 0.17, 0.14]),
          }),
        );
    });
    for (const z of [-depth * 0.22, -depth * 0.78]) {
      const p = [0, floor + 1.1, z];
      h.at(p, null, (q) => {
        q.box("bay", [2.6, 1.3, 3.2], {
          bevel: 0.14,
          color: lit(p, [0, 0.6, 1], [0.42, 0.3, 0.2]),
        });
        // (the ore heaped in it: lumps over its rim)
        for (let i = 0; i < 6; i++)
          q.at(
            [
              (q.rand() - 0.5) * 1.6,
              0.6 + q.rand() * 0.3,
              (q.rand() - 0.5) * 2.2,
            ],
            [q.rand(), q.rand(), q.rand()],
            (m) =>
              m.box("bay", [0.7, 0.5, 0.6], {
                bevel: 0.18,
                color: lit(p, [0, 1, 0], [0.16, 0.14, 0.13]),
              }),
          );
        for (const s of [-1, 1])
          for (const t of [-1, 1])
            q.at([s * 1.1, -0.75, t * 1.1], [0, 0, Math.PI / 2], (m) =>
              m.cyl("bay", 0.26, 0.2, {
                seg: 10,
                color: lit(p, [s, 0, 0], [0.1, 0.1, 0.11]),
              }),
            );
      });
    }
    // the hoist: a rail down the roof's middle, its block and hook over the far cart
    const top = hh - 0.6;
    h.beam("bay", [0, top, -0.8], [0, top, -depth + 0.8], 0.22, {
      square: true,
      color: lit([0, top, -depth / 2], [0, -1, 0], times(PAINT.hazard, 1.2)),
    });
    const zh = -depth * 0.78;
    h.at([0, top - 0.5, zh], null, (q) =>
      q.box("bay", [0.9, 0.7, 1.1], {
        bevel: 0.1,
        color: lit([0, top, zh], [0, -1, 0], [0.2, 0.2, 0.22]),
      }),
    );
    h.beam("bay", [0, top - 0.8, zh], [0, floor + 3.2, zh], 0.04, {
      seg: 5,
      color: lit([0, 0, zh], [0, 0, 1], [0.1, 0.1, 0.1]),
    });
    h.at([0, floor + 3, zh], null, (q) =>
      q.box("bay", [0.5, 0.4, 0.3], {
        bevel: 0.08,
        color: lit([0, floor + 3, zh], [0, 0, 1], times(PAINT.hazard, 1.1)),
      }),
    );
    lamp(h, [-hw + 0.3, hh - 1.4, -depth * 0.5], [1, 0, 0], times(strip, 0.5));
  },

  industry(h, room) {
    const { w, hgt, depth, lit } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // the crane's rails along each wall under the roof, and its bridge across them, its trolley and hook
    const ry = hh - 1.2;
    for (const s of [-1, 1]) {
      const x = s * (hw - 0.7);
      h.beam("bay", [x, ry, -0.8], [x, ry, -depth + 0.6], 0.3, {
        square: true,
        color: lit([x, ry, -depth / 2], [-s, 0, 0], [0.36, 0.37, 0.4]),
      });
      h.fine((f) => {
        for (let z = -2; z > -depth + 1; z -= 3.2)
          f.beam("bay", [x, ry - 0.3, z], [s * (hw - 0.1), ry - 1.4, z], 0.1, {
            square: true,
            color: lit([x, ry, z], [-s, 0, 0], [0.3, 0.31, 0.33]),
          });
      });
    }
    const zb = -depth * 0.4;
    const pb = [0, ry + 0.2, zb];
    h.at(pb, null, (q) => {
      q.box("bay", [w - 1, 0.9, 1.2], {
        bevel: 0.1,
        color: lit(pb, [0, -1, 0.4], times(PAINT.hazard, 1.25)),
      });
      // (its face barred black on yellow)
      q.fine((f) => {
        for (let i = 0; i < 12; i++)
          f.at(
            [-(w - 2) / 2 + ((w - 2) * (i + 0.5)) / 12, 0, 0.62],
            [0, 0, 0.6],
            (m) =>
              m.box("bay", [0.3, 1, 0.04], {
                bevel: 0,
                color: lit(pb, [0, 0, 1], times(PAINT.dark, 1.2)),
              }),
          );
      });
      for (const s of [-1, 1])
        q.at([s * (hw - 0.7), 0.1, 0], null, (m) =>
          m.box("bay", [1.2, 1.2, 1.8], {
            bevel: 0.12,
            color: lit(pb, [0, -1, 0], [0.28, 0.28, 0.3]),
          }),
        );
      q.at([2.6, -0.7, 0], null, (m) =>
        m.box("bay", [1.6, 0.6, 1.5], {
          bevel: 0.1,
          color: lit(pb, [0, -1, 0], [0.22, 0.22, 0.24]),
        }),
      );
    });
    const hookY = -hh + 3.4;
    for (const dx of [-0.25, 0.25])
      h.beam(
        "bay",
        [2.6 + dx, ry - 0.8, zb],
        [2.6 + dx, hookY + 0.4, zb],
        0.035,
        { seg: 5, color: lit([2.6, 0, zb], [0, 0, 1], [0.1, 0.1, 0.1]) },
      );
    h.at([2.6, hookY, zb], null, (q) =>
      q.box("bay", [0.9, 0.6, 0.5], {
        bevel: 0.1,
        color: lit([2.6, hookY, zb], [0, 0, 1], times(PAINT.hazard, 1.1)),
      }),
    );
    // a container slung from it, and two stacks of them at the back
    const pc = [2.6, hookY - 1.6, zb];
    h.at(pc, null, (q) =>
      q.box("bay", [2.4, 2.4, 5], {
        bevel: 0.08,
        color: lit(pc, [0, 0.3, 1], times(PAINT.teal, 1.4)),
      }),
    );
    for (const s of [-1, 1])
      for (let k = 0; k < 2; k++) {
        const p = [s * (hw - 3.2), -hh + 1.25 + k * 2.5, -depth + 3.2];
        h.at(p, [0, (h.rand() - 0.5) * 0.06, 0], (q) => {
          q.box("bay", [2.4, 2.4, 5.6], {
            bevel: 0.08,
            color: lit(
              p,
              [-s * 0.4, 0, 1],
              times(
                [PAINT.amber, PAINT.steel, PAINT.rust, PAINT.navy][
                  (k + (s > 0 ? 2 : 0)) % 4
                ],
                1.5,
              ),
            ),
          });
          q.fine((f) => {
            for (let i = 0; i < 7; i++)
              f.at([0, 0, -2.4 + i * 0.8], null, (m) =>
                m.box("bay", [2.46, 2.2, 0.12], {
                  bevel: 0,
                  color: lit(p, [-s, 0, 0], times(PAINT.dark, 1.6)),
                }),
              );
          });
        });
      }
    // outside: the roller door rolled up into its drum over the mouth, its guides down the jambs
    h.at([0, hh + 2.9, 1.6], null, (q) => {
      q.at([0, 0, 0], [0, 0, Math.PI / 2], (m) =>
        m.cyl("plating", 1.1, w + 1, { seg: 18, color: PAINT.graphite }),
      );
      for (const s of [-1, 1])
        q.at([s * (hw + 0.9), 0, 0], null, (m) =>
          m.box("dark", [0.6, 2.6, 2.6], { bevel: 0.1, color: PAINT.dark }),
        );
    });
    for (const s of [-1, 1])
      h.at([s * (hw + 0.2), 0, 1.2], null, (q) =>
        q.box("dark", [0.4, hgt, 0.5], { bevel: 0.06, color: PAINT.steel }),
      );
  },

  farming(h, room) {
    const { w, hgt, depth, lit } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // the gallery: a glazed walkway down the left wall over the deck, its rail and its stair
    const gy = hh - 3.2;
    const gx = -hw + 1.3;
    const pg = [gx, gy, -depth / 2];
    h.at(pg, null, (q) =>
      q.box("bay", [2.6, 0.3, depth - 2], {
        bevel: 0.05,
        color: lit(pg, [0, -1, 0], [0.4, 0.42, 0.44]),
      }),
    );
    h.fine((f) => {
      for (let z = -2; z > -depth + 1; z -= 2.6)
        f.beam("bay", [gx + 1.2, gy, z], [gx + 1.2, gy + 1.1, z], 0.04, {
          seg: 5,
          color: lit(pg, [1, 0, 0], [0.6, 0.6, 0.6]),
        });
      f.beam(
        "bay",
        [gx + 1.2, gy + 1.1, -1.4],
        [gx + 1.2, gy + 1.1, -depth + 1.4],
        0.05,
        { seg: 5, color: lit(pg, [1, 0, 0], [0.6, 0.6, 0.6]) },
      );
      for (let i = 0; i < 8; i++)
        f.at(
          [gx + 0.7, -hh + ((gy + hh) * (i + 0.5)) / 8, -depth + 2 + i * 0.6],
          null,
          (m) =>
            m.box("bay", [1.2, 0.1, 0.5], {
              bevel: 0,
              color: lit(pg, [0, 1, 0], [0.4, 0.4, 0.42]),
            }),
        );
    });
    // its glass on the wall behind it: the control rooms, looking into the bay
    h.at([-hw + 0.08, gy + 1.6, -depth / 2], [0, Math.PI / 2, 0], (q) => {
      q.box("dark", [depth - 5, 2.2, 0.1], { bevel: 0.03, color: PAINT.dark });
      const n = Math.round((depth - 5) / 2.2);
      for (let i = 0; i < n; i++)
        q.at(
          [-(depth - 5) / 2 + (depth - 5) * ((i + 0.5) / n), 0, 0.07],
          null,
          (m) =>
            m.rand() < 0.7
              ? m.pane("room", (depth - 5) / n - 0.3, 1.8, {
                  color: times(LIGHT.window, 0.5 + m.rand() * 0.4),
                })
              : m.box("pane", [(depth - 5) / n - 0.3, 1.8, 0.02], {
                  bevel: 0,
                  color: [0.02, 0.025, 0.03],
                }),
        );
    });
    // the produce: crates on pallets down the right wall, a forklift beside them
    for (let k = 0; k < 3; k++)
      stack(h, room, [hw - 2.6, 0, -3.5 - k * (depth / 3.6)], [2, 2], {
        size: 1.3,
        tones: [[0.32, 0.5, 0.2], [0.55, 0.42, 0.22], PAINT.bone],
        face: [-0.6, 0.4, 0.6],
      });
    const pf = [hw - 5.6, -hh + 0.9, -depth * 0.6];
    h.at(pf, [0, 0.4, 0], (q) => {
      q.box("bay", [1.4, 1.2, 2.2], {
        bevel: 0.12,
        color: lit(pf, [0, 0.5, 1], times(PAINT.hazard, 1.3)),
      });
      q.at([0, 1.2, -0.4], null, (m) =>
        m.box("bay", [1.3, 0.1, 1.2], {
          bevel: 0.02,
          color: lit(pf, [0, 1, 0], [0.2, 0.2, 0.2]),
        }),
      );
      for (const s of [-1, 1])
        q.at([s * 0.4, -0.5, 1.5], null, (m) =>
          m.box("bay", [0.14, 0.08, 1.2], {
            bevel: 0,
            color: lit(pf, [0, 1, 0], [0.3, 0.3, 0.32]),
          }),
        );
    });
    // outside: the air curtain's emitters along the lintel and the sill, a soft green-white
    for (const y of [hh + 0.35, -hh - 0.35])
      for (let i = 0; i < 9; i++)
        h.at([-hw + 1 + ((w - 2) * i) / 8, y, 0.6], null, (q) =>
          q.box("glow", [0.5, 0.14, 0.2], {
            bevel: 0.02,
            color: times(LIGHT.grow, 0.9),
          }),
        );
  },

  research(h, room) {
    const { w, hgt, depth, lit, strip } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // the mouth's corners cut: a heavy chamfer block in each, a lamp in it
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        h.at(
          [sx * (hw - 0.9), sy * (hh - 0.9), 0.35],
          [0, 0, (sx * sy * Math.PI) / 4],
          (q) => {
            q.box("plating", [3.6, 1.6, 1.4], {
              bevel: 0.2,
              color: PAINT.white,
            });
            q.at([0, -sy * 0.2, 0.72], null, (m) =>
              m.box("glow", [1.6, 0.12, 0.06], {
                bevel: 0,
                color: times(LIGHT.cool, 1.6),
              }),
            );
          },
        );
    // the control room over the back door: a glazed box out from the back wall
    const pc = [0, hh - 2.2, -depth + 1.4];
    h.at(pc, null, (q) => {
      q.box("bay", [w * 0.6, 2.6, 2.6], {
        bevel: 0.2,
        color: lit(pc, [0, 0, 1], [0.6, 0.62, 0.66]),
      });
      q.at([0, 0.1, 1.32], null, (m) => {
        m.box("dark", [w * 0.6 - 0.8, 1.7, 0.06], {
          bevel: 0,
          color: PAINT.dark,
        });
        const n = 5;
        for (let i = 0; i < n; i++)
          m.at([(w * 0.6 - 0.8) * ((i + 0.5) / n - 0.5), 0, 0.04], null, (g) =>
            g.pane("room", (w * 0.6 - 0.8) / n - 0.2, 1.5, {
              color: times(LIGHT.cool, 0.4 + g.rand() * 0.3),
            }),
          );
      });
      q.at([0, -1.45, 0.6], null, (m) =>
        m.box("bay", [w * 0.6 + 0.4, 0.3, 4], {
          bevel: 0.05,
          color: lit(pc, [0, -1, 0], [0.5, 0.5, 0.54]),
        }),
      );
    });
    // a test ring on the right wall, and a sensor arm reaching to the pad from it
    const pr = [hw - 0.9, -0.4, -depth * 0.42];
    h.at(pr, [0, 0, Math.PI / 2], (q) => {
      q.ring("bay", 3, 0.7, 0.9, {
        seg: 28,
        color: lit(pr, [-1, 0, 0], [0.7, 0.72, 0.76]),
      });
      q.fine((f) => {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          f.at([Math.cos(a) * 3, -0.5, Math.sin(a) * 3], null, (m) =>
            m.box("glow", [0.2, 0.1, 0.2], {
              bevel: 0,
              color: times(LIGHT.cool, 1.2),
            }),
          );
        }
      });
    });
    h.beam(
      "bay",
      [hw - 1, 2.4, -depth * 0.42],
      [hw - 4.4, 1.2, -depth * 0.5],
      0.22,
      { square: true, color: lit(pr, [0, -1, 0], [0.6, 0.62, 0.66]) },
    );
    h.beam(
      "bay",
      [hw - 4.4, 1.2, -depth * 0.5],
      [hw - 5.4, -1.6, -depth * 0.52],
      0.16,
      { square: true, color: lit(pr, [0, -1, 0], [0.6, 0.62, 0.66]) },
    );
    h.at([hw - 5.4, -1.9, -depth * 0.52], null, (q) =>
      q.box("glow", [0.36, 0.2, 0.36], {
        bevel: 0.04,
        color: times(strip, 0.4),
      }),
    );
    // clean stores: white cases on low trolleys along the left wall
    stack(h, room, [-hw + 2.2, 0, -depth * 0.3], [1, 2], {
      size: 1.1,
      tones: [PAINT.white, PAINT.white, PAINT.navy],
    });
    stack(h, room, [-hw + 2.2, 0, -depth * 0.62], [1, 1], {
      size: 1.1,
      tones: [PAINT.white, PAINT.steel],
    });
  },

  military(h, room) {
    const { w, hgt, depth, lit } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // the hood: an armoured cowl over the mouth, its cheeks sloped down either side
    h.at([0, hh + 1.6, 2.2], [0.18, 0, 0], (q) => {
      q.box("plating", [w + 3.4, 1.4, 4.2], {
        bevel: 0.3,
        color: PAINT.graphite,
      });
      q.fine((f) =>
        f.at([0, 0.72, 0], [-Math.PI / 2, 0, 0], (m) =>
          m.plates("plating", w + 3, 3.8, {
            min: 1.4,
            color: PAINT.graphite,
            lift: 0.12,
            thick: 0.08,
            gap: 0.12,
          }),
        ),
      );
    });
    for (const s of [-1, 1])
      h.at([s * (hw + 1.7), 0.4, 1.7], [0, 0, s * 0.08], (q) =>
        q.box("plating", [1.4, hgt + 0.8, 3.2], {
          bevel: 0.25,
          color: PAINT.graphite,
        }),
      );
    // red lamps on the cheeks: the bay is live
    for (const s of [-1, 1])
      h.at([s * (hw + 1.7), hh - 1, 3.36], null, (q) =>
        q.box("glow", [0.5, 0.5, 0.1], {
          bevel: 0.05,
          color: times(LIGHT.red, 0.6),
        }),
      );
    // the launch rail: a slot down the deck's middle, its shuttle, a line of lamps either side
    const floor = -hh;
    const pr = [0, floor + 0.06, -depth / 2];
    h.at(pr, null, (q) =>
      q.box("bay", [0.8, 0.12, depth - 1.4], {
        bevel: 0.02,
        color: lit(pr, [0, 1, 0], [0.06, 0.06, 0.07]),
      }),
    );
    h.at([0, floor + 0.2, -depth * 0.82], null, (q) =>
      q.box("bay", [1.4, 0.3, 2], {
        bevel: 0.1,
        color: lit(
          [0, floor, -depth * 0.82],
          [0, 1, 0],
          times(PAINT.hazard, 1.3),
        ),
      }),
    );
    for (const s of [-1, 1])
      for (let z = -1.2; z > -depth + 1; z -= 2)
        h.at([s * 1.2, floor + 0.07, z], null, (q) =>
          q.box("blink", [0.2, 0.08, 0.36], {
            bevel: 0.02,
            color: LIGHT.white,
          }),
        );
    // ordnance racked down both walls: rounds lying on cradles, two high
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const z = -3.4 - k * ((depth - 6) / 3);
        const p = [s * (hw - 1.4), floor + 1.4, z];
        h.at(p, null, (q) => {
          q.box("bay", [1.6, 2.6, 3.4], {
            bevel: 0.08,
            color: lit(p, [-s, 0, 0], [0.12, 0.13, 0.14]),
          });
          for (const y of [-0.55, 0.65])
            for (const dx of [-0.38, 0.38])
              q.at([dx - s * 0.2, y, 0], [Math.PI / 2, 0, 0], (m) =>
                m.cyl("bay", 0.3, 3.2, {
                  seg: 10,
                  r2: 0.18,
                  color: lit(p, [-s, 0.3, 0], times(PAINT.olive, 1.4)),
                }),
              );
        });
      }
  },

  frontier(h, room) {
    const { w, hgt, depth, lit } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // the door's leaves, run up and stacked under the roof just inside the mouth
    for (let i = 0; i < 3; i++) {
      const p = [0, hh - 0.55 - i * 0.34, -1 - i * 0.5];
      h.at(p, null, (q) =>
        q.box("bay", [w - 0.8, 0.3, 0.42], {
          bevel: 0.06,
          color: lit(p, [0, -1, 1], [0.36, 0.34, 0.3]),
        }),
      );
    }
    // a fuel line along the right wall at waist height, its reel and a bowser on the deck
    const y = -hh + 1.6;
    h.beam("bay", [hw - 0.5, y, -1.6], [hw - 0.5, y, -depth + 1.4], 0.16, {
      seg: 8,
      color: lit([hw, y, -depth / 2], [-1, 0, 0], times(PAINT.amber, 1.2)),
    });
    h.fine((f) => {
      for (let z = -2.4; z > -depth + 1; z -= 3)
        f.at([hw - 0.3, y, z], null, (q) =>
          q.box("bay", [0.4, 0.5, 0.2], {
            bevel: 0.04,
            color: lit([hw, y, z], [-1, 0, 0], [0.2, 0.2, 0.22]),
          }),
        );
    });
    const pr = [hw - 1.2, -hh + 1.2, -depth * 0.35];
    h.at(pr, [0, 0, Math.PI / 2], (q) => {
      q.cyl("bay", 1, 0.9, {
        seg: 18,
        color: lit(pr, [-1, 0, 0], [0.3, 0.3, 0.32]),
      });
      q.cyl("bay", 0.55, 1, {
        seg: 14,
        color: lit(pr, [-1, 0, 0], [0.08, 0.08, 0.08]),
      });
    });
    const pb = [hw - 4.4, -hh + 1.1, -depth * 0.62];
    h.at(pb, null, (q) => {
      q.at([0, 0.3, 0], [Math.PI / 2, 0, 0], (m) =>
        m.cyl("bay", 0.9, 3.6, {
          seg: 16,
          color: lit(pb, [-0.5, 0.6, 0.5], times(PAINT.amber, 1.4)),
        }),
      );
      q.at([0, -0.7, 0], null, (m) =>
        m.box("bay", [1.6, 0.3, 4], {
          bevel: 0.05,
          color: lit(pb, [0, 1, 0], [0.2, 0.2, 0.22]),
        }),
      );
    });
    h.beam(
      "bay",
      [hw - 1.2, -hh + 0.2, -depth * 0.35],
      [hw - 4.4, -hh + 0.25, -depth * 0.55],
      0.07,
      { seg: 6, color: lit(pr, [0, 1, 0], [0.06, 0.06, 0.06]) },
    );
    // spares in a cage on the left
    stack(h, room, [-hw + 2.4, 0, -depth * 0.45], [2, 2], {
      size: 1.2,
      tones: [PAINT.steel, PAINT.olive, PAINT.bone],
    });
  },

  haven(h, room) {
    const { w, hgt, depth, lit, strip } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // scrap plate welded round the mouth: odd sizes, odd angles, over the frame's edge
    for (let i = 0; i < 14; i++) {
      const side = i % 4;
      const t = h.rand();
      const at =
        side < 2
          ? [
              -hw - 1 + t * (w + 2),
              (side ? 1 : -1) * (hh + 1.2 + h.rand() * 0.8),
              1.2,
            ]
          : [
              (side === 2 ? -1 : 1) * (hw + 1.2 + h.rand() * 0.5),
              -hh + t * hgt,
              1.2,
            ];
      const tone = [PAINT.rust, PAINT.steel, PAINT.olive, PAINT.graphite][
        Math.floor(h.rand() * 4)
      ];
      // (on the jambs a plate is narrow, so none reaches past the shell's side)
      const size =
        side < 2
          ? [1.6 + h.rand() * 2.4, 1 + h.rand() * 1.6]
          : [1 + h.rand() * 1, 1.6 + h.rand() * 2.4];
      h.at(at, [0, 0, (h.rand() - 0.5) * 0.3], (q) =>
        q.box("rust", [size[0], size[1], 0.18], { bevel: 0.04, color: tone }),
      );
    }
    // a cable run sagging along the roof between hangers, a long slack span each, drawn as a curve
    const top = hh - 0.5;
    for (const [x, span] of [
      [-hw * 0.2, 5.6],
      [hw * 0.25, 7.2],
    ]) {
      const cable = lit([x, top, -depth / 2], [0, -1, 0], [0.05, 0.05, 0.05]);
      for (let z0 = -0.8; z0 - span > -depth + 0.5; z0 -= span) {
        const sag = 0.7 + h.rand() * 0.6;
        const pts = Array.from({ length: 7 }, (_, i) => [
          x,
          top - sag * Math.sin((Math.PI * i) / 6),
          z0 - (span * i) / 6,
        ]);
        for (let i = 0; i + 1 < pts.length; i++)
          h.beam("bay", pts[i], pts[i + 1], 0.06, { seg: 5, color: cable });
        h.at([x, top + 0.15, z0], null, (q) =>
          q.box("bay", [0.3, 0.3, 0.3], {
            bevel: 0.04,
            color: lit([x, top, z0], [0, -1, 0], [0.2, 0.2, 0.22]),
          }),
        );
      }
    }
    // crates piled anyhow at the back and down one side, one fallen; a lamp hung on a wall by its cable
    stack(h, room, [-hw + 3, 0, -depth + 2.6], [3, 3], {
      size: 1.4,
      tones: [PAINT.olive, PAINT.rust, PAINT.dark, PAINT.steel],
    });
    stack(h, room, [hw - 2.4, 0, -depth * 0.3], [1, 3], {
      size: 1.4,
      tones: [PAINT.olive, PAINT.red],
    });
    const pf = [hw - 4.6, -hh + 0.7, -depth * 0.42];
    h.at(pf, [0.5, 0.9, 0.3], (q) =>
      q.box("bay", [1.4, 1.4, 1.5], {
        bevel: 0.06,
        color: lit(pf, [0, 1, 0], times(PAINT.olive, 1.2)),
      }),
    );
    lamp(h, [-hw + 0.3, 0.4, -depth * 0.4], [1, 0, 0], times(strip, 0.6));
    // (one roof strip out: a dead length over its housing, its glass dark)
    h.at([hw * 0.45, hh - 0.25, -depth * 0.7], null, (q) =>
      q.box("dark", [0.62, 0.08, depth * 0.3], {
        bevel: 0,
        color: [0.02, 0.02, 0.02],
      }),
    );
  },

  grave(h, room) {
    const { w, hgt, depth, lit } = room;
    const [hw, hh] = [w / 2, hgt / 2];
    // a cutting gantry over the pad: two legs, a beam, a torch head on it lit hot
    const zg = -depth * 0.55;
    for (const s of [-1, 1])
      h.beam(
        "bay",
        [s * (hw * 0.42), -hh, zg],
        [s * (hw * 0.42), hh - 1.6, zg],
        0.26,
        {
          square: true,
          color: lit(
            [s * hw * 0.42, 0, zg],
            [0, 0, 1],
            times(PAINT.amber, 1.2),
          ),
        },
      );
    h.beam("bay", [-hw * 0.42, hh - 1.6, zg], [hw * 0.42, hh - 1.6, zg], 0.3, {
      square: true,
      color: lit([0, hh - 1.6, zg], [0, -1, 1], times(PAINT.amber, 1.2)),
    });
    h.at([-1.2, hh - 2.6, zg], null, (q) => {
      q.box("bay", [0.8, 1.4, 0.8], {
        bevel: 0.1,
        color: lit([-1.2, hh - 2, zg], [0, 0, 1], [0.2, 0.2, 0.22]),
      });
      q.at([0, -1.4, 0], null, (m) =>
        m.cyl("bay", 0.12, 1.4, {
          seg: 8,
          color: lit([-1.2, 0, zg], [0, 0, 1], [0.14, 0.14, 0.14]),
        }),
      );
      q.at([0, -2.2, 0], null, (m) =>
        m.box("glow", [0.16, 0.16, 0.16], {
          bevel: 0.04,
          color: times(LIGHT.forge, 1.4),
        }),
      );
    });
    // a hull section on the pad under it: a curve of plates on three ribs, cut ragged at one end, lit where it lies
    const ps = [0.8, -hh + 0.2, zg];
    h.at(ps, [0, 0.3, 0], (q) => {
      const R = 2.8;
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.08 + (0.84 * (i + 0.5)) / n);
        const len = 4.6 - (i % 3 === 2 ? 1 + q.rand() * 1.2 : q.rand() * 0.4);
        const p = [ps[0] + Math.cos(a) * R, ps[1] + Math.sin(a) * R, ps[2]];
        const tone = q.rand() < 0.4 ? PAINT.rust : PAINT.olive;
        q.at(
          [Math.cos(a) * R, Math.sin(a) * R, (4.6 - len) / 2],
          [0, 0, a - Math.PI / 2],
          (m) =>
            m.box("bay", [(Math.PI * R * 0.84) / n + 0.04, 0.16, len], {
              bevel: 0.03,
              color: lit(p, [Math.cos(a), Math.sin(a), 0], times(tone, 1.3)),
            }),
        );
      }
      q.fine((f) => {
        for (const z of [-1.8, 0, 1.8])
          for (let i = 0; i < 6; i++) {
            const [a0, a1] = [
              Math.PI * (0.08 + (0.84 * i) / 6),
              Math.PI * (0.08 + (0.84 * (i + 1)) / 6),
            ];
            const r = R - 0.3;
            f.beam(
              "bay",
              [Math.cos(a0) * r, Math.sin(a0) * r, z],
              [Math.cos(a1) * r, Math.sin(a1) * r, z],
              0.14,
              {
                square: true,
                color: lit(ps, [0, 1, 0], times(PAINT.rust, 1.1)),
              },
            );
          }
      });
    });
    // salvaged plates leaned against both walls, rusted and painted, in runs
    for (const s of [-1, 1])
      for (let k = 0; k < 6; k++) {
        if (h.rand() < 0.25) continue;
        const z = -2 - k * ((depth - 4) / 6) - h.rand();
        const ph = 2 + h.rand() * 3;
        const at = [s * (hw - 0.6 - h.rand() * 0.3), -hh + ph / 2 - 0.1, z];
        const tone = [PAINT.rust, PAINT.olive, PAINT.steel, PAINT.bone][
          Math.floor(h.rand() * 4)
        ];
        h.at(at, [0, 0, s * (0.12 + h.rand() * 0.12)], (q) =>
          q.box("bay", [0.16, ph, 1.8 + h.rand() * 1.6], {
            bevel: 0.03,
            color: lit(at, [-s, 0.2, 0.3], times(tone, 1.3)),
          }),
        );
      }
  },
});

// A station's hangar: the kit's bay in its shell, fitted out for `kind` (one of HANGARS', or none: the bare bay).
export function hangarBay(h, kind, opts = {}) {
  const mouth = bayHousing(h, opts);
  const fit = HANGARS[kind];
  if (fit) fit(h, mouth.room, opts);
  return { at: mouth.at, face: mouth.face, r: mouth.r };
}

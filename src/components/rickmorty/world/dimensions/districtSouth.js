// Southern trails start on the boulevard at the western district, pass the
// local site marker and rejoin the eastern district. Coordinates are metres
// from the saved arrival centre. Footprints include the model's yaw.
const prop = (model, dx, dz, h, w, d, turn = 0) => ({ model, dx, dz, h, w, d, turn });
const rm = (name) => `/models/c137/rm/${name}.glb`;
const kit = (name) => `/games/kenney/${name}.glb`;

export const SOUTH_DISTRICTS = {
  squanch: {
    name: 'Federation landing field', at: [14, 119],
    info: 'A Federation transport sits in the red grass. Beyond its cargo stacks you can still see the tops of the wedding arches.',
    trail: [[-101, 19], [-102, 61], [-65, 89], [-40, 89], [14, 119], [62, 117], [91, 86], [101, 19]],
    landmarks: [
      prop('/models/c137/fedship.glb', 14, 138, 8, 6.8, 6.8, 0.4),
      prop(kit('station-container'), -13, 126, 3.2, 4.4, 6.3, 0.5),
      prop(kit('station-container-tall'), 33, 129, 3.4, 2.3, 2.3),
    ],
    resident: { kind: 'magdalian-a', route: [[-3, 119], [7, 116], [23, 120], [27, 124], [0, 124]] },
  },
  birdworld: {
    name: 'Resistance airstrip', at: [-32, 113],
    info: 'Space Beth’s ship is parked with one wing over the supply crates. From here a pilot can see the tall roosts above the exchange.',
    trail: [[-97, 19], [-95, 57], [-77, 83], [-53, 109], [-32, 113], [12, 99], [60, 95], [97, 62], [105, 19]],
    landmarks: [
      prop(rm('spacebeth-ship'), -32, 133, 6.6, 10.9, 14.5, 0.3),
      prop(kit('station-container'), -53, 127, 2.2, 2.5, 4),
      prop(kit('station-container'), -57, 128, 1.6, 3, 1.9, 1.5),
    ],
    resident: { kind: 'magdalian-c', route: [[-50, 118], [-51, 123], [-58, 122], [-62, 116], [-55, 114]] },
  },
  gearworld: {
    name: 'Winding-key exchange', at: [16, 127],
    info: 'The giant brass key outside the exchange still has its paper tag tied on. Its teeth are far too large for any door on this street.',
    trail: [[-115, 19], [-115, 59], [-81, 59], [-81, 100], [-23, 100], [-23, 127], [16, 127], [79, 127], [79, 64], [113, 64], [113, 19]],
    landmarks: [
      prop(kit('house-k'), 21, 143, 9.3, 7.5, 8.3),
      prop(rm('curiokey'), 7, 136, 2.1, 1.8, 0.9, 0.3),
      prop(kit('station-container-tall'), 31, 136, 3.5, 2.4, 2.4),
    ],
    resident: { kind: 'gearperson-a', route: [[5, 126], [14, 131], [27, 132], [33, 128], [20, 124]] },
  },
  pluto: {
    name: 'Abandoned plutonium bore', at: [-19, 103],
    info: 'A pipe climbs out of the oldest bore into a silent pump. Nothing grows on the sheet of ice that slumped around the drill head.',
    trail: [[-111, 19], [-109, 70], [-74, 112], [-49, 116], [-19, 103], [11, 101], [49, 131], [78, 99], [109, 19]],
    landmarks: [
      prop(kit('crater'), -24, 126, 2.8, 20.7, 20.7),
      prop(kit('console'), -5, 118, 5.5, 8.1, 10.5),
      prop(kit('station-pipe'), -12, 119, 4.2, 2.1, 2.4),
    ],
    resident: { kind: 'plutonian-b', route: [[-21, 107], [-9, 108], [0, 105], [-8, 102]] },
  },
  snakeplanet: {
    name: 'Temporal physics lab', at: [34, 106],
    info: 'In the lab courtyard, green sand pours sideways through a glass timer. A snake on its way to inspect it passes the same clock twice.',
    trail: [[-114, 19], [-104, 55], [-85, 87], [-45, 94], [-17, 119], [7, 124], [34, 106], [72, 99], [117, 67], [117, 19]],
    landmarks: [
      prop(kit('hangar'), 37, 126, 7.2, 16.1, 16.5, -0.3),
      prop(rm('curiohourglass'), 20, 127, 3.8, 6, 3.6),
      prop(kit('station-computer-wide'), 53, 120, 1.8, 2.9, 2),
    ],
    resident: { kind: 'snake-a', route: [[14, 116], [24, 114], [39, 111], [46, 114], [25, 116]] },
  },
  nuptia: {
    name: 'Paper crane walk', at: [-23, 115],
    info: 'At the end of the path, two paper cranes still carry the rivers and roads of the maps they were folded from. Seen head-on, their wings meet. Take a few steps sideways and they pull apart.',
    trail: [[-114, 19], [-102, 55], [-106, 84], [-70, 107], [-48, 104], [-23, 115], [9, 107], [40, 87], [78, 83], [111, 52], [111, 19]],
    landmarks: [
      prop(rm('curiocrane'), -31, 128, 4.1, 7.9, 5.8, 0.3),
      prop(rm('curiocrane'), -17, 145, 6.8, 9.4, 12.8, -1.2),
      prop(kit('station-chair'), -44, 130, 1.5, 1.3, 1.3, 0.9),
    ],
    plants: [
      { node: 'Bush_Common_Flowers', dx: -42, dz: 134, h: 1.8 },
      { node: 'Flower_3_Single', dx: -40, dz: 132, h: 1.1 },
    ],
  },
  resort: {
    name: 'Arcade terrace', at: [46, 121],
    info: 'Two Roy cabinets face the promenade. Guests step out of the immortality field, live an entire other life, then argue over whose turn it is.',
    trail: [[-107, 19], [-105, 69], [-69, 73], [-49, 107], [-9, 114], [46, 121], [71, 111], [104, 111], [104, 19]],
    landmarks: [
      prop(kit('house-f'), 46, 140, 8.4, 10.6, 10.4),
      prop('/models/c137/roy-cabinet.glb', 39, 133, 2.6, 2.6, 2.9, -0.2),
      prop('/models/c137/roy-cabinet.glb', 54, 133, 2.6, 2.4, 2.9, 0.2),
    ],
    resident: { kind: 'resortguest-b', route: [[37, 124], [39, 128], [54, 128], [57, 124]] },
  },
  cronenberg: {
    name: 'Roadside diner', at: [-8, 125],
    info: 'Shoney’s still has its sign. Someone has parked across the entrance and left the driver’s door facing the kitchen.',
    trail: [[-113, 19], [-111, 50], [-90, 74], [-92, 101], [-50, 132], [-8, 125], [26, 112], [61, 116], [89, 79], [104, 19]],
    landmarks: [
      prop('/models/c137/shoneys.glb', -8, 142, 8, 15.7, 9.6),
      prop(rm('croncar'), -24, 135, 2.5, 5.6, 6.7, 1.0),
      prop(kit('dead-tree'), 11, 135, 7.2, 1.2, 0.9),
    ],
    resident: { kind: 'cronenberg', route: [[-34, 119], [-22, 125], [-13, 126], [-17, 119], [-27, 116]] },
  },
  purge: {
    name: 'Festival water tower', at: [7, 112],
    info: 'Before the Festival, the village fills every bucket at this tower. A boarded cottage beside the tank has a full barrel waiting at the back door.',
    trail: [[-106, 19], [-116, 69], [-85, 102], [-45, 100], [-16, 118], [7, 112], [44, 120], [78, 103], [91, 65], [113, 19]],
    landmarks: [
      prop('/models/sketchfab/watertower.glb', 7, 133, 16.5, 8.5, 7.6),
      prop(rm('purgecottage'), 30, 136, 6.2, 10.5, 11.3, -0.3),
      prop(kit('barrels'), 20, 131, 1.65, 2.1, 2.1),
    ],
    resident: { kind: 'magdalian-b', route: [[0, 114], [9, 116], [18, 120], [12, 123], [0, 119]] },
  },
};

// Approach these places from the boulevard on their south side. Landmark widths
// and depths are the models' ground-plane bounds at their displayed heights.
export const TECH_DISTRICTS = {
  gearworld: {
    road: 0x9b7247,
    west: {
      name: 'Gear Foundry',
      info: 'The furnaces have let out for the day. Two fresh gears cool outside the glass-fronted shed. Each tooth is taller than Morty’s hand.',
      at: [-115, 9],
      landmarks: [
        { model: '/games/kenney/hangar.glb', dx: -120, dz: -8, h: 8.6, w: 20.1, d: 17.5 },
        { model: '/models/c137/rm/sm/gearcog.glb', dx: -103, dz: 0, h: 1.8, w: 8.2, d: 8.2 },
        { model: '/models/c137/rm/sm/gearcog.glb', dx: -133, dz: 6, h: 1.15, w: 5.2, d: 5.2 },
      ],
      resident: { kind: 'gearperson-a', route: [[-128, 3], [-113, 5], [-107, 8], [-126, 11]] },
    },
    east: {
      name: 'Gear Wars Memorial',
      info: 'A single wheel stands on edge. The two readers at its foot list names for so long that the groundskeeper has time to walk a full circuit.',
      at: [113, 9],
      landmarks: [
        { model: '/models/c137/rm/gearbig.glb', dx: 117, dz: -6, h: 18, w: 17.4, d: 7.5 },
        { model: '/games/kenney/station-display.glb', dx: 112, dz: 3, h: 1.5, w: 2, d: 1.3 },
        { model: '/games/kenney/station-display.glb', dx: 122, dz: 3, h: 1.5, w: 2, d: 1.3 },
      ],
      resident: { kind: 'gearperson-b', route: [[103, 5], [103, -15], [131, -15], [131, 5]] },
    },
  },
  snakeplanet: {
    road: 0x826577,
    west: {
      name: 'Tracking Array',
      info: 'Two dishes point into the dust beyond the launch site. The headset at the tracking desk carries a long hiss, a pause, then a much fainter hiss from orbit.',
      at: [-114, 10],
      landmarks: [
        { model: '/games/kenney/dish.glb', dx: -126, dz: -7, h: 10, w: 11.4, d: 11.4, turn: Math.PI / 2 },
        { model: '/games/kenney/dish.glb', dx: -102, dz: -4, h: 6.5, w: 7.4, d: 7.4, turn: Math.PI / 2 },
        { model: '/games/kenney/station-computer-wide.glb', dx: -115, dz: 3, h: 1.6, w: 2.6, d: 1.8 },
      ],
      resident: { kind: 'snakeastronaut', route: [[-119, 8], [-119, -5], [-113, -9], [-109, 3], [-110, 7]] },
    },
    east: {
      name: 'Snake Jazz Club',
      info: 'The brass horn outside the club has a mouthpiece a snake could fit through. A regular outside keeps time with the last few inches of its tail.',
      at: [117, 10],
      landmarks: [
        { model: '/games/kenney/house-c.glb', dx: 120, dz: -5, h: 9.2, w: 11.5, d: 9.2 },
        { model: '/models/c137/rm/curiotrumpet.glb', dx: 112, dz: 3, h: 2.6, w: 5.3, d: 1.7 },
        { model: '/games/kenney/station-banner.glb', dx: 127, dz: 3, h: 3.1, w: 3.1, d: 1 },
      ],
      resident: { kind: 'snake-b', route: [[123, 7], [133, 7], [133, -8], [130, -8], [130, 5]] },
    },
  },
  nuptia: {
    road: 0xd4bccc,
    west: {
      name: 'Projection Ward',
      info: 'The helmets in this ward are empty. Something the last couple imagined is still walking between the scanner and the observation desk.',
      at: [-114, 9],
      landmarks: [
        { model: '/games/kenney/hangar.glb', dx: -127, dz: -8, h: 6.4, w: 15, d: 13 },
        { model: '/models/c137/rm/nuptiamachine.glb', dx: -106, dz: -4, h: 4.8, w: 5.6, d: 4.7 },
        { model: '/games/kenney/station-computer.glb', dx: -115, dz: 4, h: 1.5, w: 2.3, d: 1.8 },
      ],
      resident: { kind: 'mytholog', route: [[-111, 7], [-110, -8], [-116, -10], [-118, 4], [-118, 8]] },
    },
    east: {
      name: 'Listening Garden',
      info: 'Two chairs face each other in the shade of a flowering hedge. The counselling staff leave the seats empty between sessions. A stray mytholog still comes back to check.',
      at: [111, 9],
      landmarks: [
        { model: '/games/kenney/station-chair.glb', dx: 111, dz: 4, h: 1.5, w: 1, d: 0.9, turn: Math.PI / 2 },
        { model: '/games/kenney/station-chair.glb', dx: 115, dz: 4, h: 1.5, w: 1, d: 0.9, turn: -Math.PI / 2 },
      ],
      plants: [
        { node: 'CommonTree_5', dx: 115, dz: -2, h: 11 },
        { node: 'CommonTree_3', dx: 125, dz: -10, h: 8.5, turn: 1.8 },
        { node: 'Bush_Common_Flowers', dx: 105, dz: 1, h: 1.4 },
        { node: 'Bush_Common_Flowers', dx: 118, dz: -9, h: 1.1, turn: 0.8 },
        { node: 'Flower_3_Single', dx: 107, dz: 4, h: 0.75 },
        { node: 'Flower_3_Single', dx: 108, dz: 3, h: 0.6 },
      ],
      resident: { kind: 'mytholog', route: [[119, 6], [122, 10], [108, 10], [106, 7]] },
    },
  },
};

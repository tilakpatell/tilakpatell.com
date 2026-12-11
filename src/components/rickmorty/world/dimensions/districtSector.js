// New places around the original landing sites. Distances are metres from the
// landing site's centre; a landmark's width and depth are its solid footprint.
const prop = (model, dx, dz, h, w, d, turn = 0) => ({ model, dx, dz, h, w, d, turn });
const rm = (name) => `/models/c137/rm/${name}.glb`;
const kit = (name) => `/games/kenney/${name}.glb`;
const works = (kind, route) => ({ kind, route });

export const SECTOR_DISTRICTS = {
  squanch: {
    road: 0x9d6151,
    west: {
      name: 'Wedding guest village', at: [-101, 10],
      info: 'The guests sleep in the upper dens. Downstairs, the wedding party has already stripped every hanging toy off its string.',
      landmarks: [prop(rm('squanchy-house'), -111, -4, 11, 10.5, 10.8, 0.5), prop(rm('squanchy-house'), -79, -13, 6, 5.8, 5.9, -0.8)],
      resident: works('magdalian-a', [[-103, 9], [-90, 9], [-87, 4], [-97, 4]]),
    },
    east: {
      name: 'Suckulent nursery', at: [101, 8],
      info: 'The wedding florist grows suckulents here. The large pots are tethered so the plants cannot follow the guests back.',
      landmarks: [prop(rm('sm/suckulent'), 111, -8, 5, 5.3, 4.7), prop(rm('sm/suckulent'), 120, 1, 3.6, 3.9, 3.4), prop(rm('sm/suckulent'), 89, -2, 3, 3.2, 2.9)],
      resident: works('magdalian-c', [[98, 8], [109, 6], [113, 2], [104, 2]]),
    },
  },
  birdworld: {
    road: 0xad9567,
    west: {
      name: 'Perch exchange', at: [-97, 10],
      info: 'Travellers leave messages in hollows below the nests. A Magdalian trader checks the nests for messages before the next crossing.',
      landmarks: [prop(rm('birdperch'), -103, -6, 14, 10.2, 9.2, 0.7), prop(rm('birdperch'), -119, 3, 8, 5, 4.7, -0.7)],
      resident: works('magdalian-b', [[-123, 9], [-109, 9], [-110, 2], [-115, 2], [-115, 7]]),
    },
    east: {
      name: 'Crystal terraces', at: [105, 10],
      info: 'The clay here has split around the crystal seams. A visiting Magdalian follows the seam, looking for a chip small enough to carry home.',
      landmarks: [prop(kit('crystal'), 112, -7, 6.5, 9.7, 11.3, 0.2), prop(kit('crystal'), 94, -9, 4, 6.9, 7.1, 1.3), prop(kit('cliff'), 130, -11, 10, 10, 4.2)],
      resident: works('magdalian-a', [[98, 2], [105, 6], [119, 6], [119, 2], [101, 0]]),
    },
  },
  pluto: {
    road: 0x9aadc1,
    west: {
      name: 'Plutonium assay yard', at: [-111, 11],
      info: 'Freight enters the assay shed as rock and leaves as a number. The tally on the gate only counts what shipped out today.',
      landmarks: [prop(kit('hangar'), -116, -9, 8, 18.7, 16.2), prop(kit('station-container'), -93, 0, 3.2, 3.6, 5.9), prop(kit('crystal'), -131, 3, 4.8, 7.4, 8.2)],
      resident: works('plutonian-b', [[-108, 9], [-97, 8], [-100, 4], [-110, 3]]),
    },
    east: {
      name: 'Royal survey station', at: [109, 9],
      info: 'Surveyors aim a dish across the shrinking ice shelf. The palace requests that all measurements be rounded up.',
      landmarks: [prop(kit('dish'), 116, -5, 13, 16.5, 16.5, -0.4), prop(kit('station-computer-wide'), 91, 0, 2.7, 4.4, 2.9)],
      resident: works('plutonian-a', [[95, 6], [112, 7], [111, 5], [105, 5], [103, 1], [98, 1]]),
    },
  },
  cronenberg: {
    road: 0x625953,
    west: {
      name: 'Abandoned school', at: [-113, 10],
      info: 'The dance ended years ago. The doors of Harry Herpson High are still chained from the outside.',
      landmarks: [prop('/models/c137/school.glb', -118, -10, 9, 23.9, 21.6), prop(rm('croncar'), -90, 3, 2.3, 6.1, 5.3, 0.6)],
      resident: works('cronenberg', [[-107, 7], [-95, 8], [-96, 0], [-102, 3]]),
    },
    east: {
      name: 'Barricaded cul-de-sac', at: [104, 10],
      info: 'Cars were dragged across the turning circle. Something has been pressing against the boards from inside the empty house.',
      landmarks: [prop(rm('cronhouse'), 119, -9, 8, 13.8, 10, -0.2), prop(rm('croncar'), 88, -4, 2, 4.5, 5.3, -1.0), prop(rm('croncar'), 103, -7, 2, 5.2, 4.8, 0.7)],
      resident: works('blob', [[99, 7], [110, 7], [107, 2], [98, 3]]),
    },
  },
  purge: {
    road: 0x8b775c,
    west: {
      name: 'Harvest barns', at: [-106, 10],
      info: 'The last harvest is stacked behind the shutters. Every cart was brought in before the first siren.',
      landmarks: [prop(rm('purgebarn'), -119, -7, 9, 8.3, 9.2, 0.2), prop(rm('purgewell'), -86, 2, 3.6, 3.7, 3.6)],
      resident: works('magdalian-b', [[-104, 8], [-92, 9], [-90, 2], [-101, 2]]),
    },
    east: {
      name: 'Siren hill', at: [113, 9],
      info: 'The tower carries the signal past the fields. Every cottage shutter on this lane can be barred from the inside.',
      landmarks: [prop(rm('purgesiren'), 122, -6, 13, 3.7, 3.8), prop(rm('purgecottage'), 87, -10, 7, 12.5, 13.1, -0.4)],
      resident: works('magdalian-a', [[99, 5], [111, 6], [115, 1], [103, -1]]),
    },
  },
  resort: {
    road: 0xdbc5a4,
    west: {
      name: 'Whirly Dirly depot', at: [-107, 9],
      info: 'When a car comes back from outside the immortality field, the attendants check every seat before sending it round again.',
      landmarks: [prop(kit('hangar'), -120, -10, 7, 16.4, 14.2), prop(rm('dirlycar'), -94, -4, 3, 7.3, 4.7, 0.3), prop(rm('dirlycar'), -84, -4, 3, 7.3, 4.7, 0.3)],
      resident: works('resortguest-b', [[-109, 7], [-95, 7], [-94, 2], [-102, 1]]),
    },
    east: {
      name: 'Field monitoring station', at: [104, 9],
      info: 'The technicians can see exactly where the field ends. The roller coaster disappears beyond their instruments for a moment on every circuit.',
      landmarks: [prop(kit('dish'), 115, -7, 9, 10.3, 10.3), prop(kit('station-display'), 91, -2, 3.5, 5.3, 4.4, 0.4)],
      resident: works('resortguest-a', [[99, 7], [108, 9], [110, 4], [101, 2]]),
    },
  },
};

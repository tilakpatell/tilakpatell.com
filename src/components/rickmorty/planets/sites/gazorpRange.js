// Gazorpazorp beyond the launch pad. The advanced women's city in the rock,
// the men's desert and the robots connecting them come from "Raising
// Gazorpazorp". These roads, stations and the survey are original locations.
// Positions and heights are metres. Each far site has a level apron so its
// imported buildings keep their footing as the terrain grid moves past them.

const CITY = [110, 442];
const YARD = [625, -405];
const RELAY = [1350, 610];
const NARROWS = [215, 1725];
const DIG = [-1420, 635];

const kit = (model, at, scale, yaw = 0) => ({ kind: model, model: `kit:space/${model}`, at, scale, yaw });
const outcrop = (at, scale, yaw) => ({ kind: 'mesa-outcrop', at, scale, yaw });
const terrace = ({ h, flatRadius, ...place }) => ({
  ...place,
  flat: { r: flatRadius, edge: flatRadius, h },
  things: place.things.map((thing) => ({ ...thing, y: h, abs: true, loadWithin: 390 })),
});

const PLACES = [
  terrace({
    id: 'reception', name: 'The reception quarter', at: CITY, r: 62, h: 9, flatRadius: 95,
    about: 'From the street, the receiving hall looks like a single dome. The robot carriers unload on the apron beside it, then disappear through the cliff gate.',
    things: [
      { kind: 'gazorpgate', at: [-8, 4], yaw: -2.8, scale: 1.18 },
      kit('GeodesicDome', [0, 38], 4.5),
      kit('Building_L', [37, 13], 2.1, -1.6),
      kit('House_Open', [-34, 17], 2.2, 0.5),
      kit('House_Long', [-41, -10], 1.8, 1.4),
      // The radar module includes its roof mounting height in its GLB origin.
      kit('Roof_Radar', [37, 13], 2.1, -1.6),
      kit('SolarPanel_Structure', [-24, -31], 1.7),
      kit('SolarPanel_Structure', [-34, -31], 1.7),
      kit('Pickup_Crate', [25, 2], 3.4, 0.2),
    ],
  }),
  terrace({
    id: 'carrieryard', name: 'The carrier scrapyard', at: YARD, r: 38, h: 2, flatRadius: 73,
    about: 'Robot carriers lie open on the salvage flats. A working bay still has power. A line of empty chassis ends at a ship with its nose in the sand.',
    things: [
      kit('Spaceship_RaeTheRedPanda', [-22, 12], 2.6, -1.1),
      kit('House_OpenBack', [24, 18], 2.1, -0.5),
      kit('Pickup_Crate', [16, -4], 3.8, 0.7),
      kit('SolarPanel_Ground', [35, 0], 3, -0.9),
      kit('MetalSupport', [-18, -9], 2.2, 0.6),
      kit('MetalSupport', [-12, -17], 1.5, -0.8),
      outcrop([-43, 22], 2.1, 1.6),
    ],
  }),
  terrace({
    id: 'relay', name: 'The twin-sun relay', at: RELAY, r: 42, h: 28, flatRadius: 93,
    about: 'Two banks of panels face the two suns. From the relay dish the red escarpment is visible through a notch in the western ridge.',
    things: [
      kit('Roof_Radar', [-30, 23], 2.8),
      kit('House_Cylinder', [-30, 23], 2.8),
      ...[-1, 1].flatMap((side) => [-30, -10, 10].map((z) => kit('SolarPanel_Structure', [side * 23, z], 2.9, side * 0.7))),
      outcrop([45, 22], 2.8, 0.3),
    ],
  }),
  terrace({
    id: 'narrows', name: 'The split escarpment', at: NARROWS, r: 52, h: 3, flatRadius: 72,
    about: 'Two red tablelands almost meet here. Sand pouring between their broken toes has worn a channel wide enough for the sled.',
    things: [
      outcrop([-42, -22], 5.4, 0.7), outcrop([45, 18], 5.8, -1.2),
      outcrop([-33, 29], 3.3, 2.5), outcrop([38, -32], 3.5, 0.5),
    ],
  }),
  terrace({
    id: 'excavation', name: 'The buried freight depot', at: DIG, r: 46, h: -18, flatRadius: 98,
    about: 'Only the receiving sheds stand above this basin. The freight dish points skyward, and rocky shelves show where the sand once reached its roof.',
    things: [
      kit('Building_L', [-26, 14], 3.1, -1.4),
      kit('House_Open', [21, -23], 2.2, 0.8),
      kit('Roof_Radar', [21, -23], 2.2, 0.8),
      kit('Pickup_Crate', [-11, -22], 3.6, 0.2),
      outcrop([-44, -24], 3.5, 0.5), outcrop([41, 30], 3.1, 1.2),
    ],
  }),
];

const SURVEY = {
  id: 'rangechart',
  name: 'Chart the carrier route',
  about: 'Take the sled to the carrier yards and follow their old transmission route back to the gates of the city.',
  intro: [[null, 'The cruiser has a partial freight chart. Four field readings will fill in the missing route.']],
  steps: [
    { type: 'ride', kind: 'rocksled', at: [16, -10], text: 'Board the rock sled beside the cruiser' },
    { type: 'reach', at: YARD, r: 22, text: 'Survey the downed carrier in the scrapyard' },
    { type: 'reach', at: RELAY, r: 22, text: 'Take a bearing at the twin-sun relay' },
    { type: 'reach', at: NARROWS, r: 26, text: 'Chart the passage between the red cliffs' },
    { type: 'reach', at: DIG, r: 24, text: 'Record the buried depot in the western basin' },
    { type: 'reach', at: CITY, r: 22, text: 'Bring the chart to the city’s reception quarter' },
  ],
  done: [[null, 'The chart links the carrier yards, the relay and the buried depot to the city again.']],
  reward: 'A complete chart of the carrier route.',
};

export function openRange(core) {
  return {
    ...core,
    reach: 2200,
    softwareRaster: true,
    // Keep the parked cruiser’s bright engine clear of the chase camera.
    land: { ...core.land, clearance: 6.5 },
    fog: { ...core.fog, density: 0.00048 },
    ground: {
      ...core.ground,
      layers: [
        ...core.ground.layers.map((layer) => layer.type === 'mountains' ? { ...layer, from: 2050, to: 3800 } : layer),
        { type: 'island', at: [0, 566], r: 95, height: 90, core: 0.56, ragged: 0.18 },
        { type: 'island', at: [132, 1980], r: 254, height: 142, core: 0.64, ragged: 0.11 },
        { type: 'island', at: [260, 1315], r: 192, height: 134, core: 0.7, ragged: 0.12 },
        { type: 'island', at: [-1510, 685], r: 375, height: -47, core: 0.43, ragged: 0.2 },
        { type: 'island', at: [1460, 690], r: 298, height: 56, core: 0.37, ragged: 0.19 },
      ],
    },
    places: [...core.places, ...PLACES],
    quests: [...core.quests, SURVEY],
    life: [
      ...core.life,
      { kind: 'marsha', name: 'Mar-Sha', named: true, loadWithin: 260, at: [CITY[0] - 7, CITY[1] + 10], roam: 5, speed: 0.8, says: ['(She checks a returning carrier against the arrival board.)'] },
      { kind: 'gazorpian', name: 'A scavenger', loadWithin: 260, n: 2, at: [YARD[0] + 8, YARD[1] - 11], spread: 4, roam: 8, speed: 0.85, says: ['(He pries a panel off a dead carrier and drags it away.)'] },
    ],
  };
}

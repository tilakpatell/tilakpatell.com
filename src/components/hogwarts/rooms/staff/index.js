// The staff’s rooms (the staff’s design, part two), one lazy module each,
// listed for the registry (rooms/index.js spreads them into ROOMS). Each is
// reached by a real door: a landing of the Grand Staircase (rules/
// staircases.js), a door in another room (the office behind a classroom), or
// the grounds; the Map’s spot of the same id (rules/paths.js) is inside it.
//
//   STAFF_ROOMS: { [id]: { name, load } }

export const STAFF_ROOMS = {
  transfiguration: { name: 'The Transfiguration classroom', load: () => import('./transfiguration.js') },
  'mcgonagall-office': { name: 'Professor McGonagall’s office', load: () => import('./mcgonagallOffice.js') },
  divination: { name: 'The Divination room', load: () => import('./divination.js') },
  history: { name: 'The History of Magic classroom', load: () => import('./history.js') },
  hospital: { name: 'The hospital wing', load: () => import('./hospital.js') },
  headmaster: { name: 'The Headmaster’s office', load: () => import('./headmaster.js') },
  muggles: { name: 'The Muggle Studies classroom', load: () => import('./muggles.js') },
  runes: { name: 'The Ancient Runes classroom', load: () => import('./runes.js') },
  arithmancy: { name: 'The Arithmancy classroom', load: () => import('./arithmancy.js') },
  trophy: { name: 'The trophy room', load: () => import('./trophy.js') },
  staffroom: { name: 'The staff room', load: () => import('./staffroom.js') },
  'filch-office': { name: 'Mr Filch’s office', load: () => import('./filchOffice.js') },
  'snape-office': { name: 'Professor Snape’s office', load: () => import('./snapeOffice.js') },
  'lupin-office': { name: 'The Defence teacher’s office', load: () => import('./lupinOffice.js') },
  'flitwick-office': { name: 'Professor Flitwick’s office', load: () => import('./flitwickOffice.js') },
  'sprout-office': { name: 'Professor Sprout’s office', load: () => import('./sproutOffice.js') },
};

// where each is gone into from: a landing of the staircase (rules/staircases.js), another room’s door, or the grounds
export const ENTERED = {
  transfiguration: '4e',
  'mcgonagall-office': 'transfiguration',
  divination: '6e',
  history: '2w',
  hospital: '1w',
  headmaster: '7e',
  muggles: '2e',
  runes: '3w',
  arithmancy: '4w',
  trophy: '1e',
  staffroom: '0w',
  'filch-office': 'trophy',
  'snape-office': 'potions',
  'lupin-office': 'defence',
  'flitwick-office': 'charms',
  // (from the grounds: the door in greenhouse three's far gable, world/grounds/greenhouses.js, rules/places.js)
  'sprout-office': 'grounds',
};

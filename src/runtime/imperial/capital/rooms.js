// The stations' views, as rows of the tour's own table of rooms (../tour.js): each a room module
// that draws itself, loaded only when its station is taken.

export const STATION_ROOMS = Object.freeze({
  helm: [() => import('./helmView')],
  sortie: [() => import('./sortieView')],
});

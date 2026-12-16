// The stations' views that leave their room, as rows of the tour's own table of rooms (../tour.js):
// each a room module that draws itself, loaded only when its station is taken. (The helm is not
// one: it is taken on the bridge, where it stands.)

export const STATION_ROOMS = Object.freeze({
  sortie: [() => import('./sortieView')],
  battery: [() => import('./batteryView')],
});

// Leaving is as short as arriving (the stations' journey, J13: comment 7800143205 on #3001): once the ship is out of a
// home station, the one prompt offers the next of the six in the owner's order (homeMarks.js's homePlaces, from
// universes.js's CORE), “E Fly to Projects” after Experience, Home again after the last. A prompt at the foot, not a
// mark on the station: the place itself stays drawn by physics alone (“Nothing is drawn to be found”). Pure.
//
// nextHome(six, left) → the id offered after leaving `left`, or null (not one of the six, or no other)

export function nextHome(six, left) {
  const i = six.findIndex((p) => p.id === left);
  if (i < 0 || six.length < 2) return null;
  return six[(i + 1) % six.length].id;
}

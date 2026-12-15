const RESPONSIVE = new Set(['gazorpazorp', 'squanch', 'cronenberg', 'c137', 'citadel']);
// (the four with a painting of their own under public/art/curve/. The Star Destroyer has none yet: nobody has painted
// it, and the page does not draw one in code. Until there is one it comes in as any ship the page doesn't know does)
const SHIPS = new Set(['cruiser', 'falcon', 'xwing', 'rv']);

export function arrivalArt(place, ship) {
  const horizon = RESPONSIVE.has(place) ? place : `arrival-${place}`;
  return {
    landscape: `/art/curve/${horizon}.webp`,
    small: RESPONSIVE.has(place) ? `/art/curve/${horizon}-sm.webp` : null,
    ship: `/art/curve/ship-${SHIPS.has(ship) ? ship : 'cruiser'}.webp`,
  };
}

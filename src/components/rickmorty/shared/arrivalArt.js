const RESPONSIVE = new Set(['gazorpazorp', 'squanch', 'cronenberg', 'c137', 'citadel']);
const SHIPS = new Set(['cruiser', 'falcon', 'xwing', 'rv']);

export function arrivalArt(place, ship) {
  const horizon = RESPONSIVE.has(place) ? place : `arrival-${place}`;
  return {
    landscape: `/art/curve/${horizon}.webp`,
    small: RESPONSIVE.has(place) ? `/art/curve/${horizon}-sm.webp` : null,
    ship: `/art/curve/ship-${SHIPS.has(ship) ? ship : 'cruiser'}.webp`,
  };
}

import { HOME, HOME_CITY, distanceKm } from '../../data/places';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
export const countWord = (n) => WORDS[n] ?? String(n);
const num = new Intl.NumberFormat('en-US');
const roundTo = (n, step) => Math.round(n / step) * step;

export function distanceLine(place) {
  const d = distanceKm(HOME.at, place.at);
  return `About ${num.format(roundTo(d, 10))} km (${num.format(roundTo(d * 0.621371, 10))} miles) from ${HOME_CITY}`;
}

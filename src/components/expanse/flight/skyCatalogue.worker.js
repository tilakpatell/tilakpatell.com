import { projectStars, starGrid } from './skyCatalogue.js';

self.onmessage = async ({ data: { tier, eye } }) => {
  try {
    const response = await fetch('/astra/sky/hyg-' + tier + '.bin');
    if (!response.ok) throw Error('HYG unavailable');
    const stars = new Float32Array(await response.arrayBuffer());
    if (stars.length !== 7 * (tier === 'ultra' ? 109400 : 15167)) throw Error('Incomplete HYG');
    const data = projectStars(stars, eye, starGrid(tier));
    self.postMessage(data, [data.buffer]);
  } catch {
    self.postMessage(null);
  }
};

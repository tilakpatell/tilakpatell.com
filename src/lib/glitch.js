// What a screen does when it glitches, as numbers and strings: text that
// decodes out of noise, and the bands a tear shifts sideways. No DOM and no
// canvas here; components/Decode.jsx, the terminal and the universe map's
// Terminal station draw from these. The effects follow ones Shreyaan Pathak
// built for his portfolio (github.com/shreyaanpathak/portfolio).

export const NOISE = '01<>/\\[]{}#$%&=+*-_:;|!?';

// `text` with its first k (0…1) resolved and the rest still noise. Spaces
// stay spaces, so a line keeps its shape (and its wrap) while it decodes.
export function scramble(text, k, rand = Math.random, glyphs = NOISE) {
  const chars = Array.from(text);
  const done = Math.floor(chars.length * Math.min(1, Math.max(0, k)));
  return chars.map((c, i) => (i < done || c === ' ' ? c : glyphs[Math.floor(rand() * glyphs.length) % glyphs.length])).join('');
}

// How long a line takes to decode: longer lines a little longer, none slow.
export const decodeMs = (text) => Math.min(650, 160 + Array.from(text).length * 7);

// n bands of a tear: where each starts and how tall it is (both 0…1 of the
// screen's height, never past its foot) and how far it slips (−1…1).
export function tears(n, rand = Math.random) {
  return Array.from({ length: n }, () => {
    const height = 0.05 + rand() * 0.15;
    return { top: rand() * (1 - height), height, dx: rand() * 2 - 1 };
  });
}

// The planets the station can jump to, and where the target sits in the
// 680×460 scene (Planets.jsx draws them).
export const PLANET_AT = { x: 170, y: 78, r: 46 };

export const PLANETS = {
  alderaan: { name: 'Alderaan', glow: '#6aa8ff', stops: ['#bfe3ff', '#4f8fd8', '#24548f', '#0d223d'], line: 'Peaceful, with no weapons. Usually.' },
  yavin: { name: 'Yavin 4', glow: '#7ccf7a', stops: ['#d6f0b8', '#5fa04e', '#2e6b33', '#0f2a14'], line: 'The Rebel base, in the jungle moon’s temples.' },
  tatooine: { name: 'Tatooine', glow: '#f0c27a', stops: ['#fbe7c0', '#e0b16d', '#a8743a', '#4a2d12'], line: 'Two suns, a lot of sand and one farm boy.' },
  hoth: { name: 'Hoth', glow: '#cfe6ff', stops: ['#ffffff', '#dceaf7', '#9fb8d0', '#3d5670'], line: 'Ice, wind and tauntauns.' },
  endor: { name: 'Endor', glow: '#86c27a', stops: ['#cfe8b8', '#4f8a42', '#265322', '#0c1f0b'], line: 'A forest moon. Mind the Ewoks.' },
};

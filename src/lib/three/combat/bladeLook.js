// A lightsaber's blade as light, the numbers its builder (the universe's
// gunplay.js) and whoever colours it (the galaxy's surface/saber.js) share:
// how far over white its core is drawn (the bloom's glare, a mirror's
// streak), how far over its colour the sleeve round it, and the shells of
// glow outside that, each wider and fainter: [radius in metres, how much of
// it shows].

export const BLADE = Object.freeze({ core: 2.4, sleeve: 3, halo: Object.freeze([Object.freeze([0.055, 0.2]), Object.freeze([0.1, 0.085]), Object.freeze([0.17, 0.035])]) });

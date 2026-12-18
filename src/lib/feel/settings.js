// The visitor's settings for what a fight feels like (./events.js's `settings`): how much of each channel, 0 to 1.
// The one place they are read from; the settings page sets them here when it has the rows (none yet: each is 1).
// Reduced motion is not here: each scene passes its own.
//
//   feelSettings() → { shake, flash, pause, rumble }

const SETTINGS = Object.freeze({ shake: 1, flash: 1, pause: 1, rumble: 1 });

export const feelSettings = () => SETTINGS;

import { createContext } from 'react';

// What a held world's gate hands its loading veil (WorldGate.jsx gives it,
// LoadingVeil.jsx reads it): a world with no light version shows its veil
// while the 3D is held, and two cards then said opposite things (the veil
// "Fetching the world 0%", the gate "you're seeing the light version"). So
// the veil carries the gate's ask in its own card, and tells the gate it is
// up, which then draws no card of its own. { body, up }: `body`, the ask
// (InstallCard.jsx's GateBody), null when nothing is held; `up(true|false)`,
// a veil over a held world coming and going.
export const GateAsk = createContext(null);

// Every zone of the gaming world, in one list (./registry.js checks them
// together). A zone's session adds its folder's default export here.

import { createRegistry } from './registry.js';
import proving from './proving/index.js';

export const ZONES = Object.freeze([proving]);
export const registry = createRegistry(ZONES);

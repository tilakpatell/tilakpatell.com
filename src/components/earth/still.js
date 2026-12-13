// Whether Earth holds still: the menu every world has is up over it
// (universe/menu/WorldMenu.jsx) and nobody else is flying here. The flight
// already waits under any dialog (module.js's setPaused); under the menu,
// alone, the globe isn't drawn either: one more frame, so the picture under
// the sheet is the present one, then none asked for until the menu shuts
// (module.js's setStill). The passport and a postcard leave the globe in
// view beside them, so the clouds go on drifting there; and with others
// here it is drawn as before, for they are still moving.
//
//   holdsStill({ menu, others }) → boolean   (others: how many else are here, useTravellers' count)
export const holdsStill = ({ menu = false, others = 0 } = {}) => Boolean(menu) && !(others > 0);

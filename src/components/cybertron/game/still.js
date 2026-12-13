// Whether Cybertron's world holds still: the menu every world has is up
// over it (universe/menu/WorldMenu.jsx) and nobody else is in it. Then the
// sim isn't stepped (a step's clock waits with everything else) and no
// frame is asked for until the menu shuts; the picture under the sheet is
// the last one drawn (Albuquerque's way: its page takes the menu out of
// `live`). With others here it goes on: they see him, and he sees them, as
// before.
//
//   holdsStill({ menu, others }) → boolean   (others: how many else are here, useTravellers' count)
export const holdsStill = ({ menu = false, others = 0 } = {}) => Boolean(menu) && !(others > 0);

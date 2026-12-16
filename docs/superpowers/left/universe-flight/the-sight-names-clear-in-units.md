# Keep names clear of the reticle in the sight’s units

`src/components/universe/sceneLabels.js`’s `NOSE_CLEAR` keeps a place’s name off the reticle by a box of 15 px a side. The reticle is now sized in `--sight-u` (`src/runtime/hud/flight/flight.css`): 14 px out at a 1080-tall view, 28 px at 2160 and 17.5 px on a tablet, so above 1080 tall a name can sit on its ring. Hand `noseClear` the unit (the view’s height over 1080, a quarter more on a coarse pointer, as the sheet has it) and scale the box by it, with its test.

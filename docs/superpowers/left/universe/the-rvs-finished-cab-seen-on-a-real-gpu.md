# The RV’s finished cab, seen on a real GPU

From [the RV’s cab, wheel and pine from finished models](../../landed/universe/2026-12-19-photoreal-1986-bounder-rv-and-desert.md) (2026-12-19). The change was checked by its tests and gates only; no frame of it was looked at. Still to do, at Ultra and Low on the owner’s desktop (`MOMENTS=wings:5600,out:10200 node scripts/cockpit-shots.mjs rv`) and on a supported tablet:

- **Where the files meet the code’s live parts.** The gauges’ face inside the chrome rings, the radio’s and the heater’s faces on the dash, the gear indicator on the column, the driver’s lap on the seat and the code’s coach behind the cab: each should sit flush, with no gap, no part through another and no flicker.
- **The light.** The cab at the golden hour, at dusk and at night with the key at 3.1, the hemisphere at 0.16 and the environment at 0.65, 0.35 and 0.22, on a level with a live probe and on one without; the gauges as print in the sun and amber at dusk; the mirrors’ reflection; the windscreen’s dust and band against the low sun and the lens’s glare.
- **The dusk sky.** It is drawn with the sun sunk 7.2° less than the golden hour’s (`DUSK_SINK`), dimmed to 0.55 and tinted a third of the way to the golden hour’s tint; both are judgement, to be set by eye.
- **What a weak device loads.** The three files have no lighter cut, and the cab’s and the driver’s maps are about 11 MB on every level. The maps are 1,024 pixels and the skies 2,048 × 1,024, though the script makes them at 2,048 and 4,096: Ultra could ship the larger.

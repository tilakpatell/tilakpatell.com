# The canopy’s glass takes the star

2026-12-16, `claude/inside-picture`. The owner: “Make the glass and photoreflections and sun light and stuff affect it and make it super realistic. Not cartoony style.”

- `src/components/cockpit/liveProbe.js`: the pane the seat’s probe glazes already mirrored the cabin and space by Fresnel. It now also takes the cabin’s casting key, read before each pane is drawn. Off the face, the key puts a GGX highlight on the pane at `SUN.polish` (0.09). Looked at through, the star’s light catches forward in the smudges and scratches of `kit.js`’s `glassMat` (`glassDirt`, its shader’s dirt). The highlight and the glare are capped at 64 so bloom takes them, not fireflies.
- Measured in software GL on High: the map’s X-wing seat, the Sun in the front pane. After the change the front pane glows round the Sun and the side panes show their scratches lit. The intro’s cockpits draw without the probe and are unchanged (mean difference 1.6 of 255, noise).
- Tested: `liveProbe.test.js`, the dirt’s define, the key read off the cabin, and no star where the cabin has no key.
- Not done: the owner’s GPU at Ultra; the Falcon walk’s panes (the rooms lane’s `falconBuild.js`).

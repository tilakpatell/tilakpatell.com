# Mount the Meshy remakes of the shuttle, the Gozanti and the transport

`public/models/gen3d/ship-shuttle`, `ship-gozanti` and `ship-transport` (four cuts each) are fitted to the old files' nose, size and place (`galaxy/shuttle.glb`, `gozanti.glb`, `transport.glb`). Once the `REMADE` table in `src/components/galaxy/models.js` has landed (#2938), add the three kinds to it, with a sheet of old and new at the same cameras. The transport's colour map was desaturated toward the films' grey-brown.

The Zeta (`ship-zeta`, #2936) is packed but not mounted. Its paint is paler than the reference's charcoal, and two Meshy re-textures did not fix it. Match its colour map to the stills first; mount it only if it then reads like them.

Tasks, requests and tools are on the never-merged branch `claude/ship-models-work`. The live state is the "Ship models (Meshy)" comment on issue #2900.

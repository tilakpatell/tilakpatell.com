# The Imperial II watches and capital engagement

Start with the [design](../../specs/2026-12-15-destroyer-command-design.md), [hull audit and sheets](../../evidence/destroyer-hull/README.md) and the handover named “Star Destroyer capital combat” on `claude/wizardly-heisenberg-pmemhp`. The walking route in `src/pages/DeathStarInside.jsx` sends the Destroyer to `src/runtime/imperial/Interior.jsx`. The other ships have their own start rules.

The material branch includes the close hull and its lighting. The following work is prepared separately. Take the patches in order, each on fresh main after the previous merge. Keep the existing tests, phone gate, multiplayer and supplied art. Run all five session checks, the relevant browser checks and the full Lean build before merging the corresponding changes.

1. **Stations.** Connect the observation deck, aft consoles and launch aperture. Use the shared station roster, helm and bay from #2685 and the shared planetary launch. Check the R2 Advanced in a browser with bucket access. The bucket returned 403 in the software browser, which exercised the existing trench builder. Check the entire walk, command and return on a supported hardware tablet.
2. **Gunnery.** Land the fleet encounter, time-sliced batteries, swept travel, heat, lead, local lights, shield hits and volumes. Check the camera above both banks. Test opponents on screen and focus orders and the ship’s autonomous fire in a sortie.
3. **Capital attacks.** Land all five orders and their eligibility and cooldown tests. Check the orbiting camera through the strike and verify the bay’s squadron limit.
4. **Systems.** Land the nine systems, lost capabilities, scorches, fires and crew repairs. Include the final battle sheets and frame chart. The software browser exceeded the Low frame budget. Measure on supported hardware and address overruns before claiming the target.

The [hull proof build](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49504528517) passed all 18,573 jobs without a warning. Check the full project again for each new proof. The local cache returned 403. The branch used a read-only hosted runner with the pinned release and its official cache.

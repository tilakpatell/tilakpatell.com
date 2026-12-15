# `proofs/Proofs/FlightLight.lean`

the planet flight’s meter and sky (`src/components/expanse/flight/lightRules.js`’s `exposureFor`, `horizon.js`’s `skyOpen`). The exposure is never raised (`meter_le`), lit ground is held at or under the key (`meter_key`), ground already under it keeps the exposure it had (`meter_keeps`), brighter ground never gets a brighter exposure (`meter_anti`); the sky seen lies in [0, 1] (`open_bounds`), all of it when nothing rises (`open_all`). <!-- planet flight -->

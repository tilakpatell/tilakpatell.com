# `proofs/Proofs/Cruise.lean`

the intro’s cruise while the universe is made (`src/components/cockpit/timeline.js`). `cruiseCadence` never draws past every `CRUISE_CADENCE`-th beat nor more often than it did (`cadence_le`, `cadence_ge`), slows a beat at a time at most (`cadence_step`) and holds while the frames come on time (`cadence_on_time`); `cruiseLeft` lies in [0, `CRUISE_MOST`], never grows as time goes on and is none once the universe is made (`left_nonneg`, `left_le`, `left_anti`, `left_made`).

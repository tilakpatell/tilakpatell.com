# Music and Invincible

Microsoft Edge ran these checks with simulated standard-mapping DualSense and Xbox One profiles. Both used the public routes. The tests placed keyboard focus on selected exhibits to exercise switching between inputs. Physical devices and speaker output remain unverified.

| Route | Observed on both controller profiles |
| --- | --- |
| `/music` | A face button struck the tabla. A shoulder button switched note groups. Activating an individual bol button produced another drum strike. The harmonium held and released a key, the sitar lit the played fret, and the jal tarang rippled the selected bowl. |
| `/invincible` | Two selected character files entered a scored fight. The controller answered all eight quiz questions, displayed the score and restarted. Focus moved to the first answer after each new question, to Again on the result, and to the first answer after restarting. |

In a separate DualSense run, Square opened the 3D courtyard’s tabla panel, Cross struck the drums and Circle returned focus to the courtyard. Development placement shortened the walk to the instrument. The closing press is consumed so the same Circle press cannot also leave the courtyard.

The Music route now uses the same instrument bindings in the courtyard and on the standalone page. Focus the instrument and play three adjacent notes with Cross/A, Square/X and Triangle/Y. The shoulder buttons select the next or previous group, and the D-pad moves to other controls. The harmonium supports sustain on R2/RT and its manual bellows button accepts Cross/A. On sitar, R2/RT plays chikari and a right-stick click bends the last note. The fret bench also has previous and next fret buttons. Keyboard and mouse continue to use each instrument’s own handlers. The browser runs used one keyboard gesture to allow audio. A suspended browser audio context can still require such a gesture.

The other Music exhibits use ordinary buttons, selectors and sliders for drone tuning, recorded playback, the raga catalog, the kirtan codex, rhythmic cycles and tempo. Individual sound variations, recordings, MIDI hardware, and all available tuning combinations were outside these browser cases. Invincible’s comic timeline and title interaction are covered separately by `scripts/invincible-pad-check.mjs`. The Invincible files are a selectable character roster for the matchup simulator.

Run `PORT=5422 node scripts/flight-world-pad-check.mjs ps5 music`, then substitute `xbox` or `invincible` for the alternate profile or route. The `courtyard` case opens the 3D tabla panel, strikes both drums and returns to the courtyard. The five Music controller and Invincible rules suites passed 30 tests.

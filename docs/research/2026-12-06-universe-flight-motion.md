# Reading a slide in space

How can a pilot tell which way the ship is moving when the camera, the nose and the flight path point in different directions?

Pioneer’s speed lines take their direction from velocity. A low-speed threshold and a cap on length keep the effect legible. Universe can reuse the velocity already calculated for its drift marker, transform it into the chase camera’s view, and draw the streaks along it. A pilot sliding sideways should see the dust cross the windshield. [Pioneer speed lines](https://github.com/pioneerspacesim/pioneer/blob/f47103a1a87e387786a6238aeb5e5cff99e94e41/src/SpeedLines.cpp#L49-L85)

Babylon’s Space Pirates drives thrusters from the pilot’s boost and brake inputs. Hull-mounted exhaust tells the pilot how hard the engines are firing. Passing particles give a separate cue about the motion the ship already has. This distinction matters when a pilot cuts power and keeps sliding. [Space Pirates engine controls](https://github.com/BabylonJS/SpacePirates/blob/8abceefbda9176be192e74ceb7030f5bd31d7ea5/app_package/src/Playground/Ship.ts#L653-L659)

Exponential damping gives a camera following a stationary target the same response over equal time intervals. A turning ship crosses part of its arc during each interval. The chase test should compare the angle to a moving target at equal elapsed times, including unevenly spaced frames. [Three.js damping](https://threejs.org/docs/pages/MathUtils.html#damp) · [Frame-rate-independent damping](https://www.rorydriscoll.com/2016/03/07/frame-rate-independent-damping-using-lerp/)

Xbox’s accessibility guidance cites Halo Infinite’s controls for speed lines, blur and camera shake. The existing reduced-motion setting in Universe gives us a case to verify during the same boost. The ship and its instruments should remain readable when the streaks are off. [Xbox accessibility guideline 117](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/117)

# Fine aim with keys and a mouse: how games do it

Date: 2026-12-03. The owner’s ask: “since the arrow keys are fixed values for flying sometimes trying to aim the pointer at the place we want to jump is really annoying”. This note is what the code does today, why it is hard, and what other games and repos do about the same thing; the design that answers it is `docs/superpowers/specs/2026-12-03-fine-aim-design.md`.

## What the code does today

- The arrows are a stick thrown all the way over. `universe/controls.js`’s `keyAxes` gives `turn` and `climb` of −1, 0 or 1, and `ship.js`’s `step` turns that into a rate: 2.0 rad/s of yaw, 2.1 of pitch, eased in over about a ninth of a second.
- The aim is a small cone. `aim.js`’s `AIM_CONE` (and `galaxy/systems.js`’s `starAhead`) is 0.06 rad either side of the nose, about 58 px on a 900 px tall window, and the HUD’s `createSteady` wants the nose to rest in it for 0.4 s before the name and `J` show.
- So a tap overshoots. The angle a tap turns is the rate times how long the key was down (the ship’s ease only delays it): 100 ms is 0.2 rad, three cones wide. The only way onto a star is to tap past it and back.
- A mouse does nothing in flight. `dragSteers` gives the drag to phones and tablets alone, as a rate stick; on a laptop or a desktop the drag is unused.
- The jump itself is forgiving: `J` turns the ship onto the star before it spools (`jumpPhase`’s `align`). Only getting the star named is hard.

## What games and repos do

| who | what | the idea |
| --- | --- | --- |
| Unity’s legacy Input Manager ([manual](https://docs.unity3d.com/Manual/class-InputManager.html)) | A key axis has a `sensitivity` (units a second toward ±1) and a `gravity` (back to 0); it applies “for digital devices only” | A key is made into a stick that is pushed over, not thrown: a tap is a small push |
| Kerbal Space Program ([key bindings](https://wiki.kerbalspaceprogram.com/wiki/Keys), [forum](https://forum.kerbalspaceprogram.com/topic/17366-quotprecision-controlquot-vs-quotinstant-controlquot-mode)) | Caps Lock toggles precision controls: the most input is the same but it takes longer to get there | The same ramp, as a mode; players call it essential for a keyboard |
| War Thunder’s mouse aim, and MouseFlight, a Unity project after it ([repo](https://github.com/Unity3D-Projects/MouseFlight)) | The mouse moves an aim point; the plane flies itself onto it | The mouse is a pointing device, not a stick: it says where, the ship does the turning |
| Freelancer’s mouse flight ([review](https://www.gamingnexus.com/Article/Freelancer/Item196.aspx)) | The ship turns to face the cursor | The same, held |
| Star Citizen’s Enhanced Stick Precision ([patch notes](https://robertsspaceindustries.com/comm-link/transmission/14258-Arena-Commander-092-Released), [wiki](https://starcitizen.tools/Guide:Controls)) | Stick input is damped while the reticle is near a target; it never moves the ship itself | Slow down near what you’re aiming at |
| Halo’s and Witchfire’s aim assist ([Halopedia](https://www.halopedia.org/Aim_assist), [The Astronauts](https://www.theastronauts.com/2019/02/witchfire-aim-assist)) | Friction (the turn slows over a target) and a pair of circles: the help starts at the outer one and is whole at the inner one | An aim has two sizes: one to get it and a bigger one to keep it |

## What fits here

- **The ramp** fits as it is: it changes nothing for a held key after a third of a second, and makes a tap a nudge.
- **The mouse as a pointer** fits the free drag on a desktop: a drag says how far the nose should go, and the ship turns that far and stops. It is the precise one, as a mouse is in a shooter.
- **Two cones** fit the aim: the jump already comes round onto its star, so holding a name a little wider costs nothing.
- **Friction near a star** does not fit: the sky is full of stars, so the stick would feel heavy everywhere, and with the ramp a key no longer needs it.
- **A precision mode on a key** does not fit: one more key to learn for what the ramp does without one.

# Type-I

**Vey's six Nen types**: an interactive 3D animation for the browser. Pick a type and Vey, an original masked lamplighter, changes pose, expression, aura, colour world and ability to match its personality.

**Live page:** <https://raycoding1-collab.github.io/Type-I/>

| Type | Personality | Ability |
| --- | --- | --- |
| Enhancer | Simple and determined | Groundswell: a stomp that lifts the floor |
| Transmuter | Whimsical, hard to pin down | Fickle Mercury: liquid metal, thorns, silk |
| Emitter | Impatient, quick to flare | Return to Sender: nine sparks that circle back |
| Conjurer | High-strung, exacting | The Ninth Lock: nine glass keys |
| Manipulator | Logical, on their own clock | Paper Parliament: thirty-six folded birds |
| Specialist | Independent, magnetic | Noon Eclipse: the room turns to its negative |

## Run it

There is no build step, but the page uses JavaScript modules, so it needs a local server:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Every path is relative, so any static host works too.

## Controls

- Click a type on the hexagon, or press `1` to `6` (clockwise from the top)
- Drag to turn, hold the stage or `Space` to charge, let go to release the ability
- **Play all six** runs the short film; **Sound** turns on the synthesised audio

## How it works

- `js/sculpt.js`: distance functions turned into meshes with surface nets. There are no model files; Vey is sculpted when the page loads
- `js/body.js`: anatomy, toon shading, automatic skinning, inverse kinematics, cloth
- `js/aura.js`: the aura, a feedback simulation fed by Vey's silhouette, plus the backdrop and floor
- `js/types.js`: poses, expressions, colours, aura flow and text for each type. Start here to change something
- `js/powers.js`: the six abilities and the movement habits of each type
- `js/main.js`: springs, choreography, camera, rendering, input

Nen and its six types come from *Hunter x Hunter* by Yoshihiro Togashi. Vey and the abilities are original, and this is unofficial fan work. [three.js](https://threejs.org) is included under its MIT licence.

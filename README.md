# Six fighters, six Nen types

An interactive film in the browser. Pick one of the six Nen types from *Hunter × Hunter* and meet the fighter who lives by it: their stance, their aura, and what it does when they let go.

**See it: https://raycoding1-collab.github.io/Type-I/**

**Watch the trailer: https://raycoding1-collab.github.io/Type-I/trailer.html** (46 seconds, with sound)

Nen, its types and the water reading belong to Yoshihiro Togashi. The six fighters, their abilities and the hall are original fan work. Asset authors and licences are on the [credits page](credits.html).

## Controls

| | |
|---|---|
| Choose a type | Click the dial, arrow keys, or 1 to 6 |
| Release aura | Hold the glass, the fighter or Space, then let go. Longer holds hit harder |
| Look around | Drag to turn, scroll or pinch to move closer |
| Play the film | F, and Escape to stop |
| Sound | M |

## How it is made

There is no build step and no external request: everything is served from this repository.

- `js/cine/main.js` runs the loop, the camera and the quality tiers
- `js/cine/director.js` holds every shot and beat, `fighters.js` every pose, face and line of text
- `js/cine/actor.js` performs: inverse kinematics, springs, breath, blinks, gaze
- `js/cine/strands.js` reads the hair: 26,000 to 45,000 single strands a head, grown in Blender and stored in `assets/cast/*.bin`
- `js/cine/matter.js` is skin, eyes, hair and cloth; `hall.js` the room and its wet floor
- `js/cine/aura.js` is a small fluid simulation fed by the fighter's silhouette; `powers.js` the six abilities
- `js/cine/lens.js` is super-resolution, contact shadows, focus, motion blur, glow, the black hole and the film grade
- `js/cine/ui.js` and `glass.js` are the dial and the water

The picture starts at a quality guessed from your graphics chip, steps down if frames run slow, and steps up when there is room to spare. Add `?q=0` (lightest) to `?q=3` (richest) to the address to set it yourself.

The trailer was rendered frame by frame from the same code at 2560 × 1440. Its music was synthesised for it.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

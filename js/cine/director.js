// Shots and beats. A shot is measured from the fighter: az turns around them, y is lens height, d distance, ty what it looks at (heights scale with the fighter).
const S = (az, y, d, ty, fov = 31, o = {}) => ({ az, y, d, ty, fov, roll: 0, tx: 0, f: 'head', ...o });
export const HERO = S(0.36, 1.2, 4.5, 1.06), HEROES = [
  S(0.32, 1.08, 4.7, 1.06, 31), S(0.5, 1.3, 4.3, 1.12, 31), S(-0.34, 1.15, 4.4, 1.05, 32), S(0.3, 1.22, 4.5, 1.1, 31), S(-0.42, 1.38, 4.3, 1.12, 32), S(0.34, 0.95, 4.9, 1.05, 32)];
// What the camera drifts through when nobody touches anything: a slow push, a low look up, a close study of the face
export const WANDER = [[S(0, 0, 0, 0), 15], [S(-0.95, 0.42, 3.5, 1.15, 36), 12], [S(0.34, 1.6, 1.28, 1.575, 27, { near: 1 }), 11], [S(-0.5, 1.42, 2.1, 1.32, 30), 12]];

// Nobody just stands there. When the camera comes close each of them has one thought, and you see it arrive.
export const ACTS = [
  [ // Tomas: finishes the breath, then decides
    { at: 0, look: [-0.28, 0.3], face: { browDown: 0.35, press: 0.15, blinkL: 0.18, blinkR: 0.18 }, nudge: { head: [0.2, 0.02, 0.03], spine: [0.15, 0.02, 0] }, breath: 0.75 },
    { at: 0.42, blink: 1, face: { browDown: 0.5, press: 0.55 } }, { at: 0.62, look: [0, 0], face: { browDown: 0.95, squint: 0.35, press: 0.6 } },
    { at: 0.95, nudge: { head: [0.02, 0.05, -0.02], spine: [0.06, 0.02, 0], clavL: [0.1, 0.06], clavR: [0.1, 0.06] }, face: { browDown: 1, squint: 0.6, press: 0.35, sneer: 0.45 } }, { at: 1.5, face: { browDown: 0.8, squint: 0.45, press: 0.75, sneer: 0.1 }, nudge: { head: [0.1, 0.05, 0] }, breath: 0.35 } ],
  [ // Isolde: watching the metal, catches you watching her
    { at: 0, look: [-0.75, -0.05], face: { browUpL: 0.25, browUpR: 0.2, open: 0.1 }, nudge: { head: [-0.04, -0.35, -0.08] }, breath: 0.25 },
    { at: 0.5, look: [0.05, 0], face: { browUpL: 0.15, squint: 0.4 } }, { at: 0.66, blink: 1 }, { at: 0.85, nudge: { head: [0.05, 0.12, 0.17] }, face: { smile: 0.3, browUpL: 0.95, squint: 0.35, browDown: 0.1 } },
    { at: 1.25, face: { smile: 0.95, browUpL: 0.8, squint: 0.65, press: 0.2 } }, { at: 1.75, look: [-0.6, -0.02], face: { smile: 0.6, browUpL: 0.3, squint: 0.3 } } ],
  [ // Rafi: counting his shots, cannot hide that he is enjoying this
    { at: 0, look: [0.55, -0.16], face: { open: 0.22, wide: 0.3, browUpL: 0.3, browUpR: 0.3 }, nudge: { head: [-0.03, 0.16, 0.06] }, breath: 0.9 },
    { at: 0.38, look: [-0.5, -0.1], blink: 1, nudge: { head: [0, -0.16, -0.05] } }, { at: 0.72, look: [0, 0], face: { browDown: 0.6, squint: 0.25, open: 0.05 } }, { at: 0.98, nudge: { head: [0.12, 0.04, 0.08], spine: [0.2, 0.05, 0] }, face: { browDown: 0.7, smile: 0.75, squint: 0.45, open: 0.12 } },
    { at: 1.5, face: { browDown: 0.85, smile: 0.35, squint: 0.5, press: 0.3 }, breath: 0.4 } ],
  [ // Henrik: reads something small, files you under it
    { at: 0, look: [0.1, 0.34], face: { blinkL: 0.3, blinkR: 0.3, press: 0.3 }, nudge: { head: [0.2, 0.06, 0] }, breath: 0.1 },
    { at: 0.62, blink: 1, look: [0, 0.04], face: { press: 0.35, browDown: 0.35 } }, { at: 0.9, nudge: { head: [-0.14, 0.02, -0.03], chest: [-0.05, 0, 0] }, face: { press: 0.5, blinkL: 0.2, blinkR: 0.2, browUpR: 0.85, browDown: 0.2 } },
    { at: 1.4, face: { press: 0.75, blinkL: 0.15, blinkR: 0.15, browUpR: 0.35, browDown: 0.4, frown: 0.25 } } ],
  [ // Chiyo: she already knew you were there
    { at: 0, look: [0, 0.12], face: { blinkL: 1, blinkR: 1, smile: 0.1 }, nudge: { head: [0.13, -0.06, -0.04] }, breath: 0.2 },
    { at: 0.55, face: { blinkL: 1, blinkR: 1, smile: 0.25, browIn: 0.35 }, nudge: { head: [0.05, 0, 0.03] } }, { at: 0.85, look: [0, 0], face: { blinkL: 0.28, blinkR: 0.28, smile: 0.3, browUpL: 0.3, browUpR: 0.3 } },
    { at: 1.3, face: { blinkL: 0.22, blinkR: 0.22, smile: 0.7, squint: 0.45 }, nudge: { head: [0.07, 0.02, 0.09] } } ],
  [ // Amara: listening to something that is not in the room
    { at: 0, look: [0.15, -0.3], face: { blinkL: 0.45, blinkR: 0.45, open: 0.16, browIn: 0.3 }, nudge: { head: [-0.2, 0.08, 0.1] }, breath: 0.45 },
    { at: 0.6, face: { blinkL: 1, blinkR: 1, open: 0.05 } }, { at: 0.92, look: [0, 0], face: { wide: 0.75, browIn: 0.35, open: 0.1 }, nudge: { head: [0.1, 0, -0.02] } }, { at: 1.45, face: { blinkL: 0.15, blinkR: 0.15, browDown: 0.35, press: 0.2 }, breath: 0.1 } ],
];

// Light for close work, as if the fire beside them were the only lamp. key: where it stands, k: how strong, rim: the edge, fill: how much of the shadow side you may see
export const MOOD = [
  { key: [-3.1, 2.1, 1.0], k: 1.15, rim: 1.1, fill: 0.34 }, { key: [3.0, 2.7, 0.9], k: 0.95, rim: 0.9, fill: 0.4 }, { key: [-2.6, 1.5, 1.9], k: 0.95, rim: 1.2, fill: 0.36 },
  { key: [-1.5, 4.2, 1.6], k: 1.1, rim: 1.0, fill: 0.26 }, { key: [3.0, 2.4, 1.3], k: 0.95, rim: 0.7, fill: 0.4 }, { key: [-2.9, 3.2, 0.7], k: 1.25, rim: 1.25, fill: 0.34 } ];

// at: seconds. Each beat may set a pose, a face, a shot to cut to (with a slow move towards `to`), a slow-motion window, or fire the ability.
export const CAST = [
  { len: 6.6, beats: [
    { at: 0, pose: 'gather', stiff: 0.75, face: { browDown: 0.9, squint: 0.55, press: 0.7, sneer: 0.3 }, shot: S(0.62, 1.3, 1.75, 1.47, 30, { near: 1, tr: 1 }), to: S(0.4, 1.34, 1.3, 1.49, 29, { near: 1, tr: 1 }), over: 1.3, aura: 1.9 },
    { at: 1.2, shot: S(0.95, 0.24, 3.5, 0.80, 42, { roll: 0.07 }), to: S(0.82, 0.22, 3.0, 0.62, 42, { roll: 0.04 }), over: 0.5, aura: 2.3 },
    { at: 1.42, pose: 'strike', stiff: 2.3, face: { browDown: 1, open: 0.45, sneer: 0.9, squint: 0.3 } },
    { at: 1.62, act: 1, hit: 1, burst: 1, slow: [0.28, 0.9], to: S(0.42, 0.34, 3.9, 0.70, 42, { roll: -0.03 }), over: 2.6 },
    { at: 1.86, nudge: { hip: [0.03, -0.6, 0.07], spine: [0.64, 0.2, 0.03], handL: [0.5, 0.72, -0.3] }, settle: 1.5, breath: 1 }, { at: 2.05, nudge: { handL: [0.37, 0.6, 0.36], elbowL: [0.85, 0.75, -0.2], aimL: [-0.15, -0.55, 0.8], palmL: [-0.2, -0.9, -0.3], spine: [0.5, 0.16, 0], head: [0.05, -0.2, 0.04] }, settle: 1.1, face: { browDown: 0.8, open: 0.3, squint: 0.5 } },
    { at: 2.45, nudge: { head: [-0.5, 0.1, -0.05], spine: [0.4, 0.1, 0], gaze: [0.75] }, settle: 1.0, face: { browDown: 1, squint: 0.55, press: 0.5, sneer: 0.3 } },
    { at: 3.3, shot: S(-0.75, 0.9, 2.6, 0.72, 34), to: S(-0.55, 1.15, 2.8, 1.0, 33), over: 2.6 },
    { at: 3.9, pose: 'after', stiff: 0.7, face: { browDown: 0.35, press: 0.2 } } ] },
  { len: 7.1, beats: [
    { at: 0, pose: 'gather', stiff: 0.85, face: { smile: 0.35, squint: 0.3 }, shot: S(0.15, 1.3, 1.9, 1.24, 30, { f: 'fx' }), to: S(-0.15, 1.28, 1.6, 1.22, 30, { f: 'fx' }), over: 1.2, aura: 1.5 },
    { at: 1.1, pose: 'strike', stiff: 1.15, act: 1, burst: 0.7, face: { smile: 0.8, browUpL: 0.8, squint: 0.2 }, shot: S(0.9, 0.5, 3.9, 1.22, 42, { roll: 0.08 }), to: S(-0.5, 0.85, 3.6, 1.28, 42, { roll: -0.05 }), over: 2.8, slow: [0.6, 0.8], aura: 1.9 }, { at: 1.38, hit: 1 },
    { at: 1.75, nudge: { hipR: [0.04, -0.5, 0.1], spine: [0.02, -0.35, 0.14], head: [-0.05, 0.3, -0.16], yaw: [-0.25] }, settle: 0.8, face: { smile: 0.9, squint: 0.5, open: 0.15 } }, { at: 2.5, nudge: { hipR: [0, 0.4, -0.1], spine: [-0.06, 0.3, -0.16], head: [0.05, -0.2, 0.2], yaw: [0.3], handR: [-0.5, 1.5, 0.28], handL: [0.52, 1.02, 0.32] }, settle: 0.75, face: { smile: 0.6, browUpL: 0.9, squint: 0.3 } },
    { at: 3.5, shot: S(-0.25, 1.55, 2.5, 1.6, 33, { f: 'fx' }), to: S(-0.1, 1.5, 2.1, 1.68, 33, { f: 'fx' }), over: 1.3, burst: 0.4, slow: [0.55, 0.5] },
    { at: 4.75, pose: 'idle', stiff: 0.7, face: { smile: 0.9, squint: 0.5, blinkR: 0 }, shot: S(0.45, 1.25, 3.7, 1.1, 32), to: S(0.5, 1.3, 4.2, 1.1, 31), over: 2.4 } ] },
  { len: 6.6, beats: [
    { at: 0, pose: 'gather', stiff: 0.9, face: { browDown: 0.8, press: 0.4, squint: 0.2 }, shot: S(-0.9, 1.25, 2.2, 1.3, 32), to: S(-0.7, 1.2, 1.95, 1.32, 31), over: 1, aura: 1.9 },
    { at: 0.98, shot: S(0.2, 0.62, 2.7, 1.10, 46, { roll: -0.1 }), to: S(0.1, 0.72, 3.2, 1.10, 48, { roll: -0.04 }), over: 1.3, aura: 2.2 },
    { at: 1.12, pose: 'strike', stiff: 2.5, face: { browDown: 1, open: 0.7, sneer: 0.5 } },
    { at: 1.3, act: 1, hit: 1, burst: 1, slow: [0.35, 0.55] },
    { at: 1.48, nudge: { spine: [0.02, -0.28, 0], hip: [0, -0.16, -0.1], head: [-0.16, 0.1, 0.05] }, settle: 2.2, breath: 1, face: { open: 0.55, wide: 0.5, browUpL: 0.4, browUpR: 0.4 } }, { at: 1.8, nudge: { spine: [0.2, 0.15, 0], hip: [0, -0.2, 0.03], head: [0, -0.05, 0] }, settle: 1.1, face: { open: 0.15, smile: 0.5, browDown: 0.5 } },
    { at: 2.25, shot: S(2.5, 1.5, 2.9, 1.38, 44), to: S(2.85, 1.42, 3.3, 1.42, 46), over: 1.9 },
    { at: 3.35, pose: 'after', stiff: 0.9, face: { smile: 0.3, browUpR: 0.4 } },
    { at: 4.05, shot: S(0.35, 1.25, 3.2, 1.25, 33), to: S(0.5, 1.3, 4.2, 1.12, 31), over: 2.4, burst: 0.5 } ] },
  { len: 6.8, beats: [
    { at: 0, pose: 'gather', stiff: 0.7, face: { press: 0.5, browDown: 0.35, squint: 0.35 }, shot: S(0.95, 1.5, 1.55, 1.42, 30, { f: 'hand_r', tx: -0.12 }), to: S(0.8, 1.46, 1.3, 1.42, 29, { f: 'hand_r', tx: -0.12 }), over: 1.3, aura: 1.3 },
    { at: 1.2, shot: S(1.2, 0.7, 4.3, 1.28, 40, { f: 'fx', roll: 0.05 }), to: S(0.9, 0.85, 4.1, 1.32, 40, { f: 'fx', roll: 0.02 }), over: 2.4, burst: 0.4, aura: 1.6 },
    { at: 1.5, pose: 'strike', stiff: 1.6, act: 1 },
    { at: 2.2, nudge: { head: [-0.08, 0.1, 0], spine: [-0.04, 0.12, 0], chest: [-0.05, 0.08, 0] }, settle: 0.8, face: { press: 0.7, browUpR: 0.6, squint: 0.4 } },
    { at: 2.75, shot: S(-0.85, 1.75, 3.2, 1.35, 34, { f: 'fx' }), to: S(-0.6, 1.6, 3.5, 1.36, 34, { f: 'fx' }), over: 0.9 },
    { at: 3.52, burst: 1, slow: [0.35, 0.5], face: { browDown: 0.6, press: 0.2, sneer: 0.2 }, shot: S(0.72, 0.6, 4.6, 1.34, 41, { f: 'fx', roll: -0.06 }), to: S(0.62, 0.62, 5.0, 1.36, 41, { f: 'fx', roll: -0.02 }), over: 1.8, aura: 2.1 }, { at: 3.56, hit: 1 },
    { at: 3.66, nudge: { spine: [-0.1, -0.06, 0], head: [0.14, 0.16, 0.05], hip: [0, -0.03, -0.05] }, settle: 1.7, face: { squint: 0.9, browDown: 0.7, press: 0.5 } }, { at: 4.1, nudge: { spine: [0.02, 0.05, 0], head: [-0.06, 0.02, 0], hip: [0, -0.01, 0] }, settle: 0.8, face: { press: 0.5, browDown: 0.3 } },
    { at: 5.15, pose: 'idle', stiff: 0.7, face: { press: 0.5, browUpR: 0.4 }, shot: S(0.4, 1.5, 2.2, 1.42, 30), to: S(0.34, 1.4, 2.7, 1.3, 31), over: 2 } ] },
  { len: 7.0, beats: [
    { at: 0, pose: 'gather', stiff: 0.55, face: { blinkL: 0.5, blinkR: 0.5, press: 0.2 }, shot: S(-0.25, 1.55, 2.0, 1.46, 32, { near: 1, tr: 0.8 }), to: S(-0.1, 1.5, 1.6, 1.48, 31, { near: 1, tr: 0.8 }), over: 1.5, aura: 1.6 },
    { at: 1.45, act: 1, shot: S(0.75, 2.5, 3.9, 1.22, 42, { roll: 0.06 }), to: S(-0.45, 1.7, 3.7, 1.28, 42, { roll: -0.02 }), over: 2.0, burst: 0.5, aura: 1.9 },
    { at: 1.9, nudge: { spine: [0.02, 0.2, 0.05], head: [-0.1, 0.35, 0.05], hipR: [0, 0.12, 0] }, settle: 0.6, face: { browUpL: 0.4, browUpR: 0.4, smile: 0.3 } }, { at: 2.5, nudge: { spine: [0.06, -0.2, -0.05], head: [-0.06, -0.3, -0.05], hipR: [0, -0.12, 0] }, settle: 0.65, face: { squint: 0.4, smile: 0.1, browDown: 0.2 } },
    { at: 3.05, pose: 'strike', stiff: 2.2, face: { browDown: 0.4, squint: 0.2 } },
    { at: 3.45, nudge: { spine: [0.12, 0, 0], head: [0.14, 0, 0.03] }, settle: 1.1, face: { browDown: 0.5, squint: 0.5, press: 0.3 } }, { at: 3.9, nudge: { spine: [0.02, 0.03, 0], head: [-0.05, 0.02, 0.05] }, settle: 0.7, face: { smile: 0.5, blinkL: 0.25, blinkR: 0.25 } },
    { at: 3.15, shot: S(0.05, 0.75, 3.4, 1.35, 40), to: S(0.03, 0.85, 2.9, 1.35, 40), over: 1.3, slow: [0.55, 0.9], burst: 0.9 }, { at: 3.2, hit: 1 },
    { at: 4.2, shot: S(0.22, 0.8, 5.0, 1.2, 40), to: S(0.15, 0.95, 4.6, 1.15, 38), over: 1.8 },
    { at: 5.6, pose: 'idle', stiff: 0.6, face: { smile: 0.55, blinkL: 0.25, blinkR: 0.25 } } ] },
  { len: 7.6, beats: [
    { at: 0, pose: 'gather', stiff: 0.55, face: { blinkL: 1, blinkR: 1 }, shot: S(-1.15, 1.46, 2.0, 1.45, 31, { f: 'fx', tx: -0.1 }), to: S(-0.9, 1.40, 1.6, 1.46, 30, { f: 'fx', tx: -0.1 }), over: 1.5, aura: 1.4 },
    { at: 1.4, pose: 'strike', stiff: 0.7, act: 1, burst: 1, face: { wide: 0.3, open: 0.15, browUpL: 0.3, browUpR: 0.3 }, shot: S(0.3, 0.42, 4.2, 1.75, 50, { f: 'head', roll: 0.05 }), to: S(-0.25, 0.36, 5.0, 2.0, 50, { roll: -0.03 }), over: 3.2, slow: [0.7, 1], aura: 2.3 }, { at: 1.75, hit: 1 },
    { at: 2.3, nudge: { spine: [-0.12, 0.05, 0.05], head: [-0.38, 0.1, 0.06], hipR: [0.06, 0.08, 0] }, settle: 0.6, breath: 0.8, face: { wide: 0.6, open: 0.35, browIn: 0.5 } }, { at: 3.2, nudge: { spine: [-0.04, -0.06, -0.05], head: [-0.2, -0.1, -0.06], hipR: [-0.02, -0.08, 0] }, settle: 0.55, face: { blinkL: 0.4, blinkR: 0.4, open: 0.2 } },
    { at: 4.25, shot: S(-0.5, 0.9, 2.3, 1.75, 40), to: S(-0.35, 0.95, 2.5, 1.85, 42), over: 1.3 },
    { at: 5.4, burst: 1, shot: S(0.2, 1.0, 5.0, 1.55, 38), to: S(0.34, 1.0, 4.9, 1.3, 32), over: 1.9 },
    { at: 5.6, pose: 'idle', stiff: 0.5, face: { blinkL: 0.3, blinkR: 0.3 } } ] },
];

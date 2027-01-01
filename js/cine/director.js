// Shots and beats. A shot is measured from the fighter: az turns around them, y is lens height, d distance, ty what it looks at (heights scale with the fighter).
const S = (az, y, d, ty, fov = 31, o = {}) => ({ az, y, d, ty, fov, roll: 0, tx: 0, f: 'head', ...o });
export const HERO = S(0.36, 1.2, 4.5, 1.06), HEROES = [
  S(0.32, 1.08, 4.7, 1.06, 31), S(0.5, 1.3, 4.3, 1.12, 31), S(-0.34, 1.15, 4.4, 1.05, 32), S(0.3, 1.22, 4.5, 1.1, 31), S(-0.42, 1.38, 4.3, 1.12, 32), S(0.34, 0.95, 4.9, 1.05, 32)];
// What the camera drifts through when nobody touches anything: a slow push, a low look up, a close study of the face
export const WANDER = [[S(0, 0, 0, 0), 15], [S(-0.95, 0.42, 3.5, 1.15, 36), 12], [S(0.34, 1.6, 1.28, 1.575, 27, { near: 1 }), 11], [S(-0.5, 1.42, 2.1, 1.32, 30), 12]];

// at: seconds. Each beat may set a pose, a face, a shot to cut to (with a slow move towards `to`), a slow-motion window, or fire the ability.
export const CAST = [
  { len: 6.6, beats: [
    { at: 0, pose: 'gather', stiff: 0.75, face: { browDown: 0.9, squint: 0.55, press: 0.7, sneer: 0.3 }, shot: S(0.62, 1.3, 1.75, 1.47, 30, { near: 1, tr: 1 }), to: S(0.4, 1.34, 1.3, 1.49, 29, { near: 1, tr: 1 }), over: 1.3, aura: 1.9 },
    { at: 1.2, shot: S(0.95, 0.42, 4.9, 0.72, 36), to: S(0.8, 0.36, 4.5, 0.66, 36), over: 1, aura: 2.3 },
    { at: 1.42, pose: 'strike', stiff: 2.3, face: { browDown: 1, open: 0.45, sneer: 0.9, squint: 0.3 } },
    { at: 1.62, act: 1, burst: 1, slow: [0.28, 0.9], to: S(0.35, 0.5, 5.6, 0.72, 38), over: 2.8 },
    { at: 3.3, shot: S(-0.75, 0.9, 2.6, 0.72, 34), to: S(-0.55, 1.15, 2.8, 1.0, 33), over: 2.6 },
    { at: 3.9, pose: 'after', stiff: 0.7, face: { browDown: 0.35, press: 0.2 } } ] },
  { len: 7.1, beats: [
    { at: 0, pose: 'gather', stiff: 0.85, face: { smile: 0.35, squint: 0.3 }, shot: S(0.15, 1.3, 1.9, 1.24, 30, { f: 'fx' }), to: S(-0.15, 1.28, 1.6, 1.22, 30, { f: 'fx' }), over: 1.2, aura: 1.5 },
    { at: 1.1, pose: 'strike', stiff: 1.15, act: 1, burst: 0.7, face: { smile: 0.8, browUpL: 0.8, squint: 0.2 }, shot: S(1.0, 0.75, 5.2, 1.36, 37), to: S(-0.6, 1.1, 5.0, 1.42, 37), over: 3.0, slow: [0.6, 0.8], aura: 1.9 },
    { at: 3.5, shot: S(-0.25, 1.55, 2.5, 1.6, 33, { f: 'fx' }), to: S(-0.1, 1.5, 2.1, 1.68, 33, { f: 'fx' }), over: 1.3, burst: 0.4, slow: [0.55, 0.5] },
    { at: 4.75, pose: 'idle', stiff: 0.7, face: { smile: 0.9, squint: 0.5, blinkR: 0 }, shot: S(0.45, 1.25, 3.7, 1.1, 32), to: S(0.5, 1.3, 4.2, 1.1, 31), over: 2.4 } ] },
  { len: 6.6, beats: [
    { at: 0, pose: 'gather', stiff: 0.9, face: { browDown: 0.8, press: 0.4, squint: 0.2 }, shot: S(-0.9, 1.25, 2.2, 1.3, 32), to: S(-0.7, 1.2, 1.95, 1.32, 31), over: 1, aura: 1.9 },
    { at: 0.98, shot: S(0.08, 0.95, 3.9, 1.08, 38), to: S(0.04, 1.0, 4.3, 1.08, 40), over: 1.5, aura: 2.2 },
    { at: 1.12, pose: 'strike', stiff: 2.5, face: { browDown: 1, open: 0.7, sneer: 0.5 } },
    { at: 1.3, act: 1, burst: 1, slow: [0.35, 0.55] },
    { at: 2.25, shot: S(2.5, 1.5, 2.9, 1.38, 44), to: S(2.85, 1.42, 3.3, 1.42, 46), over: 1.9 },
    { at: 3.35, pose: 'after', stiff: 0.9, face: { smile: 0.3, browUpR: 0.4 } },
    { at: 4.05, shot: S(0.35, 1.25, 3.2, 1.25, 33), to: S(0.5, 1.3, 4.2, 1.12, 31), over: 2.4, burst: 0.5 } ] },
  { len: 6.8, beats: [
    { at: 0, pose: 'gather', stiff: 0.7, face: { press: 0.5, browDown: 0.35, squint: 0.35 }, shot: S(0.95, 1.5, 1.55, 1.42, 30, { f: 'hand_r', tx: -0.12 }), to: S(0.8, 1.46, 1.3, 1.42, 29, { f: 'hand_r', tx: -0.12 }), over: 1.3, aura: 1.3 },
    { at: 1.2, shot: S(1.25, 1.1, 5.0, 1.3, 36, { f: 'fx' }), to: S(0.95, 1.25, 4.9, 1.32, 35, { f: 'fx' }), over: 2.4, burst: 0.4, aura: 1.6 },
    { at: 1.5, pose: 'strike', stiff: 1.6, act: 1 },
    { at: 2.75, shot: S(-0.85, 1.75, 3.2, 1.35, 34, { f: 'fx' }), to: S(-0.6, 1.6, 3.5, 1.36, 34, { f: 'fx' }), over: 0.9 },
    { at: 3.52, burst: 1, slow: [0.35, 0.5], face: { browDown: 0.6, press: 0.2, sneer: 0.2 }, shot: S(0.72, 0.85, 5.3, 1.36, 36, { f: 'fx' }), to: S(0.62, 0.8, 5.7, 1.36, 36, { f: 'fx' }), over: 1.8, aura: 2.1 },
    { at: 5.15, pose: 'idle', stiff: 0.7, face: { press: 0.5, browUpR: 0.4 }, shot: S(0.4, 1.5, 2.2, 1.42, 30), to: S(0.34, 1.4, 2.7, 1.3, 31), over: 2 } ] },
  { len: 7.0, beats: [
    { at: 0, pose: 'gather', stiff: 0.55, face: { blinkL: 0.5, blinkR: 0.5, press: 0.2 }, shot: S(-0.25, 1.55, 2.0, 1.46, 32, { near: 1, tr: 0.8 }), to: S(-0.1, 1.5, 1.6, 1.48, 31, { near: 1, tr: 0.8 }), over: 1.5, aura: 1.6 },
    { at: 1.45, act: 1, shot: S(0.75, 2.9, 5.0, 1.25, 38), to: S(-0.45, 2.1, 4.8, 1.3, 38), over: 2.0, burst: 0.5, aura: 1.9 },
    { at: 3.05, pose: 'strike', stiff: 2.2, face: { browDown: 0.4, squint: 0.2 } },
    { at: 3.15, shot: S(0.05, 1.1, 3.9, 1.35, 35), to: S(0.03, 1.15, 3.4, 1.35, 35), over: 1.3, slow: [0.55, 0.9], burst: 0.9 },
    { at: 4.2, shot: S(0.22, 0.8, 5.0, 1.2, 40), to: S(0.15, 0.95, 4.6, 1.15, 38), over: 1.8 },
    { at: 5.6, pose: 'idle', stiff: 0.6, face: { smile: 0.55, blinkL: 0.25, blinkR: 0.25 } } ] },
  { len: 7.6, beats: [
    { at: 0, pose: 'gather', stiff: 0.55, face: { blinkL: 1, blinkR: 1 }, shot: S(1.3, 1.5, 2.1, 1.45, 31, { f: 'fx', tx: 0.16 }), to: S(1.05, 1.42, 1.75, 1.45, 30, { f: 'fx', tx: 0.16 }), over: 1.5, aura: 1.4 },
    { at: 1.4, pose: 'strike', stiff: 0.7, act: 1, burst: 1, face: { wide: 0.3, open: 0.15, browUpL: 0.3, browUpR: 0.3 }, shot: S(0.3, 0.5, 5.2, 1.95, 46, { f: 'head' }), to: S(-0.25, 0.42, 5.6, 2.1, 47), over: 3.4, slow: [0.7, 1], aura: 2.3 },
    { at: 4.25, shot: S(-0.5, 0.9, 2.3, 1.75, 40), to: S(-0.35, 0.95, 2.5, 1.85, 42), over: 1.3 },
    { at: 5.4, burst: 1, shot: S(0.2, 1.0, 5.0, 1.55, 38), to: S(0.34, 1.0, 4.9, 1.3, 32), over: 1.9 },
    { at: 5.6, pose: 'idle', stiff: 0.5, face: { blinkL: 0.3, blinkR: 0.3 } } ] },
];

// The six types: what they look like, how Vey stands, what their aura does.
// Poses are in metres in Vey's own space: +z forward, +x their left, floor at 0.
// eye: [width, height, tilt, lid]   mouth: [curve, half width, skew, open]

const fist = [1, 1, 1, 1, 1], open = [0.05, 0.05, 0.03, 0.05, 0.1], soft = [0.25, 0.22, 0.3, 0.38, 0.45];

export const REST = {
  at: [0, 0, 0], yaw: [0], hipP: [0, 0.955, 0], hipR: [0, 0, 0], spine: [0.03, 0, 0], chest: [0, 0, 0], head: [0.28, 0, 0], shrug: [0, 0],
  handL: [0.3, 0.95, 0.06], elbowL: [0.7, 1.1, -0.6], aimL: [0.1, -1, 0.12], palmL: [-1, 0, 0.1], curlL: soft,
  handR: [-0.3, 0.95, 0.06], elbowR: [-0.7, 1.1, -0.6], aimR: [-0.1, -1, 0.12], palmR: [1, 0, 0.1], curlR: soft, spread: [0.2, 0.2],
  footL: [0.13, 0.085, 0, 0, 0.2, 0], kneeL: [0.25, 0.6, 1], footR: [-0.13, 0.085, 0, 0, -0.2, 0], kneeR: [-0.25, 0.6, 1],
  eyeL: [0.021, 0.004, 0, 0], eyeR: [0.021, 0.004, 0, 0], mouth: [0, 0.014, 0, 0], eye2: [0, 0, 0, 0],
};

// Gathered in before every change
export const COIL = {
  hipP: [0, 0.74, -0.04], hipR: [0.3, 0, 0], spine: [0.5, 0, 0], chest: [0.1, 0, 0], head: [0.5, 0, 0], shrug: [0.02, 0.02],
  handL: [0.06, 1.0, 0.24], elbowL: [0.7, 0.9, 0.1], aimL: [-0.7, 0.6, 0.2], palmL: [0, -0.2, -1], curlL: fist,
  handR: [-0.06, 1.05, 0.26], elbowR: [-0.7, 0.9, 0.1], aimR: [0.7, 0.6, 0.2], palmR: [0, -0.2, -1], curlR: fist,
  footL: [0.16, 0.085, 0.02, 0, 0.3, 0], footR: [-0.16, 0.085, -0.02, 0, -0.3, 0],
  eyeL: [0.022, 0.002, 0, 0.3], eyeR: [0.022, 0.002, 0, 0.3], mouth: [0, 0.01, 0, 0], eye2: [0, 0, 0, 0],
};

export const TYPES = [
  {
    id: 'enhancer', name: 'Enhancer', kanji: '強化', trait: 'Simple and determined',
    who: 'Says it once and means it. Plants both feet and pushes until something moves.',
    power: 'Groundswell', what: 'Aura poured into the body itself. Every heartbeat doubles the weight behind the next step, and the floor gives up first.',
    ink: '#fff6ea', paper: '#a31c0c',
    bg: ['#8d1407', '#dd3a17', '#b82410'], aura: ['#fff3c0', '#ffae22', '#ff6a1a'], accent: '#ff7a1c', shade: '#6b1a26', rim: '#ffc14a',
    flow: { up: 1.75, turb: 1.25, scale: 1.0, swirl: 0, radial: 0.12, fade: 1.15, facet: 0, stripe: 0, ink: 0, width: 1 },
    wind: { up: 9.5, side: 0, back: -1.5, gust: 1.5 },
    cam: { az: 0.1, el: -0.02, dist: 5.0, y: 0.98, fov: 32, roll: 0 }, pulse: 1.05,
    pose: {
      yaw: [-0.12], hipP: [0, 0.72, -0.05], hipR: [0.1, 0, 0], spine: [0.06, 0, 0], chest: [-0.12, 0, 0], head: [0.16, 0.02, 0], shrug: [0.035, 0.035],
      handL: [0.47, 1.06, 0.2], elbowL: [0.95, 0.72, -0.3], aimL: [-0.25, 0.9, 0.35], palmL: [-0.55, 0.1, -0.8], curlL: fist,
      handR: [-0.47, 1.06, 0.2], elbowR: [-0.95, 0.72, -0.3], aimR: [0.25, 0.9, 0.35], palmR: [0.55, 0.1, -0.8], curlR: fist,
      footL: [0.43, 0.085, 0.06, 0, 0.62, 0], kneeL: [0.9, 0.55, 0.9], footR: [-0.43, 0.085, -0.02, 0, -0.62, 0], kneeR: [-0.9, 0.55, 0.9],
      eyeL: [0.026, 0.016, -0.34, 0.3], eyeR: [0.026, 0.016, -0.34, 0.3], mouth: [0.05, 0.024, 0, 0.007],
    },
  },
  {
    id: 'transmuter', name: 'Transmuter', kanji: '変化', trait: 'Whimsical and hard to pin down',
    who: 'Leans, tilts, changes the subject. Turn the stage and check the hand behind the back.',
    power: 'Fickle Mercury', what: 'Aura that takes on the nature of something else: liquid metal, then thorns, then silk. Never one thing long enough to be sure of.',
    ink: '#fff0fb', paper: '#7a1470',
    bg: ['#5d0f5c', '#b8248f', '#971b7c'], aura: ['#fff0fb', '#ff8fdc', '#c95cff'], accent: '#ff5fc0', shade: '#43125a', rim: '#ffa8ec',
    flow: { up: 0.5, turb: 0.95, scale: 0.62, swirl: 1.15, radial: 0.06, fade: 0.95, facet: 0, stripe: 0, ink: 0, width: 1.1 },
    wind: { up: 2.2, side: 1.2, back: -1.2, gust: 0.9 },
    cam: { az: -0.12, el: 0.06, dist: 5.2, y: 1.02, fov: 30, roll: 0.035 }, pulse: 0.5, spin: 1,
    pose: {
      yaw: [0.38], hipP: [0.07, 0.935, 0], hipR: [0, 0.1, 0.13], spine: [-0.1, -0.14, -0.2], chest: [-0.04, -0.1, -0.06], head: [0.0, -0.42, 0.26], shrug: [0, 0.03],
      handR: [-0.35, 1.52, 0.27], elbowR: [-0.72, 1.0, 0.1], aimR: [-0.12, 1, 0.15], palmR: [0.5, 0.35, 0.8], curlR: [0.2, 0.05, 0.22, 0.5, 0.62],
      handL: [0.05, 1.02, -0.22], elbowL: [0.75, 1.1, -0.45], aimL: [-0.9, 0.35, -0.1], palmL: [0, 0.1, -1], curlL: [0.9, 0.04, 0.12, 1, 1], spread: [-0.9, 0.5],
      footL: [0.11, 0.085, -0.03, 0, 0.3, 0], kneeL: [0.3, 0.5, 1], footR: [0.2, 0.135, 0.15, 0.62, 0.15, 0], kneeR: [-0.35, 0.5, 1],
      eyeL: [0.023, 0.014, 0.18, 0.42], eyeR: [0.024, 0.017, 0.14, 0.12], mouth: [0.16, 0.026, 0.45, 0],
    },
  },
  {
    id: 'emitter', name: 'Emitter', kanji: '放出', trait: 'Impatient and quick to flare',
    who: 'Already mid-lunge. The details can catch up later, and so can everyone else.',
    power: 'Return to Sender', what: 'Aura that leaves the body and keeps its shape. Nine sparks, thrown one after another, each circling back in time to be thrown again.',
    ink: '#2a1500', paper: '#ffce3a',
    bg: ['#f09a00', '#ffc825', '#f7ad08'], aura: ['#ffffff', '#fffbd0', '#ff7a00'], accent: '#ff6a00', shade: '#a5480a', rim: '#fff7c2',
    flow: { up: 0.45, turb: 0.9, scale: 1.2, swirl: 0, radial: 0.7, fade: 1.6, facet: 0, stripe: 0, ink: 0.35, width: 0.9 },
    wind: { up: 1.6, side: -7.5, back: -3, gust: 1.6 },
    cam: { az: 0.5, el: 0.05, dist: 4.9, y: 0.93, fov: 36, roll: -0.04 }, pulse: 1.4,
    pose: {
      at: [-0.3, 0, 0], yaw: [1.35], hipP: [0, 0.7, 0.06], hipR: [0.14, -0.35, 0], spine: [0.22, 0.25, 0], chest: [0.05, 0.25, 0], head: [0.06, -0.12, -0.08], shrug: [0.0, 0.03],
      handR: [-0.1, 1.27, 0.78], elbowR: [-0.6, 0.9, 0.4], aimR: [0.1, 0.95, 0.28], palmR: [0.05, -0.28, 1], curlR: open,
      handL: [0.36, 1.06, -0.26], elbowL: [0.75, 1.2, -0.9], aimL: [-0.2, -0.3, 0.9], palmL: [-0.9, 0.3, 0], curlL: fist, spread: [0, 1],
      footL: [0.17, 0.085, 0.5, 0, 0.1, 0], kneeL: [0.35, 0.6, 1.4], footR: [-0.2, 0.11, -0.56, 0.32, -0.55, 0], kneeR: [-0.5, 0.4, 0.5],
      eyeL: [0.026, 0.011, -0.26, 0.36], eyeR: [0.026, 0.017, -0.3, 0.3], mouth: [-0.11, 0.02, -0.2, 0.005],
    },
  },
  {
    id: 'conjurer', name: 'Conjurer', kanji: '具現化', trait: 'High-strung and exacting',
    who: 'Heels together, spine straight, nothing out of place. Notices if you move a chair.',
    power: 'The Ninth Lock', what: 'Aura made solid. Nine glass keys, cut to measure, and each one locks a single thing when it turns: a door, a joint, a breath.',
    ink: '#eef8ff', paper: '#12408f',
    bg: ['#0e2f7a', '#1f6ad0', '#1954b0'], aura: ['#ffffff', '#a9ecff', '#43b3ff'], accent: '#35b4ff', shade: '#1b2466', rim: '#b9f0ff',
    flow: { up: 0.75, turb: 0.55, scale: 1.5, swirl: 0, radial: 0.1, fade: 1.35, facet: 1, stripe: 0, ink: 0, width: 0.75 },
    wind: { up: 0.5, side: 0, back: -0.4, gust: 0.28 },
    cam: { az: 0.0, el: 0.02, dist: 6.2, y: 1.2, fov: 29, roll: 0 }, pulse: 0.25,
    pose: {
      yaw: [0], hipP: [0, 0.965, 0], hipR: [0, 0, 0], spine: [-0.06, 0, 0], chest: [-0.05, 0, 0], head: [-0.06, 0, 0], shrug: [0.012, 0.012],
      handR: [-0.45, 0.99, 0.2], elbowR: [-0.8, 1.1, -0.6], aimR: [0.35, 0.1, 0.9], palmR: [0.9, 0.0, -0.3], curlR: [0.7, 0.86, 0.86, 0.86, 0.86],
      handL: [0.07, 1.36, 0.27], elbowL: [0.55, 0.8, 0.25], aimL: [-0.16, 1, 0.02], palmL: [-1, -0.1, -0.1], curlL: [0.75, 0.0, 0.0, 1, 1], spread: [-0.3, 0],
      footL: [0.075, 0.085, 0.01, 0, 0.12, 0], kneeL: [0.12, 0.5, 1], footR: [-0.075, 0.085, 0.01, 0, -0.12, 0], kneeR: [-0.12, 0.5, 1],
      eyeL: [0.024, 0.0065, -0.06, 0], eyeR: [0.024, 0.0065, -0.06, 0], mouth: [0, 0.011, 0, 0],
    },
  },
  {
    id: 'manipulator', name: 'Manipulator', kanji: '操作', trait: 'Logical, and on their own clock',
    who: 'Takes a seat, thinks it through, and lets everyone else do the running.',
    power: 'Paper Parliament', what: 'Aura that steers. Thirty-six folded birds on threads from one lazy hand. They hold a vote on everything, and it is always unanimous.',
    ink: '#f0ffe8', paper: '#07483a',
    bg: ['#043a34', '#0c8064', '#096552'], aura: ['#f8ffe2', '#b8f26a', '#3fd28a'], accent: '#a4e23c', shade: '#0d3344', rim: '#d5ff8f',
    flow: { up: 1.15, turb: 0.28, scale: 0.7, swirl: 0.12, radial: 0.02, fade: 0.95, facet: 0, stripe: 1, ink: 0, width: 0.9 },
    wind: { up: 1.2, side: 0.8, back: -0.8, gust: 0.5 },
    cam: { az: -0.3, el: 0.03, dist: 5.3, y: 1.1, fov: 31, roll: 0 }, pulse: 0.18,
    pose: {
      at: [0, 0.16, 0], yaw: [0.12], hipP: [0, 0.735, -0.12], hipR: [-0.02, 0, 0.03], spine: [0.68, -0.04, -0.05], chest: [0.2, -0.05, -0.04], head: [0.14, 0.12, -0.17], shrug: [0.05, 0],
      handL: [0.1, 1.085, 0.2], elbowL: [0.42, 0.45, 0.55], aimL: [-0.42, 0.9, 0.12], palmL: [-0.8, -0.35, -0.35], curlL: [0.5, 0.8, 0.85, 0.9, 0.9],
      handR: [-0.6, 1.02, 0.16], elbowR: [-0.5, 0.5, -0.5], aimR: [-0.75, 0.1, 0.55], palmR: [0.05, -1, 0.1], curlR: [0.15, 0.1, 0.24, 0.34, 0.3], spread: [0, 0.8],
      footL: [-0.06, 0.64, 0.36, 0.42, 1.35, 0.15], kneeL: [1.3, 0.75, 0.7], footR: [-0.15, 0.1, 0.3, 0.18, -0.15, 0], kneeR: [-0.15, 0.9, 1.3],
      eyeL: [0.022, 0.013, 0.02, 0.5], eyeR: [0.022, 0.013, 0.02, 0.5], mouth: [0.02, 0.013, 0.2, 0],
    },
  },
  {
    id: 'specialist', name: 'Specialist', kanji: '特質', trait: 'Independent and magnetic',
    who: 'Ignores the floor the way they ignore advice. You look anyway.',
    power: 'Noon Eclipse', what: 'Aura that fits no other box. A small black sun rises, and for one breath every rule in the room reads backwards.',
    ink: '#17121f', paper: '#f4f0e8',
    bg: ['#d9d3c8', '#fbf9f4', '#e3ddd2'], aura: ['#08060e', '#1b1030', '#5b2bd6'], accent: '#6a35ff', shade: '#57507c', rim: '#c8b6ff',
    flow: { up: 0.42, turb: 1.5, scale: 0.85, swirl: -0.55, radial: 0.2, fade: 1.05, facet: 0, stripe: 0, ink: 1, width: 1 },
    wind: { up: 8.2, side: 0.4, back: -1.8, gust: 0.8 },
    cam: { az: 0.08, el: -0.03, dist: 6.0, y: 1.34, fov: 31, roll: 0 }, pulse: 0.35, spin: -1,
    pose: {
      at: [0, 0.36, 0], yaw: [0.16], hipP: [0, 0.97, 0], hipR: [-0.1, 0, -0.04], spine: [-0.14, 0, 0.03], chest: [-0.14, 0, 0.02], head: [-0.16, -0.06, -0.13], shrug: [0.01, 0.01],
      handL: [0.6, 1.36, 0.13], elbowL: [0.6, 0.7, -0.3], aimL: [0.9, 0.3, 0.3], palmL: [0.1, 0.9, 0.35], curlL: [0.15, 0.08, 0.22, 0.32, 0.3],
      handR: [-0.6, 1.5, 0.1], elbowR: [-0.6, 0.8, -0.3], aimR: [-0.85, 0.5, 0.25], palmR: [-0.1, 0.8, 0.5], curlR: [0.15, 0.05, 0.2, 0.34, 0.4], spread: [0.7, 0.8],
      footL: [0.1, 0.13, -0.05, 0.95, 0.15, 0], kneeL: [0.25, 0.5, 1], footR: [-0.07, 0.38, -0.1, 0.9, -0.1, 0], kneeR: [-0.35, 0.8, 1],
      eyeL: [0.02, 0.014, 0.05, 0.1], eyeR: [0.02, 0.014, 0.05, 0.1], mouth: [0.1, 0.017, 0, 0], eye2: [0, 0, 1, 0],
    },
  },
];

// How strongly a person of each type can use the others, by distance round the hexagon.
// Nobody reaches specialisation from outside it.
export const ORDER = [0, 2, 4, 5, 3, 1]; // clockwise from the top
export const affinity = (from, to) => {
  if (to === 5) return from === 5 ? 100 : 0;
  const a = ORDER.indexOf(from), b = ORDER.indexOf(to), d = Math.abs(a - b);
  return 100 - 20 * Math.min(d, 6 - d);
};

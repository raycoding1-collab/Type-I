// Where the camera stands, and what I have to say about each place.
// Figures are worked out in the README.

export const STOPS = [
  {
    id: 'planet', name: 'The planet', sun: 15.6, exposure: 1.05,
    text: 'Type I means ten quadrillion watts, about 500 times what we use now. Release that much heat on the ground and it adds 20 watts to every square metre of Earth, which would wreck the climate. So I imagine the heavy work moved to orbit and most of the surface given back.',
    facts: [['10¹⁶ W', 'total power'], ['95%', 'used off the ground'], ['10 billion', 'people']],
    view: ({ aspect, portrait, dir, V3 }) => ({ target: new V3(0, 0, 0), pos: dir(17, 10).multiplyScalar(portrait ? 470 / Math.min(1, aspect * 1.5) : 440 * Math.max(1, 1.45 / aspect)), fov: 31, drift: .012, lim: { near: 135, far: 1500 } }),
  },
  {
    id: 'ring', name: 'The ring', sun: 9.3, exposure: 1,
    text: 'A cable spinning faster than orbit holds up a deck that doesn’t move, 600 km above the equator. Paul Birch published the physics in 1982. Foundries, shipyards and server halls line both sides of a glass-roofed park and shed their heat through the fins along the edges. I’ve drawn it about ten times too wide, so that you can see it.',
    facts: [['43,800 km', 'all the way round'], ['83%', 'of your weight on Earth'], ['330 °C', 'at the fins']],
    view: ({ ringFrame, RING, V3, portrait }) => { const M = ringFrame(2.0, RING), p = (x, y, z) => new V3(x, y, z).applyMatrix4(M), up = new V3(0, 0, 1).transformDirection(M); return { target: p(3.6, -.5, -.35), pos: p(-1.5, portrait ? -1.7 : -2.7, 1.35), up, fov: portrait ? 56 : 46, drift: .012, lim: { near: 1.1, far: 40, lo: .03, hi: 1.4 } }; },
  },
  {
    id: 'tether', name: 'A tether', sun: 8.6, exposure: 1,
    text: 'The ring hangs low enough that fibres close to ones we already spin can reach the ground. Cabins climb to the deck in about an hour. Power comes down the same line in superconducting cable, so no beam ever has to cross the sky.',
    facts: [['36', 'tethers, one every 10°'], ['600 km', 'from sea to deck'], ['1 hour', 'to climb']],
    view: ({ ringFrame, V3, portrait }) => { const M = ringFrame(9, 104.6), p = (x, y, z) => new V3(x, y, z).applyMatrix4(M), up = new V3(0, 0, 1).transformDirection(M); return { target: p(0, 0, .2), pos: p(-6.4, -8.6, 1.1).multiplyScalar(portrait ? 1.02 : 1), up, fov: portrait ? 62 : 48, drift: .012, lim: { near: 2, far: 60, lo: -.12, hi: 1.3 } }; },
  },
  {
    id: 'belt', name: 'The belt', sun: 18.9, exposure: 1,
    text: 'Ten quadrillion watts takes about 18 million km² of collectors, an area the size of South America. Strung along geostationary orbit that is a band only 70 km wide. Every sail turns to face the sun and beams its power down to the ring. From the ground the belt is a bright thread, a fifth as wide as the Moon.',
    facts: [['265,000 km', 'long'], ['70 km', 'wide'], ['40%', 'efficiency assumed']],
    view: ({ ringFrame, BELT, V3, portrait }) => { const M = ringFrame(-62, BELT), p = (x, y, z) => new V3(x, y, z).applyMatrix4(M); return { target: p(.35, .55, 0), pos: p(portrait ? 1.3 : 1.7, portrait ? 2.6 : 2.0, portrait ? 6.6 : 4.3), up: new V3(.24, 1, 0).applyMatrix4(M.clone().setPosition(0, 0, 0)), fov: portrait ? 58 : 48, drift: .010, lim: { near: 2, far: 120, lo: -1.2, hi: 1.2 } }; },
  },
  {
    id: 'forest', name: 'The green Sahara', sun: 9.6, exposure: .92,
    text: 'The Sahara was grassland and lakes until about 5,000 years ago. Half a metre of desalinated rain a year over all of it takes about 1.6 terawatts: a twelfth of what we use today, and a rounding error here. I left some dunes alone. Drag the Kardashev slider down to see it today.',
    facts: [['1.6 TW', 'to desalinate the rain'], ['9.2 million km²', 'of desert'], ['0.02%', 'of the budget']],
    view: ({ dir, V3, portrait }) => ({ target: dir(20, 13).multiplyScalar(99), pos: dir(-9, 5).multiplyScalar(portrait ? 212 : 176), up: new V3(0, 1, 0), fov: portrait ? 40 : 34, drift: .010, lim: { near: 26, far: 420, lo: -1.2, hi: .6 } }),
  },
  {
    id: 'city', name: 'The city', sun: 17.5, city: true,
    text: 'The Gulf of Panama, nine degrees north, so the ring stands as an arch in the southern sky instead of passing overhead. People live close together in towers that carry their own forest, and the real forest comes right up to the door. Turn the clock to night and watch Earth’s shadow climb the arch.',
    facts: [['50 kW', 'each, five times an American today'], ['1,150 m', 'tallest tower']],
    view: c => cityView(c),
  },
];
const cityView = ({ V3, portrait }) => ({ target: new V3(-22, 49, -34), pos: portrait ? new V3(8, 29, 204) : new V3(14, 27, 190), up: new V3(0, 1, 0), fov: portrait ? 56 : 44, drift: .006, lim: { near: 45, far: 420, lo: -.12, hi: .75, yaw: 1.25 } });

export const MILESTONES = [
  [.73, 'Today: about 20 terawatts, most of it from burning things.'],
  [.755, 'The first cable closes around the equator.'],
  [.785, 'Tethers reach the sea and the deck grows out from them.'],
  [.85, 'Heavy industry leaves the ground. Lakes return to the Sahara.'],
  [.92, 'The belt is only about a sixth built. The scale is logarithmic, so most of the work is still ahead.'],
  [.965, 'Nearly half the belt is up.'],
  [.998, 'Type I. The belt closes.'],
];

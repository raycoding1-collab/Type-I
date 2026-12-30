# Type I

A real-time 3D model of how I imagine a Type I civilization: one that uses all the power a planet can give it, about 10¹⁶ watts.

![The planet at Type I](poster.jpg)

The idea behind it is heat. All power ends up as heat, and 10¹⁶ W released on the ground would add about 20 W to every square metre of Earth. That is about nine times the heating effect of all the CO₂ added since 1750, which is roughly 2.2 W/m². So a Type I civilization that wants to keep its planet has to do most of its work somewhere else. Here, industry has moved to a ring around the equator, power is collected in geostationary orbit, and most of the surface has gone back to forest and grassland.

| | |
|---|---|
| ![The ring](docs/ring.jpg) | ![The city](docs/city.jpg) |

## Run it

It is a static page with no build step. It needs a web server, because browsers won't load modules from `file://`.

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. three.js and the font come from a CDN, so you need to be online.

| Control | What it does |
|---|---|
| Drag, scroll, pinch | Look around, move closer |
| ← → or the bottom row | Go to the next place |
| Kardashev slider | Rewind from 1.0 to 0.73, which is today |
| Sunlight / time slider | Move the sun |
| `P` | Show where the power flows |
| `H` | Hide the text |

Add `?lite=1` for a lighter version, or `?full=1` to force full detail on a phone.

## Model files

`models/` has both scenes as binary glTF 2.0. They need no extensions, so Blender and other tools that read glTF should open them.

| File | Size | Triangles | Scale |
|---|---|---|---|
| `type-i-planet.glb` | 11.1 MB | 1.0 million | 1 unit = 63.71 km |
| `type-i-city.glb` | 31.6 MB | 1.4 million | metres |

They hold the geometry with plain materials. The atmosphere, volumetric clouds, water and lit windows are shaders that glTF can't carry, so they exist only in the live page.

## The numbers

**The scale.** I use Carl Sagan's version: K = (log₁₀ P − 6) / 10, with P in watts. Type I is 10¹⁶ W. Today is about 2 × 10¹³ W, so K ≈ 0.73, and Type I is 500 times more.

**Heat.** 10¹⁶ W ÷ 5.1 × 10¹⁴ m² ≈ 20 W/m². Ten billion people at 50 kW each use 5 × 10¹⁴ W on the ground. That is 5% of the total and about 1 W/m². An American today uses about 9.4 kW.

**The belt.** At 1,361 W/m² and an assumed 40% efficiency, 10¹⁶ W takes 18.4 million km² of collectors, a little more than South America. Geostationary orbit is 265,000 km around, so the band is about 70 km wide. From the ground that is 0.11°, a fifth of the Moon's width.

**The ring.** Paul Birch described orbital rings in 1982. A cable moving faster than orbital speed pushes outward, and that push holds up a deck that stands still. At 600 km the ring is 43,800 km around, and you would weigh about 83% of what you do on Earth.

**The fins.** To shed 10¹⁶ W at 600 K (about 330 °C) from both faces takes 680,000 km² of radiator, or about 15 km of width all the way around.

**The tethers.** 600 km at about 600 km/h is an hour.

**The Sahara.** 9.2 million km² × 0.5 m of water a year × 3 kWh/m³ ≈ 1.6 TW. That is 8% of what we use today and 0.02% of a Type I budget. It covers desalination only, not pumping the water inland.

**The city.** It stands at 9° N on the Gulf of Panama. From there the ring is an arch that peaks about 25° above the southern horizon.

### What I bent

- The ring is drawn about 10 times too wide and the belt about 1.7 times too wide. At true scale both would be hard to see.
- The order things get built in as you move the Kardashev slider is my guess.
- The bay, the mountains and the city are invented. Only the latitude and the sun angles are real.
- An orbital ring depends on active control and on cables stronger than any built so far. The physics allows it. Nobody has shown the engineering.

## How it's put together

| File | What's in it |
|---|---|
| `src/planet.js` | Earth, clouds, atmosphere, ring, tethers, belt |
| `src/city.js` | The bay: sky, water, forest, traffic, lighting |
| `src/architecture.js` | Terrain and the tower generator |
| `src/places.js` | The six places and what they say |
| `src/shaders.js` | Shared GLSL: noise, atmospheric scattering, colour |
| `src/main.js` | Loading, camera, tour, controls |
| `tools/bake_maps.py` | Makes the maps in `assets/` |
| `tools/export_glb.cjs` | Makes the files in `models/` |

To rebuild the maps and models:

```bash
npm install --prefix /tmp/type-i three@0.180.0 three-globe all-the-cities world-atlas
```

```bash
python3 tools/bake_maps.py /tmp/type-i/node_modules assets
```

```bash
node tools/export_glb.cjs /tmp/type-i
```

The first needs numpy, scipy and Pillow. The second needs Playwright with Chromium. If a map changes size, update its byte count in `FILES` in `src/main.js`, which drives the loading bar.

## Sources

- Earth imagery and elevation: NASA Blue Marble and Black Marble, from the `three-globe` package
- Cities: [GeoNames](https://www.geonames.org) (CC BY 4.0), from `all-the-cities`
- Coastlines: [Natural Earth](https://www.naturalearthdata.com), from `world-atlas`
- Rendering: [three.js](https://threejs.org) (MIT)
- Paul Birch, "Orbital Ring Systems and Jacob's Ladders", *Journal of the British Interplanetary Society*, 1982–83

"""Bake the planet's texture maps.

    npm i three-globe all-the-cities world-atlas      (in some scratch folder)
    python3 tools/bake_maps.py <that folder>/node_modules assets

Needs numpy, scipy, pillow and node. Imagery: NASA Blue Marble / Black Marble
and topography, as redistributed by three-globe. City positions: GeoNames.
"""
import json, multiprocessing as mp, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

NM, OUT = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3:])
IMG = f"{NM}/three-globe/example/img/"
W, H = 4096, 2048
rng = np.random.default_rng(1964)            # the year of Kardashev's paper
Image.MAX_IMAGE_PIXELS = None


def _call(rows): return _trace(rows)
def want(n): return not ONLY or n in ONLY
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def save(a, name, q=88):
    im = Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8))
    im.save(f"{OUT}/{name}", quality=q, optimize=True, progressive=True, subsampling=0 if a.ndim == 2 else 2)
    print(name, im.size)


def load(n, mode, size=(W, H)):
    return np.asarray(Image.open(IMG + n).convert(mode).resize(size, Image.LANCZOS), np.float32) / 255


def sphere(w, h):
    lon = (np.arange(w, dtype=np.float32) + .5) / w * 2 * np.pi - np.pi
    lat = np.pi / 2 - (np.arange(h, dtype=np.float32) + .5) / h * np.pi
    lon, lat = np.meshgrid(lon, lat)
    c = np.cos(lat)
    return lon, lat, np.stack([c * np.cos(lon), c * np.sin(lon), np.sin(lat)])


# --- periodic 3D noise volume ------------------------------------------------
def volume(n=128, beta=0.0):
    v = rng.standard_normal((n, n, n)).astype(np.float32)
    v = ndi.gaussian_filter(v, 1.1, mode="wrap")
    return (v - v.mean()) / v.std()


VOL = volume()


def noise(p, f, off=0.0):
    q = (p * f + 7.3 + off) * 4.0
    return ndi.map_coordinates(VOL, [np.mod(q[0], 128), np.mod(q[1], 128), np.mod(q[2], 128)], order=1, mode="grid-wrap")


def fbm(p, f, octs, gain=.5, off=0.0):
    s, a, t = 0, 1.0, 0
    for i in range(octs):
        s = s + a * noise(p, f * 2.03 ** i, off + i * 3.7); t += a * a; a *= gain
    return s / np.sqrt(t)


# --- land mask from Natural Earth 1:10m ---------------------------------------
def land_mask(w, h):
    js = """
    const t=JSON.parse(require('fs').readFileSync(process.argv[1]+'/world-atlas/land-10m.json'));
    const {scale:s,translate:r}=t.transform;
    const arcs=t.arcs.map(a=>{let x=0,y=0;return a.map(p=>[(x+=p[0])*s[0]+r[0],(y+=p[1])*s[1]+r[1]])});
    const ring=ix=>ix.flatMap(i=>i<0?arcs[~i].slice().reverse():arcs[i]);
    const out=[];for(const g of t.objects.land.geometries)for(const p of (g.type==='Polygon'?[g.arcs]:g.arcs))out.push(p.map(ring));
    process.stdout.write(JSON.stringify(out));"""
    polys = json.loads(subprocess.run(["node", "-e", js, NM], capture_output=True, check=True).stdout)
    # even-odd scanline fill: toggle a bit where each edge crosses a row, then integrate
    ss = 3; ww, hh = w * ss, h * ss
    tog = np.zeros((hh, ww + 1), np.int32)
    for r in (r for p in polys for r in p):
        r = np.array(r)
        if r[:, 1].min() > -80: r[:, 0] = np.degrees(np.unwrap(np.radians(r[:, 0])))     # crosses the date line
        x = (r[:, 0] + 180) / 360 * ww; y = (90 - r[:, 1]) / 180 * hh - .5
        x0, y0, x1, y1 = x, y, np.roll(x, -1), np.roll(y, -1)
        s = y0 > y1; x0, x1 = np.where(s, x1, x0), np.where(s, x0, x1); y0, y1 = np.where(s, y1, y0), np.where(s, y0, y1)
        a, b = np.ceil(y0).astype(int), np.ceil(y1).astype(int); n = b - a
        e = np.repeat(np.arange(len(n)), n)
        if not len(e): continue
        row = a[e] + (np.arange(len(e)) - np.repeat(np.cumsum(n) - n, n))
        cx = x0[e] + (row - y0[e]) / (y1[e] - y0[e]) * (x1[e] - x0[e])
        ok = (row >= 0) & (row < hh)
        c = np.ceil(cx[ok] - .5).astype(int); wrap = (c < 0) | (c > ww)
        np.add.at(tog, (row[ok], np.where(wrap, np.mod(c, ww), c)), 1)
        np.add.at(tog, (row[ok][wrap], 0), 1)
    tog[int(hh * (174 / 180)):, 0] += 1 - (np.cumsum(tog, 1)[int(hh * (174 / 180)):, ww // 2] & 1)
    m = (np.cumsum(tog, 1)[:, :ww] & 1).astype(np.float32)
    return m.reshape(h, ss, w, ss).mean((1, 3))


lon, lat, P = sphere(W, H)
latd, lond = np.degrees(lat), np.degrees(lon)
land = land_mask(W, H)
topo = load("earth-topology.png", "L")
bm = load("earth-blue-marble.jpg", "RGB")
lum = bm @ np.array([.3, .59, .11], np.float32)

if want("surface"):
    # inland water in the source imagery is near-black
    lakes = smooth(.085, .045, lum) * smooth(.022, .004, bm[..., 1] - bm[..., 2]) * land * (np.abs(latd) < 66)
    lakes = smooth(.45, .75, ndi.gaussian_filter(lakes, 1.1))
    water = np.clip(1 - land + ndi.gaussian_filter(lakes, .7), 0, 1)
    save(water, "water.jpg", 86)
    save(topo, "height.jpg", 90)

    n1, n2 = fbm(P, 3, 5), fbm(P, 14, 5, .6, 11)
    # flatten the sea floor: this is a photograph, not a bathymetry chart
    deep = np.array([.012, .045, .105], np.float32); shelf = np.array([.03, .17, .24], np.float32)
    b = ndi.gaussian_filter(bm[..., 2], 1.5)
    k = smooth(.22, .62, b)[..., None] * .55
    sea = deep * (1 - k) + shelf * k
    lw = land[..., None]
    now = sea * (1 - lw) + np.clip(bm * 1.02, 0, 1) * lw
    now = np.where((lakes[..., None] > .5), deep * 1.4, now)
    save(now, "earth-now.jpg", 88)

    # ---- the surface I imagine: deserts greened, lakes refilled, ice returned
    r, g, bl = bm[..., 0], bm[..., 1], bm[..., 2]
    snow = smooth(.62, .8, bl)
    arid = smooth(.02, .16, r - g + (r - bl) * .55 + (lum - .3) * .25) * land * (1 - snow)
    arid = ndi.gaussian_filter(arid, 2)
    arid *= smooth(56, 46, np.abs(latd))
    rain = np.clip(.62 + n1 * .16 + n2 * .05, 0, 1)              # patchy, not a lawn
    forest = np.array([.075, .165, .055]); savanna = np.array([.40, .37, .16]); wet = np.array([.06, .21, .085])
    dry = smooth(.34, .80, lum + n2 * .07 + n1 * .10 + topo * .3)
    green = forest * (1 - dry[..., None]) + savanna * dry[..., None]
    green = green * (1 - .5 * rain[..., None]) + wet * .5 * rain[..., None]
    green *= (.72 + .62 * lum[..., None]) * (1 + n2[..., None] * .06)
    # deserts deliberately kept: Namib, Rub al Khali, Atacama core, Simpson, Erg Chebbi
    # warp the coordinates so nothing I place reads as an ellipse
    wa = fbm(P, 5, 6, .62, 21) * 1.5 + fbm(P, 22, 4, .6, 23) * .35; wo = fbm(P, 5, 6, .62, 31) * 1.9 + fbm(P, 22, 4, .6, 33) * .45
    latw, lonw = latd + wa, lond + wo
    keep = np.zeros_like(lum)
    for la, lo, sa, so in [(-23, 15, 5, 2), (20, 50, 3.2, 5), (-24, -69.5, 5, 1.6), (-25, 137, 3, 3), (27, 1, 2.2, 5), (39, 83, 2, 5)]:
        keep = np.maximum(keep, np.exp(-((latw - la) / sa) ** 2 - ((lonw - lo) / so) ** 2))
    keep = smooth(.22, .80, keep + n2 * .06)
    m = np.clip(arid * 1.25, 0, 1) * (1 - keep) * .94
    nxt = bm * (1 - m[..., None]) + green * m[..., None]
    # lakes return to the basins they filled 8,000 years ago
    lk = np.zeros_like(lum)
    for la, lo, sa, so in [(15.5, 17, 3.4, 2.7), (27.3, 13.5, 1.5, 2.4), (33.7, 8, .55, 1.9), (29.6, 27.3, .8, 1.3), (20.3, 30.2, .7, 1.2), (18.8, -3.5, .8, 2.1), (-28.6, 137.4, 1.4, 1.0), (31.5, 61.4, .7, .8), (22, 26, .6, 1.1), (40.2, 90, .6, 1.4)]:
        lk = np.maximum(lk, np.exp(-((latw - la) / sa) ** 2 - ((lonw - lo) / so) ** 2))
    lk = smooth(.40, .45, lk + n2 * .05 + (.10 - topo) * .9) * land * (1 - snow)
    save(ndi.gaussian_filter(lk, .6), "lakes.jpg", 86)
    nxt = nxt * (1 - lk[..., None]) + np.array([.02, .10, .13]) * lk[..., None]
    nxt = sea * (1 - lw) + np.clip(nxt * 1.03, 0, 1) * lw
    nxt = np.where((lakes[..., None] > .5), deep * 1.4, nxt)
    save(nxt, "earth-next.jpg", 88)

if want("clouds"):
    # Trace every texel back through a swirling wind field, then read cloud
    # density where the air came from. That is what gives real cloud its streaks.
    w, h = W // 2, H // 2
    lo2, la2, p0 = sphere(w, h)
    storms = []
    for i in range(46):
        s = 1 if i % 2 else -1
        la = s * rng.uniform(34, 62) if i < 34 else s * rng.uniform(11, 24)
        storms.append((np.radians(la), rng.uniform(-np.pi, np.pi), rng.uniform(.07, .17) if i < 34 else rng.uniform(.035, .055), s * rng.uniform(.7, 1.3)))
    C = [(np.array([np.cos(a) * np.cos(o), np.cos(a) * np.sin(o), np.sin(a)], np.float32), sz, st) for a, o, sz, st in storms]
    PSI = volume()

    def psi(p):
        q = (p * 2.4 + 3) * 4; q2 = (p * 5.5 + 9) * 4
        f = lambda q: ndi.map_coordinates(PSI, [np.mod(c, 128) for c in q], order=1, mode="grid-wrap")
        return f(q) * .055 + f(q2) * .016

    def vel(p):
        e = .012
        g = np.stack([(psi(p + np.eye(3, dtype=np.float32)[i][:, None, None] * e) - psi(p - np.eye(3, dtype=np.float32)[i][:, None, None] * e)) / (2 * e) for i in range(3)])
        v = np.cross(p, g, axis=0)
        z = p[2]; east = np.stack([-p[1], p[0], np.zeros_like(z)])
        v += east * (.55 * np.exp(-((np.abs(z) - .72) / .16) ** 2) - .30 * np.exp(-(z / .3) ** 2))
        for c, sz, st in C:
            d = np.tensordot(c, p, 1); r2 = np.clip(2 - 2 * d, 0, None) / sz ** 2
            v += np.cross(c[:, None, None], p, axis=0) * (st * 3.1 / sz * .1 * np.exp(-r2 * .8))
        return v

    def trace(rows):
        p = p0[:, rows].copy()
        for i in range(11):
            p -= vel(p) * .026
            p /= np.sqrt((p * p).sum(0))
        return p

    globals()["_trace"] = trace                                              # closures cannot be pickled
    with mp.get_context("fork").Pool(4) as pool:
        p = np.concatenate(pool.map(_call, [slice(i * h // 8, (i + 1) * h // 8) for i in range(8)]), 1)
    p = np.stack([ndi.zoom(np.pad(c, ((0, 0), (1, 1)), mode="wrap"), (2, 2), order=1)[:, 2:-2] for c in p])
    p /= np.sqrt((p * p).sum(0))
    q = p * .55 + P * .45; q /= np.sqrt((q * q).sum(0))                   # the small stuff is stirred less
    base, wisp = fbm(p, 2.4, 7, .6), fbm(q, 8, 6, .72, 5)
    puff, dots = fbm(P, 26, 5, .74, 8), fbm(P, 60, 3, .7, 12)
    al = np.abs(latd)
    cover = -.22 + .70 * np.exp(-((latd - 5) / 9) ** 2) + .80 * np.exp(-((al - 54) / 17) ** 2) - .42 * np.exp(-((al - 24) / 9) ** 2) + .1 * smooth(68, 85, al)
    for c, sz, st in C:
        d = np.tensordot(c, P, 1); q = np.sqrt(np.clip(2 - 2 * d, 0, None)) / sz
        cover += .75 * np.exp(-(q * 1.05) ** 2) - (1.6 * np.exp(-(q * 8) ** 2) if sz < .06 else 0)
    d = base * .52 + wisp * .30 + cover - .34
    body = smooth(-.35, 2.1, d + puff * .30 * smooth(-.9, .5, d))           # decks and fronts, never quite solid
    cumu = smooth(.35, 2.3, puff * .75 + dots * .55 + base * .35 + wisp * .3 - .45 * (al > 0) + .35 * (1 - land)) * .72   # fair-weather fields
    veil = smooth(.0, 2.4, wisp * .7 + base * .7 + cover) * .20
    c = 1 - (1 - body) * (1 - cumu * .8) * (1 - veil)
    c = np.clip(c * (.93 + .07 * puff), 0, 1)
    save(c, "clouds.jpg", 86)

if want("lights"):
    nt = load("earth-night.jpg", "RGB")
    v = np.clip(nt[..., 0] * 1.0 - nt[..., 2] * .35 - .035, 0, 1) * 1.5
    save(np.clip(v, 0, 1) ** 1.15 * ndi.gaussian_filter(np.maximum(land, 0), 2).clip(0, 1), "lights-now.jpg", 86)

    # ---- the network I imagine: fewer, denser cities, dark country between them
    js = "const c=require(process.argv[1]+'/all-the-cities');process.stdout.write(JSON.stringify(c.filter(x=>x.population>9e4).sort((a,b)=>b.population-a.population).map(x=>[x.loc.coordinates[1],x.loc.coordinates[0],x.population])))"
    cities = json.loads(subprocess.run(["node", "-e", js, NM], capture_output=True, check=True).stdout)
    vec = lambda la, lo: np.array([np.cos(np.radians(la)) * np.cos(np.radians(lo)), np.cos(np.radians(la)) * np.sin(np.radians(lo)), np.sin(np.radians(la))])
    nodes = [(0.0, (9 + 10 * k + 180) % 360 - 180, 6e6, 2) for k in range(36)]         # tether anchors
    V = [vec(a, o) for a, o, *_ in nodes]
    km = lambda a, b: 6371 * np.arccos(np.clip(np.dot(a, b), -1, 1))
    for la, lo, pop in cities:
        q = vec(la, lo); gap = 330 if pop > 3e6 else 430
        if min(km(q, u) for u in V) > gap: nodes.append((la, lo, pop, 1)); V.append(q)
        if len(nodes) > 420: break
    for i in range(60):                                                                 # open-ocean cities
        la, lo = rng.uniform(-42, 42), rng.uniform(-180, 180); q = vec(la, lo)
        x, y = int((lo + 180) / 360 * W) % W, int((90 - la) / 180 * H)
        if land[max(0, y - 25):y + 25, max(0, x - 25):x + 25].max() < .1 and min(km(q, u) for u in V) > 1100: nodes.append((la, lo, 1.5e6, 3)); V.append(q)
    V = np.array(V); D = 6371 * np.arccos(np.clip(V @ V.T, -1, 1)); n = len(V)
    edges = [(i, j) for i in range(n) for j in range(i + 1, n)
             if D[i, j] < 2600 and not np.any((D[i] ** 2 + D[j] ** 2 < D[i, j] ** 2 * .93) & (np.arange(n) != i) & (np.arange(n) != j))]
    print(len(nodes), "nodes", len(edges), "links")
    w8, h8 = 8192, 4096
    acc = np.zeros((h8, w8), np.float32)

    def splat(la, lo, a):
        x = np.mod((lo + 180) / 360 * w8 - .5, w8); y = np.clip((90 - la) / 180 * h8 - .5, 0, h8 - 2)
        x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - x0, y - y0
        for dx, dy, wt in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
            np.add.at(acc, (y0 + dy, (x0 + dx) % w8), a * wt)

    for i, j in edges:
        m = int(D[i, j] / 2.2) + 2; t = np.linspace(0, 1, m); om = D[i, j] / 6371
        p = (np.sin((1 - t) * om)[:, None] * V[i] + np.sin(t * om)[:, None] * V[j]) / np.sin(om)
        la, lo = np.degrees(np.arcsin(p[:, 2])), np.degrees(np.arctan2(p[:, 1], p[:, 0]))
        sea = land[np.clip(((90 - la) / 180 * H).astype(int), 0, H - 1), ((lo + 180) / 360 * W).astype(int) % W] < .5
        bead = (np.mod(t * D[i, j], 95) < 9) * .9
        splat(la, lo, np.where(sea, .05, .15) + np.where(sea, .10, .30) * bead)
    for la, lo, pop in cities:                                                          # small towns, shielded and dim
        m = int(np.clip(pop / 2.5e4, 5, 60)); sp = .10 + .25 * rng.random(m) ** 2
        th = rng.uniform(0, 2 * np.pi, m); splat(la + sp * np.sin(th), lo + sp * np.cos(th) / np.cos(np.radians(la)), .10)
    for la, lo, pop, kind in nodes:
        R = np.clip(16 * (pop / 1e6) ** .33, 15, 64) * (1.15 if kind == 2 else 1)        # km
        def ring(r, a, dens=1.0):
            m = int(2 * np.pi * r * dens) + 6; th = rng.uniform(0, 2 * np.pi, m)
            put(r * np.cos(th), r * np.sin(th), a)
        def put(x, y, a): splat(la + y / 111.2, lo + x / (111.2 * np.cos(np.radians(la))), a)
        m = int(R * 26); rr = np.abs(rng.normal(0, R * .30, m)); th = rng.uniform(0, 2 * np.pi, m); put(rr * np.cos(th), rr * np.sin(th), .16)
        for f in ((1.0, 1.55) if R > 24 or kind == 2 else (1.0,)): ring(R * f, .16, 1.5)
        k = 6 if kind != 3 else 3; ph = rng.uniform(0, np.pi)
        for s in range(k):
            r = np.linspace(R * .2, R * 1.55, int(R * 1.6)); a = ph + s * 2 * np.pi / k; put(r * np.cos(a), r * np.sin(a), .13)
    acc = ndi.gaussian_filter(acc, .62, mode=("nearest", "wrap"))
    save(np.clip(1 - np.exp(-acc * 1.5), 0, 1), "lights-next.jpg", 88)

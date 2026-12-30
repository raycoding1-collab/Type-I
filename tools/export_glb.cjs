// Turn both scenes into ordinary glTF models:   node tools/export_glb.cjs <folder with node_modules/three> [planet|city]
// Needs Playwright with Chromium. The live page draws with custom shaders, which glTF cannot carry,
// so this swaps in standard materials and keeps the geometry.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), THREE_DIR = path.join(process.argv[2], 'node_modules/three'), WHICH = process.argv[3] ? [process.argv[3]] : ['planet', 'city'], PREVIEW = process.argv[4];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };

async function build(which) {
  const THREE = await import('three'), { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'), { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  const root = new THREE.Group(), tex = async (u, srgb) => { const t = await new THREE.TextureLoader().loadAsync(u); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.mimeType = 'image/jpeg'; return t; };
  const std = o => new THREE.MeshStandardMaterial(o), name = (m, n) => { m.name = n; root.add(m); return m; };
  const strip = (g, keep = ['position', 'normal', 'color']) => { g = g.clone(); for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; return g.index ? g : mergeVertices(g, 1e-3); };
  // Repeats become ordinary nodes sharing one mesh, not EXT_mesh_gpu_instancing, which many importers refuse to open.
  const repeat = (g, mat, n, count, at) => { const o = new THREE.Group(), M = new THREE.Matrix4(); for (let k = 0; k < count; k++) { const m = new THREE.Mesh(g, mat); at(k, M); M.decompose(m.position, m.quaternion, m.scale); m.name = `${n} ${k + 1}`; o.add(m); } return name(o, n); };
  // Thousands of tiny ones are cheaper baked into a single mesh.
  const bake = (g, mat, n, count, at) => {
    const v = g.attributes.position.count, P = new Float32Array(v * count * 3), N = new Float32Array(v * count * 3), I = new Uint32Array(g.index.count * count), M = new THREE.Matrix4(), Q = new THREE.Matrix3(), a = new THREE.Vector3();
    for (let k = 0; k < count; k++) { at(k, M); Q.getNormalMatrix(M); for (let i = 0; i < v; i++) { a.fromBufferAttribute(g.attributes.position, i).applyMatrix4(M).toArray(P, (k * v + i) * 3); a.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(Q).normalize().toArray(N, (k * v + i) * 3); } for (let i = 0; i < g.index.count; i++) I[k * g.index.count + i] = g.index.getX(i) + k * v; }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 3)); o.setIndex(new THREE.BufferAttribute(I, 1)); return name(new THREE.Mesh(o, mat), n);
  };
  const smooth = g => { g = g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.morphAttributes = {}; g = mergeVertices(g, 1e-3); g.computeVertexNormals(); return g; };
  const clone = (m, mat, n, baked) => { const at = (k, M) => { m.getMatrixAt(k, M); M.premultiply(m.matrixWorld); }; if (m.isInstancedMesh) return baked ? bake(smooth(m.geometry), mat, n, m.count, at) : repeat(strip(m.geometry), mat, n, m.count, at); const o = new THREE.Mesh(strip(m.geometry), mat); m.matrixWorld.decompose(o.position, o.quaternion, o.scale); return name(o, n); };
  const paint = (g, r, gg, b) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r, gg, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  if (which === 'planet') {
    const P = T1.planet, { ringFrame, RING, BELT } = await import('/src/planet.js');
    // night lights want a warm tint, clouds want an alpha channel
    const draw = async (u, w, f) => { const im = await createImageBitmap(await (await fetch(u)).blob()), c = document.createElement('canvas'); c.width = w; c.height = w / 2; const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, w / 2); const d = x.getImageData(0, 0, w, w / 2); for (let i = 0; i < d.data.length; i += 4) f(d.data, i); x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const glow = await draw('/assets/lights-next.jpg', 4096, (d, i) => { const v = Math.min(1, d[i] / 255 * 1.5); d[i] = 255 * v; d[i + 1] = 205 * v; d[i + 2] = 140 * v; }); glow.userData.mimeType = 'image/jpeg';
    const cloud = await draw('/assets/clouds.jpg', 2048, (d, i) => { d[i + 3] = Math.min(255, d[i] * 1.2); d[i] = d[i + 1] = d[i + 2] = 255; });
    name(new THREE.Mesh(new THREE.SphereGeometry(100, 160, 80), std({ map: await tex('/assets/earth-next.jpg', 1), emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: .8, roughness: .85 })), 'Earth');
    name(new THREE.Mesh(new THREE.SphereGeometry(100.35, 128, 64), std({ map: cloud, transparent: true, roughness: 1, depthWrite: false })), 'Clouds');
    const metal = std({ vertexColors: true, roughness: .5, metalness: .15, side: THREE.DoubleSide }); let i = 0;
    P.scene.updateMatrixWorld(true);
    const parts = P.parts.ring.children.filter(m => m !== P.parts.vault && m.geometry.attributes.color); for (const m of parts) clone(m, metal, m.isInstancedMesh ? `Ring part ${++i}` : 'Ring deck');
    name(new THREE.Mesh(paint(strip(P.parts.vault.geometry), .16, .34, .12), std({ vertexColors: true, roughness: .12, metalness: 0, side: THREE.DoubleSide })), 'Garden gallery');
    name(new THREE.Mesh(new THREE.TorusGeometry(RING - .19, .035, 6, 720).rotateX(Math.PI / 2), std({ color: 0xd8cdb8, metalness: .8, roughness: .3 })), 'Rotor');
    repeat(new THREE.CylinderGeometry(.06, .03, 7.4, 8).rotateX(Math.PI / 2), std({ color: 0xe0dcd2, roughness: .4 }), 'Tethers', 36, (k, M) => M.copy(ringFrame(9 + k * 10, 103.7)));
    const S = P.U.S.value, X = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), S).normalize(), Y = new THREE.Vector3().crossVectors(S, X), B = new THREE.Matrix4().makeBasis(X, Y, S), q = new THREE.Quaternion().setFromRotationMatrix(B), per = 5200, one = new THREE.Vector3(.78, .78, .78), rows = [-.62, 0, .62];
    bake(new THREE.CircleGeometry(.5, 6), std({ color: 0x3a3f6e, roughness: .3, metalness: .4, side: THREE.DoubleSide }), 'Collector belt', per * 3, (i, M) => { const r = i / per | 0, a = (i % per + r % 2 * .5) / per * Math.PI * 2; M.compose(new THREE.Vector3(Math.cos(a) * BELT, rows[r], -Math.sin(a) * BELT), q, one); });
    root.name = 'Type I planet. 1 unit = 63.71 km';
  } else {
    const c = await T1.needCity(), { height } = await import('/src/architecture.js'), { bmat, leaf } = c.materials; c.scene.updateMatrixWorld(true);
    const wall = std({ vertexColors: true, roughness: .5, side: THREE.DoubleSide }), green = std({ color: 0x3d5a22, roughness: .95, side: THREE.DoubleSide }), dark = std({ color: 0x4a6a28, roughness: .8, side: THREE.DoubleSide }), land = std({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }); let i = 0;
    c.scene.traverse(m => {
      if (!m.isMesh || m.geometry.isInstancedBufferGeometry || !m.material.isMeshStandardMaterial) return;
      if (m.material === bmat) { if (m.isInstancedMesh && m.count < 21 && m.frustumCulled === false) return; clone(m, wall, `Building ${++i}`); }
      else if (m.material === leaf) clone(m, green, `Planting ${++i}`, true);
      else if (m.isInstancedMesh) clone(m, dark, `Palms ${++i}`);
      else { const g = strip(m.geometry, ['position', 'normal']), p = g.attributes.position, n = g.attributes.normal, C = new Float32Array(p.count * 3), a = new THREE.Color(); for (let k = 0; k < p.count; k++) { const y = p.getY(k), s = Math.abs(n.getY(k)); a.set(y < .1 ? 0x3a3a2a : y < .55 ? 0xb5a27a : s < .42 && y > 6 ? 0x7d7263 : 0x34501f); a.toArray(C, k * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); name(new THREE.Mesh(g, land), `Land ${++i}`); }
    });
    name(new THREE.Mesh(new THREE.CircleGeometry(2400, 64).rotateX(-Math.PI / 2), std({ color: 0x0b3a4a, roughness: .08, metalness: .1 })), 'Sea');
    root.scale.setScalar(10); root.name = 'Type I city. Metres; +x west, +z north';
  }
  root.updateMatrixWorld(true); let tris = 0; root.traverse(m => { if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  const buf = await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 4096 });
  // hand it over in base64 chunks
  const u8 = new Uint8Array(buf); window.__out = []; for (let k = 0; k < u8.length; k += 3 << 20) { let s = ''; const e = u8.subarray(k, k + (3 << 20)); for (let j = 0; j < e.length; j += 32768) s += String.fromCharCode.apply(null, e.subarray(j, j + 32768)); window.__out.push(btoa(s)); }
  return { bytes: u8.length, triangles: Math.round(tris), chunks: window.__out.length, meshes: root.children.length };
}
async function preview(which) { // read the file back with a stock loader and plain lights
  const THREE = await import('three'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), g = await new GLTFLoader().loadAsync(`/models/type-i-${which}.glb`), s = new THREE.Scene(); s.background = new THREE.Color(which === 'city' ? 0x8fb4d8 : 0x05070b); s.add(g.scene, new THREE.HemisphereLight(0xbcd4ff, 0x445533, which === 'city' ? 1.6 : .15)); const l = new THREE.DirectionalLight(0xfff0dd, 3.2); l.position.set(...(which === 'city' ? [8, 6, 5] : [-6, 3, 7])); s.add(l);
  const r = T1.renderer, c = new THREE.PerspectiveCamera(which === 'city' ? 44 : 34, innerWidth / innerHeight, which === 'city' ? 5 : 1, 60000); if (which === 'city') { c.position.set(140, 270, 1900); c.lookAt(-220, 490, -340); } else { c.position.set(80, 130, 400); c.lookAt(0, 0, 0); } r.toneMapping = THREE.ACESFilmicToneMapping; r.setRenderTarget(null); r.shadowMap.enabled = false; r.render(s, c); document.querySelectorAll('header,main,nav,#tags,.scrim,#load').forEach(e => e.remove()); let n = 0; g.scene.traverse(o => n += o.isMesh ? 1 : 0); return n;
}
(async () => {
  const srv = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const w of WHICH) {
    const pg = await b.newPage({ viewport: { width: 1120, height: 630 } }); pg.on('pageerror', e => console.log('page error', e.message)); pg.on('console', m => m.type() === 'error' && console.log(m.text()));
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.180.0/**', r => r.fulfill({ path: THREE_DIR + new URL(r.request().url()).pathname.replace('/npm/three@0.180.0', ''), contentType: 'text/javascript' }));
    await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html?shot=1&lite=1`); await pg.waitForFunction(() => window.T1?.ready, null, { timeout: 90000 });
    const info = await pg.evaluate(build, w), out = path.join(ROOT, 'models', `type-i-${w}.glb`), fd = fs.openSync(out, 'w'); for (let i = 0; i < info.chunks; i++) fs.writeSync(fd, Buffer.from(await pg.evaluate(i => window.__out[i], i), 'base64')); fs.closeSync(fd);
    console.log(w, info, (fs.statSync(out).size / 1048576).toFixed(1) + ' MB'); console.log('reloaded meshes', await pg.evaluate(preview, w)); if (PREVIEW) await pg.screenshot({ path: `${PREVIEW}/glb-${w}.png`, timeout: 60000 }); await pg.close();
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });

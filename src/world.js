// The volcano coast and the caves behind it: one height function, the terrain and cave meshes, rocks, columns,
// crystals, plants, lamps, lander, beacon. +X is east, +Z is south, lava lies at y = 0.
// Everything walkable is defined here, so physics, the camera and the map all ask this file.
import * as THREE from 'three';
import { SUN, FOG_COLOR, SUN_FOG, makeLavaFall } from './gfx.js';
import { ss, mix, fbm, h2, mkPath, near, at, cave, caveFloor, riverCarve, caveGLSL, RIVER, TUBE_A, TUBE_B, TUBE_X, HALL, CAVERN, SKY, HEART, FLOOR, BRIDGE_Z } from './cave.js';

export const LAVA_Y = 0;
export const START = { x: 185, z: 205 };
export const BEACON = { x: -228, z: -62 };
export const REGION = { coast: '烬潮湾', tube: '萤苔洞', hall: '天窗厅', cavern: '回声厅', pass: '风口道', shelf: '望火台' };
export const MAP = { x0: -295, z0: -275, size: 585 };
const PITS = [[128, 128, 7], [78, 152, 6], [-72, 140, 7], [-135, 152, 8], [150, 108, 7], [-30, 132, 5]];   // small lava pools on the flats
// the two walking routes: clutter stays off them and the guide lamps stand along them
const TRAIL_E = mkPath([[185, 205], [150, 172], [105, 138], [55, 112], [16, 97], [6, 84]]);
const TRAIL_W = mkPath([[-9, 108], [-50, 118], [-110, 128], [-165, 116], [-212, 78], [-226, 20], [-230, -30], [-228, -52], [-226, -96]]);
let seed = 20261127; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------------------------------------------------------------- the ground
const shoreZ = x => 150 + 55 * (1 - Math.exp(-((x / 120) ** 2))) + 45 * Math.exp(-(((x - 185) / 45) ** 2)) + 38 * Math.exp(-(((x + 180) / 42) ** 2)) + (fbm(x * 0.022 + 5, 2.2, 3) - 0.5) * 18;
const cliffZ = x => 70 + 12 * Math.sin(x / 75 + 0.6) + (fbm(x * 0.03 + 5, 9.1, 3) - 0.5) * 12;
const westEdge = z => -196 + 8 * Math.sin(z / 37);

// the land with no caves cut into it
export function base(x, z) {
  const dS = Math.min(shoreZ(x) - z, 262 - x + (fbm(z * 0.02 + 31, 7.7, 3) - 0.5) * 24, x + 258 + (fbm(z * 0.02 + 3, 5.5, 3) - 0.5) * 20);   // metres inland from the lava sea
  let h = 2.3 + 1.9 * ss(46, 58, dS) + 1.5 * ss(96, 108, dS) + (fbm(x * 0.012 + 3.1, z * 0.012 - 1.7) - 0.5) * 2.4 + (fbm(x * 0.06, z * 0.06, 3) - 0.5) * 0.9;
  h = Math.max(h, 1.5);
  h += 13.8 * (1 - ss(-25, 75, z)) * ss(-176, -192, x);                                             // the west shelf climbs northward to the lookout
  h = mix(h, 16.4, 1 - ss(11, 19, Math.hypot(x - BEACON.x, z - BEACON.z)));
  h = mix(h, 3.2, 1 - ss(9, 16, Math.hypot(x - START.x, z - START.z)));                             // landing shelf
  for (const [px, pz, pr] of PITS) { const d = Math.hypot(x - px, z - pz); if (d < pr) h = mix(h, -1.8, 1 - ss(pr * 0.5, pr, d)); }
  h = riverCarve(h, x, z);
  h = mix(-5.0, h, ss(-12, 12, dS));
  // the mountain: behind the cliff line, east of the west shelf, and closing the shelf off in the north
  const cz = cliffZ(x), m = Math.max(Math.min(ss(0, 16, cz - z), ss(0, 14, x - westEdge(z))), ss(0, 14, -118 + (fbm(x * 0.04 + 9, 3.3, 3) - 0.5) * 8 - z)) * ss(0, 30, 322 - Math.abs(x)) * ss(0, 30, z + 334);
  if (m > 0) h = mix(h, 44 + (fbm(x * 0.02 + 7, z * 0.02 + 1) - 0.5) * 24 + 26 * ss(0, 130, cz - z) + 95 * Math.exp(-(((x - 50) ** 2 + (z + 300) ** 2) / 13225)), m);
  return h;
}
export function height(x, z) { const b = base(x, z), c = cave(x, z); return c.rise > 1e8 ? b : Math.min(b, caveFloor(x, z) + c.rise); }
export function slope(x, z) { const e = 0.6; return { gx: (height(x + e, z) - height(x - e, z)) / (2 * e), gz: (height(x, z + e) - height(x, z - e)) / (2 * e) }; }
// y of the cave roof over a point; Infinity under the open sky
export function roofAt(x, z) { const c = cave(x, z); if (c.q < -2) return Infinity; const r = c.roof; return base(x, z) > r && Math.hypot(x - SKY.x, z - SKY.z) > SKY.r ? r : Infinity; }
export function regionAt(x, z) { const c = cave(x, z), id = c.id, q = c.q, r = c.roof; if (q > 0 && base(x, z) > r) return ['tube', 'tube', 'hall', 'cavern', 'pass'][id]; return x < -190 && z < 62 ? 'shelf' : 'coast'; }
// colour of a point on the map
export function mapColor(x, z) {
  const b = base(x, z), c = cave(x, z), q = c.q, roof = c.roof, rise = c.rise, h = rise > 1e8 ? b : Math.min(b, caveFloor(x, z) + rise);
  if (q > 0 && b > roof) return h < 0.15 ? [238, 112, 40] : [178, 126, 100];
  if (h < 0.15) return b < -3 ? [150, 52, 24] : [208, 86, 30];
  if (b > 24) { const k = Math.min(1, (b - 24) / 90); return [62 - 22 * k, 36 - 12 * k, 32 - 10 * k]; }
  const k = Math.min(1, h / 18); return [112 + 46 * k, 74 + 32 * k, 60 + 26 * k];
}
// where a tunnel goes under the rock, and which way is in: the shaders fade the cave light in from there
function mouth(path, from, dir) { for (let s = from, i = 0; i < 400; i++, s += dir * 0.5) { const p = at(path, s), r = cave(p.x, p.z).roof; if (base(p.x, p.z) > r) return { x: p.x, z: p.z, dx: p.dx * dir, dz: p.dz * dir }; } throw new Error('tunnel never goes under the rock'); }
export const MOUTHS = { a: mouth(TUBE_A, 0, 1), x: mouth(TUBE_X, TUBE_X.len, -1) };
export const caveShader = () => caveGLSL(MOUTHS);

export const platforms = [];   // { x, z, r, top }   things you can stand on
export const colliders = [];   // { x, z, r }        solid things you walk around
export const crystals = [];    // { x, y, z, mesh, taken, region }

// highest surface under a point for something whose feet are at y
export function groundAt(x, z, y) {
  let h = height(x, z);
  for (const p of platforms) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz < p.r * p.r && y >= p.top - 0.45 && p.top > h) h = p.top; }
  return h;
}

function fogTint(dir) { return FOG_COLOR.clone().lerp(SUN_FOG, Math.pow(Math.max(dir.dot(SUN), 0), 5) * 0.85); }

// a square-celled sheet: yOf gives the height of each vertex, keep (optional) says which vertices matter, flip turns it to face down
function sheet(x0, z0, nx, nz, cell, yOf, keep, flip) {
  const vx = nx + 1, vz = nz + 1, pos = new Float32Array(vx * vz * 3), uv = new Float32Array(vx * vz * 2), ok = keep ? new Uint8Array(vx * vz) : null;
  for (let j = 0, k = 0; j < vz; j++) for (let i = 0; i < vx; i++, k++) { const x = x0 + i * cell, z = z0 + j * cell; pos[k * 3] = x; pos[k * 3 + 1] = yOf(x, z, k); pos[k * 3 + 2] = z; uv[k * 2] = x / 3.4; uv[k * 2 + 1] = z / 3.4; if (ok) ok[k] = keep(k) ? 1 : 0; }
  const idx = new Uint32Array(nx * nz * 6); let n = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * vx + i, b = a + 1, c = a + vx, d = c + 1; if (ok && !(ok[a] | ok[b] | ok[c] | ok[d])) continue;
    if (flip) { idx[n++] = a; idx[n++] = b; idx[n++] = c; idx[n++] = b; idx[n++] = d; idx[n++] = c; } else { idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx.slice(0, n), 1)); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- build
export function buildWorld(scene, grit) {
  const anim = [];
  const C = hex => new THREE.Color(hex);
  const shadow = m => { m.castShadow = true; m.receiveShadow = true; return m; };
  const CELL = 1.25, X0 = -340, NT = 544;
  const ground = o => new THREE.MeshStandardMaterial({ vertexColors: true, map: grit.color, normalMap: grit.normal, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.97, ...o });
  const basalt = C('#5e3d36');

  // terrain: the carved land, coloured by height, steepness and whether it is under a roof
  { const V = (NT + 1) * (NT + 1), inside = new Uint8Array(V);
    const g = sheet(X0, X0, NT, NT, CELL, (x, z, k) => { const b = base(x, z), c = cave(x, z); if (c.rise > 1e8) return b; if (c.q > -1.5 && b > c.roof) inside[k] = 1; return Math.min(b, caveFloor(x, z) + c.rise); });
    const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(V * 3), c = new THREE.Color();
    const ash = C('#a9735b'), patch = C('#d6a07c'), rock = C('#7a4a3b'), scorch = C('#3a221d'), glow = C('#ff6a1e'), top = C('#96685a'), strata = C('#553029'), high = C('#8d5f51');
    for (let i = 0; i < V; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 1 - n.getY(i);
      c.copy(ash).lerp(patch, ss(0.545, 0.575, fbm(x * 0.055 + 40, z * 0.055 + 11, 3)) * 0.85);
      c.lerp(top, ss(9, 13, y) * 0.6);
      c.lerp(rock, ss(0.14, 0.34, s));
      c.lerp(strata, ss(0.35, 0.6, s) * (0.5 + 0.5 * Math.sin(y * 0.9 + fbm(x * 0.03, z * 0.03, 2) * 9)) * 0.45);     // bands across the cliffs
      c.lerp(high, ss(30, 60, y) * 0.5);
      if (inside[i]) c.lerp(basalt, 0.55);
      c.lerp(scorch, (1 - ss(0.3, 2.4, y)) * 0.9);
      const k = (1 - ss(-0.2, 1.1, y)) * 0.55; c.r += glow.r * k; c.g += glow.g * k; c.b += glow.b * k;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = shadow(new THREE.Mesh(g, ground())); m.frustumCulled = false; scene.add(m); }

  // the caves' roof (faces down) and the mountainside above them (the land as it was before carving).
  // Both are cut, per pixel, along the line where the mountainside meets the roof: that line is the outline of each mouth.
  { const cx0 = -250, cz0 = -266.25, nx = 254, nz = 298, V = (nx + 1) * (nz + 1);
    const B = new Float32Array(V), Rf = new Float32Array(V), Qs = new Float32Array(V), Hs = new Float32Array(V);
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) { const x = cx0 + i * CELL, z = cz0 + j * CELL, b = base(x, z), c = cave(x, z); B[k] = b; Qs[k] = c.q; Rf[k] = c.roof; Hs[k] = c.rise > 1e8 ? b : Math.min(b, caveFloor(x, z) + c.rise); }
    const hole = (x, z) => 0.5 + (Math.hypot(x - SKY.x, z - SKY.z) - SKY.r) / 40;   // gentle ramps, so the cut line is not clamped to the grid
    const paint = (g, alphaOf, colOf) => { const p = g.attributes.position, col = new Float32Array(V * 4), c = new THREE.Color();
      for (let k = 0; k < V; k++) { colOf(c, p.getX(k), p.getY(k), p.getZ(k)); col[k * 4] = c.r; col[k * 4 + 1] = c.g; col[k * 4 + 2] = c.b; col[k * 4 + 3] = Math.min(1, Math.max(0, Math.min(alphaOf(k), hole(p.getX(k), p.getZ(k))))); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 4)); };
    const roofG = sheet(cx0, cz0, nx, nz, CELL, (x, z, k) => Qs[k] > -13 ? Rf[k] : 0, k => Qs[k] > -3.5, true);
    const dark = C('#4a2f2a'), warm = C('#6b4439');
    paint(roofG, k => 0.5 + (B[k] - Rf[k]) / 80, (c, x, y, z) => { c.copy(basalt).lerp(dark, fbm(x * 0.07 + 3, z * 0.07, 3)).lerp(warm, ss(0.5, 0.62, fbm(x * 0.2, z * 0.2 + 9, 2)) * 0.5); });
    const roof = new THREE.Mesh(roofG, ground({ alphaTest: 0.5 })); roof.receiveShadow = true; roof.frustumCulled = false; scene.add(roof);
    const capG = sheet(cx0, cz0, nx, nz, CELL, (x, z, k) => B[k], k => Qs[k] > -9, false);
    const rock = C('#7a4a3b'), high = C('#8d5f51'), strata = C('#553029');
    paint(capG, k => 0.5 + Math.min(B[k] - Rf[k], (B[k] - Hs[k] - 0.04) * 4) / 80, (c, x, y, z) => { c.copy(rock).lerp(strata, (0.5 + 0.5 * Math.sin(y * 0.9 + fbm(x * 0.03, z * 0.03, 2) * 9)) * 0.45).lerp(high, ss(30, 60, y) * 0.5); });
    const cap = new THREE.Mesh(capG, ground({ alphaTest: 0.5, shadowSide: THREE.DoubleSide })); cap.castShadow = true; cap.frustumCulled = false; scene.add(cap); }

  // low-poly rock, jittered by position so shared corners stay together
  const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.5 * h2(Math.round(x * 97), Math.round(y * 89 + z * 83)); p.setXYZ(i, x * k, y * k * 0.8, z * k); }
    g.computeVertexNormals(); return g; })();
  const rockMat = new THREE.MeshStandardMaterial({ color: C('#7b4b3d'), roughness: 0.95, flatShading: true });
  const colMat = new THREE.MeshStandardMaterial({ color: C('#6e4337'), roughness: 0.93, flatShading: true });
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const clearOf = (x, z) => Math.hypot(x - START.x, z - START.z) > 11 && near(TRAIL_E, x, z).d > 3.4 && near(TRAIL_W, x, z).d > 3.4 && near(RIVER, x, z).d > 9.5;
  // points on the banks just inside the cave walls: [x, z] about `off` metres in from the wall line
  const wallPoint = (off) => { const k = rnd(), part = k < 0.2 ? 0 : k < 0.36 ? 1 : k < 0.5 ? 2 : k < 0.82 ? 3 : 4; let x, z;
    if (part === 2 || part === 3) { const e = part === 2 ? HALL : CAVERN, a = rnd() * 6.2832, f = 1 - off / Math.hypot(e.a * Math.cos(a), e.b * Math.sin(a)); x = e.x + e.a * Math.cos(a) * f; z = e.z + e.b * Math.sin(a) * f; }
    else { const path = [TUBE_A, TUBE_B, null, null, TUBE_X][part], hw = [12, 11, 0, 0, 7.5][part], p = at(path, rnd() * path.len), sd = rnd() < 0.5 ? 1 : -1; x = p.x - p.dz * sd * (hw - off); z = p.z + p.dx * sd * (hw - off); }
    return [x, z]; };
  const underRoof = (x, z) => roofAt(x, z) < 1e8;

  // scattered rocks: over the coast and the shelf, and along the cave walls
  { const list = [];
    for (let i = 0; i < 3200 && list.length < 900; i++) { const x = -262 + rnd() * 528, z = -122 + rnd() * 374, h = height(x, z); if (h < 0.9 || h > 26 || !clearOf(x, z)) continue;
      const big = rnd() < 0.15, s = big ? 1.3 + rnd() * 2.1 : 0.22 + rnd() * 0.7; list.push({ x, z, h, s }); if (s > 1.0) colliders.push({ x, z, r: s * 0.82 }); }
    for (let i = 0; i < 900 && list.length < 1250; i++) { const [x, z] = wallPoint(0.3 + rnd() * 1.9), h = height(x, z); if (h < 1.0 || !underRoof(x, z)) continue;      // small, up on the banks, never in the way
      list.push({ x, z, h, s: 0.2 + rnd() * 0.6 }); }
    const im = new THREE.InstancedMesh(rockGeo, rockMat, list.length);
    list.forEach((r, i) => { E.set(rnd() * 0.6, rnd() * 6.3, rnd() * 0.6); Q.setFromEuler(E); M4.compose(V.set(r.x, r.h + r.s * 0.18, r.z), Q, S.set(r.s * (0.8 + rnd() * 0.5), r.s * (0.7 + rnd() * 0.5), r.s * (0.8 + rnd() * 0.5))); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; scene.add(shadow(im)); }

  // basalt spires in clusters
  { const g = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0), list = [];
    for (const [cx, cz, n, R] of [[150, 186, 6, 9], [118, 112, 6, 9], [62, 136, 5, 8], [30, 120, 5, 7], [-40, 110, 6, 9], [-95, 112, 6, 9], [-150, 136, 7, 10], [-205, 150, 6, 9], [-236, 62, 5, 8], [-242, -18, 5, 8], [212, 150, 6, 9], [232, 192, 5, 8], [-60, 160, 5, 8], [86, 96, 5, 8], [-212, -88, 5, 7]]) {
      for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = rnd() * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = height(x, z); if (h < 0.8 || h > 24 || !clearOf(x, z)) continue;
        const r = 0.8 + rnd() * 1.5, H = 4 + rnd() * 10; list.push({ x, z, h, r, H }); colliders.push({ x, z, r: r * 0.8 }); } }
    const im = new THREE.InstancedMesh(g, colMat, list.length);
    list.forEach((s, i) => { E.set((rnd() - 0.5) * 0.22, rnd() * 6.3, (rnd() - 0.5) * 0.22); Q.setFromEuler(E); M4.compose(V.set(s.x, s.h - 0.6, s.z), Q, S.set(s.r, s.H, s.r)); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; scene.add(shadow(im)); }

  // hexagonal columns: stepping stones, low stacks that carry crystals, tall stacks in the lakes and the sea, the organ
  const marks = {};   // named spots on top of columns, for crystals
  { const g = new THREE.CylinderGeometry(1, 1.07, 1, 6, 1).translate(0, -0.5, 0), list = [];
    const put = (x, z, r, top, stand = true) => { list.push({ x, z, r, top }); if (stand) platforms.push({ x, z, r: r * 0.92, top }); else colliders.push({ x, z, r: r * 0.9 }); };
    // a row of stepping columns over the lava between two shores (the ends are found by walking out until the ground drops away)
    const chain = (ax, az, bx, bz, r = 1.6, zig = 0.8) => { const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, hA = height(ax, az), hB = height(bx, bz); let s0 = 0, s1 = L;
      while (s0 < L && height(ax + ux * s0, az + uz * s0) > hA - 0.35) s0 += 0.2; while (s1 > 0 && height(ax + ux * s1, az + uz * s1) > hB - 0.35) s1 -= 0.2;
      const a = s0 + r * 0.55, b = s1 - r * 0.55, n = Math.max(2, Math.ceil((b - a) / (r * 1.86)) + 1), out = [];
      for (let i = 0; i < n; i++) { const f = i / (n - 1), s = mix(a, b, f), side = (i % 2 ? 1 : -1) * zig * (i === 0 || i === n - 1 ? 0 : 1), x = ax + ux * s - uz * side, z = az + uz * s + ux * side;
        put(x, z, r, mix(hA, hB, f) - 0.15 + (i % 2 ? 0.12 : -0.05)); out.push([x, z]); }
      return out; };
    // the causeway over the river on the coast, and the rest
    marks.causeway = chain(-12, 108, 16, 108, 1.5, 0.25)[3];
    marks.tube = chain(-13.5, 24.7, -1.0, 23.4, 1.3, 0)[1];                                            // inside the first tunnel, where the channel changes sides
    chain(0.5, -61, 9.5, -60.6, 1.35, 0);                                                            // to the island under the skylight
    const c1 = chain(-106, -139.5, HEART.x, HEART.z + 9, 1.6, 0.8); marks.lake = c1[Math.floor(c1.length / 2)];   // south ledge to the heart island
    chain(HEART.x - 9, HEART.z, -137, -191.5, 1.6, 0.7); chain(-137, -191.5, -162, -192.3, 1.6, 0.7);  // heart island to the rest islet to the west ledge
    for (const [x, z, r] of [[128, 128, 1.7], [-135, 152, 1.8], [36, -66, 2.0], [-62, -214, 2.4], [-140, -224, 2.3], [48, 178, 2.2]]) put(x, z, r, 0.8);   // low stacks: a jump or a skiff ride away
    // the gate of columns either side of the cave mouth
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const x = sx * (15 + rnd() * 7), z = 84 + rnd() * 9; if (height(x, z) > 1.2 && height(x, z) < 12) put(x, z, 0.9 + rnd() * 0.9, height(x, z) + 4 + rnd() * 9, false); }
    // the organ: a fan of tall columns on the north side of the heart island
    for (let i = 0; i < 15; i++) { const a = mix(3.45, 6.0, i / 14), mid = 1 - Math.abs(i - 7) / 7, d = 8.2 + rnd() * 2.6, x = HEART.x + Math.cos(a) * d, z = HEART.z + Math.sin(a) * d * 0.9; put(x, z, 1.2 + rnd() * 0.8 + mid * 0.5, 3.4 + 6 + mid * 15 + rnd() * 4, false); }
    // tall stacks standing in the cavern lake and the hall pool
    for (let i = 0; i < 150 && list.length < 96; i++) { const a = rnd() * 6.283, f = Math.sqrt(rnd()) * 0.95, x = CAVERN.x + Math.cos(a) * CAVERN.a * f, z = CAVERN.z + Math.sin(a) * CAVERN.b * f; if (height(x, z) > -1.5) continue;
      if (platforms.some(p => Math.hypot(p.x - x, p.z - z) < 6.5) || Math.hypot(x + 80, z + 164) < 9) continue; put(x, z, 1.3 + rnd() * 1.6, 3 + rnd() * 13, false); }
    for (const [x, z] of [[30, -48], [38, -56], [27, -74], [34, -77]]) put(x, z, 1.2 + rnd(), 3 + rnd() * 7, false);
    // sea stacks off the coast
    for (let i = 0; i < 400 && list.length < 150; i++) { const x = -330 + rnd() * 660, z = 120 + rnd() * 210; if (base(x, z) > -4.2 || Math.hypot(x - 48, z - 178) < 9) continue; put(x, z, 1.5 + rnd() * 3, 2 + rnd() * 13, false); }
    const im = new THREE.InstancedMesh(g, colMat, list.length);
    list.forEach((c, i) => { Q.setFromEuler(E.set(0, rnd() * 1.05, 0)); M4.compose(V.set(c.x, c.top, c.z), Q, S.set(c.r, c.top + 6, c.r)); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; scene.add(shadow(im)); }

  // columns hanging from the cave roofs, in clusters
  { const g = new THREE.CylinderGeometry(1, 0.55, 1, 6, 1).translate(0, -0.5, 0), list = [];
    const hang = (cx, cz, n, R, maxL) => { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = rnd() * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, top = roofAt(x, z); if (top > 1e8) continue;
      const L = Math.min(maxL, top - FLOOR - 8.5) * (0.35 + rnd() * 0.65); if (L > 0.8) list.push({ x, z, top, L, r: 0.5 + rnd() * 0.9 }); } };
    for (let k = 0; k < 30; k++) { const a = rnd() * 6.283, f = Math.sqrt(rnd()) * 0.86; hang(CAVERN.x + Math.cos(a) * CAVERN.a * f, CAVERN.z + Math.sin(a) * CAVERN.b * f, 5 + Math.floor(rnd() * 5), 3.2, 13); }
    for (let k = 0; k < 7; k++) { const a = rnd() * 6.283, f = 0.45 + rnd() * 0.4, x = HALL.x + Math.cos(a) * HALL.a * f, z = HALL.z + Math.sin(a) * HALL.b * f; if (Math.hypot(x - SKY.x, z - SKY.z) > 12) hang(x, z, 4 + Math.floor(rnd() * 4), 2.4, 7); }
    for (const path of [TUBE_A, TUBE_B, TUBE_X]) for (let s = 30; s < path.len - 8; s += 17 + rnd() * 12) { const p = at(path, s); hang(p.x + (rnd() - 0.5) * 6, p.z + (rnd() - 0.5) * 6, 4, 1.8, 2.2); }
    const im = new THREE.InstancedMesh(g, colMat, list.length);
    list.forEach((c, i) => { Q.setFromEuler(E.set((rnd() - 0.5) * 0.08, rnd() * 1.05, (rnd() - 0.5) * 0.08)); M4.compose(V.set(c.x, c.top + 0.7, c.z), Q, S.set(c.r, c.L + 0.7, c.r)); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; scene.add(im); }

  // rock arches: over the east trail, on the west headland, on the way up to the shelf
  for (const [x, z, ry] of [[105, 138, 0.927], [-182, 218, 0.4], [-216, 56, 0.25]]) {
    const a = shadow(new THREE.Mesh(new THREE.TorusGeometry(6.2, 1.5, 5, 9, Math.PI), colMat));
    a.position.set(x, height(x, z) - 0.8, z); a.rotation.y = ry; a.scale.set(1, 1.15, 1.25); scene.add(a);
    for (const s of [-1, 1]) colliders.push({ x: x + Math.cos(ry) * 6.2 * s, z: z - Math.sin(ry) * 6.2 * s, r: 1.7 });
  }

  // crystals to collect
  { const g = new THREE.OctahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ color: C('#ffd98a'), emissive: C('#ff8a2c'), emissiveIntensity: 2.4, roughness: 0.25, flatShading: true });
    const halo = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,200,120,0.9)'); gr.addColorStop(0.4, 'rgba(255,150,60,0.28)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
    const hm = new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 });
    const px = at(TUBE_X, 62);
    const spots = [[176, 190], [128, 150], [128, 128], marks.causeway, [-3.9, BRIDGE_Z], [92, 102], [48, 178],                       // east coast, the river, the bay
      [-95, 150], [-182, 218], [-135, 152],                                                                                          // west coast
      [5, 60], marks.tube, [-19, 5], [SKY.x, SKY.z], [36, -66], [-9, -66], [-55.1, -110.5],                                           // first tunnel, hall, second tunnel
      [-150.6, -149.7], marks.lake, [HEART.x + 1, HEART.z + 4], [-137, -191.5], [-62, -214], [-140, -224],                            // cavern
      [px.x, px.z], [-240, -40], [-224, 30]];                                                                                        // exit tunnel, shelf
    for (const [x, z] of spots) { const y = groundAt(x, z, 99) + 1.0, grp = new THREE.Group();
      const m = new THREE.Mesh(g, mat); m.scale.set(0.3, 0.55, 0.3); m.castShadow = true; grp.add(m);
      const sp = new THREE.Sprite(hm); sp.scale.set(2.6, 2.6, 1); grp.add(sp);
      grp.position.set(x, y, z); scene.add(grp); crystals.push({ x, y, z, mesh: grp, taken: false, ph: rnd() * 6, region: regionAt(x, z) }); }
    anim.push(t => { for (const c of crystals) if (!c.taken) { c.mesh.rotation.y = t * 1.2 + c.ph; c.mesh.position.y = c.y + Math.sin(t * 1.7 + c.ph) * 0.12; } }); }

  // glowing teal things: lantern reeds in clumps, moss on the cave walls, guide lamps along the trails
  const teal = new THREE.MeshStandardMaterial({ color: C('#bfffe6'), emissive: C('#49f0c0'), emissiveIntensity: 2.2, roughness: 0.4 });
  { const sg = new THREE.CylinderGeometry(0.018, 0.03, 1, 5).translate(0, 0.5, 0), bg = new THREE.SphereGeometry(0.1, 8, 6), list = [];
    const clump = (cx, cz, n) => { for (let i = 0; i < n; i++) { const x = cx + (rnd() - 0.5) * 3.4, z = cz + (rnd() - 0.5) * 3.4, h = height(x, z); if (h > 1.2) list.push({ x, z, h, H: 0.55 + rnd() * 0.95, a: rnd() * 6.3, lean: rnd() * 0.22 }); } };
    for (let k = 0; k < 150; k++) { const cx = -262 + rnd() * 528, cz = -122 + rnd() * 374, h = height(cx, cz); if (h < 1.6 || h > 22 || !clearOf(cx, cz)) continue; clump(cx, cz, 4 + Math.floor(rnd() * 6)); }
    for (let k = 0; k < 60; k++) { const [x, z] = wallPoint(2.5 + rnd() * 4); if (height(x, z) > 1.6 && underRoof(x, z)) clump(x, z, 3 + Math.floor(rnd() * 5)); }
    for (let i = 0; i < 9; i++) clump(SKY.x + Math.cos(i * 0.7) * (2 + (i % 3) * 1.6), SKY.z + Math.sin(i * 0.7) * (2 + (i % 3) * 1.6), 4);   // a garden under the skylight
    const stalks = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: C('#5b4a3e'), roughness: 0.9 }), list.length), bulbs = new THREE.InstancedMesh(bg, teal, list.length);
    list.forEach((r, i) => { Q.setFromEuler(E.set(Math.cos(r.a) * r.lean, 0, Math.sin(r.a) * r.lean)); M4.compose(V.set(r.x, r.h - 0.05, r.z), Q, S.set(1, r.H, 1)); stalks.setMatrixAt(i, M4);
      const tip = new THREE.Vector3(0, r.H, 0).applyQuaternion(Q); M4.compose(V.set(r.x + tip.x, r.h - 0.05 + tip.y, r.z + tip.z), Q, S.set(1, 1.25, 1)); bulbs.setMatrixAt(i, M4); });
    stalks.castShadow = true; stalks.frustumCulled = bulbs.frustumCulled = false; scene.add(stalks, bulbs); }
  { const g = new THREE.SphereGeometry(1, 6, 5), list = [];
    for (let k = 0; k < 420; k++) { const dry = rnd() < 0.3, [cx, cz] = dry ? (() => { const p = at(TUBE_X, 6 + rnd() * (TUBE_X.len - 22)), sd = rnd() < 0.5 ? 1 : -1, o = 7.5 - (0.3 + rnd() * 2.8); return [p.x - p.dz * sd * o, p.z + p.dx * sd * o]; })() : wallPoint(0.3 + rnd() * 2.6);
      if (!underRoof(cx, cz)) continue;
      for (let i = 0, n = 4 + Math.floor(rnd() * 9); i < n; i++) { const x = cx + (rnd() - 0.5) * 1.6, z = cz + (rnd() - 0.5) * 1.6, h = height(x, z); if (h > 0.6) list.push({ x, z, h, s: 0.05 + rnd() * 0.09 }); } }
    const im = new THREE.InstancedMesh(g, teal, list.length);
    list.forEach((d, i) => { M4.compose(V.set(d.x, d.h + d.s * 0.4, d.z), Q.identity(), S.set(d.s, d.s * 0.7, d.s)); im.setMatrixAt(i, M4); });
    im.frustumCulled = false; scene.add(im); }
  { const pg = new THREE.CylinderGeometry(0.05, 0.08, 3.1, 6).translate(0, 1.55, 0), lg = new THREE.SphereGeometry(0.2, 10, 8), list = [];
    const along = (path, from, to, gap, off) => { for (let s = from, i = 0; s < to; s += gap, i++) { const p = at(path, s), sd = i % 2 ? 1 : -1, x = p.x - p.dz * sd * off, z = p.z + p.dx * sd * off, h = height(x, z); if (h > 1.4) { list.push({ x, z, h }); colliders.push({ x, z, r: 0.3 }); } } };
    along(TRAIL_E, 16, TRAIL_E.len, 27, 2.6); along(TRAIL_W, 6, TRAIL_W.len, 30, 2.6); along(TUBE_X, 14, TUBE_X.len - 4, 21, 3.2);
    const poles = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: C('#3a3f47'), roughness: 0.6 }), list.length), lamps = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({ color: C('#d8fff0'), emissive: C('#49f0c0'), emissiveIntensity: 3.2, roughness: 0.4 }), list.length);
    list.forEach((d, i) => { M4.compose(V.set(d.x, d.h - 0.1, d.z), Q.identity(), S.set(1, 1, 1)); poles.setMatrixAt(i, M4); M4.compose(V.set(d.x, d.h + 3.1, d.z), Q, S); lamps.setMatrixAt(i, M4); });
    poles.castShadow = true; poles.frustumCulled = lamps.frustumCulled = false; scene.add(poles, lamps); }

  // fumaroles: small vents with drifting smoke
  { const smoke = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,225,200,0.5)'); gr.addColorStop(1, 'rgba(255,200,170,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
    const vg = new THREE.CylinderGeometry(0.45, 0.95, 0.55, 7, 1, true), vm = new THREE.MeshStandardMaterial({ color: C('#4a2c25'), roughness: 1, flatShading: true, side: THREE.DoubleSide });
    const puffs = [];
    for (const [x, z] of [[100, 104], [84, 110], [112, 96], [160, 150], [40, 136], [-60, 106], [-120, 112], [-190, 120], [-240, 30], [-212, -30], [215, 170], [-8, -52]]) { const h = height(x, z); if (h < 1 || h > 20) continue;
      const v = shadow(new THREE.Mesh(vg, vm)); v.position.set(x, h + 0.2, z); scene.add(v); colliders.push({ x, z, r: 0.8 });
      for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, depthWrite: false, transparent: true })); scene.add(s); puffs.push({ s, x, z, h, ph: i / 6 + rnd() * 0.1 }); } }
    // the plume over the great volcano
    const big = []; for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, depthWrite: false, transparent: true, color: C('#ffb38a') })); scene.add(s); big.push({ s, ph: i / 9 }); }
    const py = base(50, -300);
    anim.push(t => { for (const p of puffs) { const k = (t * 0.11 + p.ph) % 1; p.s.position.set(p.x + k * k * 3.5, p.h + 0.5 + k * 9, p.z - k * 1.2); const sc = 0.9 + k * 5.5; p.s.scale.set(sc, sc, 1); p.s.material.opacity = Math.sin(k * Math.PI) * 0.55; }
      for (const p of big) { const k = (t * 0.012 + p.ph) % 1; p.s.position.set(50 + k * 90, py + 6 + k * 150, -300 - k * 50); const sc = 50 + k * 190; p.s.scale.set(sc, sc, 1); p.s.material.opacity = Math.sin(k * Math.PI) * 0.5; } }); }

  // the lander: a seed-pod capsule on three legs, with a lit porthole
  { const pod = new THREE.Group(), px = START.x + 8, pz = START.z + 7, y0 = height(px, pz);
    const shell = shadow(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.9, 0.15], [1.45, 0.9], [1.55, 1.9], [1.25, 3.0], [0.7, 3.8], [0, 4.15]].map(p => new THREE.Vector2(p[0], p[1])), 20), new THREE.MeshStandardMaterial({ color: C('#d2d8c6'), roughness: 0.55 })));
    shell.position.y = 0.9; pod.add(shell);
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.09, 8, 28), new THREE.MeshStandardMaterial({ color: C('#c4622d'), roughness: 0.6 })); band.rotation.x = Math.PI / 2; band.position.y = 2.75; pod.add(band);
    const port = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshStandardMaterial({ color: C('#fff0c0'), emissive: C('#ffc45a'), emissiveIntensity: 2.2 })); port.position.set(-1.5, 2.55, 0); port.rotation.y = -Math.PI / 2; pod.add(port);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5, leg = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.9, 6), new THREE.MeshStandardMaterial({ color: C('#3a3f47'), roughness: 0.6 })));
      leg.position.set(Math.cos(a) * 1.35, 0.75, Math.sin(a) * 1.35); leg.rotation.z = -Math.cos(a) * 0.5; leg.rotation.x = Math.sin(a) * 0.5; pod.add(leg); }
    pod.position.set(px, y0, pz); scene.add(pod); colliders.push({ x: px, z: pz, r: 2.0 }); }

  // the beacon on the lookout: lights up when enough crystals are home
  const beacon = { lit: false, gold: false };
  { const g = new THREE.Group(), x = BEACON.x, z = BEACON.z, y = height(x, z), dark = new THREE.MeshStandardMaterial({ color: C('#3a3f47'), roughness: 0.6 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283, leg = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6), dark)); leg.position.set(Math.cos(a) * 0.9, 2.4, Math.sin(a) * 0.9); leg.rotation.z = Math.cos(a) * 0.34; leg.rotation.x = -Math.sin(a) * 0.34; g.add(leg); }
    const mast = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 8), dark)); mast.position.y = 5.6; g.add(mast);
    beacon.mat = new THREE.MeshStandardMaterial({ color: C('#6b5a50'), emissive: C('#7dffd0'), emissiveIntensity: 0, roughness: 0.4 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), beacon.mat); lamp.position.y = 7.0; g.add(lamp);
    beacon.light = new THREE.PointLight(0x7dffd0, 0, 70, 1.6); beacon.light.position.y = 7; g.add(beacon.light);
    beacon.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 400, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 1.6), transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beacon.beam.position.y = 207; g.add(beacon.beam);
    g.position.set(x, y - 0.2, z); scene.add(g); colliders.push({ x, z, r: 1.3 }); beacon.pos = new THREE.Vector3(x, y + 7, z); }
  anim.push(t => { if (beacon.lit) { const k = 4 + Math.sin(t * 3) * 1.5; beacon.mat.emissiveIntensity = k; beacon.light.intensity = k * 40; beacon.beam.material.opacity = 0.22 + 0.05 * Math.sin(t * 2);
    if (beacon.gold) { beacon.mat.emissive.setRGB(1, 0.75, 0.3); beacon.light.color.setRGB(1, 0.78, 0.4); beacon.beam.material.color.setRGB(2.4, 1.5, 0.5); } } });

  // lava falling into the hall pool and into the cavern lake
  { const falls = [[42.6, 8.5, -62, -Math.PI / 2, 8, 19], [-104, 12, -245.6, 0, 13, 26]].map(([x, y, z, ry, w, h]) => { const f = makeLavaFall(w, h); f.position.set(x, y, z); f.rotation.y = ry; scene.add(f); return f; });
    anim.push(t => { for (const f of falls) f.material.uniforms.uTime.value = t; }); }

  // the light that comes down the hole in the hall roof: a slanted shaft, dust in it, and a warm pool of light below
  { const H = 26, g = new THREE.CylinderGeometry(SKY.r - 0.6, SKY.r + 2.2, H, 28, 1, true), col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) { const k = g.attributes.position.getY(i) > 0 ? 1 : 0.12; col[i * 3] = 1.5 * k; col[i * 3 + 1] = 0.82 * k; col[i * 3 + 2] = 0.42 * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const shaft = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.13, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    shaft.position.set(SKY.x, 2 + H / 2, SKY.z); scene.add(shaft);
    const n = 150, pp = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * (SKY.r + 0.5); pp[i * 3] = Math.cos(a) * d; pp[i * 3 + 1] = rnd() * 20; pp[i * 3 + 2] = Math.sin(a) * d; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: new THREE.Color(2.2, 1.5, 0.9), size: 0.09, transparent: true, opacity: 0.8, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); dust.position.set(SKY.x, 3, SKY.z); scene.add(dust);
    const pl = new THREE.PointLight(0xffc890, 260, 34, 1.5); pl.position.set(SKY.x, 11, SKY.z); scene.add(pl);
    anim.push(t => { dust.rotation.y = t * 0.05; dust.position.y = 3 + Math.sin(t * 0.3) * 0.6; }); }

  // far volcano cones: unlit silhouettes already tinted by the haze in their direction
  { const prof = [[1, 0], [0.74, 0.2], [0.5, 0.46], [0.33, 0.72], [0.22, 0.93], [0.17, 1], [0.1, 0.9]].map(p => new THREE.Vector2(p[0], p[1]));
    for (const [a, d, r, H] of [[1.9, 760, 230, 150], [2.4, 980, 330, 210], [1.2, 1050, 300, 170], [0.6, 860, 210, 105], [2.9, 820, 240, 120], [3.5, 900, 280, 160], [5.9, 940, 300, 180], [0.1, 800, 220, 115], [4.3, 1100, 320, 165]]) {
      const g = new THREE.LatheGeometry(prof, 16), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.84 + 0.36 * h2(Math.round(p.getX(i) * 31 + a * 100), Math.round(p.getZ(i) * 37 + p.getY(i) * 11)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      const dir = new THREE.Vector3(Math.cos(a), 0.05, Math.sin(a)).normalize(), col = fogTint(dir).multiplyScalar(d > 900 ? 0.8 : 0.62);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.position.set(Math.cos(a) * d, -4, Math.sin(a) * d); m.scale.set(r, H, r); scene.add(m); }
    // ridge: a jagged wall far out, each vertex tinted for its own direction
    const NR = 220, pos = [], colr = [], idx = [], R = 1400;
    for (let i = 0; i <= NR; i++) { const a = i / NR * 6.2832, top = 26 + 120 * Math.pow(fbm(i * 0.09 + 3, 1.3, 3), 1.6) + 34 * h2(i, 7) * (i % 2);
      const dir = new THREE.Vector3(Math.cos(a), 0.03, Math.sin(a)).normalize(), c = fogTint(dir).multiplyScalar(0.9);
      pos.push(Math.cos(a) * R, -6, Math.sin(a) * R, Math.cos(a) * R, top, Math.sin(a) * R); colr.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i < NR) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); rg.setIndex(idx);
    const ridge = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); ridge.frustumCulled = false; scene.add(ridge); }

  return { beacon, update(t) { for (const f of anim) f(t); } };
}

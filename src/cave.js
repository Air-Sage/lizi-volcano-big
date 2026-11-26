// The cave system: where the tunnels and halls are, how wide and how high. Pure math, no three.js,
// so the terrain, the camera, the map and the shaders (as generated GLSL) all work from one description.
// +X is east, +Z is south, lava lies at y = 0.

export const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export function h2(ix, iz) { let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function vn(x, z) { const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = h2(ix, iz), b = h2(ix + 1, iz), c = h2(ix, iz + 1), d = h2(ix + 1, iz + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
export function fbm(x, z, oct = 4) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * vn(x, z); n += a; x = x * 2.03 + 17.1; z = z * 2.03 + 9.2; a *= 0.5; } return s / n; }

// ---------------------------------------------------------------- paths
export function mkPath(pts) { const seg = []; let s = 0; for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); seg.push({ ax, az, dx, dz, L, s }); s += L; } return { pts, seg, len: s }; }
const N = { d: 0, s: 0 };
// nearest point on a path: distance to it and how far along the path it is (shared result object)
export function near(path, x, z) { let best = 1e9, bs = 0; for (const g of path.seg) { const t = Math.min(1, Math.max(0, ((x - g.ax) * g.dx + (z - g.az) * g.dz) / (g.L * g.L))), d = Math.hypot(x - g.ax - g.dx * t, z - g.az - g.dz * t); if (d < best) { best = d; bs = g.s + g.L * t; } } N.d = best; N.s = bs; return N; }
export function at(path, s) { s = Math.min(path.len, Math.max(0, s)); for (const g of path.seg) if (s <= g.s + g.L) { const t = (s - g.s) / g.L; return { x: g.ax + g.dx * t, z: g.az + g.dz * t, dx: g.dx / g.L, dz: g.dz / g.L }; } const g = path.seg[path.seg.length - 1]; return { x: g.ax + g.dx, z: g.az + g.dz, dx: g.dx / g.L, dz: g.dz / g.L }; }

// ---------------------------------------------------------------- the parts
export const TUBE_A = mkPath([[0, 88], [0, 40], [-14, 8], [4, -24], [10, -40]]);              // from the mouth on the bay to the hall
export const TUBE_B = mkPath([[-4, -74], [-40, -98], [-64, -128], [-76, -148]]);             // from the hall to the cavern
export const TUBE_X = mkPath([[-168, -192], [-204, -172], [-221, -138], [-225, -100]]);      // dry tunnel from the cavern up to the west shelf
export const HALL = { x: 14, z: -60, a: 30, b: 25 };
export const CAVERN = { x: -100, z: -188, a: 88, b: 60 };
export const SKY = { x: 16, z: -60, r: 6.5 };          // the hole in the roof of the hall, over its island
export const HEART = { x: -104, z: -190, r: 13 };      // the island in the middle of the cavern lake
export const REST = { x: -137, z: -191.5 };
export const FLOOR = 2.6;                              // level of the ledges beside the lava
export const xFloor = s => 4.0 + 12.6 * ss(8, 110, s); // the exit tunnel climbs as it goes
export const BRIDGE_Z = 138;
// the lava river, from the sea up through the caves to the cavern lake
export const RIVER = mkPath([[2, 190], [-5, 128], [5, 100], [-4, 76], [-4, 44], [-10, 8], [-1.5, -6], [7.5, -22], [14, -42], [30, -52], [32, -68], [14, -80],
  [-2, -77], [-37.6, -100.7], [-61, -130.1], [-72.9, -149.9], [-80, -164]]);

// hw: half width, out to the line where wall meets roof; Hm: height of that line above the floor;
// Hc: roof height in the middle; w: how far in from the wall the roof reaches full height
export const PARTS = [
  { id: 'A', path: TUBE_A, hw: 12, Hm: 4.8, Hc: 10.5, w: 11 },
  { id: 'B', path: TUBE_B, hw: 11, Hm: 4.6, Hc: 9.5, w: 10 },
  { id: 'H', ell: HALL, Hm: 5.5, Hc: 21, w: 15 },
  { id: 'C', ell: CAVERN, Hm: 6.5, Hc: 30, w: 27 },
  { id: 'X', path: TUBE_X, hw: 7.5, Hm: 4.0, Hc: 7.2, w: 6.5 },
];
const ellQ = (e, x, z) => { const dx = x - e.x, dz = z - e.z, L = Math.hypot(dx, dz), r = Math.hypot(dx / e.a, dz / e.b); return r < 1e-6 ? Math.min(e.a, e.b) : L * (1 / r - 1); };
const arch = (p, q) => q >= 0 ? p.Hm + (p.Hc - p.Hm) * Math.sqrt(1 - (1 - Math.min(q / p.w, 1)) ** 2) : p.Hm + 2.2 * q;
const band = (th, c, half, soft) => 1 - ss(half - soft, half, Math.abs(((th - c + 540) % 360) - 180));

// What the caves do at a point (shared result object):
//   q    metres inside the nearest wall line (> 0 inside), id = which part
//   roof y of the roof;  rise = how far the wall has climbed above the floor here
const R = { q: -1e9, id: -1, roof: -1e9, rise: 1e9 };
export function cave(x, z) {
  R.q = -1e9; R.id = -1; R.roof = -1e9; R.rise = 1e9;
  if (x > 64 || x < -248 || z > 104 || z < -264) return R;
  const wob = (fbm(x * 0.11 + 5.3, z * 0.11 + 1.9, 3) - 0.5) * 2.4;
  for (let i = 0; i < PARTS.length; i++) { const p = PARTS[i]; let q, fref = FLOOR;
    if (p.path) { const n = near(p.path, x, z); q = p.hw - n.d; if (i === 4) fref = xFloor(n.s); } else q = ellQ(p.ell, x, z);
    q += wob; if (q < -14) continue;
    const top = fref + arch(p, q), rise = q >= 0 ? p.Hm * (1 - ss(0, 4.2, q)) : p.Hm - 6 * q;
    if (top > R.roof) R.roof = top; if (rise < R.rise) R.rise = rise; if (q > R.q) { R.q = q; R.id = i; } }
  if (R.q > 0) R.roof += (fbm(x * 0.085 + 2.2, z * 0.085 + 7.1, 3) - 0.5) * 2.6 * ss(0, 6, R.q);
  return R;
}

// the river's bed: narrow inside the caves, wide on the coast, left uncut where the rock bridge stands
export function riverCarve(h, x, z) {
  const d = near(RIVER, x, z).d; if (d > 9) return h;
  const wide = ss(80, 98, z); return mix(h, -2.6, (1 - ss(mix(2.2, 4.0, wide), mix(5.0, 8.6, wide), d)) * ss(5, 10, Math.abs(z - BRIDGE_Z)));
}

// the floor inside the caves before the walls: ledges, lakes, islands, the climb of the exit tunnel, the river bed
export function caveFloor(x, z) {
  let f = FLOOR + (fbm(x * 0.05 + 11, z * 0.05 + 3, 3) - 0.5) * 0.8;
  const c = CAVERN, cx = (x - c.x) / c.a, cz = (z - c.z) / c.b, rc = Math.hypot(cx, cz);
  if (rc < 1.14) { const th = Math.atan2(cz, cx) * 57.29578, r = rc + (fbm(x * 0.06 + 40, z * 0.06, 3) - 0.5) * 0.10;   // angle: 0 east, 90 south, 180 west
    let g = -3.0;
    g = mix(g, f + 0.1, ss(0.71, 0.77, r) * band(th, 104, 40, 5));                                   // south ledge, where the tunnel from the hall arrives
    g = mix(g, 4.0, ss(0.64, 0.70, r) * band(th, 186, 26, 5));                                       // west ledge, where the exit tunnel leaves
    g = mix(g, 3.4 + (fbm(x * 0.12, z * 0.12, 2) - 0.5) * 0.7, 1 - ss(HEART.r - 2.5, HEART.r + 1.5, Math.hypot(x - HEART.x, z - HEART.z)));
    g = mix(g, 3.2, 1 - ss(3.2, 5.8, Math.hypot(x - REST.x, z - REST.z)));                              // a resting islet between the heart island and the west ledge
    f = mix(f, g, 1 - ss(1.0, 1.12, rc)); }
  const hl = HALL, rh = Math.hypot((x - hl.x) / hl.a, (z - hl.z) / hl.b);
  if (rh < 1.14) { let g = mix(f, -3.0, 1 - ss(0.84, 1.0, Math.hypot((x - 22) / 21, (z + 61) / 19)));  // the pool takes the east side
    const di = Math.hypot(x - SKY.x, z - SKY.z); g = mix(g, 2.5 + 2.2 * (1 - ss(0, 7.5, di)), 1 - ss(7.0, 9.5, di));   // the island under the skylight
    f = mix(f, g, 1 - ss(1.0, 1.12, rh)); }
  const nx = near(TUBE_X, x, z), wx = ss(-3, 1.5, 7.5 - nx.d); if (wx > 0) f = mix(f, xFloor(nx.s) + (fbm(x * 0.07, z * 0.07 + 30, 2) - 0.5) * 0.5, wx);
  return riverCarve(f, x, z);
}

// ---------------------------------------------------------------- the same description as GLSL, for lighting and fog
export function caveGLSL(m) {
  const f = v => { const s = (+v).toFixed(3); return s.includes('.') ? s : s + '.0'; }, v2 = (x, z) => `vec2(${f(x)}, ${f(z)})`;
  const tube = p => { let src = `float q${p.id}(vec2 p, out float s){ float d = 1e5, t, c; s = 0.0; vec2 a, e, w;\n`;
    for (const g of p.path.seg) src += `  a = ${v2(g.ax, g.az)}; e = ${v2(g.dx, g.dz)}; w = p - a; t = clamp(dot(w, e) / ${f(g.L * g.L)}, 0.0, 1.0); c = length(w - e * t); if (c < d) { d = c; s = ${f(g.s)} + ${f(g.L)} * t; }\n`;
    return src + `  return ${f(p.hw)} - d; }\n`; };
  const ell = p => `float q${p.id}(vec2 p){ vec2 d = p - ${v2(p.ell.x, p.ell.z)}; float L = length(d), r = length(d / ${v2(p.ell.a, p.ell.b)}); return r < 1e-4 ? ${f(Math.min(p.ell.a, p.ell.b))} : L * (1.0 / r - 1.0); }\n`;
  const ar = (p, q) => `cvArch(${q}, ${f(p.Hm)}, ${f(p.Hc)}, ${f(p.w)})`, [A, B, H, C, X] = PARTS;
  return PARTS.map(p => p.path ? tube(p) : ell(p)).join('') + `
// the real walls wander a couple of metres either way, so the roof is taken as if the wall were 2.5 m further out
float cvArch(float q, float hm, float hc, float w){ q = max(q + 2.5, 0.0); return hm + (hc - hm) * sqrt(max(1.0 - pow(1.0 - min(q / w, 1.0), 2.0), 0.0)); }
// 1 inside the caves, 0 in the open; fades in over the first metres behind each mouth
float caveMask(vec3 P){
  vec2 p = P.xz;
  if (p.x > 66.0 || p.x < -250.0 || p.y > 106.0 || p.y < -266.0) return 0.0;
  float s, sx; float qa = qA(p, s), qb = qB(p, s), qh = qH(p), qc = qC(p), qx = qX(p, sx);
  float roof = ${f(FLOOR)} + max(max(${ar(A, 'qa')}, ${ar(B, 'qb')}), max(${ar(H, 'qh')}, ${ar(C, 'qc')}));
  float roofX = 4.0 + 12.6 * smoothstep(8.0, 110.0, sx) + ${ar(X, 'qx')};
  float mm = smoothstep(-7.0, -3.0, max(max(qa, qb), max(qh, qc))) * smoothstep(2.0, 24.0, dot(p - ${v2(m.a.x, m.a.z)}, ${v2(m.a.dx, m.a.dz)})) * (1.0 - smoothstep(roof + 1.5, roof + 5.0, P.y));
  float mx = smoothstep(-7.0, -3.0, qx) * smoothstep(2.0, 20.0, dot(p - ${v2(m.x.x, m.x.z)}, ${v2(m.x.dx, m.x.dz)})) * (1.0 - smoothstep(roofX + 1.5, roofX + 5.0, P.y));
  mm = max(mm, mx);
  return mm * (1.0 - 0.7 * (1.0 - smoothstep(5.0, 12.0, length(p - ${v2(SKY.x, SKY.z)}))));   // daylight comes down the hole in the hall roof
}
// how much lava lights the place: the exit tunnel is dry and dark
float caveGlow(vec3 P){ return mix(0.14, 1.0, smoothstep(-205.0, -177.0, P.x)); }
`;
}

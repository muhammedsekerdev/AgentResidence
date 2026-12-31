// Small tools to build furniture. All parts that share a look become one mesh,
// so a full room needs only a few draw calls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let seed = 7;
export const setSeed = value => { seed = value }, seedNow = () => seed;
export const random = (from = 0, to = 1) => { seed = (seed * 16807) % 2147483647; return from + (to - from) * (seed - 1) / 2147483646 };
export const pick = list => list[Math.floor(random(0, list.length - 1e-6))];

const cache = new Map();
const shared = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key) };
export const block = (w, h, d) => shared(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));

/** A box with cut edges: only 44 triangles, but its soft normals look round. */
function cutBox(w, h, d, r) {
  const H = [w / 2, h / 2, d / 2], P = [], N = [], I = [];
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) for (const p of [-1, 1]) for (const q of [-1, 1]) {
    const [b, c] = [0, 1, 2].filter(x => x !== axis), v = [0, 0, 0], n = [0, 0, 0];
    v[axis] = sign * H[axis]; v[b] = p * (H[b] - r); v[c] = q * (H[c] - r); n[axis] = sign; P.push(...v); N.push(...n);
  }
  const corner = (axis, at) => { const [b, c] = [0, 1, 2].filter(x => x !== axis); return (axis * 2 + (at[axis] > 0)) * 4 + (at[b] > 0) * 2 + (at[c] > 0) };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  const face = (a, b, c) => { A.fromArray(P, a * 3); B.fromArray(P, b * 3); C.fromArray(P, c * 3); const middle = A.clone().add(B).add(C); B.sub(A); C.sub(A); I.push(...(B.cross(C).dot(middle) > 0 ? [a, b, c] : [a, c, b])) };
  const quad = (a, b, c, e) => { face(a, b, c); face(b, e, c) };
  for (let f = 0; f < 6; f++) quad(f * 4, f * 4 + 1, f * 4 + 2, f * 4 + 3);
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const at = k => { const v = []; v[a] = i; v[b] = j; v[3 - a - b] = k; return v };
    quad(corner(a, at(-1)), corner(a, at(1)), corner(b, at(-1)), corner(b, at(1)));
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face(...[0, 1, 2].map(axis => corner(axis, [x, y, z])));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(48), 2)); g.setIndex(I); return g;
}
/** s = 1 is a cheap box with soft edges. Cushions and other soft things use 2 or 3. */
export const round = (w, h, d, r = .01, s = 1) => {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); if (s > 1) return shared(`r${w},${h},${d},${r},${s}`, () => new RoundedBoxGeometry(w, h, d, Math.min(s, 3), r));
  return r < .0022 || Math.max(w, h, d) < .05 ? block(w, h, d) : shared(`c${w},${h},${d},${r}`, () => cutBox(w, h, d, r));
};
/** A box with enough parts to bend it. */
export const bar = (w, h, d, nx = 1, ny = 1) => new THREE.BoxGeometry(w, h, d, nx, ny, 1);
const sides = r => r < .012 ? 6 : r < .04 ? 10 : r < .1 ? 16 : 28;
export const tube = (r, h, r2 = r, s = sides(Math.max(r, r2))) => shared(`t${r},${h},${r2},${s}`, () => new THREE.CylinderGeometry(r2, r, h, s));
export const ball = (r, s = r < .03 ? 8 : r < .1 ? 14 : 20) => shared(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, s * .7 | 0));
export const ring = (r, t, arc = Math.PI * 2, s = 14) => shared(`o${r},${t},${arc},${s}`, () => new THREE.TorusGeometry(r, t, 5, s, arc));
export const lathe = (points, s = Math.max(...points.map(p => p[0])) < .08 ? 14 : 24) => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), s);
export const wire = (points, r = .004, n = 12) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n, r, r < .012 ? 4 : 6);
export const bent = (geometry, change) => {
  const g = geometry.clone(), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); change(v); p.setXYZ(i, v.x, v.y, v.z) }
  g.computeVertexNormals(); return g;
};

/** Texture coordinates in metres. The long side of a part follows the grain of the wood. */
function metreUV(g) {
  g.computeBoundingBox();
  const size = g.boundingBox.getSize(new THREE.Vector3()).toArray(), order = [0, 1, 2].sort((a, b) => size[b] - size[a]);
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), shift = [random(0, 3), random(0, 3)];
  for (let i = 0; i < p.count; i++) {
    const N = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], P = [p.getX(i), p.getY(i), p.getZ(i)];
    const face = N.indexOf(Math.max(...N)), [a, b] = order.filter(axis => axis !== face);
    uv[i * 2] = P[a] + shift[0]; uv[i * 2 + 1] = P[b] + shift[1];
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Every part gets its own small place in one big light picture. A part is seen from six sides,
 * and each side is a "chart". `pack` finds a place for all charts.
 */
export class Atlas {
  constructor(size = 2048) { this.size = size; this.charts = []; this.parts = [] }
  /** Returns the geometry again, with points split where two charts meet. */
  split(g, scale, name) {
    const p = g.attributes.position, index = g.index.array, seen = new Map(), from = [], home = [], flat = [], I = new Uint32Array(index.length), charts = [], s = scale.toArray();
    const P = i => [p.getX(i) * s[0], p.getY(i) * s[1], p.getZ(i) * s[2]];
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [P(index[t]), P(index[t + 1]), P(index[t + 2])], u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = n.map(Math.abs), axis = m.indexOf(Math.max(...m)), side = axis * 2 + (n[axis] > 0 ? 1 : 0), [x, y] = [0, 1, 2].filter(q => q !== axis);
      const chart = charts[side] ??= { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      [a, b, c].forEach((v, k) => {
        const key = index[t + k] * 6 + side; let at = seen.get(key);
        if (at === undefined) { at = from.length; seen.set(key, at); from.push(index[t + k]); home.push(chart); flat.push(v[x], v[y]); chart.x0 = Math.min(chart.x0, v[x]); chart.y0 = Math.min(chart.y0, v[y]); chart.x1 = Math.max(chart.x1, v[x]); chart.y1 = Math.max(chart.y1, v[y]) }
        I[t + k] = at;
      });
    }
    const out = new THREE.BufferGeometry(); out.setIndex(new THREE.BufferAttribute(I, 1));
    for (const [key, old] of Object.entries(g.attributes)) { const n = old.itemSize, data = new Float32Array(from.length * n); from.forEach((v, i) => { for (let q = 0; q < n; q++) data[i * n + q] = old.getComponent(v, q) }); out.setAttribute(key, new THREE.BufferAttribute(data, n)) }
    out.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(from.length * 2), 2)); this.charts.push(...charts.filter(Boolean)); this.parts.push({ g: out, home, flat, name }); return out;
  }
  pack(density = 52) {
    for (; ; density *= .97) {
      for (const c of this.charts) { c.w = Math.max(1, Math.ceil((c.x1 - c.x0) * density)); c.h = Math.max(1, Math.ceil((c.y1 - c.y0) * density)) }
      this.charts.sort((a, b) => b.h - a.h || b.w - a.w); let x = 1, y = 1, row = 0;
      for (const c of this.charts) { if (x + c.w + 1 > this.size) { x = 1; y += row + 1; row = 0 } c.x = x; c.y = y; x += c.w + 1; row = Math.max(row, c.h) }
      if (y + row < this.size) break;
    }
    this.density = density;
    for (const { g, home, flat } of this.parts) home.forEach((c, i) => g.attributes.uv1.setXY(i, (c.x + (flat[i * 2] - c.x0) / Math.max(1e-6, c.x1 - c.x0) * c.w) / this.size, (c.y + (flat[i * 2 + 1] - c.y0) / Math.max(1e-6, c.y1 - c.y0) * c.h) / this.size));
  }
}

export class Kit {
  constructor(materials, atlas, base = new THREE.Matrix4()) { this.materials = materials; this.atlas = atlas; this.bins = new Map(); this.stack = [base] }

  /** Everything added inside `work` is placed at this position, turned by `turn`. */
  at([x, y, z], turn, work) {
    const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
    this.stack.push(this.stack.at(-1).clone().multiply(m)); work(); this.stack.pop();
  }

  add(name, geometry, [x = 0, y = 0, z = 0] = [], { turn = [0, 0, 0], scale = 1, color } = {}) {
    const look = this.materials[name]; if (!look) throw Error('No material: ' + name); color ??= look.tint ?? '#fff';
    let g = geometry.clone(); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
    metreUV(g); const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    if (look.baked) g = this.atlas.split(g, s, name);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), s)); g.applyMatrix4(this.stack.at(-1));
    const c = new THREE.Color(color), n = g.attributes.position.count, tint = new Float32Array(n * 3), kind = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { tint.set([c.r, c.g, c.b], i * 3); kind.set([look.rough, look.metal], i * 2) }
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 2));
    if (look.lamp) { g.computeBoundingBox(); (this.atlas.lamps ??= []).push({ name, box: g.boundingBox.clone() }) }
    if (!this.bins.has(look.material)) this.bins.set(look.material, []); this.bins.get(look.material).push(g);
  }

  /** One mesh for each material. Call it after `atlas.pack()`. */
  finish(parent, space) {
    for (const [material, list] of this.bins) { const mesh = new THREE.Mesh(mergeGeometries(list), material); mesh.name = material.name; mesh.renderOrder = material.userData.order ?? 0; mesh.matrixAutoUpdate = false; mesh.userData.space = space; mesh.geometry.computeBoundingSphere(); parent.add(mesh) }
    this.bins.clear();
  }
}

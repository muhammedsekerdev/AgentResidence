// Makes the light picture. It follows light rays on the graphics card: sun, sky, lamps, and light that
// jumps from walls and floors. It runs once for a room, never while you play.
const SHADER = /* wgsl */`
struct Node { low: vec3f, a: u32, high: vec3f, count: u32 }
struct Lamp { middle: vec3f, chance: f32, size: vec3f, down: f32, color: vec3f, power: f32 }
struct Setup { first: u32, many: u32, turn: u32, lamps: u32, sun: vec4f, sunColor: vec4f, sky: vec4f }
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> tris: array<vec4f>;
@group(0) @binding(2) var<storage, read> points: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> sum: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> bad: array<u32>;
@group(0) @binding(5) var<storage, read> lampList: array<Lamp>;
@group(0) @binding(6) var<storage, read> outside: array<vec4f>;
@group(0) @binding(7) var<uniform> setup: Setup;
var<private> seed: u32;
fn chance() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }
struct Hit { far: f32, tri: u32 }
fn box(n: Node, origin: vec3f, inv: vec3f, far: f32) -> f32 { let a = (n.low - origin) * inv; let b = (n.high - origin) * inv; let lo = min(a, b); let hi = max(a, b); let near = max(max(lo.x, lo.y), max(lo.z, 0.0)); let end = min(min(hi.x, hi.y), min(hi.z, far)); return select(1e30, near, near <= end); }
fn trace(origin: vec3f, way: vec3f, limit: f32, any: bool) -> Hit {
  var best = Hit(limit, 0xffffffffu); let inv = 1.0 / way; var stack: array<u32, 40>; var top = 0; var at = 0u;
  loop {
    let n = nodes[at];
    if (n.count > 0u) {
      for (var i = n.a; i < n.a + n.count; i++) {
        let p = tris[i * 3u].xyz; let u = tris[i * 3u + 1u].xyz; let v = tris[i * 3u + 2u].xyz; let c = cross(way, v); let d = dot(u, c); if (abs(d) < 1e-12) { continue; }
        let f = 1.0 / d; let s = origin - p; let a = f * dot(s, c); if (a < 0.0 || a > 1.0) { continue; } let q = cross(s, u); let b = f * dot(way, q); if (b < 0.0 || a + b > 1.0) { continue; }
        let t = f * dot(v, q); if (t > 1e-5 && t < best.far) { best = Hit(t, i); if (any) { return best; } }
      }
      if (top == 0) { break; } top--; at = stack[top];
    } else {
      var l = n.a; var r = n.a + 1u; var dl = box(nodes[l], origin, inv, best.far); var dr = box(nodes[r], origin, inv, best.far); if (dr < dl) { let x = l; l = r; r = x; let y = dl; dl = dr; dr = y; }
      if (dl > 1e29) { if (top == 0) { break; } top--; at = stack[top]; } else { at = l; if (dr < 1e29) { stack[top] = r; top++; } }
    }
  }
  return best;
}
fn skyLight(d: vec3f) -> vec3f { // six pictures of the town, 32 x 32
  let a = abs(d); var f = 0u; var u = 0.0; var v = 0.0; var m = 0.0;
  if (a.x >= a.y && a.x >= a.z) { m = a.x; f = select(1u, 0u, d.x > 0.0); u = select(-d.z, d.z, d.x > 0.0); v = d.y; } else if (a.z >= a.y) { m = a.z; f = select(5u, 4u, d.z > 0.0); u = select(d.x, -d.x, d.z > 0.0); v = d.y; } else { m = a.y; f = select(3u, 2u, d.y > 0.0); u = d.x; v = select(-d.z, d.z, d.y > 0.0); }
  let x = u32(clamp((u / m * 0.5 + 0.5) * 32.0, 0.0, 31.0)); let y = u32(clamp((0.5 - v / m * 0.5) * 32.0, 0.0, 31.0)); return outside[f * 1024u + y * 32u + x].rgb * setup.sky.rgb;
}
fn around(n: vec3f) -> vec3f { let z = chance() * 2.0 - 1.0; let a = chance() * 6.2831853; let r = sqrt(max(0.0, 1.0 - z * z)); return normalize(n * 1.0001 + vec3f(r * cos(a), r * sin(a), z)); }
fn sunSeen(p: vec3f, n: vec3f) -> f32 { let way = normalize(setup.sun.xyz + (vec3f(chance(), chance(), chance()) - 0.5) * setup.sun.w); let c = dot(n, way); if (c <= 0.0) { return 0.0; } if (trace(p, way, 200.0, true).tri != 0xffffffffu) { return 0.0; } return c; }
fn lampLight(p: vec3f, n: vec3f) -> vec3f {
  if (setup.lamps == 0u) { return vec3f(0.0); } let pick = chance(); var i = 0u; var before = 0.0; loop { if (i + 1u >= setup.lamps || lampList[i].chance >= pick) { break; } before = lampList[i].chance; i++; }
  let l = lampList[i]; let q = l.middle + (vec3f(chance(), chance(), chance()) - 0.5) * l.size; let d = q - p; let far = length(d); let way = d / far; let c = dot(n, way); if (c <= 0.0) { return vec3f(0.0); }
  var shape = 1.0; if (l.down > 0.0) { shape = pow(max(0.0, way.y), l.down); } if (shape < 0.001 || trace(p, way, far - 0.03, true).tri != 0xffffffffu) { return vec3f(0.0); }
  return l.color * l.power * c * shape / max(far * far, 0.09) / max(1e-6, l.chance - before);
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = setup.first + id.x; if (id.x >= setup.many) { return; } seed = i * 1973u + setup.turn * 9277u + 26699u; _ = chance();
  var p = points[i * 2u].xyz; var n = points[i * 2u + 1u].xyz; var carry = vec3f(1.0); var got = vec3f(0.0); p += n * 0.0015; let straight = sunSeen(p, n); got += lampLight(p, n);
  for (var jump = 0; jump < 4; jump++) {
    let way = around(n); let hit = trace(p, way, 1000.0, false); if (hit.tri == 0xffffffffu) { got += carry * skyLight(way); break; }
    let u = tris[hit.tri * 3u + 1u]; let v = tris[hit.tri * 3u + 2u]; var m = normalize(cross(u.xyz, v.xyz)); if (dot(m, way) > 0.0) { if (jump == 0 && v.w < 0.5 && hit.far < 0.6) { bad[i] += 1u; } m = -m; }
    let tone = bitcast<u32>(tris[hit.tri * 3u].w); carry *= vec3f(f32(tone & 255u), f32((tone >> 8u) & 255u), f32((tone >> 16u) & 255u)) / 255.0; p = p + way * hit.far + m * 0.0015; n = m;
    got += carry * (min(lampLight(p, n), vec3f(4.0)) + setup.sunColor.rgb * sunSeen(p, n)); if (max(carry.x, max(carry.y, carry.z)) < 0.02) { break; }
  }
  sum[i] += vec4f(min(got, vec3f(12.0)), straight);
}`;

/** A tree of boxes, so a ray does not have to test every triangle. */
function boxTree(P) {
  const n = P.length / 9, low = new Float32Array(n * 3), high = new Float32Array(n * 3), mid = new Float32Array(n * 3), order = new Uint32Array(n).map((_, i) => i);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const x = P[i * 9 + a], y = P[i * 9 + 3 + a], z = P[i * 9 + 6 + a]; low[i * 3 + a] = Math.min(x, y, z); high[i * 3 + a] = Math.max(x, y, z); mid[i * 3 + a] = (low[i * 3 + a] + high[i * 3 + a]) / 2 }
  const F = new Float32Array(n * 16), U = new Uint32Array(F.buffer); let used = 1; const todo = [[0, 0, n]];
  while (todo.length) {
    const [at, from, to] = todo.pop(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], cl = [1e9, 1e9, 1e9], ch = [-1e9, -1e9, -1e9];
    for (let i = from; i < to; i++) { const t = order[i] * 3; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], low[t + a]); hi[a] = Math.max(hi[a], high[t + a]); cl[a] = Math.min(cl[a], mid[t + a]); ch[a] = Math.max(ch[a], mid[t + a]) } }
    for (let a = 0; a < 3; a++) { F[at * 8 + a] = lo[a] - 1e-4; F[at * 8 + 4 + a] = hi[a] + 1e-4 } let best = 1e30, axis = 0, cut = 0; const many = to - from;
    if (many > 3) for (let a = 0; a < 3; a++) {
      const wide = ch[a] - cl[a]; if (wide < 1e-6) continue; const B = 12, bins = Array.from({ length: B }, () => ({ n: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
      for (let i = from; i < to; i++) { const t = order[i] * 3, b = bins[Math.min(B - 1, (mid[t + a] - cl[a]) / wide * B | 0)]; b.n++; for (let q = 0; q < 3; q++) { if (low[t + q] < b.lo[q]) b.lo[q] = low[t + q]; if (high[t + q] > b.hi[q]) b.hi[q] = high[t + q] } }
      const area = b => { const x = b.hi[0] - b.lo[0], y = b.hi[1] - b.lo[1], z = b.hi[2] - b.lo[2]; return b.n ? x * y + y * z + z * x : 0 }, join = (x, y) => ({ n: x.n + y.n, lo: x.lo.map((v, q) => Math.min(v, y.lo[q])), hi: x.hi.map((v, q) => Math.max(v, y.hi[q])) }), right = []; let r = { n: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }; for (let i = B - 1; i > 0; i--) { r = join(r, bins[i]); right[i] = area(r) * r.n } let l = { n: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
      for (let i = 0; i < B - 1; i++) { l = join(l, bins[i]); const cost = area(l) * l.n + right[i + 1]; if (l.n && l.n < many && cost < best) { best = cost; axis = a; cut = cl[a] + wide * (i + 1) / B } }
    }
    if (best > 1e29) { U[at * 8 + 3] = from; U[at * 8 + 7] = many; continue }
    let i = from, j = to - 1; while (i <= j) { if (mid[order[i] * 3 + axis] < cut) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t } } if (i === from || i === to) i = (from + to) >> 1;
    U[at * 8 + 3] = used; U[at * 8 + 7] = 0; todo.push([used, from, i], [used + 1, i, to]); used += 2;
  }
  return { nodes: F.slice(0, used * 8), order };
}

const rest = ms => new Promise(r => setTimeout(r, ms));
/** The places in the air of one room where the light for people is measured. */
export const probesOf = ({ min, max }) => ({ from: [min.x + .25, .25, min.z + .25], step: .5, size: [Math.ceil((max.x - min.x) * 2), 6, Math.ceil((max.z - min.z) * 2)] }), SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** Finds the place in the room of every point of the light picture. */
function places(atlas) {
  const S = atlas.size, where = new Float32Array(S * S * 8), sure = new Uint8Array(S * S); // 0 empty, 1 border, 2 inside
  for (const { P, N, L, I, stub } of atlas.parts) {
    if (stub) continue;
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]], ax = L[a * 2] * S, ay = L[a * 2 + 1] * S, bx = L[b * 2] * S, by = L[b * 2 + 1] * S, cx = L[c * 2] * S, cy = L[c * 2 + 1] * S, det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), u = [0, 1, 2].map(q => P[b * 3 + q] - P[a * 3 + q]), w = [0, 1, 2].map(q => P[c * 3 + q] - P[a * 3 + q]);
      let fx = u[1] * w[2] - u[2] * w[1], fy = u[2] * w[0] - u[0] * w[2], fz = u[0] * w[1] - u[1] * w[0]; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - .5)), x1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - .5)), y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by, cy) - .5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let v = 1 / 3, q = 1 / 3; if (Math.abs(det) > 1e-9) { v = ((x + .5 - ax) * (cy - ay) - (y + .5 - ay) * (cx - ax)) / det; q = ((bx - ax) * (y + .5 - ay) - (by - ay) * (x + .5 - ax)) / det }
        const inside = v >= -1e-4 && q >= -1e-4 && v + q <= 1.0001, i = y * S + x; if (sure[i] >= (inside ? 2 : 1)) continue; v = Math.max(0, Math.min(1, v)); q = Math.max(0, Math.min(1 - v, q)); const o = 1 - v - q; if (!inside) { const dx = ax * o + bx * v + cx * q - x - .5, dy = ay * o + by * v + cy * q - y - .5; if (dx * dx + dy * dy > .8) continue }
        let nx = N[a * 3] * o + N[b * 3] * v + N[c * 3] * q, ny = N[a * 3 + 1] * o + N[b * 3 + 1] * v + N[c * 3 + 1] * q, nz = N[a * 3 + 2] * o + N[b * 3 + 2] * v + N[c * 3 + 2] * q; if (nx * fx + ny * fy + nz * fz < .2) { nx = fx; ny = fy; nz = fz } const l = Math.hypot(nx, ny, nz) || 1; sure[i] = inside ? 2 : 1;
        where.set([P[a * 3] * o + P[b * 3] * v + P[c * 3] * q, P[a * 3 + 1] * o + P[b * 3 + 1] * v + P[c * 3 + 1] * q, P[a * 3 + 2] * o + P[b * 3 + 2] * v + P[c * 3 + 2] * q, 0, nx / l, ny / l, nz / l, 0], i * 8);
      }
    }
  }
  return { where, sure };
}

/** Runs in the background, so you can go on playing. */
export const bake = (atlas, looks, times, { say = () => {}, step = () => {}, ...how }) => new Promise((done, stop) => { const w = new Worker(new URL('./bake.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { if (data.say) say(data.say); if (data.step) step(data.step); if (data.out) { w.terminate(); done(data.out) } if (data.failed) { w.terminate(); stop(Error(data.failed)) } }; w.onerror = e => stop(Error(e.message)); w.postMessage({ atlas, looks, times, how }) });
if (typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data: { atlas, looks, times, how } }) => { try { const out = await work(atlas, looks, times, { ...how, say: say => postMessage({ say }), step: step => postMessage({ step }) }); postMessage({ out }, Object.values(out).flatMap(o => [o.picture, o.probes.buffer, ...(o.file ? [o.file.buffer] : [])])) } catch (e) { postMessage({ failed: e.stack ?? String(e) }) } };

/**
 * atlas: { size, density, parts: [{ name, P, N, L, C, I, stub }] }. A "stub" is a thing of the next room: it stops light, but it gets no light here.
 * times: { name: { sun: { way, color, soft }, sky, outside: Float32Array, lamps: [{ min, max, color, power, down }] } }
 */
async function work(atlas, looks, times, { rays = 96, say, step, gentle = 4, probes: grid, range, keep }) {
  let start = performance.now(); const S = atlas.size, { where, sure } = places(atlas), P = [], tone = [], both = [];
  for (const { P: p, C: c, I, name } of atlas.parts) { const look = looks[name]; for (let t = 0; t < I.length; t += 3) { for (let k = 0; k < 3; k++) { const v = I[t + k] * 3; P.push(p[v], p[v + 1], p[v + 2]) } const v = I[t] * 3; tone.push([0, 1, 2].reduce((sum, q) => sum | Math.round(Math.min(.92, c[v + q] * look.average[q] * (look.metal ? .8 : 1)) * 255) << q * 8, 0)); both.push(name === 'leaf' || name === 'mesh' ? 1 : 0) } }
  const { nodes, order } = boxTree(P), tris = new Float32Array(order.length * 12), bits = new Uint32Array(tris.buffer);
  order.forEach((t, i) => { const o = t * 9; tris.set([P[o], P[o + 1], P[o + 2], 0, P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2], 0, P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2], both[t]], i * 12); bits[i * 12 + 3] = tone[t] });
  const used = []; for (let i = 0; i < S * S; i++) if (sure[i]) used.push(i); const [nx, ny, nz] = grid.size, air = nx * ny * nz * 6, all = used.length + air, points = new Float32Array(all * 8); used.forEach((i, k) => points.set(where.subarray(i * 8, i * 8 + 8), k * 8));
  { let k = used.length; for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (const s of SIDES) points.set([grid.from[0] + x * grid.step, grid.from[1] + y * grid.step, grid.from[2] + z * grid.step, 0, ...s, 0], k++ * 8) }
  say(`bake: ${order.length} triangles, ${used.length} points, ${atlas.density.toFixed(1)} per metre, prepared in ${Math.round(performance.now() - start)} ms`);
  const card = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), device = await card.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: card.limits.maxStorageBufferBindingSize, maxBufferSize: card.limits.maxBufferSize } }), { STORAGE, COPY_DST, COPY_SRC, UNIFORM, MAP_READ } = GPUBufferUsage; let failed = null; device.onuncapturederror = e => { failed ??= e.error.message };
  const buffer = (data, usage = STORAGE | COPY_DST) => { const b = device.createBuffer({ size: Math.max(64, data.byteLength), usage }); device.queue.writeBuffer(b, 0, data); return b }, empty = (size, usage) => device.createBuffer({ size, usage });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: SHADER }), entryPoint: 'main' } }), still = [buffer(nodes), buffer(tris), buffer(points)], setup = empty(64, UNIFORM | COPY_DST), out = {};
  for (const [name, t] of Object.entries(times)) {
    start = performance.now(); const total = t.lamps.reduce((s, l) => s + l.power, 0), L = new Float32Array(Math.max(1, t.lamps.length) * 12); let so = 0; t.lamps.forEach((l, i) => { so += l.power / total; const m = l.min.map((v, q) => (v + l.max[q]) / 2), s = l.max.map((v, q) => v - l.min[q]); L.set([...m, so, ...s, l.down, ...l.color, l.power], i * 12) });
    const sum = empty(all * 16, STORAGE | COPY_SRC), bad = empty(all * 4, STORAGE | COPY_SRC), group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [...still, sum, bad, buffer(L), buffer(t.outside), setup].map((b, binding) => ({ binding, resource: { buffer: b } })) });
    const PART = 64 * 4096; for (let turn = 0; turn < rays; turn++) { for (let first = 0; first < all; first += PART) { const many = Math.min(PART, all - first), u = new ArrayBuffer(64), ui = new Uint32Array(u), uf = new Float32Array(u); ui.set([first, many, turn, t.lamps.length]); uf.set([...t.sun.way, t.sun.soft, ...t.sun.color, 0, ...t.sky, 0], 4); device.queue.writeBuffer(setup, 0, u); const e = device.createCommandEncoder(), pass = e.beginComputePass(); pass.setPipeline(pipeline); pass.setBindGroup(0, group); pass.dispatchWorkgroups(Math.ceil(many / 64)); pass.end(); device.queue.submit([e.finish()]); } await device.queue.onSubmittedWorkDone(); if (failed) throw Error(failed); step((Object.keys(times).indexOf(name) + (turn + 1) / rays * .7) / Object.keys(times).length); if (gentle) await rest(gentle) }
    const read = async (from, size, Type) => { const b = empty(size, MAP_READ | COPY_DST), e = device.createCommandEncoder(); e.copyBufferToBuffer(from, 0, b, 0, size); device.queue.submit([e.finish()]); await b.mapAsync(1); return new Type(b.getMappedRange().slice(0)) }, got = await read(sum, all * 16, Float32Array), wrong = await read(bad, all * 4, Uint32Array); for (let i = 0; i < got.length; i++) got[i] /= rays; sum.destroy(); bad.destroy();
    let soft = new Float32Array(S * S * 4); const state = new Uint8Array(S * S); used.forEach((i, k) => { soft.set(got.subarray(k * 4, k * 4 + 4), i * 4); state[i] = wrong[k] > rays * .3 ? 0 : 2 });
    // less noise: mix with neighbours on the same surface
    for (const step of [1, 2, 3]) { const next = soft.slice(); for (let y = 6; y < S - 6; y++) for (let x = 6; x < S - 6; x++) { const i = y * S + x; if (!state[i]) continue; let r = 0, g = 0, b = 0, w = 0; const X = where[i * 8], Y = where[i * 8 + 1], Z = where[i * 8 + 2], A = where[i * 8 + 4], B = where[i * 8 + 5], C = where[i * 8 + 6], limit = (step * 2.6 / atlas.density) ** 2 * 2; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const j = i + (v * S + u) * step; if (!state[j]) continue; const d = (where[j * 8] - X) ** 2 + (where[j * 8 + 1] - Y) ** 2 + (where[j * 8 + 2] - Z) ** 2; const same = where[j * 8 + 4] * A + where[j * 8 + 5] * B + where[j * 8 + 6] * C; if (d > limit || same < .94) continue; const k = ((same - .94) / .06) ** 2 / (1 + (u * u + v * v) * .3); /* a ball stays round */ r += soft[j * 4] * k; g += soft[j * 4 + 1] * k; b += soft[j * 4 + 2] * k; w += k } next[i * 4] = r / w; next[i * 4 + 1] = g / w; next[i * 4 + 2] = b / w } soft = next }
    for (let i = 0; i < S * S; i++) if (state[i]) for (let q = 0; q < 3; q++) soft[i * 4 + q] += soft[i * 4 + 3] * t.sun.color[q];
    for (let round = 0; round < 4; round++) { const now = state.slice(); for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; if (now[i]) continue; let n = 0, r = 0, g = 0, b = 0; for (const j of [i - 1, i + 1, i - S, i + S, i - S - 1, i - S + 1, i + S - 1, i + S + 1]) if (now[j]) { n++; r += soft[j * 4]; g += soft[j * 4 + 1]; b += soft[j * 4 + 2] } if (n) { soft[i * 4] = r / n; soft[i * 4 + 1] = g / n; soft[i * 4 + 2] = b / n; state[i] = 1 } } }
    const probes = new Float32Array(air * 4); for (let k = 0; k < air; k++) { const o = (used.length + k) * 4; for (let q = 0; q < 3; q++) probes[k * 4 + q] = got[o + q] + got[o + 3] * t.sun.color[q]; probes[k * 4 + 3] = wrong[used.length + k] > rays * .3 ? 0 : 1 }
    // the picture is made here too, so the game does not wait for it
    const code = v => Math.round(Math.sqrt(Math.min(1, Math.max(0, v) / range)) * 255), canvas = new OffscreenCanvas(S, S), pixels = new ImageData(S, S); for (let i = 0; i < S * S; i++) { for (let q = 0; q < 3; q++) pixels.data[i * 4 + q] = code(soft[i * 4 + q]); pixels.data[i * 4 + 3] = 255 } canvas.getContext('2d').putImageData(pixels, 0, 0); const coded = new Uint8Array(probes.length).map((_, i) => i % 4 === 3 ? probes[i] * 255 : code(probes[i]));
    out[name] = { probes: coded, file: keep && new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 1 })).arrayBuffer()), picture: await createImageBitmap(pixels, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) }; say(`bake ${name}: ${Math.round(performance.now() - start)} ms`);
  }
  device.destroy(); return out;
}

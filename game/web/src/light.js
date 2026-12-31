// The light of the rooms. It is made once for each room and kept in a file, so a room opens in a moment.
import * as THREE from 'three';
import { bake, SIDES } from './bake.js';
import { blendLight, exposure, haze, RANGE, raw, sunWay, takeReflections, townLit, townSky, townSun } from './shade.js';

/** So much higher is the town when you stand in the street. */
export const STREET = 61.86;
export const times = {
  day: { exposure: 1.5, haze: '#cfe3ee', lamps: { lampOffice: 2.4, lampWarm: 2, lampStrip: 2.2 }, power: .55, sun: { way: [-13, 12.5, -7.5], color: [4.6, 4.1, 3.3], soft: .035 }, sky: [2.6, 2.6, 2.7], town: { sky: [.62, .7, .8], sun: [1.1, .98, .82], lit: 0 }, least: .78 },
  evening: { exposure: 1.5, haze: '#b98391', lamps: { lampOffice: 3, lampWarm: 3.2, lampStrip: 3 }, power: 1.15, sun: { way: [-15, 3.6, -9], color: [2.1, 1.0, .5], soft: .05 }, sky: [1.1, 1.05, 1.2], town: { sky: [.22, .19, .3], sun: [.95, .42, .26], lit: 1.3 }, least: .62 },
  night: { exposure: 1.5, haze: '#141b33', lamps: { lampOffice: 3, lampWarm: 3.2, lampStrip: 3 }, power: 1.3, sun: { way: [-9, 12, -11], color: [.1, .13, .2], soft: .04 }, sky: [.05, .07, .13], town: { sky: [.05, .06, .11], sun: [.06, .08, .13], lit: 1.6 }, least: .58 },
};
/** A low sun in the morning has the light of the evening, but its own sky. */
const lightOf = mix => { const all = {}; for (const [k, v] of Object.entries(mix)) { const t = k === 'morning' ? 'evening' : k; all[t] = (all[t] ?? 0) + v } return all };
const lampKinds = { lampOffice: { color: [1, .88, .72], perMetre: .5, least: .35, down: 1.2 }, lampWarm: { color: [1, .68, .38], perMetre: 0, least: .55, down: 0 }, lampStrip: { color: [1, .7, .4], perMetre: .16, least: .012, down: 0 } };
const bright = c => c.r * .3 + c.g * .59 + c.b * .11;

export class Light {
  /** files: { read(name) → Response or null, keep(name, bytes) } */
  constructor(renderer, city, materials, files, say) { Object.assign(this, { renderer, city, materials, files, say, now: { day: 1 } }); this.air = Array.from({ length: 6 }, () => new THREE.Color()) }

  /** The name of the light files: it changes when the room or its windows change. */
  stamp(room, doors) { let h = 2166136261; const add = v => { h = Math.imul(h ^ (v & 65535), 16777619) }; for (const c of room.atlas.charts) { add(c.w * 257 + c.h); add(c.x + c.y * 31) } for (const { g, name } of room.atlas.parts) { const p = g.attributes.position.array, c = g.attributes.color.array; for (let i = 0; i < 3; i++) add(Math.round(c[i] * 99)); for (const ch of name) add(ch.charCodeAt(0)); add(Math.round(p[0] * 50)); add(Math.round(p[1] * 50)); add(Math.round(p[2] * 50)) } for (const ch of doors) add(ch.charCodeAt(0)); return `${room.kind}-${(h >>> 0).toString(36)}` }

  /** Reads the light of a room, or makes it. `next` are the rooms that you see through its glass. */
  async prepare(room, next, step = () => {}, { rays = 40, fresh, keep, only, gentle } = {}) {
    const name = this.stamp(room, next.map(r => r.kind).sort().join());
    let missing = Object.keys(times); if (!fresh) try { const parts = await Promise.all(missing.map(async t => { const [p, a] = await Promise.all([this.files.read(`${name}-${t}.webp`), this.files.read(`${name}-${t}.bin`)]); return p && a && [t, await createImageBitmap(await p.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), new Uint8Array(await a.arrayBuffer())] })); for (const [t, p, a] of parts.filter(Boolean)) this.use(room, t, p, a); missing = missing.filter((_, i) => !parts[i]); if (!missing.length) return true } catch (e) { this.say('light files: ' + e.message) }
    if (only) return false; this.say(`making the light of ${room.kind} ${name}${missing.length < 3 ? ': ' + missing.join() : ''}`); const parts = room.atlas.parts.map(({ g, name }) => ({ name, P: g.attributes.position.array.slice(), N: g.attributes.normal.array.slice(), L: g.attributes.uv1.array.slice(), C: g.attributes.color.array.slice(), I: g.index.array.slice() })), near = room.box.clone().expandByScalar(7), lampsOf = (r, all) => (r.atlas.lamps ?? []).filter(l => all || near.intersectsBox(l.box));
    for (const r of next) if (r.kind === 'hall') for (const { g, name } of r.atlas.parts) { g.computeBoundingBox(); if (near.intersectsBox(g.boundingBox)) parts.push({ name, stub: true, P: g.attributes.position.array.slice(), C: g.attributes.color.array.slice(), I: g.index.array.slice() }) } else { const P = new Float32Array(r.stub().flat()); parts.push({ name: 'wall', stub: true, P, C: new Float32Array(P.length).fill(.6), I: Uint32Array.from({ length: P.length / 3 }, (_, i) => i) }) }
    const looks = Object.fromEntries(Object.entries(this.materials).filter(([, m]) => m.baked).map(([n, m]) => [n, { average: m.average, metal: m.metal }])), jobs = {}, before = this.now;
    for (const t of missing) { const look = times[t]; this.sky({ [t]: 1 }); const seen = this.outside(t, room.low); this.sky(before); const l = Math.hypot(...look.sun.way), lamps = [...lampsOf(room, true), ...next.filter(r => r.kind === 'hall').flatMap(r => lampsOf(r))].map(({ name: kind, box }) => { const s = lampKinds[kind], size = box.getSize(new THREE.Vector3()), long = Math.max(size.x, size.y, size.z); return { min: box.min.toArray(), max: box.max.toArray(), color: s.color, down: s.down, power: look.power * (long < .1 && kind === 'lampOffice' ? .8 : Math.max(s.least, long * s.perMetre)) } }); for (const r of next) if (r.kind !== 'hall') { const c = r.box.getCenter(new THREE.Vector3()); lamps.push({ min: [c.x - 3, 2.9, c.z - 1.5], max: [c.x + 3, 2.92, c.z + 1.5], color: [1, .85, .66], down: 1, power: look.power * 5 }) } jobs[t] = { sun: { ...look.sun, way: look.sun.way.map(v => v / l) }, sky: look.sky, outside: await seen, lamps } }
    const { size: S, density } = room.atlas, made = await bake({ size: S, density, parts }, looks, jobs, { rays, probes: room.probes, range: RANGE, keep, say: this.say, step, ...(gentle ? { gentle: 1 } : {}) });
    for (const [t, { picture, probes, file }] of Object.entries(made)) { if (keep) { await this.files.keep(`${name}-${t}.webp`, file); await this.files.keep(`${name}-${t}.bin`, probes) } this.use(room, t, picture, probes) } return false;
  }
  use(room, time, picture, probes) { const t = new THREE.Texture(picture); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; room.light[time]?.map.dispose(); room.light[time] = { map: t, probes } }

  /** What you see through the windows, as six small pictures. It lights the rooms. */
  async outside(time, low) {
    const kept = this.seen ??= {}, key = time + (low ? 'low' : ''); if (kept[key]) return kept[key]; const { renderer, city } = this, home = city.group.parent, eye = new THREE.PerspectiveCamera(90, 1, .5, 1800), target = new THREE.RenderTarget(32, 32, { type: THREE.HalfFloatType }), out = new Float32Array(6 * 1024 * 4), only = new THREE.Scene(), ways = [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]], targets = ways.map(() => new THREE.RenderTarget(32, 32, { type: THREE.HalfFloatType })); target.dispose(); only.add(city.group); const high = city.group.position.y; city.group.position.y = low ? STREET : 0; raw.value = 1;
    ways.forEach(([way, up], i) => { eye.position.set(0, 1.5, -4); eye.up.set(...up); eye.lookAt(way[0], 1.5 + way[1], -4 + way[2]); renderer.setRenderTarget(targets[i]); renderer.render(only, eye) }); renderer.setRenderTarget(null); raw.value = 0; home?.add(city.group); city.group.position.y = high;
    for (const [i, t] of targets.entries()) { const data = await renderer.readRenderTargetPixelsAsync(t, 0, 0, 32, 32); for (let q = 0; q < 4096; q++) out[i * 4096 + q] = data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(data[q]) : data[q]; t.dispose() } return kept[key] = out;
  }
  /** The town and the sky. A mix has one time, or two: { day: .3, evening: .7 }. */
  sky(mix) {
    haze.value.setRGB(0, 0, 0); sunWay.value.set(0, 0, 0); townSky.value.setRGB(0, 0, 0); townSun.value.setRGB(0, 0, 0); townLit.value = 0;
    for (const [k, v] of Object.entries(lightOf(mix))) { const t = times[k]; haze.value.add(help.set(t.haze).multiplyScalar(v)); sunWay.value.addScaledVector(way.set(...t.sun.way).normalize(), v); townSky.value.add(help.setRGB(...t.town.sky).multiplyScalar(v)); townSun.value.add(help.setRGB(...t.town.sun).multiplyScalar(v)); townLit.value += t.town.lit * v } sunWay.value.normalize(); this.city.set(mix);
  }

  /** The light in the air at one place, from six sides. */
  at(room, x, y, z) {
    const { from, step, size } = room.probes, p = room.air, { air } = this, at = [x, y, z].map((v, i) => Math.max(0, Math.min(size[i] - 1.001, (v - from[i]) / step))), low = at.map(Math.floor); let all = 0; for (const c of air) c.setRGB(0, 0, 0); if (!p) { for (const c of air) c.setRGB(.5, .5, .5); return air }
    for (let i = 0; i < 8; i++) { const q = [i & 1, i >> 1 & 1, i >> 2], w = q.reduce((s, o, a) => s * (o ? at[a] - low[a] : 1 - at[a] + low[a]), 1), n = (((low[2] + q[2]) * size[1] + low[1] + q[1]) * size[0] + low[0] + q[0]) * 6; for (let s = 0; s < 6; s++) { const o = (n + s) * 4, k = w * (p[o + 3] / 255); if (!s) all += k; const f = v => (v / 255) ** 2 * RANGE * k; air[s].r += f(p[o]); air[s].g += f(p[o + 1]); air[s].b += f(p[o + 2]) } }
    for (const c of air) c.multiplyScalar(1 / Math.max(.05, all)); return air;
  }
  person(p, room, dt) {
    const g = p.group.position, a = this.at(room, g.x, 1.35, g.z), k = 1 - Math.exp(-dt * 6), { low, high, key } = p.light, middle = tint.setRGB(0, 0, 0); way.set(0, .25, 0); let top = a[0]; for (let i = 0; i < 6; i++) { middle.r += a[i].r / 6; middle.g += a[i].g / 6; middle.b += a[i].b / 6; const b = bright(a[i]); way.x += SIDES[i][0] * b; way.y += SIDES[i][1] * b; way.z += SIDES[i][2] * b; if (b > bright(top)) top = a[i] }
    const m = bright(middle), even = 1 / Math.max(.25, Math.min(1, m / .42)); low.value.lerp(help.copy(middle).multiplyScalar(.62 * even), k); high.value.lerp(help.copy(middle).multiplyScalar(.86 * even), k); const strong = Math.min(1.1, Math.max(.4, bright(top) / Math.max(.05, m) - .8)) * m * even / Math.max(.05, bright(top)); key.value.lerp(help.copy(top).multiplyScalar(strong * .75), k); p.light.way.value.lerp(way.normalize(), k).normalize();
  }
  /** A person in the open air. */
  outdoor(p, dt) { const k = 1 - Math.exp(-dt * 6), { low, high, key } = p.light; low.value.lerp(help.copy(townSky.value).multiplyScalar(.8).addScalar(.06), k); high.value.lerp(help.copy(townSky.value).multiplyScalar(1.05).addScalar(.08), k); key.value.lerp(help.copy(townSun.value).multiplyScalar(.55), k); p.light.way.value.lerp(sunWay.value, k).normalize() }
  /** The time of the day for all rooms. Between two times both light pictures are mixed into one here, so a frame costs the same as before. */
  set(mix, rooms) {
    const all = Object.entries(lightOf(mix)).map(([k, v]) => [times[k], v, k]), sum = f => all.reduce((s, [t, v]) => s + f(t) * v, 0), least = sum(t => t.least); this.now = mix; this.sky(mix); exposure.value = sum(t => t.exposure); for (const kind of Object.keys(times.day.lamps)) this.materials[kind].material.userData.power.value = sum(t => t.lamps[kind]); this.materials.signal.material.userData.power.value = 2;
    for (const r of rooms) { this.mix(r, all.filter(a => r.light[a[2]])); for (const m of r.pictures) { const w = m.userData.way, p = new THREE.Vector3().setFromMatrixPosition(m.matrix), a = this.at(r, p.x + w.x * .3, p.y + w.y * .3, p.z + w.z * .3), side = Math.abs(w.y) > .7 ? 2 : Math.abs(w.x) > Math.abs(w.z) ? w.x > 0 ? 0 : 1 : w.z > 0 ? 4 : 5; const c = m.userData.light.copy(a[side]), b = bright(c); if (b < least) c.lerp(help.setRGB(1, .97, .92).multiplyScalar(least), 1 - b / least) } }
  }
  mix(r, all) {
    if (!all.length) return; const [a, b] = all.map(([, v, k]) => ({ ...r.light[k], v })); if (!b) { r.space.light = a.map; r.air = a.probes; return } const k = b.v / (a.v + b.v), S = a.map.image.width;
    r.blend ??= new THREE.RenderTarget(S, S, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); blendLight(this.renderer, a.map, b.map, k, r.blend); r.space.light = r.blend.texture; r.air = a.probes.map((v, i) => Math.round(v + (b.probes[i] - v) * k));
  }
  reflect(scene, rooms) { takeReflections(this.renderer, scene, rooms.map(r => r.space)) }
}
const tint = new THREE.Color(), help = new THREE.Color(), way = new THREE.Vector3();

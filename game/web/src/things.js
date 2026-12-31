// Your own things: a television, a sofa, plants, lamps... You put them where you want, in every room.
// The light of a room is made in advance, so a thing takes its light from the air around it: it can move at any time.
import * as THREE from 'three';
import { FRAME, PI, poster, worldMap } from './build.js';
import { Kit, round, setSeed, tube } from './parts.js';
import * as F from './furniture.js';
import { canvasOf } from './materials.js';
import { flat, footShadow, RANGE } from './shade.js';
import { WorkScreen } from './work.js';
import { SIDES } from './bake.js';
import { freeNear, push } from './walk.js';
import { play } from './sounds.js';
import { T } from './words.js';

const cloth = ['#8f9ba0', '#2f5a5c', '#b5533c', '#c98b3a', '#7c3440', '#27395c', '#5d7a5a', '#d8c8ad'], leg = (k, x, z, h, r = .018) => k.add('walnut', tube(r, h), [x, h / 2, z]);
/** w and d: the place on the floor. wall: it hangs there. flat: people walk over it. colors: what the key V changes. */
export const catalog = {
  tv: { label: 'Ayaklı televizyon', w: 1.5, d: .5, screen: { w: 1.44, h: .81, y: 1.35, z: .031 }, build: k => { k.add('black', round(1.5, .87, .05, .012), [0, 1.35, 0], { color: '#121318' }); for (const s of [-1, 1]) { k.add('black', round(.05, 1.35, .05, .01), [s * .36, .7, -.05], FRAME); k.add('black', round(.05, .05, .5, .015), [s * .36, .06, 0], FRAME) } k.add('walnut', round(.9, .03, .34, .008), [0, .5, 0]); k.add('black', round(.5, .05, .08, .015), [0, .54, .05], { color: '#17181d' }); F.smallPlant(k, [.36, .515, .03], 1.1) } },
  walltv: { label: 'Duvar televizyonu', w: 1.86, d: .1, h: 1.06, wall: true, screen: { w: 1.8, h: 1.0125, y: 0, z: .031 }, build: k => k.add('black', round(1.86, 1.07, .05, .012), [0, 0, 0], { color: '#121318' }) },
  sofa: { label: 'Koltuk', w: 1.9, d: .9, colors: cloth, build: (k, c) => F.sofa(k, [0, 0, 0], 0, 1.9, c) },
  armchair: { label: 'Tekli koltuk', w: .8, d: .8, colors: cloth, build: (k, c) => { k.add('fabric', round(.76, .2, .72, .05, 2), [0, .32, 0], { color: c }); k.add('fabric', round(.76, .58, .17, .06, 2), [0, .66, -.3], { turn: [-.14, 0, 0], color: c }); for (const s of [-1, 1]) { k.add('fabric', round(.15, .34, .7, .05, 2), [s * .34, .46, 0], { color: c }); for (const z of [-.28, .28]) k.add('walnut', tube(.018, .22), [s * .3, .11, z]) } } },
  chair: { label: 'Sandalye', w: .6, d: .6, colors: cloth, build: (k, c) => F.chair(k, [0, 0, 0], 0, { cloth: c }) },
  stool: { label: 'Tabure', w: .38, d: .38, build: k => F.stool(k, [0, 0, 0]) },
  table: { label: 'Masa', w: 1.8, d: .9, colors: ['oak', 'walnut'], build: (k, c) => { k.add(c, round(1.8, .05, .9, .012), [0, .735, 0]); for (const x of [-.82, .82]) for (const z of [-.38, .38]) k.add('black', round(.05, .71, .05, .006), [x, .355, z], FRAME); F.notebook(k, [-.4, .764, .1], .3, '#5a3524'); F.mug(k, [.3, .76, -.1], '#e9e2d6', 1) } },
  lowtable: { label: 'Sehpa', w: .84, d: .84, build: k => F.lowTable(k, [0, 0, 0], .42) },
  tea: { label: 'Çay sehpası', w: .6, d: .6, build: k => { k.add('walnut', tube(.3, .03), [0, .46, 0]); k.add('brass', tube(.02, .44), [0, .23, 0]); k.add('brass', tube(.17, .02, .15), [0, .01, 0]); k.add('steel', tube(.24, .008), [0, .48, 0]); for (let i = 0; i < 4; i++) F.teaGlass(k, [Math.sin(i * 1.57) * .13, .485, Math.cos(i * 1.57) * .13], i) } },
  shelf: { label: 'Kitaplık', w: 1.3, d: .36, colors: ['oak', 'walnut'], build: (k, c) => F.shelf(k, [0, 0, 0], 0, { w: 1.3, h: 2, rows: 5, cols: 2, wood: c }) },
  lamp: { label: 'Lambader', w: .34, d: .34, build: k => F.floorLamp(k, [0, 0, 0]) },
  plant: { label: 'Büyük bitki', w: .5, d: .5, build: k => F.bigLeaf(k, [0, 0, 0], 1) },
  tree: { label: 'Ağaç', w: .5, d: .5, build: k => F.tree(k, [0, 0, 0], 2.1) },
  rug: { label: 'Halı', w: 2.4, d: 1.7, flat: true, colors: cloth, build: (k, c) => { k.add('rug', round(2.4, .014, 1.7, .005), [0, .012, 0], { color: c }); k.add('rug', round(2.2, .016, 1.5, .005), [0, .0125, 0], { color: '#f2ead9' }); k.add('rug', round(2.1, .018, 1.4, .005), [0, .013, 0], { color: c }) } },
  picture: { label: 'Tablo', w: .8, d: .05, h: 1.1, wall: true, colors: [0, 1, 2], picture: { w: .74, h: 1.04, size: [500, 700], draw: i => poster(i) }, build: k => k.add('walnut', round(.82, 1.12, .035, .006), [0, 0, 0]) },
  map: { label: 'Harita', w: 1.7, d: .05, h: .85, wall: true, picture: { w: 1.6, h: .73, size: [1024, 468], draw: () => p => worldMap(p, 1024, 468) }, build: k => k.add('oak', round(1.7, .83, .035, .006), [0, 0, 0]) },
};
export const kinds = Object.keys(catalog), MANY = 60; // more things than this are refused

let even; const evenLight = () => { if (!even) { const v = Math.round(Math.sqrt(1 / RANGE) * 255); even = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); even.needsUpdate = true } return even };
let shadow; const plane = new THREE.PlaneGeometry(1, 1);

/** One thing. `room` gives the light and the reflections. */
export class Thing {
  constructor(materials, { kind, color = 0 }) {
    const c = this.look = catalog[kind], group = this.group = new THREE.Group(), atlas = { split: g => { g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(.5), 2)); return g } }, k = new Kit(materials, atlas); this.kind = kind; this.color = color; this.room = null; setSeed(kinds.indexOf(kind) * 997 + 41); c.build(k, c.colors?.[color % c.colors.length]);
    this.space = { min: new THREE.Vector3(), max: new THREE.Vector3(), eye: new THREE.Vector3(), light: evenLight(), cube: null }; const { space } = this; k.finish(group, space); this.parts = group.children.filter(m => m.geometry.attributes.color).map(mesh => ({ mesh, tint: mesh.geometry.attributes.color.array.slice() }));
    if (c.screen) { this.work = new WorkScreen(c.screen.w, c.screen.h); this.work.mesh.position.set(0, c.screen.y, c.screen.z); group.add(this.work.mesh) }
    if (c.picture) { const { w, h, size, draw } = c.picture, m = this.image = new THREE.Mesh(plane, flat()); m.scale.set(w, h, 1); m.position.z = .021; m.renderOrder = 3; m.userData = { map: canvasOf(...size, draw(color)), light: new THREE.Color(1, 1, 1) }; group.add(m) }
    if (!c.wall && !c.flat) { const m = new THREE.Mesh(plane, shadow ??= footShadow()); m.rotation.x = -PI / 2; m.position.y = .02; m.scale.set(c.w * 1.25, c.d * 1.3, 1); m.renderOrder = 9; group.add(m) }
  }
  put({ x, y = 0, z, turn }) { this.group.position.set(x, y, z); this.group.rotation.y = turn; this.at = { x, y, z, turn }; return this }
  /** The light at this place, in four heights. `tone` is red while there is no room for it. */
  lightUp(light, room, tone = 1) {
    if (!room) return; this.room = room; const { space, group, at } = this, s = Math.sin(at.turn), c = Math.cos(at.turn), top = this.look.wall ? 0 : 2; space.min.copy(room.space.min); space.max.copy(room.space.max); space.eye.copy(room.space.eye); Object.defineProperty(space, 'cube', { configurable: true, get: () => room.space.cube });
    const ahead = this.look.wall ? .35 : 0, rows = [.3, .9, 1.5, 2.1].map(h => light.at(room, at.x + s * ahead, this.look.wall ? at.y : h, at.z + c * ahead).map(a => [a.r, a.g, a.b])), floor = this.look.wall || this.look.flat; group.updateMatrixWorld(true);
    for (const { mesh, tint } of this.parts) { const { position: P, normal: N, color: C } = mesh.geometry.attributes, a = C.array; for (let i = 0; i < P.count; i++) {
      const nx = N.getX(i) * c + N.getZ(i) * s, ny = N.getY(i), nz = N.getZ(i) * c - N.getX(i) * s, y = P.getY(i), h = Math.max(0, Math.min(2.99, (y - .3) / .6)), r0 = rows[h | 0], r1 = rows[(h | 0) + 1], f = h - (h | 0), wx = nx * nx, wy = ny * ny, wz = nz * nz, X = nx > 0 ? 0 : 1, Y = ny > 0 ? 2 : 3, Z = nz > 0 ? 4 : 5, dark = floor || !top ? 1 : .55 + .45 * Math.min(1, y / .45);
      for (let q = 0; q < 3; q++) { const l = (r0[X][q] * wx + r0[Y][q] * wy + r0[Z][q] * wz) * (1 - f) + (r1[X][q] * wx + r1[Y][q] * wy + r1[Z][q] * wz) * f; a[i * 3 + q] = tint[i * 3 + q] * l * dark * (tone === 1 ? 1 : q ? .25 : 1.6) } } C.needsUpdate = true }
    if (this.image) { const w = [s, 0, c], l = this.image.userData.light.setRGB(0, 0, 0); SIDES.forEach((d, i) => { const k = Math.max(0, d[0] * w[0] + d[2] * w[2]) ** 2; l.r += rows[1][i][0] * k; l.g += rows[1][i][1] * k; l.b += rows[1][i][2] * k }); const b = l.r * .3 + l.g * .6 + l.b * .1; if (b < .62) l.lerp(GREY, 1 - b / .62) }
  }
  /** Small squares on the floor where nobody can walk. */
  solids() {
    const { w, d, wall, flat: soft } = this.look; if (soft || wall && this.at.y > 1.9) return []; if (wall) return []; const { x, z, turn } = this.at, long = Math.max(w, d), thin = Math.min(w, d), n = Math.ceil(long / thin - .01), s = Math.sin(turn), c = Math.cos(turn), hw = (w > d ? w / n : w) / 2, hd = (w > d ? d : d / n) / 2, rx = Math.abs(c) * hw + Math.abs(s) * hd, rz = Math.abs(s) * hw + Math.abs(c) * hd;
    return Array.from({ length: n }, (_, i) => { const o = -long / 2 + long / n * (i + .5), [lx, lz] = w > d ? [o, 0] : [0, o], cx = x + lx * c + lz * s, cz = z - lx * s + lz * c; return [cx - rx, cx + rx, cz - rz, cz + rz] });
  }
  /** All corners must be inside the room. */
  corners() { const { w, d } = this.look, { x, z, turn } = this.at, s = Math.sin(turn), c = Math.cos(turn); return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ x: x + a * w / 2 * c + b * d / 2 * s, z: z - a * w / 2 * s + b * d / 2 * c })) }
  dispose() { this.group.removeFromParent(); this.group.traverse(o => { if (o.isMesh && o.geometry !== plane) o.geometry.dispose() }); this.image?.userData.map.dispose() }
}
const GREY = new THREE.Color(.62, .6, .57), sit = 15 * PI / 180, round2 = v => Math.round(v * 100) / 100;

/** The things on one floor: your own, or those of somebody that you visit. */
export class Shown {
  constructor(game, floor) { this.game = game; this.floor = floor; this.list = []; floor.extra = () => this.list.flatMap(t => this.roomOf(t) ? t.solids() : []) }
  /** records: { kind, color, room, x, y, z, turn } */
  add(record) { const t = new Thing(this.game.materials, record).put(record); t.record = record; this.list.push(t); this.game.scene.add(t.group); this.light(t); if (this.floor === this.game.floor) this.game.gadgets?.hang(t); return t }
  /** The room of a thing, or nothing while the room is not there (an office that is still made, a corridor that got shorter). */
  roomOf(t) { const { room, x } = t.record, r = room === 'boss' || room === 'hall' ? this.floor[room] : this.floor.offices.get(room); return r && x > r.box.min.x - .1 && x < r.box.max.x + .1 ? r : undefined }
  light(t) { t.lightUp(this.game.light, this.roomOf(t)) }
  relight() { for (const t of this.list) this.light(t) }
  remove(t) { this.list = this.list.filter(x => x !== t); t.dispose() }
  update() { const on = this.game.here === this.floor; for (const t of this.list) { const room = this.roomOf(t); t.group.visible = on && !!room?.seen; if (room && t.room !== room) this.light(t) } }
  works(room) { return this.list.filter(t => t.work && this.roomOf(t) === room).map(t => t.work) }
  clear() { for (const t of this.list) t.dispose(); this.list = [] }
}

/** Putting things in their places. The key B starts it. */
export class Decor extends Shown {
  constructor(game) { super(game, game.floor); Object.assign(this, { on: false, hand: null, from: null, last: 0, turn: 0, bar: document.getElementById('decor') }); for (const r of game.team.things) if (r.kind in catalog) this.add(r); if (this.list.length) game.floor.solids() }
  save() { const { projects } = this.game.team; this.game.team.things = this.list.map(t => t.record).filter(r => r.room === 'boss' || r.room === 'hall' || projects.some(p => p.id === r.room)); this.game.team.save(); this.game.floor.solids(); this.game.online?.changed() }

  toggle() { this.on ? this.stop() : this.start() }
  start() { const { you, crew, online } = this.game; if (crew.busy || crew.maker.open || !you.free || online?.away) return false; this.on = true; you.getUp(); you.hold(); this.draw(); return true }
  stop() { this.drop(); this.on = false; this.bar.hidden = true }
  /** Takes a new thing in the hand, or an old one from its place. */
  take(kind, color = 0) { this.drop(); this.last = kinds.indexOf(kind); this.hand = new Thing(this.game.materials, { kind, color }); this.game.scene.add(this.hand.group); this.draw() }
  lift(t) { this.take(t.kind, t.color); this.turn = t.at.turn; this.from = t.record; this.remove(t); this.game.floor.solids() }
  /** Nothing gets lost: a thing that you moved goes back to its old place. */
  drop() { const { hand, from } = this; this.hand = this.from = null; hand?.dispose(); if (from) { this.add(from); this.game.floor.solids() } this.draw() }
  forget() { const t = this.hand ? null : this.seen; if (t) { this.remove(t); this.save() } else if (this.hand) { const { hand, from } = this; this.hand = this.from = null; hand.dispose(); if (from) this.save() } else return; play('put', .5); this.draw() }

  /** Where do you look? On the floor, or on a wall. */
  aim() {
    const { you, floor, camera } = this.game, ray = you.ray; ray.setFromCamera(you.held || this.game.testing ? CENTER : you.mouse, camera); const { origin: o, direction: d } = ray.ray, room = floor.at(o.x, o.z), t = this.hand.look, { min, max } = room.box;
    if (t.wall) { const hits = [[(min.x - o.x) / d.x, PI / 2, 'x'], [(max.x - o.x) / d.x, -PI / 2, 'x'], [(min.z - o.z) / d.z, 0, 'z'], [(max.z - o.z) / d.z, PI, 'z']].filter(h => h[0] > 0).sort((a, b) => a[0] - b[0]), [far, turn, axis] = hits[0] ?? [3, 0, 'z'], p = o.clone().addScaledVector(d, far), half = t.w / 2 + .05; if (axis === 'x') { p.x = turn > 0 ? min.x + .06 : max.x - .06; p.z = Math.max(min.z + half, Math.min(max.z - half, p.z)) } else { p.z = turn ? max.z - .06 : min.z + .06; p.x = Math.max(min.x + half, Math.min(max.x - half, p.x)) } return { room, x: round2(p.x), y: round2(Math.max(.35 + t.h / 2, Math.min(2.95 - t.h / 2, p.y))), z: round2(p.z), turn } }
    const far = d.y < -.05 ? Math.min(6, -o.y / d.y * Math.hypot(d.x, d.z)) : 6, flat = Math.hypot(d.x, d.z) || 1, go = Math.max(t.d / 2 + .6, far), x = o.x + d.x / flat * go, z = o.z + d.z / flat * go, there = floor.at(x, z), { min: a, max: b } = there.box, s = Math.abs(Math.sin(this.turn)), c = Math.abs(Math.cos(this.turn)), hx = t.w / 2 * c + t.d / 2 * s + .01, hz = t.w / 2 * s + t.d / 2 * c + .01, fit = (v, from, to) => round2(from > to ? (from + to) / 2 : Math.max(from, Math.min(to, Math.round(v * 20) / 20))); // it stops at the wall
    return { room: there, x: fit(x, a.x + hx, b.x - hx), y: 0, z: fit(z, a.z + hz, b.z - hz), turn: this.turn };
  }
  /** Why it cannot stand here, or null. Every desk and every door must stay free. */
  trouble(hand, room) {
    const { floor, crew, you } = this.game, b = room.box; if (this.list.length >= MANY) return T('Yer kalmadı: en çok {0} eşya', MANY); if (!hand.corners().every(p => p.x > b.min.x - .02 && p.x < b.max.x + .02 && p.z > b.min.z - .02 && p.z < b.max.z + .02)) return T('Odanın dışına taşıyor');
    if (hand.look.wall) return this.list.some(t => t.look.wall && this.roomOf(t) === room && Math.abs(t.at.turn - hand.at.turn) < .01 && Math.hypot(t.at.x - hand.at.x, t.at.z - hand.at.z) < (t.look.w + hand.look.w) / 2 && Math.abs(t.at.y - hand.at.y) < (t.look.h + hand.look.h) / 2) || !this.bare(hand, room) ? T('Duvarın burası boş değil') : null; if (hand.look.flat) return null;
    const mine = hand.solids(), hits = ([a, b, c, d], [e, f, g, h]) => a < f - .02 && b > e + .02 && c < h - .02 && d > g + .02; if (mine.some(m => floor.ground.solids.some(s => hits(m, s)))) return T('Burada başka bir eşya var'); const on = p => mine.some(([a, b, c, d]) => p.x > a - .22 && p.x < b + .22 && p.z > c - .22 && p.z < d + .22); if (on(you.at) || crew.staff.people.some(p => on(p.group.position))) return T('Burada biri duruyor');
    const goals = [...floor.rooms.flatMap(r => Object.values(r.seats)), ...floor.rooms.filter(r => r !== floor.hall).map(r => r.point(0, 0, r.kind === 'boss' ? .9 : -.9)), floor.hall.restDoor.outside, { x: 0, z: 7 }, { x: .1, z: 5.15 }], before = goals.map(freeNear), old = floor.extra; floor.extra = () => [...old(), ...mine]; floor.solids(); const shut = goals.some((g, i) => freeNear(g) > before[i] + .3); floor.extra = old; floor.solids(); return shut ? T('Bir masanın ya da kapının yolunu kapatıyor') : null;
  }
  /** Is there an empty wall behind it, and no window, door or picture? */
  bare({ at, look }, room) { const s = Math.sin(at.turn), c = Math.cos(at.turn), way = new THREE.Vector3(-s, 0, -c), { ray } = this.game.you; return [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].every(([a, b]) => { ray.set(new THREE.Vector3(at.x + s * .4 + a * look.w / 2 * c, at.y + b * look.h / 2, at.z + c * .4 - a * look.w / 2 * s), way); const hit = ray.intersectObject(room.world, true)[0]; return hit && hit.distance > .25 && hit.distance < .6 && !['glass', 'picture', 'page'].includes(hit.object.material.name) }) }
  update(dt) {
    super.update(); if (!this.on) return; const { you } = this.game; if (!you.walking || this.game.crew.busy || you.zoom) return this.stop(); this.seen = null;
    if (this.hand) { const p = this.aim(), key = [p.x, p.y, p.z, p.turn, p.room.id, this.hand.kind, this.hand.color].join(); if (key !== this.key) { this.key = key; this.place = p; this.hand.put(p); this.why = this.trouble(this.hand, p.room); this.hand.lightUp(this.game.light, p.room, this.why ? 2 : 1); this.draw() } }
    else { const ray = you.ray; ray.setFromCamera(you.held || this.game.testing ? CENTER : you.mouse, this.game.camera); let near = 5; for (const t of this.list) if (t.group.visible) { const hit = ray.intersectObject(t.group, true)[0]; if (hit && hit.distance < near) { near = hit.distance; this.seen = t } } if (this.seen !== this.shown) { this.shown = this.seen; this.draw() } }
  }
  /** Puts it down. The same kind stays in the hand only if you hold Shift. */
  click() {
    if (!this.hand) { if (this.seen) this.lift(this.seen); return } if (this.why) return play('no', .4); const { hand, place: p } = this, { kind, color } = hand, more = this.game.you.keys.has('ShiftLeft'); this.hand = this.from = null; hand.dispose(); this.add({ kind, color, room: p.room.id, x: p.x, y: p.y, z: p.z, turn: Math.round(p.turn * 1000) / 1000 }); this.save(); play('put'); push(this.game.you.at); this.key = null; if (more) this.take(kind, color); this.draw();
  }
  press(code) {
    const step = n => this.take(kinds[(this.last + n + kinds.length) % kinds.length], 0); if (code === 'KeyB') this.stop(); else if (code === 'Escape') this.hand ? this.drop() : this.stop(); else if (code === 'KeyE') this.hand ? step(1) : this.take(kinds[this.last]); else if (code === 'KeyQ') this.hand ? step(-1) : this.take(kinds[this.last]); else if (code === 'KeyR') this.wheel(1); else if (code === 'KeyX' || code === 'Delete') this.forget();
    else if (code === 'KeyV' && this.hand?.look.colors) { const { kind, color } = this.hand, { from } = this; this.from = null; this.take(kind, (color + 1) % catalog[kind].colors.length); this.from = from; this.key = null } else return ['KeyO', 'KeyT', 'KeyF'].includes(code); return true;
  }
  wheel(way) { if (!this.hand) return; const all = PI * 2; this.turn = (Math.round(this.turn / sit) * sit + way * sit + all) % all; this.key = null }
  draw() {
    const { bar } = this; bar.hidden = !this.on; if (!this.on) return; const el = (tag, textContent, more = {}) => Object.assign(document.createElement(tag), { textContent, ...more }), name = t => T(t.look.label), hand = this.hand;
    const row = el('div', ''); for (const kind of kinds) { const b = el('button', T(catalog[kind].label), { type: 'button', onclick: () => { b.blur(); this.take(kind) } }); b.setAttribute('aria-pressed', hand?.kind === kind); row.append(b) }
    bar.replaceChildren(row, el('p', hand ? this.why ? `${name(hand)}: ${this.why}` : [T('{0} · Tıkla: bırak', name(hand)), ...(hand.look.wall ? [] : [T('Tekerlek: döndür')]), ...(hand.look.colors ? [T('V: renk')] : []), T('Q / E: başka eşya'), T('X: sil'), T('Esc: vazgeç')].join(' · ') : this.seen ? T('{0} · Tıkla: taşı · X: sil', name(this.seen)) : T('E: eşya seç · Eşyaya bakıp tıkla: taşı · Tab: fareyle seç · B: bitir'), { className: hand && this.why ? 'bad' : '' }));
  }
}
const CENTER = new THREE.Vector2(0, 0);

// Out of the window: who jumps at the glass faster than 9 m/s breaks it, and flies over the town. The rooms are not changed:
// only the picture of one glass goes away, and it comes back later. Everything here is drawn only while you fly.
// In the air you never stand still, and every window of a room that is open to you is a way in.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { HIGH } from './build.js';
import { canvasOf } from './materials.js';
import { random, setSeed } from './parts.js';
import { flat, shard } from './shade.js';
import { PITCH, WIDE } from './shared.js';
import { freeNear, push } from './walk.js';
import { T } from './words.js';

export const FAST = 9; // metres in a second: at this speed the glass still holds
export const SLOW = 7, STEADY = 14, SWIFT = 24, QUICK = 42; // how fast you fly: with S, without keys, with W, and with Shift
const BAR = 2.42, WIDTH = .5, STREET = -62, TOP = 130, EDGE = 300, END = 340, ROOF = 27.4, NEAR = 50; // the bar over the big glass, your size, the lowest and the highest place, the end of the town, our roof, and how far the rooms are drawn
const LOW = -.42, HI = 3.42, NORTH = -8.08, SOUTH = 8.98, STILL = .15; // our floor from outside: its lowest and highest line and its two fronts, and how long you remember a wall that you touched
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), RISE = v3(0, 1), A = v3(), B = v3(), C = v3(), L = v3(), W = v3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = v3(1, 1, 1), limit = (v, a, b) => Math.max(a, Math.min(b, v));
const LIE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(-1), v3(0, 0, -1), v3(0, -1))); // the body lies in the air: the head goes first, and the front looks down

export class Flight {
  constructor(game) { Object.assign(this, { game, on: false, phase: '', P: v3(), v: v3(), way: null, H: v3(0, 0, 1), wish: v3(0, 0, 1), pace: STEADY, walls: [], led: null, holes: [], gaps: [], solids: [], tip: 0, time: 0, tilt: 0, group: new THREE.Group(), away: false, ready: 0, nth: 0, warming: 0, rest: 1.5, late: new THREE.Quaternion(), broken: 0 }); this.group.visible = false; game.scene.add(this.group) }
  /** The window that broke last. */
  get hole() { return this.holes.at(-1) ?? null }
  /** Only in your own building, and only while no other person can see you. */
  can() { const { here, floor, online, decor, you } = this.game; return here === floor && online.state === 'off' && !decor.on && !you.arm }

  // ---------- the glass ----------
  /** Called before a step. Returns true when this step goes through a glass. */
  breaks(dt) {
    const { you, floor } = this.game, b = you.body, speed = Math.hypot(b.vx, b.vz); if (speed > 7 && this.ready < 4) this.prepare(); if (speed <= FAST + 1e-6 || !(b.y > 0 || b.vy > 0) || !(dt > 0) || !this.can()) return false;
    for (const room of floor.rooms) for (const pane of room.panes ?? []) {
      pane.back ??= pane.m.clone().invert(); A.set(b.at.x, 0, b.at.z).applyMatrix4(pane.back); B.set(b.at.x + b.vx * dt, 0, b.at.z + b.vz * dt).applyMatrix4(pane.back); if (A.z < .4 || B.z > .46 || (A.z - B.z) / dt < 1.5) continue;
      const x = A.x + (B.x - A.x) * limit((A.z - .46) / (A.z - B.z), 0, 1); if (Math.abs(x) > pane.length / 2) continue; const hole = opening(pane, limit(Math.floor((x / pane.length + .5) * pane.parts), 0, pane.parts - 1)), spot = v3(limit(x, hole.a + .3, hole.b - .3), 0, .47).applyMatrix4(pane.m); if (push(spot)) continue; // a cupboard or a sofa is in front of it
      this.start(room, pane, hole, spot); return true;
    } return false;
  }
  start(room, pane, part, spot) {
    const { game } = this, { you, crew } = game, b = you.body, { staff } = crew; this.prepare(); this.warmed(); const back = spot.clone().applyMatrix4(pane.back).setZ(1.3).applyMatrix4(pane.m); this.P.copy(you.eye); this.v.set(b.vx, Math.max(0, b.vy) * .5 + .6, b.vz); this.crack(room, pane, part, spot);
    Object.assign(this, { on: true, phase: 'out', way: { room, pane, ...part }, walls: [], led: null, time: 0, tip: 0, tilt: 0 }); if (game.floor.rooms !== this.built) this.build(); this.fit(); this.group.visible = true; b.at.set(back.x, 0, back.z); push(b.at); Object.assign(b, { vx: 0, vz: 0, y: 0, vy: 0, hops: 0 }); this.inside = { x: b.at.x, z: b.at.z, turn: you.turn, pitch: you.pitch }; game.tea.leave(); you.dip = 0; you.low = false; this.late.copy(game.camera.quaternion);
    if (staff.talking) { const p = staff.talking; p.state = 'come'; p.again = 0; p.talking = false; staff.talking = null; staff.card(null) } // the talk goes on when you are back
  }
  /** One part of a window breaks. The pieces fly the way you fly. When it is open already, you only go through. */
  crack(room, pane, part, spot) {
    let hole = this.holes.find(h => h.pane === pane); if (hole) this.holes.splice(this.holes.indexOf(hole), 1); else hole = { room, pane, gone: [], wait: 5 }; this.holes.push(hole); Object.assign(hole, { a: part.a, b: part.b, lo: part.lo, hi: part.hi }); if (hole.gone.includes(part.i)) return;
    hole.gone.push(part.i); this.open(hole); this.shatter(); this.game.sound.play('window', spot.clone().setY(1.3)); this.broken++;
  }
  /** Takes the picture of the glass away and puts the rest around the holes. */
  open(hole) {
    const { room, pane, gone } = hole, { length, m, low, parts } = pane, half = length / 2, y0 = low + .02, y1 = HIGH - .02, add = (g, material) => { g.applyMatrix4(m); const o = new THREE.Mesh(g, material); o.renderOrder = material.userData.order; o.userData.space = room.space; o.matrixAutoUpdate = false; hole.group.add(o); return o }; if (!hole.group) { hole.group = new THREE.Group(); hole.sharp = new Set(); room.world.add(hole.group) }
    if (!hole.old) { const corners = [[-half, y0], [half, y0], [half, y1], [-half, y1]].map(([x, y]) => v3(x, y, 0).applyMatrix4(m)); for (const o of room.world.children) { if (o.name !== 'glass' || !o.isMesh) continue; const p = o.geometry.attributes.position, found = []; for (let i = 0; i < p.count; i++) if (corners.some(c => Math.abs(c.x - p.getX(i)) + Math.abs(c.y - p.getY(i)) + Math.abs(c.z - p.getZ(i)) < .01)) found.push(i); if (found.length !== 4) continue; hole.old = { p, points: found.map(i => [i, p.getX(i), p.getY(i), p.getZ(i)]) }; for (const i of found) p.setXYZ(i, ...corners[0].toArray()); p.needsUpdate = true; break } }
    if (!hole.old) return; if (hole.sheet) { hole.sheet.geometry.dispose(); hole.sheet.removeFromParent() } const sheet = (x0, x1, q0, q1) => new THREE.PlaneGeometry(x1 - x0, q1 - q0).translate((x0 + x1) / 2, (q0 + q1) / 2, 0);
    hole.sheet = add(mergeGeometries(Array.from({ length: parts }, (_, i) => { const { a, b, hi } = opening(pane, i); return sheet(a, b, gone.includes(i) ? hi : y0, y1) })), this.game.materials.glass.material); for (const i of gone) if (!hole.sharp.has(i)) { hole.sharp.add(i); const { a, b, lo, hi } = opening(pane, i); add(jagged(a + .03, b - .03, lo, hi - .03), this.look) }
  }
  /** The glass is new, the same as before. */
  mend(hole) { const i = this.holes.indexOf(hole); if (i < 0) return; this.holes.splice(i, 1); for (const o of hole.group.children) o.geometry.dispose(); hole.group.removeFromParent(); if (hole.old && this.game.floor.rooms.includes(hole.room)) { for (const [i, ...at] of hole.old.points) hole.old.p.setXYZ(i, ...at); hole.old.p.needsUpdate = true } }
  /** An office was built again while a window of it was open: the new room gets the same holes. */
  again() {
    const { floor } = this.game; for (const hole of [...this.holes]) { if (floor.rooms.includes(hole.room)) continue; const at = this.holes.indexOf(hole); this.mend(hole);
      for (const room of floor.rooms) for (const pane of room.panes ?? []) if (pane.length === hole.pane.length && pane.m.elements.every((v, i) => Math.abs(v - hole.pane.m.elements[i]) < .01)) { pane.back ??= pane.m.clone().invert(); const { a, b, lo, hi, wait, gone } = hole, next = { a, b, lo, hi, wait, gone, room, pane }; this.holes.splice(at, 0, next); this.open(next) } }
  }
  /** Are you so near to this window that it must stay open? */
  beside({ pane }) { const { you } = this.game, p = v3(you.at.x, 0, you.at.z).applyMatrix4(pane.back); return Math.abs(p.z) < 2.2 && Math.abs(p.x) < pane.length / 2 + .8 }
  /**
   * Where no office is, a wall with windows closes our floor, and it is solid. It is open only at a broken window behind it: that is your way out and in.
   * `build` makes the rest of the building. When it made a new one, the walls are made again too.
   */
  fit() {
    const { game: { floor, city }, group } = this; if (this.fitted !== this.own) {
      this.fitted = this.own; this.solids = this.boxes; for (const { mesh } of this.gaps) { mesh.geometry.dispose(); mesh.removeFromParent() } const columns = floor.edges.split(',').map(Number), y = (HI + LOW) / 2, h = HI - LOW, material = city.kinds[3], full = (c, south) => south && c === 0 || [...floor.offices.values()].some(({ box: { min, max } }) => (min.z > WIDE / 2) === south && Math.abs((min.x + max.x) / 2 - c * PITCH) < 1); this.gaps = [];
      for (const c of columns) for (const south of [true, false]) { if (full(c, south)) continue; const x = c * PITCH, a = south ? WIDE + .2 : NORTH - .15, b = south ? SOUTH + .15 : -.2, walls = [city.piece(PITCH, h, .3, x, y, south ? SOUTH : NORTH, 3, '#ffffff')];
        for (const [yes, e] of [[c === columns[0], x - PITCH / 2 + .15], [c === columns.at(-1), x + PITCH / 2 - .15]]) if (yes) walls.push(city.piece(.3, h, b - a - .3, e, y, (a + b) / 2 + (south ? -.15 : .15), 3, '#ffffff')); const mesh = new THREE.Mesh(mergeGeometries(walls), material); mesh.renderOrder = material.userData.order; mesh.frustumCulled = false; group.add(mesh); this.gaps.push({ mesh, box: [x - PITCH / 2, x + PITCH / 2, LOW, HI, a, b] }) }
    }
    const ways = this.holes.map(({ a, b, pane }) => v3((a + b) / 2, 1.5, -1).applyMatrix4(pane.m)); for (const g of this.gaps) { const [x0, x1, , , z0, z1] = g.box; g.shut = !ways.some(p => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1); g.mesh.visible = g.shut && !this.away } this.boxes = [...this.solids, ...this.gaps.filter(g => g.shut).map(g => g.box)];
  }
  shatter() { const { hole, v, fall } = this, { a, b, lo, hi, pane } = hole, way = v.clone().normalize(); fall.list = Array.from({ length: fall.instanceMatrix.count }, (_, i) => ({ at: v3(some(a, b), some(lo, hi), some(-.03, .03)).applyMatrix4(pane.m), v: v3().copy(way).multiplyScalar(i % 6 ? some(2, 10) : some(-2.5, -.4)).add(v3(some(-1.6, 1.6), some(-.6, 2.4), some(-1.6, 1.6))), axis: v3(some(-1, 1), some(-1, 1), some(-1, 1)).normalize(), turn: some(0, 6), spin: some(-11, 11), size: some(.3, 1.15), back: pane.back })); fall.age = 0; fall.count = fall.list.length; fall.visible = true }
  pieces(dt) {
    const { fall } = this; if (!fall?.visible) return; fall.age += dt; if (!fall.list) { if (fall.age > .5) fall.visible = this.warm.visible = false; return } if (fall.age > 6) { fall.visible = false; return } const small = limit((6 - fall.age) / 1.2, .001, 1);
    fall.list.forEach((s, i) => { s.v.y -= 9.2 * dt; s.at.addScaledVector(s.v, dt); s.turn += s.spin * dt; if (s.at.y < .012 && s.v.y < 0 && A.copy(s.at).applyMatrix4(s.back).z > -.1) { s.at.y = .012; s.v.set(0, 0, 0); s.spin = 0; s.turn = Math.PI / 2; s.axis.set(1, 0, 0) } fall.setMatrixAt(i, M.compose(s.at, Q.setFromAxisAngle(s.axis, s.turn), B.copy(ONE).multiplyScalar(s.size * small))) }); fall.instanceMatrix.needsUpdate = true;
  }

  // ---------- flying ----------
  step(dt) {
    const { game, P, v } = this, { you } = game; if (game.here !== game.floor || game.online.state !== 'off') return this.home(); dt = Math.min(dt, .05); this.time += dt; this.tip = Math.max(0, this.tip - dt);
    if (!this.still) { if (this.phase === 'free') { this.steer(dt); this.move(dt) } else { this.through(dt); if (!this.on) return } } // `still` is only for the pictures of the tests
    const speed = v.length(), side = v.x * Math.cos(you.turn) - v.z * Math.sin(you.turn); this.tilt += (limit(-side * .006, -.16, .16) - this.tilt) * (1 - Math.exp(-dt * 4)); you.roll = this.tilt; you.speed = speed; game.goal.fov = 66 + limit((speed - STEADY) / (QUICK - STEADY), 0, 1) * 10; you.eye.copy(P);
  }
  /** Nobody steers: a card or a list is open, the mouse is free, or you use another program. */
  get idle() { const { you, testing } = this.game; return !you.free || !testing && (!document.hasFocus() || !you.held && !you.mouse.down && !you.keys.size) }
  /** Which way do you want to go, and how fast? You always fly where you look. A, D, Space and Ctrl only bend the way, so you never stop. */
  steer(dt) {
    const { P, H, wish, idle } = this, { you } = this.game, on = (...k) => k.some(x => you.keys.has(x)) ? 1 : 0, f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), far = Math.hypot(P.x, P.z), k = limit((far - EDGE) / (END - EDGE), 0, 1); let r = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), u = on('Space') - on('ControlLeft', 'ControlRight'), goal = f < 0 ? SLOW : on('ShiftLeft', 'ShiftRight') ? QUICK : f > 0 ? SWIFT : STEADY;
    if (idle) { goal = SLOW; r = u = 0; you.turn += dt * .3; you.pitch *= Math.exp(-dt) } // a slow circle
    if (k > 0) { goal = Math.min(goal, QUICK + (STEADY - QUICK) * k); const s = Math.sin(you.turn), c = Math.cos(you.turn); if ((-s * P.x - c * P.z) / far > -.3) you.turn += (s * P.z - c * P.x <= 0 ? 1 : -1) * dt * (.6 + 2.4 * k) } // the end of the town turns your head
    const s = Math.sin(you.turn), c = Math.cos(you.turn), flat = Math.cos(you.pitch); wish.set(-s * flat + c * r * .7, Math.sin(you.pitch) + u * .7, -c * flat - s * r * .7); const low = P.y - STREET - 1.6, high = TOP - P.y; if (wish.y < 0 && low < 12) wish.y *= Math.max(0, low / 12); if (wish.y > 0 && high < 20) wish.y *= Math.max(0, high / 20); wish.normalize(); // over the street and under the highest place the way gets flat
    this.walls = this.walls.filter(w => (w.t -= dt) > 0); W.copy(wish); this.along(W, dt); const angle = H.angleTo(W); if (angle > 1e-4) { L.crossVectors(H, W); if (L.lengthSq() < 1e-6) L.copy(Math.abs(H.y) < .9 ? RISE : B.set(1, 0, 0)); H.applyAxisAngle(L.normalize(), angle * (1 - Math.exp(-dt * 4))).normalize() } this.pace = Math.max(SLOW, this.pace + (goal - this.pace) * (1 - Math.exp(-dt * 1.8)));
  }
  /** Takes the part away that goes into the walls that you touch. When almost nothing is left, it leads you: up a wall, on over the ground, or out of a corner. */
  along(way, dt = 0) {
    const { walls } = this, slide = (to, list = walls) => { for (let i = 0; i < 3; i++) for (const { n } of list) { const d = to.dot(n); if (d < 0) to.addScaledVector(n, -d) } return list.every(({ n }) => to.dot(n) > -.02) ? to.length() : 0 };
    if (this.led) { this.led.t -= dt; if (this.led.t > 0 && (!dt || slide(C.copy(way), this.led.walls) < .35) && slide(C.copy(this.led.to)) > .9) return way.copy(this.led.to); if (dt) this.led = null } if (!walls.length) return way; if (slide(C.copy(way)) > .25) return way.copy(C).normalize();
    const { turn } = this.game.you, ahead = v3(-Math.sin(turn), 0, -Math.cos(turn)), out = walls.reduce((sum, { n }) => sum.add(n), v3()), right = v3(Math.cos(turn), 0, -Math.sin(turn)), level = walls.every(({ n }) => Math.abs(n.y) > .5), list = [...(level ? [ahead] : walls.some(w => w.edge) ? [right, right.clone().negate()] : []), v3(0, 1), right, right.clone().negate(), out, v3(0, -1), ahead.clone().negate()];
    for (const to of list) if (to.length() > .1 && slide(C.copy(to.normalize())) > .3) { this.led = { to: C.clone().normalize(), t: to === out ? 1 : .3, walls: walls.map(w => ({ n: w.n })) }; return way.copy(this.led.to) } return way.copy(out.lengthSq() > .01 ? out : RISE).normalize();
  }
  /** Small steps, so nothing is thin enough to fly through. A wall turns your way and takes some speed, but never all of it. */
  move(dt) {
    const { P, H, v } = this, far = this.pace * dt, n = Math.max(1, Math.ceil(far / .3)), from = v3(), old = v3();
    for (let i = 0; i < n; i++) { from.copy(P); P.addScaledVector(H, far / n); if (this.gate()) return; if (this.collide(from)) { old.copy(H); this.along(H).normalize(); this.pace = Math.max(SLOW, this.pace * limit(old.dot(H) + .1, .3, 1)) } } v.copy(H).multiplyScalar(this.pace);
  }
  /** Nothing goes into a building, into the ground or out of the town. Returns true when something was in the way. `from` is a place that was free. */
  collide(from = this.P.clone()) {
    const { P } = this; let hit = false, any = true; const touch = (x, y, z, edge) => { hit = any = true; const w = this.walls.find(({ n }) => n.x * x + n.y * y + n.z * z > .999); if (w) w.t = STILL; else this.walls.push({ n: v3(x, y, z), t: STILL, edge }) };
    for (let turn = 0; any && turn < 5; turn++) { any = false; if (P.y < STREET + 1.6) { P.y = STREET + 1.6; touch(0, 1, 0) } if (P.y > TOP) { P.y = TOP; touch(0, -1, 0) } const far = Math.hypot(P.x, P.z); if (far > END + 1e-6) { P.x *= END / far; P.z *= END / far; touch(-P.x / END, 0, -P.z / END, true) }
      for (const list of [this.game.city.boxes, this.town.boxes, this.boxes]) for (const [x0, x1, y0, y1, z0, z1] of list) { const e = WIDTH - 1e-6; if (P.x <= x0 - e || P.x >= x1 + e || P.z <= z0 - e || P.z >= z1 + e || P.y <= y0 - e || P.y >= y1 + e) continue; const ways = [P.x - x0 + WIDTH, x1 + WIDTH - P.x, P.y - y0 + WIDTH, y1 + WIDTH - P.y, P.z - z0 + WIDTH, z1 + WIDTH - P.z], i = ways.indexOf(Math.min(...ways)), axis = i >> 1, s = i & 1 ? 1 : -1; P['xyz'[axis]] += ways[i] * s; touch(axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0) } }
    if (any) { P.copy(from); while (P.y < TOP && this.solid(P, WIDTH - .01)) P.y += .5 } return hit; // too narrow: back to the place before. When a new wall stands there now, you come out at the top
  }
  /** Is this place in a wall? For the tests. */
  solid(p, r = 0) { return p.y < STREET + r || [this.game.city.boxes, this.town.boxes, this.boxes].some(list => list.some(([x0, x1, y0, y1, z0, z1]) => p.x > x0 - r && p.x < x1 + r && p.y > y0 - r && p.y < y1 + r && p.z > z0 - r && p.z < z1 + r)) }

  // ---------- from the air into a room ----------
  /** At a window of a room that is open to you: every speed is enough, but you have to fly at the glass, not along it (more than about 20 degrees). */
  gate() {
    const { P, H, wish, v } = this, { floor, you } = this.game; if (P.y < .1 || P.y > 2.95) return false;
    for (const room of floor.rooms) { if (floor.locked && room !== floor.boss) continue; for (const pane of room.panes ?? []) {
      pane.back ??= pane.m.clone().invert(); L.copy(P).applyMatrix4(pane.back); if (L.z < -1.05 || L.z > .3 || Math.abs(L.x) > pane.length / 2) continue; const into = W.copy(H).transformDirection(pane.back).z, across = into > .35 ? L.x - W.x / into * Math.min(0, L.z) : L.x; if (Math.abs(across) > pane.length / 2 || into < -.01 || Math.max(into, C.copy(wish).transformDirection(pane.back).z) < .35) continue;
      const part = opening(pane, limit(Math.floor((across / pane.length + .5) * pane.parts), 0, pane.parts - 1)), x = limit(across, part.a + .3, part.b - .3), spot = this.place(room, pane, x); if (!spot) continue; // no free place behind it
      v.copy(H).multiplyScalar(limit(this.pace, 5, 10)); this.crack(room, pane, part, v3(x, 0, 0).applyMatrix4(pane.m)); Object.assign(this, { phase: 'in', way: { room, pane, ...part, spot, x, t: 0 }, led: null, walls: [] }); return true;
    } } return false;
  }
  /** The nearest place behind this window where you can stand, and from where you can walk on. */
  place(room, pane, x) {
    const key = `${Math.round(x * 5)}`, { box } = room, now = this.time; if (this.none?.pane === pane && this.none.key === key && Math.abs(this.none.time - now) < 1) return null; let best = null, least = 9;
    for (let z = .7; z < 3.2; z += .15) for (let i = -8; i <= 8; i++) { const far = Math.hypot(i * .2, z - .7); if (far >= least) continue; const at = v3(x + i * .2, 0, z).applyMatrix4(pane.m), { x: ax, z: az } = at; if (ax < box.min.x + .25 || ax > box.max.x - .25 || az < box.min.z + .25 || az > box.max.z - .25 || push(at) || freeNear(at) > .15) continue; best = v3(ax, 0, az); least = far } if (!best) this.none = { pane, key, time: now }; return best;
  }
  /** The way through the hole, out or in: you stay between the bars. Inside you glide on to a free place. */
  through(dt) {
    const { P, v, way } = this, { pane, a, b, lo, hi, spot } = way, out = this.phase === 'out'; L.copy(P).applyMatrix4(pane.back);
    if (!out && (L.z > .6 || (way.t += dt) > 1.5)) { const to = v3(spot.x, this.game.you.tall, spot.z), left = to.distanceTo(P), go = Math.max(2.5, Math.min(6, left * 8)) * dt; way.t += dt; if (left <= go || way.t > 2) { P.copy(to); return this.land() } P.addScaledVector(to.sub(P), go / left); return }
    W.copy(v).add(P).applyMatrix4(pane.back).sub(L); W.z = out ? Math.min(-6, W.z) : limit(W.z, 5, 10); L.addScaledVector(W, dt); const k = 1 - Math.exp(-dt * 24); L.x += (limit(L.x, a + .3, b - .3) - L.x) * k; L.y += (limit(L.y, lo + .3, hi - .25) - L.y) * k; P.copy(L).applyMatrix4(pane.m); v.copy(W).add(L).applyMatrix4(pane.m).sub(P);
    if (out && L.z < -1) { this.phase = 'free'; this.H.copy(v).normalize(); this.pace = Math.max(SLOW, v.length()) }
  }

  // ---------- back in the office ----------
  /** You flew in through a window: you stand in this room, look the way you flew, and keep a little speed. Who waited at another window comes here. */
  land() {
    const { game, P, way: { room, pane, spot, x } } = this, { you, crew } = game, b = you.body, ahead = v3(0, 0, 1).transformDirection(pane.m); let at = spot; if (push(at.clone())) at = this.place(room, pane, x) ?? at; this.finish(); b.at.set(at.x, 0, at.z); push(b.at); Object.assign(b, { vx: ahead.x * 2.2, vz: ahead.z * 2.2, y: 0, vy: 0, hops: 0 });
    this.inside = { x: b.at.x, z: b.at.z, turn: you.turn, pitch: you.pitch }; you.height = P.y; you.eye.set(b.at.x, P.y, b.at.z); you.speed = 2.2; for (const p of crew.staff.people) if (p.state === 'arrive') Object.assign(p, { state: 'come', again: 0, way: [] });
  }
  /** The key R: at once to the place where you were before. */
  home() { if (!this.on) return; const { you, camera } = this.game, { x, z, turn, pitch } = this.inside; this.finish(); you.put(x, z, turn, pitch); you.height = you.tall; you.eye.set(you.at.x, you.tall, you.at.z); camera.position.copy(you.eye) }
  finish() { if (!this.on) return; const { you, goal } = this.game; Object.assign(this, { on: false, phase: '', way: null, led: null, walls: [], away: false }); this.group.visible = false; you.roll = 0; you.keys.clear(); goal.fov = 66; for (const h of this.holes) h.wait = 5; if (you.person) { you.person.group.rotation.set(0, you.turn + Math.PI, 0); you.person.pose = 'stand'; you.person.now = {} } }
  /** A key while you fly. Only the keys for flying do something, the others tell you how to come back. */
  press(code) { const { you } = this.game; if (code === 'KeyR') return this.home(); if (code === 'Tab') return you.held ? you.release() : you.hold(); if (/^(Key[WASD]|Arrow\w+|Space|Shift\w+|Control\w+)$/.test(code)) return void you.keys.add(code); if (/^Key[EFOQTBPC]$/.test(code)) this.tip = 2.5 }
  /** Who came to your window and waits? */
  get waiting() { const { x, z } = this.inside; return this.game.crew.staff.people.filter(p => p.news && ['come', 'arrive'].includes(p.state) && Math.hypot(p.group.position.x - x, p.group.position.z - z) < 4) }
  hint() {
    const { P, waiting: [one, ...more], tip, time } = this, far = Math.hypot(P.x, P.z), who = !one ? '' : more.length ? T('{0} kişi seni bekliyor', more.length + 1) : one.news.urgent ? T('{0} iznini bekliyor', one.name) : T('{0} seni bekliyor', one.name);
    return [who, tip ? T('Önce ofise dön') : this.idle ? T('Yavaşça dönüyorsun · Uçmak için tıkla') : far > EDGE + 8 ? T('Şehir burada bitiyor') : time < 14 ? T('W hızlı · S yavaş · Shift en hızlı · A D yana · Boşluk yüksel · Ctrl alçal · Bir cama uç, içeri gir') : T('{0} m/s · ofis {1} m', Math.round(this.v.length()), Math.round(Math.hypot(P.x - this.inside.x, P.y - 1.6, P.z - this.inside.z))), T('R · Ofise dön')].filter(Boolean).join(' · ');
  }

  /** For a few pictures all of it is drawn deep under the ground: the graphics card has it then. */
  warmed() { this.warming = 0; this.group.position.y = 0; this.group.visible = this.on; for (const c of this.group.children) { c.visible = c !== this.simple; c.frustumCulled = c.material === this.game.city.street } this.fit() }
  update(dt) {
    if (!this.on && this.ready < 5 && this.game.you.walking && (this.rest -= dt) < 0) { this.rest = .12; if (this.ready < 4) this.make(); else { const { children } = this.group, one = children[this.nth++]; if (one) { this.group.position.y = -3000; this.group.visible = true; for (const c of children) c.visible = c === one; one.frustumCulled = false } else { this.warmed(); this.ready = 5; this.warming = 3 } } } else if (this.warming) this.warming--; // one after another, so no picture has to wait long
    this.pieces(dt); const { game } = this, { you, floor } = game; if (floor.rooms !== this.known) { this.known = floor.rooms; this.again() } if (this.on) { if (floor.rooms !== this.built) { this.build(); this.fit() } return }
    for (const hole of [...this.holes]) if ((hole.wait -= dt) <= 0 && (game.here !== floor || !you.walking || !this.beside(hole))) this.mend(hole);
  }
  /** Far from our building its rooms are not drawn, only a simple front. */
  rooms(camera) { const { floor } = this.game, [x0, x1, , , z0, z1] = this.around, { P } = this; this.away = Math.hypot(Math.max(0, x0 - P.x, P.x - x1), P.y - 1.5, Math.max(0, z0 - P.z, P.z - z1)) > NEAR; this.simple.visible = this.away; for (const g of this.gaps) g.mesh.visible = g.shut && !this.away; if (this.away) floor.hide(); else { floor.show(camera, false, this.phase === 'free'); floor.roof(true) } }
  /** Your body lies in the air a little later than your eyes turn. You see only the arms. */
  body(p, dt) { const { camera, light } = this.game; this.late.slerp(camera.quaternion, 1 - Math.exp(-dt * 9)); const g = p.group; g.quaternion.copy(this.late).multiply(LIE); g.position.copy(camera.position).sub(A.set(0, 1.3, -.17).multiplyScalar(p.size ?? 1).applyQuaternion(g.quaternion)); p.pose = 'fly'; p.update(dt, null); light.outdoor(p, dt) }
  /** The pictures for the shiny things are made without all this. */
  shown(yes) { this.group.visible = yes && this.on }

  // ---------- what only somebody in the air can see ----------
  /** Everything is made in small steps soon after you begin to walk, so the first broken window does not stop the picture. A jump that comes earlier makes the rest at once. */
  prepare() { while (this.ready < 4) this.make() }
  /** Another town is outside: you go home, and everything here is made again when you walk. */
  renew() { this.home(); for (const o of this.group.children) { o.geometry.dispose(); o.userData.map?.dispose() } this.group.clear(); this.group.position.y = 0; this.group.visible = false; Object.assign(this, { ready: 0, nth: 0, warming: 0, rest: 1.5, own: null, simple: null, built: null, town: null, gaps: [], fitted: null }) }
  make() {
    const { game } = this, { city, scene } = game, step = this.ready++; if (!step) { this.town = city.more(); return this.group.add(...this.town.meshes) } if (step === 1) return this.group.add(...(city.green ?? green)(city, this.town.boxes)); if (step === 2) return this.build(); if (this.fall) return; this.look = shard(); const piece = new THREE.BufferGeometry(), P = [[-.05, -.04], [.06, -.03], [.01, .07]], at = [], soft = [], put = (list, s) => { for (const [x, y] of list) { at.push(x, y, 0); soft.push(s) } }; put(P, .34); P.forEach((p, i) => { const q = P[(i + 1) % 3], in1 = p.map(v => v * .93), in2 = q.map(v => v * .93); put([p, q, in2, p, in2, in1], .7) }); piece.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); piece.setAttribute('soft', new THREE.Float32BufferAttribute(soft, 1)); piece.computeVertexNormals();
    // drawn a few times under the ground, so the first broken glass does not have to wait for the graphics card
    this.fall = new THREE.InstancedMesh(piece, this.look, 150); this.warm = new THREE.Mesh(jagged(-.1, .1, 0, .2).translate(0, -300, 0), this.look); this.fall.count = 1; this.fall.setMatrixAt(0, M.makeTranslation(0, -300, 0)); for (const o of [this.fall, this.warm]) { o.frustumCulled = false; o.renderOrder = this.look.userData.order; scene.add(o) } this.fall.age = 0;
  }
  /** Our own building: floors over and under the rooms, bays where the offices are, and a roof. */
  build() {
    const { floor, city } = this.game; this.built = floor.rooms; for (const m of this.own ?? []) { m.geometry.dispose(); m.removeFromParent(); m.userData.map?.dispose() } const list = [], simple = [], boxes = floor.rooms.map(({ box: { min, max } }) => [min.x - .1, max.x + .1, -.1, HIGH, min.z - .1, max.z + .1]), columns = floor.edges.split(',').map(Number), LOW = -.42, HI = 3.42, wall = '#ffffff', band = '#f6efe4', plain = (...a) => { const g = city.piece(...a.slice(0, 6), 3, a[6]), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .002, .003); list.push(g) };
    const south = c => { for (const r of floor.offices.values()) if (r.box.min.z > WIDE / 2 && Math.abs((r.box.min.x + r.box.max.x) / 2 - c * PITCH) < 1) return 11.28; return 8.98 }, z0 = -8.08; for (const c of columns) {
      const x = c * PITCH, z1 = south(c), d = z1 - z0, z = (z0 + z1) / 2, first = c === columns[0], last = c === columns.at(-1); for (const [y0, y1] of [[STREET, LOW], [HI, ROOF]]) { list.push(city.piece(PITCH, y1 - y0, d + .3, x, (y0 + y1) / 2, z, 3, wall)); boxes.push([x - PITCH / 2, x + PITCH / 2, y0, y1, z0 - .15, z1 + .15]) } simple.push(city.piece(PITCH, HI - LOW, d + .2, x, (HI + LOW) / 2, z, 1, wall));
      for (const [y0, y1] of [[LOW, .03], [3.07, HI]]) { for (const e of [z0 - .1, z1 + .1]) plain(PITCH, y1 - y0, .14, x, (y0 + y1) / 2, e, band); for (const [yes, e] of [[first || south(c - 1) < z1, x - PITCH / 2], [last || south(c + 1) < z1, x + PITCH / 2]]) if (yes) plain(.12, y1 - y0, first && e < x || last && e > x ? d + .3 : 2.5, e, (y0 + y1) / 2, first && e < x || last && e > x ? z : 10.1, band) }
      for (const e of [x - PITCH / 2, x + PITCH / 2]) for (const q of [z0 - .1, z1 + .1]) plain(.34, HI - LOW, .16, e, (HI + LOW) / 2, q, band); for (const q of [z0, z1]) plain(PITCH, 1, .25, x, ROOF + .5, q, band);
    }
    { const x = PITCH; plain(8.55, HI - LOW, .1, x - 1.325, (HI + LOW) / 2, WIDE + .15, '#ece3d6'); plain(1.6, HI - LOW, 1.45, x - 4.28, (HI + LOW) / 2, WIDE + .82, '#e4d9c8'); boxes.push([x - 5.1, x - 3.45, LOW, HI, WIDE, WIDE + 1.55]) } // the back of the break room
    const x0 = columns[0] * PITCH - PITCH / 2, x1 = columns.at(-1) * PITCH + PITCH / 2, mid = (x0 + x1) / 2; for (const e of [x0 + .12, x1 - .12]) plain(.25, 1, 17, e, ROOF + .5, .45, band); plain(6, 3.4, 5, mid - 6, ROOF + 1.7, -1, '#e4d9c8'); boxes.push([mid - 9, mid - 3, ROOF, ROOF + 3.4, -3.5, 1.5]); for (let i = 0; i < 5; i++) plain(1.5, 1.1, 1.1, mid + 1 + i * 2.1, ROOF + .55, i % 2 ? -2 : -4.4, '#cfd4d6'); boxes.push([x0, x1, ROOF, ROOF + 1, z0, 8.98]);
    const mesh = (g, material) => { const m = new THREE.Mesh(g, material); m.renderOrder = material.userData.order; m.frustumCulled = false; this.group.add(m); return m }, name = canvasOf(1024, 160, pen => { pen.clearRect(0, 0, 1024, 160); pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.font = '700 124px Georgia'; pen.lineWidth = 12; pen.strokeStyle = '#5a3a22'; pen.strokeText('AgentResidence', 512, 84); pen.fillStyle = '#ffe2a8'; pen.fillText('AgentResidence', 512, 84) }), signs = [[9.2, 0], [-8.35, Math.PI]].map(([z, turn]) => { const m = mesh(new THREE.PlaneGeometry(19, 2.97), flat(true)); m.position.set(0, ROOF + 2.6, z); m.rotation.y = turn; m.userData = { map: name, light: new THREE.Color(1.1, 1.05, .95) }; return m });
    this.simple = mesh(mergeGeometries(simple), city.kinds[1]); this.simple.visible = this.away; this.own = [mesh(mergeGeometries(list), city.kinds[3]), this.simple, ...signs]; this.boxes = boxes; this.around = [x0, x1, 0, 0, z0, 9];
  }
}
const some = (a, b) => a + Math.random() * (b - a);
/** One part of a window, between two bars. */
const opening = ({ length, parts, low }, i) => ({ a: -length / 2 + i * length / parts, b: -length / 2 + (i + 1) * length / parts, lo: low + .06, hi: BAR, i });
/** The sharp rest of the glass in the frame. */
function jagged(a, b, lo, hi) {
  const P = [], S = [], tri = (s, ...points) => { for (const [x, y] of points) { P.push(x, y, 0); S.push(s) } }, line = ([x0, y0], [x1, y1], w = .006) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w, ny = (x1 - x0) / l * w; tri(.8, [x0 - nx, y0 - ny], [x0 + nx, y0 + ny], [x1, y1]) }, corners = [[a, lo], [b, lo], [b, hi], [a, hi]];
  corners.forEach(([x0, y0], i) => { const [x1, y1] = corners[(i + 1) % 4], l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l; for (let t = 0; t < l - .01;) { const w = Math.min(l - t, some(.04, .32)), end = Math.min(t, l - t - w), deep = end < .15 ? some(.15, .5) : some(.02, .24) * (Math.random() < .3 ? 1.5 : .8), q = t + w * some(.1, .9), p0 = [x0 + ux * t, y0 + uy * t], p1 = [x0 + ux * (t + w), y0 + uy * (t + w)], tip = [x0 + ux * q - uy * deep, y0 + uy * q + ux * deep]; tri(.24, p0, p1, tip); line(p0, tip); line(p1, tip); t += w } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('soft', new THREE.Float32BufferAttribute(S, 1)); g.computeVertexNormals(); return g;
}
/** The same ball with every point only once. */
const round = g => { g.attributes.uv.array.fill(0); return mergeVertices(g, 1e-3) };
/** Trees and cars in the streets near us, in four parts, with the picture of the ground. */
function green(city, more) {
  setSeed(31); const parts = [[], [], [], []]; let list; const paint = (g, color, bright = 1) => { const c = new THREE.Color(color).multiplyScalar(bright), n = g.attributes.position.count, tint = new Float32Array(n * 3); for (let i = 0; i < n; i++) tint.set([c.r, c.g, c.b], i * 3); if (!g.index) g.setIndex([...Array(n).keys()]); g.attributes.uv.array.fill(.015); g.setAttribute('color', new THREE.BufferAttribute(tint, 3)); list.push(g) };
  const near = [city.boxes, more].flat().filter(b => Math.max(Math.abs(b[0]), Math.abs(b[4])) < 330), crown = round(new THREE.IcosahedronGeometry(1, 1)), trunk = new THREE.CylinderGeometry(.14, .2, 1, 5), box = new THREE.BoxGeometry(1, 1, 1), free = (x, z, r) => !near.some(([x0, x1, , , z0, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) && !(Math.abs(x) < 62 && z > -11 && z < 14); // our own building can get wide
  for (let gx = -6; gx <= 6; gx++) for (let gz = -6; gz <= 6; gz++) { const X = gx * 38 + 17, Z = gz * 38 - 17; list = parts[(gx > 0 ? 1 : 0) + (gz > 0 ? 2 : 0)]; for (let i = -1; i < 2; i++) for (const s of [-1, 1]) for (const [x, z] of [[X + s * 5.2, Z + 19 + i * 8], [X + 19 + i * 8, Z + s * 5.2]]) { if (random() < .35 || !free(x, z, 2)) continue; const h = random(2.2, 4.2), r = random(1.3, 2.2); paint(trunk.clone().scale(1, h, 1).translate(x, STREET + h / 2, z), '#a07a58', 2); paint(crown.clone().scale(r, r * random(.9, 1.3), r).translate(x, STREET + h + r * .6, z), ['#7fc25e', '#98cf62', '#62ad5a'][random() * 3 | 0]) }
    for (let i = 0; i < 3; i++) { const along = random() < .5, s = random() < .5 ? -1 : 1, q = random(4, 34), x = along ? X + s * 1.6 : X + q, z = along ? Z + q : Z + s * 1.6; if (!free(x, z, 2.5)) continue; const color = ['#ffffff', '#e0483a', '#3f74c9', '#f2c14a', '#3a3f4a', '#c9ced6'][random() * 6 | 0], w = along ? 1.8 : 4.2, d = along ? 4.2 : 1.8; paint(box.clone().scale(w, .75, d).translate(x, STREET + .65, z), color, 4); paint(box.clone().scale(w * (along ? .8 : .5), .6, d * (along ? .5 : .8)).translate(x, STREET + 1.3, z), '#8aa2b4', 1.6) } }
  return parts.map(p => { const m = new THREE.Mesh(mergeGeometries(p), city.street); m.renderOrder = 11; return m });
}

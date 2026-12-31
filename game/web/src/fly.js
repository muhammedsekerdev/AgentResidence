// Out of the window: who jumps at the glass faster than 9 m/s breaks it, and flies over the town. The rooms are not changed:
// only the picture of one glass goes away, and it comes back later. Everything here is drawn only while you fly.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { HIGH } from './build.js';
import { canvasOf } from './materials.js';
import { random, setSeed } from './parts.js';
import { flat, shard } from './shade.js';
import { PITCH, WIDE } from './shared.js';
import { push } from './walk.js';
import { T } from './words.js';

export const FAST = 9; // metres in a second: at this speed the glass still holds
const BAR = 2.42, CALM = 16, QUICK = 42, WIDTH = .5, STREET = -62, TOP = 130, EDGE = 300, END = 340, ROOF = 27.4, NEAR = 50; // the bar over the big glass, two speeds, your size, the lowest and the highest place, the end of the town, our roof, and how far the rooms are drawn
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), A = v3(), B = v3(), C = v3(), L = v3(), W = v3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = v3(1, 1, 1), limit = (v, a, b) => Math.max(a, Math.min(b, v));
const LIE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(-1), v3(0, 0, -1), v3(0, -1))); // the body lies in the air: the head goes first, and the front looks down

export class Flight {
  constructor(game) { Object.assign(this, { game, on: false, phase: '', P: v3(), v: v3(), hole: null, tip: 0, time: 0, group: new THREE.Group(), away: false, ready: 0, nth: 0, warming: 0, rest: 1.5, late: new THREE.Quaternion(), broken: 0 }); this.group.visible = false; game.scene.add(this.group) }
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
  start(room, pane, hole, spot) {
    const { game } = this, { you, crew, sound } = game, b = you.body, { staff } = crew; this.prepare(); this.warmed(); const back = A.copy(spot).applyMatrix4(pane.back).setZ(1.3).applyMatrix4(pane.m); this.inside = { x: back.x, z: back.z, turn: you.turn, pitch: you.pitch }; this.P.copy(you.eye); this.v.set(b.vx, Math.max(0, b.vy) * .5 + .6, b.vz);
    if (this.hole?.pane !== pane || this.hole.a !== hole.a) { this.mend(); this.hole = { ...hole, room, pane }; this.open(); this.shatter(); sound.play('window', spot.clone().setY(1.3)); this.broken++ }
    Object.assign(this, { on: true, phase: 'out', time: 0, tip: 0, tilt: 0 }); if (game.floor.rooms !== this.built) this.build(); this.group.visible = true; b.at.set(back.x, 0, back.z); push(b.at); Object.assign(b, { vx: 0, vz: 0, y: 0, vy: 0, hops: 0 }); Object.assign(this.inside, { x: b.at.x, z: b.at.z }); game.tea.leave(); you.dip = 0; you.low = false; this.late.copy(game.camera.quaternion);
    if (staff.talking) { const p = staff.talking; p.state = 'come'; p.again = 0; p.talking = false; staff.talking = null; staff.card(null) } // the talk goes on when you are back
  }
  /** Takes the picture of the glass away and puts the rest around the hole. */
  open() {
    const { hole } = this, { room, pane, a, b, lo, hi } = hole, { length, m, low } = pane, half = length / 2, y0 = low + .02, y1 = HIGH - .02, add = (g, material) => { g.applyMatrix4(m); const o = new THREE.Mesh(g, material); o.renderOrder = material.userData.order; o.userData.space = room.space; o.matrixAutoUpdate = false; hole.group.add(o); return o }; hole.group = new THREE.Group(); room.world.add(hole.group);
    const corners = [[-half, y0], [half, y0], [half, y1], [-half, y1]].map(([x, y]) => v3(x, y, 0).applyMatrix4(m)); for (const o of room.world.children) { if (o.name !== 'glass' || !o.isMesh) continue; const p = o.geometry.attributes.position, found = []; for (let i = 0; i < p.count; i++) if (corners.some(c => Math.abs(c.x - p.getX(i)) + Math.abs(c.y - p.getY(i)) + Math.abs(c.z - p.getZ(i)) < .01)) found.push(i); if (found.length !== 4) continue; hole.old = { p, points: found.map(i => [i, p.getX(i), p.getY(i), p.getZ(i)]) }; for (const i of found) p.setXYZ(i, ...corners[0].toArray()); p.needsUpdate = true; break }
    if (!hole.old) return; const sheet = (x0, x1, q0, q1) => x1 - x0 > .02 && q1 - q0 > .02 ? new THREE.PlaneGeometry(x1 - x0, q1 - q0).translate((x0 + x1) / 2, (q0 + q1) / 2, 0) : null; add(mergeGeometries([sheet(-half, a, y0, y1), sheet(b, half, y0, y1), sheet(a, b, hi, y1)].filter(Boolean)), this.game.materials.glass.material); add(jagged(a + .03, b - .03, lo, hi - .03), this.look);
  }
  mend() { const { hole } = this; if (!hole) return; this.hole = null; for (const o of hole.group.children) o.geometry.dispose(); hole.group.removeFromParent(); if (hole.old && this.game.floor.rooms.includes(hole.room)) { for (const [i, ...at] of hole.old.points) hole.old.p.setXYZ(i, ...at); hole.old.p.needsUpdate = true } }
  /** The office was built again while you were out: the new room gets the same hole. */
  again() { const { hole } = this, { floor } = this.game; if (!hole || floor.rooms.includes(hole.room)) return; this.mend(); for (const room of floor.rooms) for (const pane of room.panes ?? []) if (pane.length === hole.pane.length && pane.m.elements.every((v, i) => Math.abs(v - hole.pane.m.elements[i]) < .01)) { pane.back ??= pane.m.clone().invert(); this.hole = { a: hole.a, b: hole.b, lo: hole.lo, hi: hole.hi, wait: hole.wait, room, pane }; return this.open() } }
  shatter() { const { hole, v, fall } = this, { a, b, lo, hi, pane } = hole, way = v.clone().normalize(); fall.list = Array.from({ length: fall.instanceMatrix.count }, (_, i) => ({ at: v3(some(a, b), some(lo, hi), some(-.03, .03)).applyMatrix4(pane.m), v: v3().copy(way).multiplyScalar(i % 6 ? some(2, 10) : some(-2.5, -.4)).add(v3(some(-1.6, 1.6), some(-.6, 2.4), some(-1.6, 1.6))), axis: v3(some(-1, 1), some(-1, 1), some(-1, 1)).normalize(), turn: some(0, 6), spin: some(-11, 11), size: some(.3, 1.15), back: pane.back })); fall.age = 0; fall.count = fall.list.length; fall.visible = true }
  pieces(dt) {
    const { fall } = this; if (!fall?.visible) return; fall.age += dt; if (!fall.list) { if (fall.age > .5) fall.visible = this.warm.visible = false; return } if (fall.age > 6) { fall.visible = false; return } const small = limit((6 - fall.age) / 1.2, .001, 1);
    fall.list.forEach((s, i) => { s.v.y -= 9.2 * dt; s.at.addScaledVector(s.v, dt); s.turn += s.spin * dt; if (s.at.y < .012 && s.v.y < 0 && A.copy(s.at).applyMatrix4(s.back).z > -.1) { s.at.y = .012; s.v.set(0, 0, 0); s.spin = 0; s.turn = Math.PI / 2; s.axis.set(1, 0, 0) } fall.setMatrixAt(i, M.compose(s.at, Q.setFromAxisAngle(s.axis, s.turn), B.copy(ONE).multiplyScalar(s.size * small))) }); fall.instanceMatrix.needsUpdate = true;
  }

  // ---------- flying ----------
  step(dt) {
    const { game, P, v } = this, { you } = game, { keys } = you, on = (...k) => k.some(x => keys.has(x)) ? 1 : 0; if (game.here !== game.floor || game.online.state !== 'off') return this.home(); this.time += dt; this.tip = Math.max(0, this.tip - dt);
    if (this.phase !== 'free') this.through(dt); else {
      const f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), r = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), u = on('Space') - on('ControlLeft', 'ControlRight'), c = Math.cos(you.pitch), fast = on('ShiftLeft', 'ShiftRight') ? QUICK : CALM; W.set(-Math.sin(you.turn) * c * f + Math.cos(you.turn) * r * .8, Math.sin(you.pitch) * f + u * .8, -Math.cos(you.turn) * c * f - Math.sin(you.turn) * r * .8); if (W.length() > 1) W.normalize(); v.lerp(W.multiplyScalar(fast), 1 - Math.exp(-dt * 2.2));
      const far = Math.hypot(P.x, P.z); if (far > EDGE) { const k = (far - EDGE) / (END - EDGE), out = (v.x * P.x + v.z * P.z) / far; if (out > 0) { v.x -= P.x / far * out * k; v.z -= P.z / far * out * k } } const n = Math.max(1, Math.ceil(v.length() * dt / .3)); for (let i = 0; i < n; i++) { P.addScaledVector(v, dt / n); this.collide(); if (this.door()) break }
    }
    const speed = v.length(), side = v.x * Math.cos(you.turn) - v.z * Math.sin(you.turn); this.tilt += (limit(-side * .006, -.16, .16) - this.tilt) * (1 - Math.exp(-dt * 4)); you.roll = this.tilt; you.speed = speed; game.goal.fov = 66 + limit((speed - CALM) / (QUICK - CALM), 0, 1) * 10; you.eye.copy(P); if (this.phase === 'free' && speed < 3) you.eye.y += Math.sin(this.time * 1.5) * .05 * (1 - speed / 3);
  }
  /** The way through the hole, out or in: you stay between the bars. */
  through(dt) {
    const { P, v, hole } = this, { pane, a, b, lo, hi } = hole, out = this.phase === 'out'; L.copy(P).applyMatrix4(pane.back); W.copy(v).add(P).applyMatrix4(pane.back).sub(L); W.z = out ? Math.min(-6, W.z) : limit(W.z, 3, 6); L.addScaledVector(W, dt); const k = 1 - Math.exp(-dt * 24); L.x += (limit(L.x, a + .3, b - .3) - L.x) * k; L.y += (limit(L.y, lo + .3, hi - .25) - L.y) * k; P.copy(L).applyMatrix4(pane.m); v.copy(W).add(L).applyMatrix4(pane.m).sub(P);
    if (out && L.z < -1) this.phase = 'free'; else if (!out && L.z > .75) this.land();
  }
  /** At the hole, on the way in. */
  door() { const { hole, P, v } = this; if (!hole) return false; const { pane, a, b, lo, hi } = hole; L.copy(P).applyMatrix4(pane.back); if (L.z < -1.05 || L.z > .3 || L.x < a - .1 || L.x > b + .1 || L.y < lo - .1 || L.y > hi + .1) return false; W.copy(v).add(P).applyMatrix4(pane.back).sub(L); const push = this.pushed ?? 0; if (Math.max(W.z, push) < .4) return false; this.phase = 'in'; return true }
  /** Nothing goes into a building, into the ground or out of the town. You slide along the walls. */
  collide() {
    const { P, v } = this; this.pushed = 0; if (P.y < STREET + 1.6) { P.y = STREET + 1.6; v.y = Math.max(0, v.y) } if (P.y > TOP) { P.y = TOP; v.y = Math.min(0, v.y) } const far = Math.hypot(P.x, P.z); if (far > END) { P.x *= END / far; P.z *= END / far }
    for (const list of [this.game.city.boxes, this.town.boxes, this.boxes]) for (const [x0, x1, y0, y1, z0, z1] of list) { if (P.x < x0 - WIDTH || P.x > x1 + WIDTH || P.z < z0 - WIDTH || P.z > z1 + WIDTH || P.y < y0 - WIDTH || P.y > y1 + WIDTH) continue; this.pushed = Math.max(this.pushed, v.length()); const ways = [P.x - x0 + WIDTH, x1 + WIDTH - P.x, P.y - y0 + WIDTH, y1 + WIDTH - P.y, P.z - z0 + WIDTH, z1 + WIDTH - P.z], i = ways.indexOf(Math.min(...ways)), axis = 'xyz'[i >> 1], s = i & 1 ? 1 : -1; P[axis] += ways[i] * s; if (v[axis] * s < 0) v[axis] = 0 }
  }
  /** Is this place in a wall? For the tests. */
  solid(p, r = 0) { return p.y < STREET + r || [this.game.city.boxes, this.town.boxes, this.boxes].some(list => list.some(([x0, x1, y0, y1, z0, z1]) => p.x > x0 - r && p.x < x1 + r && p.y > y0 - r && p.y < y1 + r && p.z > z0 - r && p.z < z1 + r)) }

  // ---------- back in the office ----------
  /** You flew in through the hole: walk on. */
  land() { const { game, P, v } = this, { you } = game, b = you.body; this.finish(); b.at.set(P.x, 0, P.z); push(b.at); const s = Math.min(1, 3 / Math.max(.1, Math.hypot(v.x, v.z))); Object.assign(b, { vx: v.x * s, vz: v.z * s, y: Math.max(0, P.y - you.tall), vy: 0, hops: 0 }); you.height = P.y - b.y }
  /** The key R: at once to the place where you were before. */
  home() { if (!this.on) return; const { you, camera } = this.game, { x, z, turn, pitch } = this.inside; this.finish(); you.put(x, z, turn, pitch); you.height = you.tall; you.eye.set(you.at.x, you.tall, you.at.z); camera.position.copy(you.eye) }
  finish() { if (!this.on) return; const { you, goal } = this.game; Object.assign(this, { on: false, phase: '', away: false }); this.group.visible = false; you.roll = 0; you.keys.clear(); goal.fov = 66; if (this.hole) this.hole.wait = 5; if (you.person) { you.person.group.rotation.set(0, you.turn + Math.PI, 0); you.person.pose = 'stand'; you.person.now = {} } }
  /** A key while you fly. Only the keys for flying do something, the others tell you how to come back. */
  press(code) { const { you } = this.game; if (code === 'KeyR') return this.home(); if (code === 'Tab') return you.held ? you.release() : you.hold(); if (/^(Key[WASD]|Arrow\w+|Space|Shift\w+|Control\w+)$/.test(code)) return void you.keys.add(code); if (/^Key[EFOQTBPC]$/.test(code)) this.tip = 2.5 }
  /** Who came to your window and waits? */
  get waiting() { const { x, z } = this.inside; return this.game.crew.staff.people.filter(p => p.news && ['come', 'arrive'].includes(p.state) && Math.hypot(p.group.position.x - x, p.group.position.z - z) < 4) }
  hint() {
    const { P, waiting: [one, ...more], tip, time } = this, far = Math.hypot(P.x, P.z), who = !one ? '' : more.length ? T('{0} kişi seni bekliyor', more.length + 1) : one.news.urgent ? T('{0} iznini bekliyor', one.name) : T('{0} seni bekliyor', one.name);
    return [who, tip ? T('Önce ofise dön') : far > EDGE + 8 ? T('Şehir burada bitiyor') : time < 12 ? T('W ileri · S geri · A D yana · Boşluk yüksel · Ctrl alçal · Shift hızlan') : T('{0} m/s · ofis {1} m', Math.round(this.v.length()), Math.round(Math.hypot(P.x - this.inside.x, P.y - 1.6, P.z - this.inside.z))), T('R · Ofise dön')].filter(Boolean).join(' · ');
  }

  /** For a few pictures all of it is drawn deep under the ground: the graphics card has it then. */
  warmed() { this.warming = 0; this.group.position.y = 0; this.group.visible = this.on; for (const c of this.group.children) { c.visible = c !== this.simple; c.frustumCulled = c.material === this.game.city.street } }
  update(dt) {
    if (!this.on && this.ready < 5 && this.game.you.walking && (this.rest -= dt) < 0) { this.rest = .12; if (this.ready < 4) this.make(); else { const { children } = this.group, one = children[this.nth++]; if (one) { this.group.position.y = -3000; this.group.visible = true; for (const c of children) c.visible = c === one; one.frustumCulled = false } else { this.warmed(); this.ready = 5; this.warming = 3 } } } else if (this.warming) this.warming--; // one after another, so no picture has to wait long
    this.pieces(dt); const { game, hole } = this, { you, floor } = game; if (hole) { if (floor.rooms !== this.known) { this.known = floor.rooms; this.again() } } if (this.on) { if (floor.rooms !== this.built) this.build(); return }
    if (this.hole) { this.hole.wait -= dt; A.set((hole.a + hole.b) / 2, 0, 0).applyMatrix4(hole.pane.m); if (this.hole.wait <= 0 && (game.here !== floor || !you.walking || Math.hypot(you.at.x - A.x, you.at.z - A.z) > 2.5)) this.mend() }
  }
  /** Far from our building its rooms are not drawn, only a simple front. */
  rooms(camera) { const { floor } = this.game, [x0, x1, , , z0, z1] = this.around, { P } = this; this.away = Math.hypot(Math.max(0, x0 - P.x, P.x - x1), P.y - 1.5, Math.max(0, z0 - P.z, P.z - z1)) > NEAR; this.simple.visible = this.away; if (this.away) floor.hide(); else { floor.show(camera, false, this.phase === 'free'); floor.roof(true) } }
  /** Your body lies in the air a little later than your eyes turn. You see only the arms. */
  body(p, dt) { const { camera, light } = this.game; this.late.slerp(camera.quaternion, 1 - Math.exp(-dt * 9)); const g = p.group; g.quaternion.copy(this.late).multiply(LIE); g.position.copy(camera.position).sub(A.set(0, 1.3, -.17).multiplyScalar(p.size ?? 1).applyQuaternion(g.quaternion)); p.pose = 'fly'; p.update(dt, null); light.outdoor(p, dt) }
  /** The pictures for the shiny things are made without all this. */
  shown(yes) { this.group.visible = yes && this.on }

  // ---------- what only somebody in the air can see ----------
  /** Everything is made in small steps soon after you begin to walk, so the first broken window does not stop the picture. A jump that comes earlier makes the rest at once. */
  prepare() { while (this.ready < 4) this.make() }
  /** Another town is outside: you go home, and everything here is made again when you walk. */
  renew() { this.home(); for (const o of this.group.children) { o.geometry.dispose(); o.userData.map?.dispose() } this.group.clear(); this.group.position.y = 0; this.group.visible = false; Object.assign(this, { ready: 0, nth: 0, warming: 0, rest: 1.5, own: null, simple: null, built: null, town: null }) }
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

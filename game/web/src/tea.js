// Tea from the kitchen in a thin Turkish glass. Walk slowly, or it goes on the floor. You can also throw it: the glass
// breaks, and a person who is hit gets hot tea. The floor and the walls clean themselves.
import * as THREE from 'three';
import { handLight, simple } from './shade.js';
import { firstHit, warm } from './walk.js';
import { T } from './words.js';

const SIDE = [[0, 0], [.02, 0], [.0235, .004], [.0215, .012], [.0262, .026], [.0262, .034], [.0195, .052], [.0208, .068], [.0282, .09]], FULL = .078, GRAVITY = 9.2, STAY = 7, DRY = 3, BITS = 48, DROPS = 64;
const wideAt = y => { for (let i = 2; i < SIDE.length; i++) if (y <= SIDE[i][1]) { const [a, b] = [SIDE[i - 1], SIDE[i]]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) } return SIDE.at(-1)[0] };
const lathe = points => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 24), some = (a, b) => a + Math.random() * (b - a), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export class Tea {
  constructor(game) {
    this.game = game; this.level = 0; this.hand = null; this.flying = []; this.marks = []; this.sway = new THREE.Vector2(); this.fills = new Map();
    this.look = { glass: simple('teaGlass', 32, '#f4fbff', { edge: true }), tea: Object.assign(simple('tea', 31, '#9a2a04', { alpha: .95 }), { depthWrite: true }), gold: simple('teaGold', 30, '#d8a640', { solid: true }), red: simple('teaRed', 30, '#b01c12', { solid: true }), plate: simple('teaPlate', 30, '#f3efe8', { solid: true }) }; const ring = (r, thick) => new THREE.TorusGeometry(r, thick, 5, 32).rotateX(Math.PI / 2); this.shapes = { glass: lathe(SIDE), gold: ring(.0282, .0006).translate(0, .09, 0), red: ring(.044, .0011).translate(0, .0082, 0), plate: lathe([[0, .001], [.034, .001], [.052, .009], [.053, .011], [.034, .004], [0, .004]]) };
    const many = (geometry, material, n) => { const m = new THREE.InstancedMesh(geometry, material, n); m.renderOrder = material.userData.order; m.frustumCulled = false; m.count = 0; m.list = []; game.scene.add(m); return m }; this.bits = many(new THREE.TetrahedronGeometry(.011).scale(1, .3, 1), this.look.glass, BITS); this.drops = many(new THREE.SphereGeometry(.006, 6, 5), this.look.tea, DROPS);
  }
  mesh(shape, look) { const m = new THREE.Mesh(shape, look); m.renderOrder = look.userData.order; return m }
  /** The tea in the glass, in ten steps. */
  fill(level) { const n = Math.round(level * 10); if (!this.fills.has(n)) { const top = Math.max(.008, FULL * n / 10), points = [[0, .003]]; for (let i = 0; i <= 8; i++) { const y = .004 + (top - .004) * i / 8; points.push([wideAt(y) - .0016, y]) } points.push([0, top]); this.fills.set(n, lathe(points)) } return this.fills.get(n) }
  glass(plate) { const g = new THREE.Group(); g.tea = this.mesh(this.fill(1), this.look.tea); g.add(this.mesh(this.shapes.glass, this.look.glass), this.mesh(this.shapes.gold, this.look.gold), g.tea); if (plate) { const p = this.mesh(this.shapes.plate, this.look.plate); const line = this.mesh(this.shapes.red, this.look.red); p.position.y = line.position.y = -.005; g.add(p, line) } this.game.scene.add(g); return g }
  show(g, level) { g.tea.visible = level > .04; if (g.tea.visible) g.tea.geometry = this.fill(level) }

  // ---------- take it ----------
  near() { const { you, floor, here } = this.game, p = here === floor && floor.hall?.tea; if (!p || !you.walking || you.zoom) return false; const dx = p.x - you.eye.x, dz = p.z - you.eye.z, d = Math.hypot(dx, dz); return d < 1.75 && (-Math.sin(you.turn) * dx - Math.cos(you.turn) * dz) / d > .75 && !(this.hand && this.level > .9) }
  /** You go to another place: the glass stays at home. */
  leave() { this.hand?.removeFromParent(); this.hand = null; this.filling = false; for (const f of this.flying) f.g.removeFromParent(); this.flying = [] }
  take() { this.hand ??= this.glass(true); this.filling = true; this.level = Math.max(.05, this.level); this.game.sound.play('pour', this.game.floor.hall.tea) }
  hint() { return this.near() ? this.hand ? T('F · Çayı tazele') : T('F · Çay al') : '' }

  // ---------- throw it ----------
  throw() {
    const { hand, game: { camera, you } } = this; if (!hand || !you.walking) return false; const way = camera.getWorldDirection(new THREE.Vector3()), g = this.glass(false); g.position.copy(hand.position); g.quaternion.copy(hand.quaternion); this.show(g, this.level); hand.removeFromParent(); this.hand = null; this.filling = false;
    const aim = A.copy(camera.position).addScaledVector(way, 7).sub(g.position).normalize(); this.flying.push({ g, v: new THREE.Vector3(you.body.vx, 1.3, you.body.vz).addScaledVector(aim, 9.5), from: g.position.clone(), level: this.level, t: 0, since: 0, spin: new THREE.Vector3(some(-9, -5), some(-2, 2), some(-3, 3)) }); this.level = 0; return true;
  }
  things() { const { floor } = this.game; return [...floor.rooms.filter(r => r.seen).flatMap(r => [r.world, r.roof]), ...[...floor.closed.values()].map(c => c.group)] }
  /** Who or what is between two places? */
  hit(a, b) {
    const { crew, floor } = this.game; for (const p of crew.staff.people) { if (!p.group.visible || p.record.role === 'patron') continue; const head = p.bones.head.getWorldPosition(new THREE.Vector3()), low = p.group.position, L = new THREE.Line3(new THREE.Vector3(low.x, .15, low.z), head.setY(head.y + .1)), seg = new THREE.Ray(a, B.copy(b).sub(a).normalize()), near = new THREE.Vector3(); if (Math.sqrt(seg.distanceSqToSegment(L.start, L.end, near)) < .27 && near.distanceTo(a) < a.distanceTo(b) + .1) return { person: p, point: near.clone(), way: B.clone().negate() } }
    if (b.y < .02) { const k = a.y / Math.max(1e-6, a.y - b.y); return { point: new THREE.Vector3().lerpVectors(a, b, k).setY(.02), way: UP.clone() } }
    return firstHit(this.things(), a, B.copy(b).addScaledVector(A.copy(b).sub(a).normalize(), .03));
  }
  land(f, { person, point, way }) {
    const { sound } = this.game; f.g.removeFromParent(); sound.play('crash', point); for (let i = 0; i < 16; i++) this.bit(point, A.copy(way).multiplyScalar(some(.4, 1.8)).add(B.set(some(-1.4, 1.4), some(.2, 2), some(-1.4, 1.4)))); const hot = f.level > .12; if (hot) for (let i = 0; i < 18; i++) this.drop(point, A.copy(way).multiplyScalar(some(.2, 1.4)).add(B.set(some(-1, 1), some(0, 1.6), some(-1, 1))));
    if (person) this.burn(person, hot); else if (hot) { this.mark(point, way, .1 + f.level * .17); if (way.y < .5) this.mark(new THREE.Vector3(point.x, .02, point.z).addScaledVector(way, .12), UP, .12) } if (person && hot) this.mark(new THREE.Vector3(person.group.position.x, .02, person.group.position.z).addScaledVector(way.clone().setY(0), .35), UP, .16); this.last = { person: person?.name ?? null, point: point.clone(), hot };
  }
  burn(p, hot) {
    const { sound, crew } = this.game, at = p.bones.head.getWorldPosition(new THREE.Vector3()), high = p.record.answers.gender === 'kadin' ? 1.75 : 1; p.hurt = hot ? 2.2 : .8; p.wasMood ??= { ...p.mood }; Object.assign(p.mood, { smile: 0, worry: 1, brow: .9 }); if (hot) sound.play('sizzle', at); sound.play('scream', at, { high, loud: hot ? 1 : .45 });
    crew.say(p, null, hot ? T(['Aaah, yandım! Patron, çay kaynar!', 'Aaah! Çok sıcak, çok sıcak!', 'Yandım! Patron, ben ne yaptım?'][Math.random() * 3 | 0]) : T('Ah! Patron, bardak kafama geldi!'), 3);
  }

  // ---------- small things ----------
  bit(at, v) { const l = this.bits.list; if (l.length >= BITS) l.shift(); l.push({ at: at.clone(), v: v.clone(), q: new THREE.Quaternion().random(), spin: some(6, 20), t: 0, size: some(.5, 1.6) }) }
  drop(at, v) { const l = this.drops.list; if (l.length >= DROPS) l.shift(); l.push({ at: at.clone(), v: v.clone(), q: new THREE.Quaternion(), spin: 0, t: 0, size: some(.6, 1.5) }) }
  /** A wet place. It grows a little, stays for some seconds, and dries. */
  mark(at, way, size) {
    const P = [], I = [], F = [], wall = way.y < .5, blob = (cx, cy, r, long = 1, wild = 1) => { // soft at the border, and a little darker just inside it, like real tea
      const n = r > .4 ? 40 : 14, w = [some(0, 6), some(0, 6), some(0, 6)], first = F.length; P.push(cx, cy, 0); F.push(.72); for (const [k, soft] of [[.86, .78], [.96, 1], [1.05, 0]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = r * k * (1 + wild * (.1 * Math.sin(a * 2 + w[0]) + .07 * Math.sin(a * 5 + w[1]) + .05 * Math.sin(a * 9 + w[2]))), y = Math.sin(a) * q; P.push(cx + Math.cos(a) * q, cy + (y < 0 ? y * long : y), 0); F.push(soft) }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, at = (ring, q) => first + 1 + ring * n + q; I.push(first, at(0, i), at(0, j)); for (let ring = 0; ring < 2; ring++) I.push(at(ring, i), at(ring + 1, i), at(ring + 1, j), at(ring, i), at(ring + 1, j), at(ring, j)) } };
    blob(0, 0, 1); for (let i = 0; i < 9; i++) { const a = some(0, Math.PI * 2), d = some(1.15, 1.9); blob(Math.cos(a) * d, Math.sin(a) * d, some(.04, .15), 1, .5) } if (wall) for (let i = 0; i < 4; i++) blob(some(-.6, .6), some(-.75, -.45), some(.05, .09), some(9, 24), .3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('soft', new THREE.Float32BufferAttribute(F, 1)); g.setIndex(I); g.computeVertexNormals();
    const look = simple('teaMark', 14, '#a85a12', { alpha: 0, edges: true }), m = this.mesh(g, look); look.polygonOffset = true; look.polygonOffsetFactor = look.polygonOffsetUnits = -4; m.position.copy(at).addScaledVector(way, .004 + this.marks.length % 8 * .0004); m.quaternion.setFromUnitVectors(Z, way); m.scale.setScalar(size * .4); this.game.scene.add(m); this.marks.push({ m, t: 0, size }); if (this.marks.length > 24) this.marks[0].t = Math.max(this.marks[0].t, STAY);
  }

  update(dt) {
    const { you, camera, floor, light, sound } = this.game, { hand, body = you.body } = this; if (!hand && !this.flying.length && !this.marks.length && !this.bits.list.length && !this.drops.list.length && !this.hurting) return;
    { const c = this.flying[0]?.g.position ?? camera.position, room = floor.at(c.x, c.z), all = light.at(room, c.x, Math.min(2.5, Math.max(.3, c.y)), c.z); let r = 0, g = 0, b = 0; for (const q of all) { r += q.r / 6; g += q.g / 6; b += q.b / 6 } handLight.value.lerp(S.set(Math.max(.25, r), Math.max(.25, g), Math.max(.25, b)), 1 - Math.exp(-dt * 6)) }
    if (hand) {
      if ((this.rest = (this.rest ?? 0) - dt) <= 0) this.rest = warm(this.things()) ? 1 : 0;
      if (this.filling) { this.level = Math.min(1, this.level + dt * 1.15); if (this.level === 1) this.filling = false } hand.visible = you.walking && !you.zoom && !this.game.gadgets.open;
      const ax = (body.vx - (this.vx ?? 0)) / Math.max(dt, .004), az = (body.vz - (this.vz ?? 0)) / Math.max(dt, .004), s = Math.sin(you.turn), c = Math.cos(you.turn); this.vx = body.vx; this.vz = body.vz; const k = 1 - Math.exp(-dt * 7); this.sway.x += (Math.max(-.32, Math.min(.32, (c * ax - s * az) * .02)) - this.sway.x) * k; this.sway.y += (Math.max(-.32, Math.min(.32, (s * ax + c * az) * .02)) - this.sway.y) * k;
      const step = Math.sin(you.sway * 2) * .006 * Math.min(1, you.speed); hand.position.set(.17, -.15 + step, -.4).applyMatrix4(camera.matrixWorld); hand.quaternion.setFromAxisAngle(UP, you.turn); hand.quaternion.multiply(Q.setFromEuler(new THREE.Euler(this.sway.y, 0, -this.sway.x)));
      // slow steps are safe, running and jumping are not
      if (hand.visible && !this.filling && this.level > .02) { const fast = Math.max(0, you.speed - 2.5) * .13 + (you.dip > .045 ? 9 : 0), lost = Math.min(this.level, fast * dt); this.level -= lost; this.lost = (this.lost ?? 0) + lost; if (lost && Math.random() < dt * 30) this.drop(hand.position, A.set(body.vx * .6 + some(-.4, .4), .5, body.vz * .6 + some(-.4, .4))); if (this.lost > .07) { this.lost = 0; this.mark(A.set(hand.position.x + some(-.1, .1), .02, hand.position.z + some(-.1, .1)), UP, some(.07, .13)); sound.play('drip', A) } } this.show(hand, this.level);
    }
    for (const f of [...this.flying]) { f.t += dt; f.since += dt; f.v.y -= GRAVITY * dt; f.g.position.addScaledVector(f.v, dt); f.g.rotation.x += f.spin.x * dt; f.g.rotation.z += f.spin.z * dt; if (f.level > .1 && Math.random() < dt * 60) this.drop(f.g.position, A.copy(f.v).multiplyScalar(.7).add(B.set(some(-.5, .5), some(0, .6), some(-.5, .5)))); if (f.since < .05 && f.g.position.y > .02) continue; f.since = 0; const from = performance.now(), hit = this.hit(f.from, f.g.position); this.slow = Math.max(this.slow ?? 0, performance.now() - from); f.from.copy(f.g.position); if (hit || f.t > 4) { this.flying.splice(this.flying.indexOf(f), 1); if (hit) this.land(f, hit); else f.g.removeFromParent() } }
    for (const m of [this.bits, this.drops]) { const glass = m === this.bits; m.list = m.list.filter(p => (p.t += dt) < (glass ? STAY : 1.6)); m.count = m.list.length; if (!m.count) continue; m.list.forEach((p, i) => { if (!p.lies) { p.v.y -= GRAVITY * dt; p.at.addScaledVector(p.v, dt); if (p.spin) p.q.multiply(Q.setFromAxisAngle(UP, p.spin * dt)); if (p.at.y < .008) { p.at.y = .008; if (glass && Math.abs(p.v.y) > .7) { p.v.y *= -.32; p.v.x *= .55; p.v.z *= .55 } else { p.lies = true; if (!glass) p.t = Math.max(p.t, 1.2) } } } const left = glass ? STAY - p.t : 1.6 - p.t; m.setMatrixAt(i, M.compose(p.at, p.q, S.setScalar(p.size * Math.min(1, left * 2)))) }); m.instanceMatrix.needsUpdate = true }
    for (const p of [...this.marks]) { p.t += dt; const gone = Math.max(0, (p.t - STAY) / DRY); p.m.scale.setScalar(p.size * (.4 + .6 * (1 - Math.exp(-p.t * 5))) * (1 - gone * .35)); p.m.material.userData.alpha.value = .7 * Math.min(1, p.t * 8) * (1 - Math.min(1, gone)); if (gone >= 1) { p.m.removeFromParent(); p.m.geometry.dispose(); p.m.material.dispose(); this.marks.splice(this.marks.indexOf(p), 1) } }
    this.hurting = false; for (const p of this.game.crew.staff.people) if (p.hurt > 0) { p.hurt -= dt; this.hurting = true; if (p.hurt <= 0) { p.hurt = 0; Object.assign(p.mood, p.wasMood); p.wasMood = null } }
  }
}

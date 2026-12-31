// The whole floor: a corridor, the Patron's room on one side and the offices of the projects around it.
import * as THREE from 'three';
import { HIGH, redraw } from './build.js';
import { buildOffice } from './office.js';
import { flat } from './shade.js';
import { canvasOf } from './materials.js';
import { buildBoss, buildHall, PITCH, WIDE } from './shared.js';
import { ground, lockFor, setSolids, useGround } from './walk.js';
import { readPictures } from './design.js';
import { FEW } from './team.js';
import { T } from './words.js';

const SLOTS = [['N', 0], ['N', -1], ['N', 1], ['S', -1]]; for (let i = 2; i < 17; i++) SLOTS.push(['N', -i], ['N', i], ['S', -i], ['S', i]);
const frustum = new THREE.Frustum(), M = new THREE.Matrix4(), pause = () => new Promise(r => setTimeout(r, 40));

export class Residence {
  constructor(scene, materials, light, say) { Object.assign(this, { scene, materials, light, say, rooms: [], offices: new Map(), closed: new Map(), locked: false, boss: null, hall: null }) }
  columns(projects) { const all = projects.map(p => SLOTS[p.slot][1]), from = Math.min(-1, ...all), to = Math.max(1, ...all); return Array.from({ length: to - from + 1 }, (_, i) => from + i) }
  office(project, columns) { const [side, c] = SLOTS[project.slot], north = side === 'N', edge = c === columns[0] ? -1 : c === columns.at(-1) ? 1 : 0; return buildOffice(this.materials, project.id, project, { at: [c * PITCH, 0, north ? 0 : WIDE], turn: north ? 0 : Math.PI, left: edge === (north ? -1 : 1), right: edge === (north ? 1 : -1) }) }
  corridor(projects, columns, rules) { const used = new Set(projects.map(p => SLOTS[p.slot].join(''))); return buildHall(this.materials, columns, (side, c) => side === 'S' && c === 0 || used.has(side + c), rules) }

  /** The start of the game. Rooms with ready light open at once. Returns the projects that still need work. */
  async open(projects, rules, how, step = () => {}) {
    await Promise.all(projects.map(p => readPictures(p.design))); const columns = this.columns(projects); this.boss = buildBoss(this.materials); const offices = projects.map(p => [p, this.office(p, columns)]), hall = this.hall = this.corridor(projects, columns, rules), near = r => r === hall ? [this.boss, ...offices.map(o => o[1])] : [hall], all = [this.boss, hall, ...offices.map(o => o[1])], ready = await Promise.all(all.map(r => !how.fresh && this.light.prepare(r, near(r), undefined, { ...how, only: true })));
    const must = all.filter((r, i) => !ready[i] && (how.all || r === this.boss)); for (const [i, r] of must.entries()) await this.light.prepare(r, near(r), t => step((i + t) / must.length), how);
    const later = []; for (const [i, [p, r]] of offices.entries()) if (ready[i + 2] || how.all) this.offices.set(p.id, r); else { later.push(p); this.close(p); r.dispose() } this.edges = columns.join(); this.collect(); for (const r of this.rooms) this.scene.add(r.world, r.roof); return later;
  }
  /** Does this office have a desk for everybody? */
  enough(p) { return this.offices.get(p.id)?.desks >= (p.desks ?? FEW) }
  /**
   * Builds new offices while the game goes on. First the corridor gets their places, then one office after another opens.
   * An office that needs more desks is built again in the same way: the old room stays open until the new one is ready.
   */
  async grow(fresh, projects, rules, how, on) {
    await Promise.all(projects.map(p => readPictures(p.design))); const columns = this.columns(projects), far = p => Math.abs(SLOTS[p.slot][1]), old = (this.edges ?? '').split(',').map(Math.abs), same = this.edges === columns.join() && fresh.every(p => this.offices.has(p.id)), again = this.edges === columns.join() ? [] : projects.filter(p => !fresh.includes(p) && this.offices.has(p.id) && far(p) === Math.max(...old)), made = new Map();
    for (const p of [...fresh, ...again]) { await pause(); made.set(p, this.office(p, columns)) } await pause(); if (!same) { const hall = this.corridor(projects, columns, rules); await this.light.prepare(hall, [this.boss, ...projects.map(p => made.get(p) ?? this.offices.get(p.id)).filter(Boolean)], t => on.step(null, t), how);
    this.hall.dispose(); this.hall = hall; this.scene.add(hall.world, hall.roof); this.edges = columns.join(); for (const p of fresh) if (!this.offices.has(p.id)) this.close(p); this.collect(); await on.hall?.() }
    for (let [p, room] of made) { if (room.desks < (p.desks ?? FEW)) { room.dispose(); await pause(); room = this.office(p, columns) } await this.light.prepare(room, [this.hall], t => { this.progress(p, t); on.step(p, t) }, how); const before = this.offices.get(p.id); this.offices.set(p.id, room); this.scene.add(room.world, room.roof); before?.dispose(); this.reopen(p); this.collect(); await on.ready(p, room, before) }
  }

  // ---------- "bakım çalışması": an office that is not ready yet ----------
  close(project) {
    if (this.closed.has(project.id)) return; const [side, c] = SLOTS[project.slot], north = side === 'N', group = new THREE.Group(), white = new THREE.Color(.92, .9, .86); group.position.set(c * PITCH, 0, north ? .1 : WIDE - .1); group.rotation.y = north ? 0 : Math.PI;
    const add = (geometry, map, x, y, z, turn = 0) => { const m = new THREE.Mesh(geometry, flat()); m.position.set(x, y, z); m.rotation.z = turn; m.userData = { map, light: white }; group.add(m); return m }; add(new THREE.PlaneGeometry(10.95, 3.08), canvasOf(2048, 576, boards(project.name)), 0, 1.54, 0); const sign = add(new THREE.PlaneGeometry(3.2, .5), canvasOf(1024, 160, percent(0)), 0, 1.18, .02), tape = canvasOf(512, 64, stripes);
    for (const x of [-1.15, 1.15]) { for (const y of [.55, .92]) add(new THREE.BoxGeometry(1.9, .17, .03), tape, x, y, .5); for (const s of [-1, 1]) for (const q of [-1, 1]) { const leg = add(new THREE.BoxGeometry(.05, 1.06, .04), tape, x + s * .8, .52, .5 + q * .1); leg.rotation.x = -q * .19 } } this.scene.add(group); const z = group.position.z, a = north ? z : z - .75, b = north ? z + .75 : z; this.closed.set(project.id, { group, sign, solid: [c * PITCH - 5.6, c * PITCH + 5.6, a, b] });
  }
  progress(project, t) { const c = this.closed.get(project.id), n = Math.round(t * 20) * 5; if (c && c.shown !== n) { c.shown = n; redraw(c.sign, 1024, 160, percent(n)) } }
  reopen(project) { const c = this.closed.get(project.id); if (!c) return; c.group.traverse(o => { o.geometry?.dispose(); o.userData.map?.dispose() }); c.group.removeFromParent(); this.closed.delete(project.id) }

  collect() { this.rooms = [this.boss, this.hall, ...this.offices.values()]; const wall = (x, y, z) => new Map(this.rooms.filter(r => r !== this.hall).map(r => [r, new THREE.Box3().setFromPoints([r.point(-x, -.1, -z), r.point(x, y, z)])])); this.glass = wall(3.8, 2.7, .05); this.front = wall(5.7, HIGH + .1, .2); this.whole = new Map(this.rooms.map(r => [r, r.box.clone().expandByScalar(.25)])); this.solids() }
  /** `extra` are things that the person put there. */
  solids() { const before = ground(), box = this.rooms.reduce((b, r) => b.union(r.box), new THREE.Box3()); setSolids([...this.rooms.flatMap(r => r.solids), ...[...this.closed.values()].map(c => c.solid), ...(this.extra?.() ?? [])], [box.min.x, box.max.x, box.min.z, box.max.z], { x: 0, z: WIDE / 2 }); lockFor(this.locked ? [[-.8, .8, WIDE - .08, WIDE + .08]] : []); this.ground = ground(); if (this.away) useGround(before) }
  /** The Patron stays in the room. The other people can still come and go. */
  lock(yes) { this.locked = yes; this.solids() }
  at(x, z) { for (const r of this.rooms) { const { min, max } = r.box; if (x >= min.x - .3 && x <= max.x + .3 && z >= min.z && z <= max.z) return r } return this.hall }
  /** Only the rooms that you can see are drawn. You look out through the glass, but the whole front wall of an office belongs to it. */
  show(camera, all, outside) {
    if (all) { for (const r of this.rooms) r.seen = r.world.visible = true; return } M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(M, camera.coordinateSystem); const home = outside ? this.hall : this.at(camera.position.x, camera.position.z), out = home === this.hall || frustum.intersectsBox(this.glass.get(home)), north = r => r.box.max.z < WIDE / 2;
    for (const r of this.rooms) r.seen = r.world.visible = r === home || home === this.boss && r !== this.hall && !north(r) && frustum.intersectsBox(this.whole.get(r)) || out && (r === this.hall || (home === this.hall ? frustum.intersectsBox(this.whole.get(r)) : north(r) !== north(home) && frustum.intersectsBox(this.whole.get(r)))); for (const c of this.closed.values()) c.group.visible = this.hall.seen;
  }
  roof(on) { for (const r of this.rooms) r.roof.visible = on && r.world.visible }
  /** You are somewhere else. */
  hide() { for (const r of this.rooms) r.seen = r.world.visible = r.roof.visible = false; for (const c of this.closed.values()) c.group.visible = false }
  dispose() { this.gone = true; for (const r of this.rooms) r.dispose(); for (const id of [...this.closed.keys()]) this.reopen({ id }) }
}
const stripes = (pen, w, h) => { pen.fillStyle = '#f2ede2'; pen.fillRect(0, 0, w, h); pen.fillStyle = '#d9482b'; for (let x = -h; x < w; x += 64) { pen.beginPath(); pen.moveTo(x, h); pen.lineTo(x + h, 0); pen.lineTo(x + h + 32, 0); pen.lineTo(x + 32, h); pen.fill() } };
const boards = name => (pen, W, H) => {
  for (let i = 0; i < 16; i++) { const x = i * W / 16, v = (i * 37 % 11) - 5; pen.fillStyle = `rgb(${201 + v * 2},${168 + v * 2},${121 + v})`; pen.fillRect(x, 0, W / 16, H); pen.strokeStyle = '#8f6c4240'; for (let q = 0; q < 9; q++) { pen.lineWidth = 1 + q % 3; pen.beginPath(); const gx = x + 8 + q * 13; pen.moveTo(gx, 0); pen.bezierCurveTo(gx + Math.sin(q + i) * 16, H * .3, gx - Math.sin(q * 2 + i) * 16, H * .7, gx, H); pen.stroke() } pen.fillStyle = '#5d452c'; pen.fillRect(x, 0, 2, H); for (const y of [40, H / 2, H - 40]) { pen.beginPath(); pen.arc(x + 14, y, 3, 0, 7); pen.fill() } }
  pen.fillStyle = '#fbf6ea'; pen.beginPath(); pen.roundRect(W / 2 - 400, 70, 800, 236, 10); pen.fill(); pen.save(); pen.translate(W / 2 - 400, 70); pen.beginPath(); pen.rect(0, 0, 800, 26); pen.clip(); stripes(pen, 800, 26); pen.restore(); pen.textAlign = 'center'; pen.fillStyle = '#c23d22'; pen.font = '700 72px "Segoe UI"'; pen.fillText(T('BAKIM ÇALIŞMASI'), W / 2, 184, 740); pen.fillStyle = '#2a2433'; pen.font = '600 42px "Segoe UI"'; pen.fillText(name ? T('{0} ofisi yapılıyor', name) : T('Bu ofis bugün ziyarete kapalı'), W / 2, 256, 760);
};
const percent = n => (pen, W, H) => { pen.fillStyle = '#2a2433'; pen.fillRect(0, 0, W, H); pen.fillStyle = '#4a4356'; pen.fillRect(40, 58, W - 260, 44); pen.fillStyle = '#e8a13c'; pen.fillRect(40, 58, (W - 260) * n / 100, 44); pen.fillStyle = '#fff6e4'; pen.font = '700 64px "Segoe UI"'; pen.textAlign = 'right'; pen.textBaseline = 'middle'; pen.fillText(T('%{0}', n), W - 36, 82) };

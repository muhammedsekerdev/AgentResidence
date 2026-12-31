// You: your steps and jumps, the mouse, the computers that you touch, and your own body for the mirror.
import * as THREE from 'three';
import { move, push } from './walk.js';
import { makePerson } from './people.js';
import { lookOf } from './looks.js';
import { T } from './words.js';

const limit = (v, a, b) => Math.max(a, Math.min(b, v)), RISE = new THREE.Vector3(0, 1, 0);
export const CHAIR = { x: 0, z: 7.45 }; // the chair of the Patron

export class You {
  constructor(game) {
    Object.assign(this, { game, walking: false, tall: 1.64, turn: 0, pitch: -.03, sway: 0, keys: new Set(), eye: new THREE.Vector3(0, 1.64, 5.1), body: { at: new THREE.Vector3(0, 0, 5.1), vx: 0, vz: 0, y: 0, vy: 0, turn: 0, hops: 0 }, speed: 0, mouse: { x: 0, y: 0, down: false }, zoom: null, near: null, far: 1, touched: null });
    this.zoomEye = new THREE.Vector3(); this.ray = new THREE.Raycaster(); this.hint = document.getElementById('hint'); this.listen();
  }
  get at() { return this.body.at } get held() { return document.pointerLockElement === this.game.canvas }
  get free() { return !this.game.crew.maker.open && !this.game.crew.busy && !this.game.gadgets?.open && !this.game.gadgets?.moving && !this.game.gadgets?.looking }

  step(dt) {
    const { flight } = this.game; if (flight) { if (!flight.on) flight.breaks(dt); if (flight.on) return flight.step(dt) }
    const { keys, body } = this, on = (...k) => k.some(x => keys.has(x)) ? 1 : 0; body.turn = this.turn; const r = move(body, { f: on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), r: on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), fast: on('ShiftLeft', 'ShiftRight'), jump: on('Space'), low: this.low = !!on('ControlLeft') }, dt); this.speed = r.speed; if (r.ground) this.sway += dt * r.speed * 4.4; if (r.landed) this.dip = .05; this.dip = (this.dip ?? 0) * Math.exp(-dt * 9);
    const goal = this.tall * (this.low ? .68 : 1) + (r.ground ? Math.sin(this.sway * 2) * .012 * Math.min(1, r.speed) : 0) - this.dip; this.height = (this.height ?? this.eye.y) + (goal - (this.height ?? this.eye.y)) * (1 - Math.exp(-dt * 16)); this.eye.set(body.at.x, this.height + body.y, body.at.z);
  }
  put(x, z, turn, pitch = -.05) { this.game.flight?.finish(); this.body.at.set(x, 0, z); Object.assign(this.body, { vx: 0, vz: 0, y: 0, vy: 0, hops: 0 }); this.turn = turn; this.pitch = pitch; push(this.at) }
  getUp() { if (this.walking) return; this.walking = true; this.height = this.game.camera.position.y; this.put(1.55, 6.9, .25); this.eye.copy(this.game.camera.position); this.game.setView('walk'); this.hold() }
  sitDown() { const { game } = this; this.stop(); game.now.eye.copy(game.camera.position); game.now.at.copy(game.camera.position).add(new THREE.Vector3(-Math.sin(this.turn), 0, -Math.cos(this.turn))); game.setView('desk') }
  stop() { this.game.flight?.home(); this.walking = false; this.leaveScreen(); this.keys.clear(); this.release() }
  /** The mouse turns your head, with no button pressed. Tab or Escape gives the mouse back. */
  hold() { if (this.walking && !this.zoom && this.free && !this.held) try { this.game.canvas.requestPointerLock()?.catch?.(() => {}) } catch { /* the next click tries again */ } }
  release() { if (document.pointerLockElement) { this.gave = performance.now(); document.exitPointerLock() } }

  listen() {
    const { game, keys, mouse } = this, { canvas } = game;
    addEventListener('keydown', e => {
      if (e.code === 'Escape' && game.gadgets?.looking && !game.crew.maker.open) { e.preventDefault(); return game.gadgets.leave() } if (game.gadgets?.press(e)) return e.preventDefault();
      if (e.target.closest?.('input, textarea, #maker')) return; if (e.ctrlKey && this.walking) e.preventDefault(); if (e.code === 'Space' || e.code === 'Tab') { e.preventDefault(); document.activeElement?.blur?.() } if (e.repeat) return; if (e.code === 'Escape' && (game.gadgets.open || game.gadgets.moving)) return game.gadgets.leave();
      if (e.code === 'Digit1' || e.code === 'Digit2') { const b = document.querySelector(`#card:not([hidden]) [data-key="${e.code.at(-1)}"], #knock:not([hidden]) [data-key="${e.code.at(-1)}"]`); if (b) return b.click() } if (!this.free) return; if (game.flight.on) { e.preventDefault(); return game.flight.press(e.code) } if (this.walking && !game.decor.on && game.online.press(e.code)) return e.preventDefault(); if (game.decor.on && game.decor.press(e.code)) return e.preventDefault(); if (e.code === 'KeyB') return void game.decor.start();
      if (e.code === 'Tab') { if (!this.walking || this.zoom) return; return this.held ? this.release() : this.hold() } if (e.code === 'KeyF' || this.zoom && e.code === 'Escape') return this.toggleZoom(); if (e.code === 'KeyO') return game.crew.openOrder(); if (e.code === 'KeyQ' && this.walking && !this.zoom) return void game.crew.slaps.yours(); if (e.code === 'KeyT') { const p = this.walking && !this.zoom && game.crew.facing(); if (p) { e.preventDefault(); game.crew.openTalk(p.record) } return } if (this.zoom) { if (e.code === 'ArrowDown') this.zoom.scroll(3); if (e.code === 'ArrowUp') this.zoom.scroll(-3); return }
      keys.add(e.code); if (!this.walking && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(e.code)) this.getUp(); if (e.code === 'KeyE') this.walking ? this.nearChair() && this.sitDown() : this.getUp();
    });
    addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); canvas.addEventListener('pointerdown', e => { mouse.down = true; mouse.moved = 0; if (e.button === 0 && this.held && this.free) game.tea.throw() }); addEventListener('pointerup', () => { mouse.down = false });
    canvas.addEventListener('click', () => { if (mouse.moved > 12) return; if (game.gadgets?.looking) return game.gadgets.click(); if (game.decor.on && this.free) return game.decor.click(); const hit = !this.held && this.touch(); if (hit?.work.gadget) game.gadgets.use(hit.work.gadget, hit.work); else if (hit) { if (hit.tab >= 0) { hit.work.open(hit.tab); this.touched = hit.work } else if (!this.zoom) { this.near = hit.work; this.toggleZoom() } } else if (!this.zoom) this.hold() });
    addEventListener('mousemove', e => {
      const dx = limit(e.movementX, -150, 150), dy = limit(e.movementY, -150, 150); mouse.moved += Math.abs(dx) + Math.abs(dy); mouse.x = limit(e.clientX / innerWidth * 2 - 1, -1, 1); mouse.y = limit(1 - e.clientY / innerHeight * 2, -1, 1); // Windows sometimes reports one very big step
      if (game.gadgets?.looking) return game.gadgets.turn(dx, dy, e.target);
      if (game.crew.preview && mouse.down) game.crew.spin += dx * .01; else if (this.walking && !this.zoom && (this.held || mouse.down)) { this.turn -= dx * .0021; this.pitch = limit(this.pitch - dy * .0021, -1.35, 1.35) }
      if (!this.held) document.body.classList.toggle('hand', !!this.touch() && e.target === canvas);
    });
    canvas.addEventListener('contextmenu', () => { if (game.decor.on) game.decor.drop() }); addEventListener('wheel', e => { if (game.decor.on && game.decor.hand) { e.preventDefault(); return game.decor.wheel(Math.sign(e.deltaY)) } const long = this.held && document.querySelector('#card:not([hidden]) pre'); if (long && long.scrollHeight > long.clientHeight + 2) { e.preventDefault(); long.scrollTop += e.deltaY; return } const work = this.zoom ?? (this.held ? this.near : this.touch()?.work); if (!work || !this.free) return; e.preventDefault(); if (work.long && !e.ctrlKey) { if (!this.zoom && !work.chosen) work.open(work.at); work.scroll(Math.sign(e.deltaY) * 3); if (!this.zoom) this.touched = work } else if (this.zoom) this.far = limit(this.far * Math.exp(e.deltaY * .0012), .25, 1) }, { passive: false });
  }
  nearChair() { return this.game.here === this.game.floor && Math.hypot(this.at.x - CHAIR.x, this.at.z - 7) < 2.2 }

  // ---------- the big computers ----------
  works() { const room = this.game.here.at(this.eye.x, this.eye.z); return [...Object.values(room.works), ...(this.game.here.things ?? this.game.decor).works(room)].filter(w => w.pages.length || w.gadget) }
  /** Where the screen is, and which way it looks. */
  place(work) { work.mesh.updateWorldMatrix(true, false); const m = work.mesh.matrixWorld; return { p: new THREE.Vector3().setFromMatrixPosition(m), face: new THREE.Vector3().setFromMatrixColumn(m, 2).normalize(), side: new THREE.Vector3().setFromMatrixColumn(m, 0).normalize() } }
  /** The screen under the mouse, when it is near enough for your hand. */
  touch() { if (!this.free || this.game.flight?.on || !this.walking && this.game.state.view !== 'desk') return null; const list = this.zoom ? [this.zoom] : this.works(); if (!list.length) return null; this.ray.setFromCamera(this.mouse, this.game.camera); for (const work of list) { const hit = this.ray.intersectObject(work.mesh)[0]; if (hit && (this.zoom || hit.distance < (work.reach ?? 2) + 1.2)) return { work, tab: work.tabAt(hit.uv.x, hit.uv.y) } } return null }
  findScreen() {
    this.near = null; const up = !!this.game.flight?.on; if (this.walking && !this.zoom && !up) for (const work of this.works()) { const { p, face } = this.place(work), dx = p.x - this.eye.x, dz = p.z - this.eye.z, d = Math.hypot(dx, dz), looks = (-Math.sin(this.turn) * dx - Math.cos(this.turn) * dz) / d > .5; if (d < (work.reach ?? 2) && looks && (!this.near || work.gadget !== 'tv') && -(dx * face.x + dz * face.z) > .1) this.near = work }
    if (this.touched && !this.zoom && this.place(this.touched).p.distanceTo(this.eye) > 4) { this.touched.leave(); this.touched = null } const z = this.zoom, far = this.game.online?.hint() ?? '', text = this.game.gadgets?.looking && !this.game.crew.maker.open ? this.game.gadgets.hint() : this.game.crew.busy || this.game.crew.maker.open || this.game.gadgets?.open || this.game.gadgets?.moving || this.game.decor?.on ? '' : up ? this.game.flight.hint() : !z && far ? far : z ? [...(z.pages.length > 1 ? [T('Sekmeye tıkla')] : []), z.long ? T('Tekerlek kaydırır · Ctrl + tekerlek yakınlaştırır') : T('Tekerlek yakınlaştırır'), T('F kapatır')].join(' · ') : this.game.tea.hint() ? this.game.tea.hint() : this.body.hops > 1 ? T('Hız {0} m/s', this.speed.toFixed(1)) : this.near?.gadget ? (this.near.gadget === 'rules' ? T('F · Kuralları değiştir') : this.near.gadget === 'tv' ? T('F · Televizyonu izle') : T('F · Bilgisayarı kullan')) : this.near ? [T('F · Yakınlaştır'), ...(this.held ? [T('Tab ile sekmelere tıkla')] : [])].join(' · ') : this.walking && !this.game.crew.staff.talking && this.game.crew.facing() ? `${T('T · {0} ile konuş', this.game.crew.facing().name)} · ${T('Q · Tokat')}` : this.walking && this.nearChair() ? T('E · Otur') : this.game.tea.hand && this.held ? T('Sol tık · Bardağı fırlat') : this.walking && !this.game.testing && !this.held ? T('İmleç açık · Tab ile kapat') : ''; if (this.hint.textContent !== text) { this.hint.textContent = text; this.hint.hidden = !text }
  }
  toggleZoom() { if (this.zoom) { this.leaveScreen(); return this.hold() } if (this.game.tea.near()) return this.game.tea.take(); if (!this.near) return; if (this.near.gadget) return this.game.gadgets.use(this.near.gadget, this.near); Object.assign(this, { zoom: this.near, far: 1 }); this.mouse.x = this.mouse.y = 0; this.zoomEye.copy(this.eye); this.keys.clear(); this.body.vx = this.body.vz = 0; this.release(); document.body.classList.add('close') }
  leaveScreen() { this.zoom?.leave(); this.zoom = null; document.body.classList.remove('close', 'hand') }
  lookClose(dt) { const w = this.zoom, { camera } = this.game, { p, face, side } = this.place(w), fit = Math.max(w.h / 2, w.w / 2 / camera.aspect) / Math.tan(camera.fov * Math.PI / 360) * 1.06, reach = 1 - this.far; p.addScaledVector(side, this.mouse.x * w.w / 2 * reach).addScaledVector(RISE, this.mouse.y * w.h / 2 * reach); this.zoomEye.lerp(face.multiplyScalar(fit * this.far).add(p), 1 - Math.exp(-dt * 10)); camera.position.copy(this.zoomEye); camera.up.copy(RISE); camera.lookAt(p); if (this.look && this.turned < 1) { this.turned = Math.min(1, this.turned + dt * 1.6); const k = this.turned * this.turned * (3 - 2 * this.turned); camera.quaternion.slerpQuaternions(this.look, camera.quaternion.clone(), k) } else this.look = null }

  // ---------- your own body: only the mirror shows all of it. Your arms you see when they slap or fly ----------
  get armed() { const { flight } = this.game; return !!this.arm || !!flight?.on || flight?.warming > 0 }
  dress(answers) { this.person?.dispose(); this.tall = (answers?.height ?? 175) / 100 * .937; this.person = makePerson(lookOf(answers ?? {})); this.person.group.visible = false; this.game.scene.add(this.person.group) }
  showBody(dt, room) { const p = this.person; if (!p) return; if (this.game.flight?.on) return this.game.flight.body(p, dt); if (this.game.flight?.warming && !this.arm && !this.game.mirror.on) return p.group.position.set(0, -300, 0); if (this.walking) { p.group.position.set(this.at.x, this.body.y, this.at.z); p.group.rotation.y = this.turn + Math.PI; p.pose = this.low ? 'crouch' : this.body.y > .02 ? 'run' : this.speed > 2.6 ? 'run' : this.speed > .15 ? 'walk' : 'stand'; p.step = (p.step ?? 0) + dt * this.speed * Math.PI / (this.speed > 2.6 ? 1.2 : .7) } else { p.group.position.set(CHAIR.x, 0, CHAIR.z); p.group.rotation.y = Math.PI; p.pose = 'sit' } p.update(dt, null); this.game.light.person(p, room, dt) }
}

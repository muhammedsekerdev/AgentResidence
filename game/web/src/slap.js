// The slap: a wide swing, a clap, stars, and a red hand on the cheek. It is only a game: real work goes on.
// Somebody who slaps and has no work takes a break of one minute. In this minute nobody can call or give work.
import * as THREE from 'three';
import { canvasOf } from './materials.js';
import { flat } from './shade.js';
import { play } from './sounds.js';
import { T } from './words.js';

export const BREAK = 60, HIT = .47, NEAR = .72; // seconds, seconds, metres
const soft = t => t * t * (3 - 2 * t), fast = t => t * t * t, out = t => 1 - (1 - t) ** 3;

/** frames: [second, joint angles, how to get there]. A joint that a frame does not name goes back to the normal pose. */
function player(frames, end) {
  let t = 0; const names = [...new Set(frames.flatMap(f => Object.keys(f[1])))], plain = { x: 0, mark: 0, shout: 0, eyes: 1 };
  return (dt, n, p) => {
    t += dt; if (t >= frames.at(-1)[0]) { p.act = null; end?.(); return null } let i = frames.findIndex(f => f[0] > t); const [a, A] = frames[i - 1], [b, B, how = soft] = frames[i], k = how((t - a) / (b - a)), q = { ...n };
    for (const key of names) { const base = n[key] ?? p.mood[key] ?? plain[key] ?? 0; q[key] = (A[key] ?? base) + ((B[key] ?? base) - (A[key] ?? base)) * k } return q;
  };
}
/** `low` is how far the cheek is under your shoulder, for somebody who sits. */
export function swing(p, low = 0) {
  const down = Math.max(-.35, Math.min(.35, low * .8)), feet = { legLX: -.34, kneeL: .3, legRX: .26, kneeR: .16, footR: .2 };
  p.act = player([[0, {}], [.3, { armRX: -1.4 + down * .5, armRY: -1.75, armRZ: 0, elbowR: -.95, handR: -.25, armLX: -.45, elbowL: -1.0, chestY: -.72, hipsY: -.3, spineX: -.05, headY: .55, headX: .02, ...feet, brow: -1, smile: 0, eyes: .8 }], [.38, { armRX: -1.42 + down * .5, armRY: -1.9, armRZ: 0, elbowR: -1.0, handR: -.3, armLX: -.5, elbowL: -1.0, chestY: -.8, hipsY: -.34, spineX: -.05, headY: .6, headX: .02, ...feet, brow: -1, smile: 0, eyes: .8 }],
    [HIT, { armRX: -1.62 + down, armRY: .12, armRZ: 0, elbowR: -.16, handR: .1, armLX: .35, elbowL: -.7, chestY: .3, hipsY: .2, spineX: .1 + down * .4, headY: -.22, headX: 0, ...feet, legLX: -.42, brow: -1, smile: 0, eyes: 1, shout: .5 }, fast], [.62, { armRX: -1.35 + down, armRY: .95, armRZ: 0, elbowR: -.62, handR: .2, armLX: .45, elbowL: -.6, chestY: .74, hipsY: .36, spineX: .15 + down * .4, headY: -.6, headX: 0, ...feet, brow: -.8, smile: 0, eyes: 1 }, out],
    [.85, { armRX: -1.1 + down, armRY: .8, armRZ: 0, elbowR: -.8, handR: .2, armLX: .3, elbowL: -.5, chestY: .55, hipsY: .28, spineX: .12, headY: -.42, headX: 0, ...feet, brow: -.6, smile: .1, eyes: 1 }], [1.3, {}]]);
}
/** The one who gets it: the head flies to the side, then a hand goes to the cheek. */
export function struck(p) {
  const legs = p.pose === 'sit' || p.pose === 'type' ? {} : { legRZ: -.3, kneeR: .35, legRX: -.2, legLZ: .1 }, hold = { armLX: -1.12, armLY: -.62, armLZ: .1, elbowL: -2.3, handL: -.1, headY: -.3, headZ: -.16, headX: .12, chestY: -.12, eyes: 1, worry: 1, brow: .7, smile: 0, mark: 1 };
  p.act = player([[0, { eyes: 1.1 }], [.07, { x: -.05, headY: -1.05, headZ: -.32, headX: .08, chestY: -.42, spineX: -.03, armLZ: .55, armRZ: -.6, elbowL: -.7, elbowR: -.6, eyes: 0, worry: 1, shout: 1, smile: 0, mark: 1, ...legs }, out], [.3, { x: -.09, headY: -1.1, headZ: -.36, headX: .12, chestY: -.5, spineX: .04, armLZ: .4, armRZ: -.45, elbowL: -.9, elbowR: -.5, eyes: 0, worry: 1, shout: .8, smile: 0, mark: 1, ...legs }], [.75, { ...hold, x: -.04 }], [1.6, { ...hold, headY: .2, shout: .4 }], [2.9, { ...hold, headY: .1 }], [3.5, { mark: .9, worry: .7, brow: -.5, smile: 0 }], [9, { mark: .35, worry: .1 }], [12, {}]]);
}

const star = () => canvasOf(256, 256, (p, w) => { p.clearRect(0, 0, w, w); p.translate(128, 128); for (const [r, color] of [[120, '#fff4c2'], [92, '#ffb84d'], [58, '#ffffff']]) { p.fillStyle = color; p.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, q = i % 2 ? r * .48 : r * (.78 + .22 * Math.sin(i * 2.7)); p.lineTo(Math.cos(a) * q, Math.sin(a) * q) } p.closePath(); p.fill() } });
const word = () => canvasOf(512, 256, p => { p.clearRect(0, 0, 512, 256); p.translate(256, 128); p.rotate(-.12); p.textAlign = 'center'; p.textBaseline = 'middle'; p.font = 'italic 900 150px "Segoe UI Black", "Segoe UI"'; p.lineJoin = 'round'; p.lineWidth = 34; p.strokeStyle = '#3a1520'; p.strokeText(T('ŞAK!'), 0, 0); p.lineWidth = 16; p.strokeStyle = '#fff'; p.strokeText(T('ŞAK!'), 0, 0); p.fillStyle = '#e4442b'; p.fillText(T('ŞAK!'), 0, 0) });

export class Slaps {
  constructor(game) { Object.assign(this, { game, going: [], shakes: 0, breaks: new Map(), count: 0, wait: 0 }) }
  get crew() { return this.game.crew }
  /** Seconds that are left of the break. */
  left(record) { return Math.ceil(this.breaks.get(record) ?? 0) }
  resting(record) { return this.breaks.has(record) }

  /** One slap between two bodies. from and to: { x, y, z }, to is the cheek. */
  clap(to, loud = 1) {
    const { scene, camera } = this.game, white = new THREE.Color(1.6, 1.6, 1.6), make = (map, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(true)); m.userData = { map, light: white }; m.renderOrder = 30; m.position.copy(to); m.visible = false; scene.add(m); return m }; this.star ??= star(); this.word ??= word();
    const a = make(this.star, .42, .42), b = make(this.word, .5, .25); b.position.y += .3; let t = 0; this.going.push({ tick: dt => { t += dt; a.visible = t < .2; b.visible = true; a.scale.setScalar(.5 + out(Math.min(1, t / .13)) * .9); b.scale.setScalar(t < .1 ? .4 + t * 8 : 1.2 - Math.min(.2, (t - .1) * 2)); b.position.y += dt * .12; for (const m of [a, b]) m.quaternion.copy(camera.quaternion); a.rotateZ(.5); if (t > .85) { for (const m of [a, b]) { m.geometry.dispose(); m.removeFromParent() } return true } } }); play('slap', loud); this.count++;
  }
  cheek(p) { return p.bones.head.getWorldPosition(new THREE.Vector3()).add(V.set(Math.cos(p.group.rotation.y) * .07, .02, -Math.sin(p.group.rotation.y) * .07)).add(V.set(Math.sin(p.group.rotation.y) * .06, 0, Math.cos(p.group.rotation.y) * .06)) }
  loud(at) { return Math.max(0, 1 - at.distanceTo(this.game.camera.position) / 14) }

  // ---------- one of your people slaps somebody ----------
  /** target: a person, or null for you. Only somebody who sits at the desk can be sent. */
  send(p, target) {
    if (p.state !== 'seat' || p.act || p === target || this.resting(p.record)) return false; p.state = 'slap'; p.way = []; p.again = 0; p.pose = 'stand'; Object.assign(p.mood, { smile: 0, worry: 0, brow: -1 }); const { staff, you } = { staff: this.crew.staff, you: this.game.you }; let t = 0, done = 0, late = 0;
    this.going.push({ tick: dt => {
      if (!staff.people.includes(p)) return true; late += dt; const at = p.group.position, seated = !target && !you.walking, goal = target ? target.group.position : seated ? { x: .1, z: 5.15 } : you.at, dx = goal.x - at.x, dz = goal.z - at.z, far = Math.hypot(dx, dz);
      if (!done) { if (target && !staff.people.includes(target) || late > 50) { this.after(p); return true } if (far > (seated ? .25 : 1.05) && (staff.walk(p, goal, 2.3, dt) || p.again <= 0)) return; done = 1; t = 0; p.pose = 'stand'; return }
      const face = seated ? Math.PI * 0 : Math.atan2(dx, dz); let turn = (face - p.turn) % (Math.PI * 2); if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2; p.turn += turn * (1 - Math.exp(-dt * 12)); t += dt; if (!seated && far > NEAR && t < .8) { at.x += dx / far * Math.min(far - NEAR, dt * 1.2); at.z += dz / far * Math.min(far - NEAR, dt * 1.2) }
      if (done === 1 && t > .35) { done = 2; t = 0; swing(p, target ? 1.52 * (p.size ?? 1) - target.bones.head.getWorldPosition(V).y : 0); play('swing', this.loud(at)); return }
      if (done === 2 && t > HIT) { done = 3; if (target) { struck(target); this.clap(this.cheek(target), this.loud(goal instanceof THREE.Vector3 ? goal : at)); target.listen = null } else this.hurt() }
      if (done === 3 && t > 1.7) { this.after(p); return true }
    } }); return true;
  }
  /** Work goes on. Without work it is time for a break. */
  after(p) { const { crew } = this, { staff } = crew, { record } = p; staff.calm(p); if (crew.link.busy(record) || p.mail.length || !crew.link.real && p.busy) return staff.free(p); this.breaks.set(record, BREAK); p.state = 'break'; p.way = []; p.again = 0; p.wait = BREAK; crew.game.gadgets?.refresh() }
  /** Nobody gives work to somebody who has a break. */
  end(record) { this.breaks.delete(record); const p = this.crew.personOf(record); if (p?.state === 'break') { p.state = 'seat0'; this.crew.staff.free(p) } this.crew.link.next(record); this.game.gadgets?.refresh() }

  // ---------- you slap, or somebody slaps you ----------
  /** The key Q: who is near and in front of you? */
  yours() {
    const { you, crew } = this.game, p = crew.facing(); if (!p || p.act || this.wait > 0 || !you.walking || !you.person) return false; const far = Math.hypot(p.group.position.x - you.at.x, p.group.position.z - you.at.z); if (far > 1.7) return false;
    this.arm(() => { struck(p); this.clap(this.cheek(p)); const word = T(['Ah! Patron, bu neydi şimdi?', 'Yanağım! Çay sırası bendeydi, tamam.', 'Of! Bunu hak ettim galiba.'][this.count % 3]); if (!p.news) crew.say(p, null, word, 3) }, p.group.position, p.bones.head.getWorldPosition(new THREE.Vector3()).y); return true;
  }
  /** Your own arm. You see it, so your body is drawn for a moment, without the head. */
  arm(hit, goal, high) {
    const { you } = this.game, me = you.person; this.wait = 1.6; swing(me, 1.52 * (me.size ?? 1) - high); play('swing'); let t = 0, done = false; you.arm = true; me.pose = 'stand';
    you.armUp = .1; this.going.push({ tick: dt => { t += dt; you.armUp = .1 - soft(Math.min(1, Math.max(0, (t - HIT - .04) / .28))) * .5; const dx = goal.x - you.at.x, dz = goal.z - you.at.z, far = Math.hypot(dx, dz); if (t < HIT && far > NEAR) { const go = Math.min(far - NEAR, dt * 3); you.at.x += dx / far * go; you.at.z += dz / far * go } if (t < HIT + .1) { const k = 1 - Math.exp(-dt * 9), face = Math.atan2(-dx, -dz); let d = (face - you.turn) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; you.turn += d * k; you.pitch += (Math.atan2(high - you.eye.y, Math.max(.5, far)) * .8 - you.pitch) * k } if (!done && t > HIT) { done = true; hit(); this.shakes = .25 } if (t > 1.3) { you.arm = false; return true } } });
  }
  hurt() { this.shakes = 1; this.game.canvas.animate?.([{ filter: 'brightness(1.5) saturate(1.8) sepia(.4) hue-rotate(-30deg)' }, { filter: 'none' }], { duration: 500 }); play('slap'); this.count++ }
  shake(camera, dt) { if (this.shakes < .01) return; this.shakes *= Math.exp(-dt * 3.2); const s = this.shakes; camera.rotateY(s * s * .55); camera.rotateZ(-s * .3 * Math.cos(performance.now() / 45) - s * s * .2); camera.rotateX(s * .05 * Math.sin(performance.now() / 38)) }

  update(dt) {
    this.wait = Math.max(0, this.wait - dt); const now = this.going; this.going = []; this.going.unshift(...now.filter(g => !g.tick(dt))); const { staff } = this.crew; for (const p of staff.people) if (p.act && p.shown === false) p.act = null;
    for (const [record, left] of [...this.breaks]) if (left - dt > 0) this.breaks.set(record, left - dt); else this.end(record);
    for (const p of staff.people) if (p.state === 'break') { const goal = this.corner(p); if (p.wait > 0) { p.wait -= dt; if (!staff.walk(p, goal, 1.35, dt, true)) { p.pose = 'stand'; p.turn += (goal.turn - p.turn) * (1 - Math.exp(-dt * 5)) } } }
  }
  /** The break is in the kitchen, near the tea. */
  corner(p) { return p.corner ??= { ...[{ x: 11.6, z: 2.05 }, { x: 12.3, z: 1.95 }, { x: 10.9, z: 2.1 }][[...this.breaks.keys()].indexOf(p.record) % 3 | 0], turn: .35 } }
}
const V = new THREE.Vector3();

// What all rooms of the residence have in common: walls, windows, signs, desks and their place on the floor.
import * as THREE from 'three';
import { Atlas, Kit, block, round, tube, random, setSeed } from './parts.js';
import * as F from './furniture.js';
import { canvasOf } from './materials.js';
import { flat, makeSpace } from './shade.js';
import { probesOf } from './bake.js';
import { WorkScreen } from './work.js';
import { T } from './words.js';

export const PI = Math.PI, HIGH = 3.1, FRAME = { color: '#1d1e23' };
const plane = new THREE.PlaneGeometry(1, 1);

export class Room {
  /** `size` is the inside of the room as seen from its own door: { x: [from, to], z: [from, to] }. `turn` is 0 or half a turn. */
  constructor(id, materials, { at, turn = 0, size, seed = 1 }) {
    setSeed(seed); this.id = id; this.materials = materials; this.world = new THREE.Group(); this.roof = new THREE.Group(); this.base = new THREE.Matrix4().makeRotationY(turn).setPosition(...at); this.turn = turn;
    this.box = new THREE.Box3().setFromPoints([this.point(size.x[0], 0, size.z[0]), this.point(size.x[1], HIGH, size.z[1])]); const { min, max } = this.box, eye = min.clone().lerp(max, .5); eye.y = 1.45; this.space = makeSpace({ min, max, eye }); this.probes = probesOf(this.box);
    this.atlas = new Atlas(); this.k = new Kit(materials, this.atlas, this.base.clone()); this.top = new Kit(materials, this.atlas, this.base.clone()); this.pictures = []; this.solids = []; this.works = {}; this.seats = {}; this.desksAt = {}; this.stubs = []; this.light = {};
  }
  point(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.base) }
  /** Nobody walks through this part of the floor. */
  solid(x0, x1, z0, z1) { const a = this.k ? new THREE.Vector3(x0, 0, z0).applyMatrix4(this.k.stack.at(-1)) : this.point(x0, 0, z0), b = new THREE.Vector3(x1, 0, z1).applyMatrix4(this.k ? this.k.stack.at(-1) : this.base); this.solids.push([Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)]) }
  /** A picture on a wall, on a desk or on glass. */
  image(draw, w, h, [x, y, z], turn, [cw, ch], { clear, lie = 0 } = {}) {
    const m = new THREE.Mesh(plane, flat(clear)); m.applyMatrix4(this.k.stack.at(-1).clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lie, turn, 0, 'YXZ')), new THREE.Vector3(w, h, 1)))); m.renderOrder = clear ? 21 : 3; m.userData = { map: canvasOf(cw, ch, draw), light: new THREE.Color(1, 1, 1), way: new THREE.Vector3(0, 0, 1).transformDirection(m.matrix) }; this.world.add(m); this.pictures.push(m); return m;
  }
  /** The board with the rules. You can go to it and change them. */
  rules(title, list, w, h, at, turn) { const mesh = this.image(board(title, list), w, h, at, turn, [1024, 512]), draw = now => redraw(mesh, 1024, 512, board(title, now)); this.works.rules = { mesh, w, h, pages: [], gadget: 'rules', reach: 2.6, draw, tabAt: () => -1, tick() {}, show() {}, leave() {} } }
  /** Tall windows on a wall. Local x goes along the wall, and the room is on the +z side. */
  windows(at, turn, length, parts, low = .3) {
    const k = this.k; k.at(at, turn, () => { (this.panes ??= []).push({ m: k.stack.at(-1).clone(), length, parts, low }); // for fly.js
      k.add('stone', block(length, .035, .34), [0, low, .08]); k.add('wall', block(length, low, .16), [0, low / 2, 0]); k.add('black', block(length, .1, .16), [0, HIGH + .03, 0], { color: '#25262c' }); for (let i = 0; i <= parts; i++) k.add('black', round(.06, HIGH - low, .12, .006), [-length / 2 + i * length / parts, low + (HIGH - low) / 2, 0], { color: '#25262c' });
      for (const y of [low + .035, 2.42, HIGH - .04]) k.add('black', round(length, .055, .1, .006), [0, y, 0], { color: '#25262c' }); k.add('glass', new THREE.PlaneGeometry(length, HIGH - low - .04), [0, low + (HIGH - low) / 2, 0]);
      for (let i = 0; i < parts; i++) { const w = length / parts, x = -length / 2 + (i + .5) * w; k.add('fabric', tube(.035, w - .1), [x, HIGH - .1, .1], { turn: [0, 0, PI / 2], color: '#e9e2d6' }); const drop = random(.18, .34); k.add('fabric', block(w - .1, drop, .004), [x, HIGH - .1 - drop / 2, .135], { color: '#e9e2d6' }); k.add('steel', tube(.008, w - .1), [x, HIGH - .1 - drop, .135], { turn: [0, 0, PI / 2] }) }
      this.solid(-length / 2, length / 2, -.4, .2);
    });
  }
  /** The glass wall to the corridor. `out` is the side of the corridor: 1 for +z, -1 for -z. */
  front(out, half = 5.5) {
    const k = this.k, side = half - 3.75; for (const s of [-1, 1]) { k.add('wall', block(side + .08, HIGH + .06, .14), [s * (3.79 + side / 2), HIGH / 2 + .03, 0]); this.solid(s * .75, s * half, -.08, .08) }
    for (const [a, b] of [[-3.75, -.75], [.75, 3.75]]) { const w = b - a, x = (a + b) / 2, n = 3; for (let i = 0; i <= n; i++) k.add('black', round(.04, 2.6, .07, .004), [a + i * w / n, 1.3, 0], FRAME); for (const y of [.03, 1.02, 2.58]) k.add('black', round(w, .035, .07, .004), [x, y, 0], FRAME); k.add('glass', new THREE.PlaneGeometry(w, 2.56), [x, 1.3, 0]) }
    k.add('black', round(7.6, .05, .09, .004), [0, 2.6, 0], FRAME); k.add('wall', block(7.6, HIGH - 2.56, .1), [0, (HIGH + 2.62) / 2, 0]);
    k.at([.79, 0, out * .085], 0, () => { for (const x of [.03, 1.42]) k.add('black', round(.05, 2.52, .045, .004), [x, 1.3, 0], FRAME); for (const y of [.06, 2.54]) k.add('black', round(1.42, .06, .045, .004), [.72, y, 0], FRAME); k.add('glass', new THREE.PlaneGeometry(1.36, 2.42), [.72, 1.3, 0]); for (const s of [-1, 1]) k.add('brass', round(.02, .5, .02, .008), [1.3, 1.1, s * .05]) });
  }
  /** A desk with a chair and one big screen. The person sits on the +z side of the desk. */
  station(name, x, z, turn, { w = 1.6, screens = 2, tidy = 0, cloth, notes, tag } = {}) {
    const k = this.k; k.at([x, 0, z], turn, () => {
      F.desk(k, [0, 0, 0], 0, { w, screens, tidy, work: name }); F.chair(k, [0, 0, .7], PI, cloth ? { cloth } : {}); this.solid(-w / 2, w / 2, -.4, .41); this.solid(-.3, .3, .41, 1); this.desksAt[name] = this.solids.slice(-2);
      if (notes) { k.add('fabric', round(.76, .44, .02, .006), [w / 2 + .015, .47, 0], { turn: [0, PI / 2, 0], color: '#4f8286' }); notes.forEach(([t, c], i) => this.image(sticky(t, c), .215, .215, [w / 2 + .0268, .475 + (i % 2) * .03, .245 - i * .245], PI / 2, [256, 256])) }
      if (tag) (this.tags ??= new Map()).set(name, k.stack.at(-1).clone().multiply(tag));
      const at = new THREE.Vector3(0, 0, .7).applyMatrix4(k.stack.at(-1)); this.seats[name] = { x: at.x, z: at.z, turn: this.turn + turn + PI };
    });
  }
  lights(list) { for (const [x, z] of list) { this.top.add('black', tube(.05, .03, .045), [x, HIGH - .012, z], FRAME); this.top.add('lampOffice', tube(.036, .006), [x, HIGH - .03, z]) } }
  bars(list) { for (const [x, z, w, d] of list) { this.top.add('black', round(w + .03, .07, d + .03, .01), [x, HIGH - .05, z], FRAME); this.top.add('lampOffice', block(w, .01, d), [x, HIGH - .09, z]) } }
  finish() {
    const { atlas, k, top, world, roof, space } = this; if (this.tags) this.signs(); for (const s of k.screens ?? []) { if (!s.work) continue; const work = this.works[s.work] = new WorkScreen(s.w, s.h); work.mesh.applyMatrix4(s.matrix); world.add(work.mesh) }
    atlas.pack(); k.finish(world, space); top.finish(roof, space); return this;
  }
  /** In a big team every screen has a name on it, and every desk a sticky note with the work. All of them are one picture, so they are one draw. */
  signs() {
    const { k, tags } = this, P = [], U = [], I = [], V = new THREE.Vector3(), middle = this.point(0, 1.3, -4), quad = (m, w, h, x, y, a, b) => { const n = P.length / 3; for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(...V.set((i - .5) * w, (.5 - j) * h, 0).applyMatrix4(m).sub(middle).toArray()); U.push((x + i * a) / 2048, 1 - (y + j * b) / 1024) } I.push(n, n + 2, n + 1, n, n + 3, n + 2) }; this.cells = new Map();
    for (const s of k.screens) { const i = this.cells.size, x = i % 4 * 512, y = (i / 4 | 0) * 341, up = s.h / 2 + .047; k.stack.push(s.matrix); k.add('black', round(.46, .085, .014, .004), [0, up, -.008], FRAME); k.stack.pop(); quad(s.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, up, .002)), .44, .0705, x, y, 512, 82); quad(tags.get(s.work), .125, .125, x, y + 84, 256, 256); this.cells.set(s.work, [x, y]) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = this.board = new THREE.Mesh(g, flat(true)); m.position.copy(middle); m.updateMatrix(); m.renderOrder = 3; m.userData = { map: canvasOf(2048, 1024, () => {}), light: new THREE.Color(1, 1, 1), way: new THREE.Vector3(0, 1, 0) }; this.world.add(m); this.pictures.push(m);
  }
  /** Who sits at this desk, and what is the work? Without a name the sign is empty. */
  label(desk, name = '', work = '') {
    const at = this.cells?.get(desk); if (!at) return; const { map } = this.board.userData, pen = map.image.getContext('2d'), i = [...this.cells.keys()].indexOf(desk); pen.save(); pen.translate(...at); pen.clearRect(0, 0, 512, 341); if (name) { let size = 58; pen.fillStyle = '#fff6e4'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; do pen.font = `600 ${size}px "Segoe UI"`; while (pen.measureText(name).width > 480 && (size -= 3) > 20); pen.fillText(name, 256, 42); pen.textAlign = 'left'; pen.textBaseline = 'alphabetic' }
    if (name && work) { pen.translate(0, 84); pen.beginPath(); pen.rect(0, 0, 256, 256); pen.clip(); sticky(work, ['#ffe27a', '#ffb3a7', '#a9e2c8', '#b9d2f2'][i % 4])(pen) } pen.restore(); map.needsUpdate = true;
  }
  /** Simple walls that stand for this room when the light of its neighbour is made. */
  stub() { const { min, max } = this.box, p = (x, y, z) => [x, y, z], quad = (a, b, c, d) => [a, b, c, a, c, d]; return [quad(p(min.x, 0, min.z), p(min.x, 0, max.z), p(max.x, 0, max.z), p(max.x, 0, min.z)), quad(p(min.x, HIGH, min.z), p(max.x, HIGH, min.z), p(max.x, HIGH, max.z), p(min.x, HIGH, max.z)), quad(p(min.x, 0, min.z), p(min.x, HIGH, min.z), p(min.x, HIGH, max.z), p(min.x, 0, max.z)), quad(p(max.x, 0, min.z), p(max.x, 0, max.z), p(max.x, HIGH, max.z), p(max.x, HIGH, min.z))].flat() }
  dispose() { for (const g of [this.world, this.roof]) { g.removeFromParent(); g.traverse(o => { if (o.isMesh && o.geometry !== plane) o.geometry.dispose(); o.userData.map?.dispose?.() }) } this.space.target.dispose(); this.blend?.dispose(); for (const l of Object.values(this.light)) l.map.dispose() }
}

/** Letters on the wall over the door, seen from the corridor. */
export const nameplate = (text, color) => pen => { pen.clearRect(0, 0, 1024, 160); pen.textAlign = 'center'; pen.textBaseline = 'middle'; let size = 108; do pen.font = `700 ${size}px Georgia`; while (pen.measureText(text).width > 980 && (size -= 4) > 40); pen.fillStyle = '#00000038'; pen.fillText(text, 515, 87); pen.fillStyle = color; pen.fillText(text, 512, 82) };

// ---------- pictures drawn by code ----------
const hand = '"Segoe Print", "Segoe UI"';
export const sign = (text, color, size = 92) => pen => { pen.clearRect(0, 0, 1024, 192); pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = color; do pen.font = `600 ${size}px Georgia`; while (pen.measureText(text).width > 990 && (size -= 4) > 30); pen.fillText(text, 512, 100) };
/** The rules of one project, or the rules for everybody. */
export const board = (title, rules) => pen => {
  pen.fillStyle = '#fbfbf8'; pen.fillRect(0, 0, 1024, 512); pen.fillStyle = '#c9523a'; pen.font = `46px ${hand}`; pen.fillText(title, 48, 76); pen.strokeStyle = '#c9523a'; pen.lineWidth = 5; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(48, 96); pen.quadraticCurveTo(210, 86, 372, 98); pen.stroke();
  const list = rules.map(t => T(t)), rows = size => { pen.font = `${size}px ${hand}`; return list.map(t => { const lines = ['']; for (const w of t.split(' ')) { const next = `${lines.at(-1)} ${w}`.trim(); if (lines.at(-1) && pen.measureText(next).width > 880) lines.push(w); else lines[lines.length - 1] = next } return lines }) };
  if (!list.length) { pen.font = `30px ${hand}`; pen.fillStyle = '#8b8fa0'; pen.fillText(T('Henüz kural yok.'), 52, 168); return } let size = 34, all = rows(size); while (size > 15 && all.flat().length * size * 1.4 + all.length * size * .3 > 372) all = rows(--size); const step = Math.min(72, (372 - all.flat().length * size * 1.4) / all.length + size * 1.4); let y = 134 + size;
  all.forEach((lines, i) => { pen.fillStyle = '#2f6f73'; pen.fillText(`${i + 1}.`, 52, y); pen.fillStyle = '#2b2f3a'; lines.forEach((t, q) => pen.fillText(t, 104, y + q * size * 1.4, 880)); y += step + (lines.length - 1) * size * 1.4 });
};
/** One rule for one person: one sticky note. */
export const sticky = (text, color) => pen => { pen.fillStyle = color; pen.fillRect(0, 0, 256, 256); pen.fillStyle = '#0000000f'; pen.fillRect(0, 0, 256, 34); pen.fillStyle = '#2b2430'; pen.font = `34px ${hand}`; const lines = ['']; for (const w of text.split(' ')) { const next = `${lines.at(-1)} ${w}`.trim(); if (pen.measureText(next).width > 220) lines.push(w); else lines[lines.length - 1] = next } lines.forEach((l, i) => pen.fillText(l, 18, 82 + i * 46)) };
export const poster = kind => pen => {
  const g = pen.createLinearGradient(0, 0, 0, 700), set = [['#f0c795', '#c86b4a', '#6b3a4a'], ['#cfe3dd', '#6fa09c', '#25484a'], ['#f3e4c8', '#e0a13c', '#8c3b2e']][kind % 3]; set.forEach((c, i) => g.addColorStop(i / 2, c)); pen.fillStyle = g; pen.fillRect(0, 0, 500, 700); pen.fillStyle = '#fff4dc'; pen.beginPath(); pen.arc(kind === 1 ? 330 : 210, 190, 66, 0, 7); pen.fill();
  for (let i = 0; i < 4; i++) { pen.fillStyle = `rgba(30,24,44,${.16 + i * .17})`; pen.beginPath(); pen.moveTo(0, 700); for (let x = 0; x <= 500; x += 10) pen.lineTo(x, 380 + i * 70 + Math.sin(x * .012 * (1 + i * .3) + i * 2 + kind) * 46 + Math.sin(x * .05 + i) * 9); pen.lineTo(500, 700); pen.fill() }
};
/** A made-up world in big squares, like a strategy game. No real country is on it. */
export const worldMap = (pen, W, H, paper) => {
  const S = W / 128, rows = H / S | 0, wave = (x, y, s) => Math.sin(x * .09 + s) * Math.cos(y * .13 - s * 1.7) + Math.sin(x * .21 - y * .17 + s * 2.3) * .5 + Math.sin(x * .43 + y * .37 + s) * .22, towns = [[16, 14], [30, 36], [44, 18], [60, 30], [70, 12], [84, 34], [96, 16], [112, 28], [54, 46], [102, 46]], colors = ['#c9523a', '#e0a13c', '#4f8f6a', '#3f7fb5', '#8a5aa8', '#d98a5e', '#5b9aa0', '#b5446e', '#a3a04a', '#6b6fb8'];
  pen.fillStyle = paper ? '#d9c9a0' : '#1d3550'; pen.fillRect(0, 0, W, H); const owner = (x, y) => wave(x, y, 1.3) + wave(x, y, 4.1) * .6 > .12 ? towns.reduce((b, t, i) => { const d = Math.hypot(t[0] - x + Math.sin(y * .5) * 2, (t[1] - y) * 1.2); return d < b[0] ? [d, i] : b }, [1e9, 0])[1] : -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < 128; x++) { const o = owner(x, y); if (o < 0) { if ((x * 7 + y * 13) % 31 === 0) { pen.fillStyle = '#ffffff14'; pen.fillRect(x * S, y * S, S * 2, S / 2) } continue } pen.fillStyle = colors[o]; pen.fillRect(x * S, y * S, S + .5, S + .5); if (owner(x + 1, y) !== o || owner(x, y + 1) !== o) { pen.fillStyle = '#0b152266'; pen.fillRect(x * S, y * S, S + .5, S + .5) } else if ((x + y) % 2) { pen.fillStyle = '#ffffff0d'; pen.fillRect(x * S, y * S, S, S) } }
  towns.forEach(([x, y], i) => { if (y >= rows || owner(x, y) < 0) return; pen.fillStyle = '#241f2e'; pen.fillRect(x * S, (y - 5) * S, S * .8, S * 6); pen.fillStyle = '#fff4dc'; pen.fillRect((x + .8) * S, (y - 5) * S, S * 4, S * 2.6); pen.fillStyle = colors[(i + 3) % 10]; pen.fillRect((x + .8) * S, (y - 4.1) * S, S * 4, S * .8) }); pen.strokeStyle = '#fff4dc55'; pen.lineWidth = S * .4; pen.setLineDash([S * 1.5, S]); for (const [a, b] of [[0, 3], [3, 7], [2, 6], [5, 9]]) { pen.beginPath(); pen.moveTo(towns[a][0] * S, towns[a][1] * S); pen.quadraticCurveTo((towns[a][0] + towns[b][0]) / 2 * S, (towns[a][1] - 9) * S, towns[b][0] * S, towns[b][1] * S); pen.stroke() } pen.setLineDash([]);
};
export const lesson = pen => {
  pen.fillStyle = '#23493f'; pen.fillRect(0, 0, 1536, 640); for (let i = 0; i < 60; i++) { pen.fillStyle = '#ffffff05'; pen.fillRect(i * 97 % 1400, i * 53 % 600, 220, 26) } pen.fillStyle = '#fdf6e0'; pen.font = `54px ${hand}`; pen.fillText(T('Bugünün dersi: Fonksiyon nedir?'), 60, 90); pen.strokeStyle = '#ffd76a'; pen.lineWidth = 5; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(60, 114); pen.quadraticCurveTo(420, 100, 860, 118); pen.stroke();
  const box = (x, y, w, h, c, t, small) => { pen.strokeStyle = c; pen.lineWidth = 5; pen.beginPath(); pen.roundRect(x, y, w, h, 20); pen.stroke(); pen.fillStyle = c; pen.font = `40px ${hand}`; pen.fillText(t, x + 28, y + 62); pen.font = `28px ${hand}`; pen.fillStyle = '#e8efe6'; pen.fillText(small, x + 28, y + 112) }; box(60, 180, 330, 150, '#9fe0c0', T('Girdi'), T('elma, 2 kaşık şeker')); box(560, 160, 400, 190, '#ffd76a', T('Fonksiyon'), T('Tarif: karıştır, pişir')); box(1130, 180, 330, 150, '#ff9d86', T('Çıktı'), T('reçel'));
  pen.strokeStyle = '#fdf6e0'; for (const [a, b] of [[405, 545], [975, 1115]]) { pen.beginPath(); pen.moveTo(a, 256); pen.lineTo(b, 256); pen.moveTo(b - 24, 236); pen.lineTo(b, 256); pen.lineTo(b - 24, 276); pen.stroke() } pen.font = '36px Consolas'; [T('function recel(meyve, seker) {'), T('  return pisir(karistir(meyve, seker));'), '}'].forEach((t, i) => { pen.fillStyle = ['#ffd76a', '#9fe0c0', '#ffd76a'][i]; pen.fillText(t, 90, 440 + i * 52) }); pen.fillStyle = '#ff9d86'; pen.font = `34px ${hand}`; pen.fillText(T('Sıra sende: çay demleyen'), 1010, 450); pen.fillText(T('bir fonksiyon yaz!'), 1010, 502);
};
export const chart = seed => pen => { const v = i => Math.sin(i * .7 + seed) * .3 + Math.sin(i * .23 + seed * 2) * .4 + i * .05; pen.fillStyle = '#101725'; pen.fillRect(0, 0, 640, 400); pen.fillStyle = '#dfe7fb'; pen.font = '600 28px "Segoe UI"'; pen.fillText([T('Ziyaret'), T('Satış'), T('Hız'), T('Hata')][seed % 4], 34, 52); for (let i = 0; i < 5; i++) { pen.fillStyle = '#25304a'; pen.fillRect(34, 100 + i * 60, 572, 2) } if (seed % 2) for (let i = 0; i < 14; i++) { const h = 60 + (v(i) + .6) * 90; pen.fillStyle = i % 3 ? '#3f8f8a' : '#e8a13c'; pen.fillRect(44 + i * 41, 345 - h, 26, h) } else { pen.strokeStyle = '#ff8a5c'; pen.lineWidth = 6; pen.lineJoin = 'round'; pen.beginPath(); for (let i = 0; i < 30; i++) pen.lineTo(40 + i * 19.4, 300 - v(i) * 80); pen.stroke() } };
/** Draws the picture of a sign again. */
export function redraw(mesh, w, h, draw) { mesh.userData.map?.dispose(); mesh.userData.map = canvasOf(w, h, draw) }

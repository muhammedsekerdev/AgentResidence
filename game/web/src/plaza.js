// The places where everybody meets: the square in front of the tower, the entrance hall, and the lift.
import * as THREE from 'three';
import { FRAME, PI, Room, nameplate, poster, redraw, sign } from './build.js';
import { ball, block, ring, round, tube } from './parts.js';
import * as F from './furniture.js';
import { setSolids, ground, useGround } from './walk.js';
import { T } from './words.js';

export const START = { x: 0, z: -21, turn: PI }, LIFT = { x: 0, z: 12.6 }, TALL = 4.6;
const SIGNS = { square: 'AgentResidence', hall: 'Kuluçka Merkezi' };

/** The tower over your head: only a big picture of windows. */
const windows = (cols, rows, seed) => (pen, W, H) => {
  const w = W / cols, h = H / rows; pen.fillStyle = '#d9cfc0'; pen.fillRect(0, 0, W, H); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const v = (x * 37 + y * 91 + seed) % 23, g = pen.createLinearGradient(0, y * h, 0, y * h + h); g.addColorStop(0, `rgb(${118 + v},${160 + v},${190 + v})`); g.addColorStop(1, `rgb(${70 + v},${100 + v},${128 + v})`); pen.fillStyle = g; pen.fillRect(x * w + w * .07, y * h + h * .14, w * .86, h * .7); pen.fillStyle = '#25262c'; pen.fillRect(x * w + w * .48, y * h + h * .14, w * .04, h * .7); pen.fillStyle = '#b9ad9b'; pen.fillRect(x * w, y * h + h * .9, w, h * .1) }
};
const bench = (r, x, z, turn) => { const { k } = r; k.at([x, 0, z], turn, () => { for (let i = 0; i < 4; i++) k.add('oak', round(1.8, .04, .1, .008), [0, .45, -.17 + i * .115]); for (const s of [-1, 1]) k.add('black', round(.06, .43, .42, .01), [s * .75, .215, 0], FRAME); r.solid(-.92, .92, -.24, .24) }) };
const post = (r, x, z) => { const { k } = r; k.add('black', tube(.09, .1, .06), [x, .05, z], FRAME); k.add('black', tube(.035, 3.2), [x, 1.65, z], FRAME); k.add('lampWarm', ball(.17, 16), [x, 3.4, z]); k.add('black', tube(.1, .04), [x, 3.24, z], FRAME); r.solid(x - .1, x + .1, z - .1, z + .1) };
const bed = (r, x, z, w, d, trees) => { const { k } = r; k.add('concrete', round(w, .42, d, .03), [x, .2, z], { color: '#cfc7ba' }); k.add('rug', round(w - .3, .06, d - .3, .02), [x, .42, z], { color: '#8fb35c' }); for (const [tx, tz, h] of trees) F.tree(k, [x + tx, .42, z + tz], h); r.solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2) };

function buildSquare(materials) {
  const r = new Room('square', materials, { at: [0, 0, 0], size: { x: [-20, 20], z: [-26, 0] }, seed: 2026 }), { k } = r; r.kind = 'square'; r.low = true; r.space.max.y = 30;
  k.add('concrete', block(40, .16, 26), [0, -.08, -13], { color: '#a99d8c' }); for (let x = -5; x < 5.1; x += 2.5) k.add('stone', block(2.44, .012, 25.9), [x, .002, -13], { color: x % 5 ? '#b3a58f' : '#9f907a' }); for (const x of [-12, 12]) for (let z = -24; z < 0; z += 4) k.add('stone', block(8.6, .01, 1.7), [x, .002, z], { color: '#94856f' });
  // water in the middle, with a way on both sides
  k.at([0, 0, -13], 0, () => { k.add('stone', tube(2.5, .42, 2.4, 40), [0, .21, 0], { color: '#c4b9a6' }); k.add('satin', tube(2.18, .02, 2.18, 40), [0, .425, 0], { color: '#4e93a8' }); k.add('stone', tube(.34, .9, .22, 20), [0, .6, 0]); k.add('stone', tube(.3, .1, .95, 28), [0, 1.08, 0]); k.add('satin', tube(.86, .02, .86, 28), [0, 1.135, 0], { color: '#6fb0c2' }); k.add('brass', ball(.17, 18), [0, 1.3, 0]); for (let i = 0; i < 8; i++) { const a = i * PI / 4; r.solid(Math.cos(a) * 1.7 - .7, Math.cos(a) * 1.7 + .7, Math.sin(a) * 1.7 - .7, Math.sin(a) * 1.7 + .7) } });
  for (const s of [-1, 1]) { bed(r, s * 11, -20, 7, 3, [[-2, 0, 3.2], [1.7, .2, 2.8]]); bed(r, s * 11, -7, 7, 3, [[-1.6, 0, 3], [2, -.2, 3.3]]); bench(r, s * 11, -17.6, 0); bench(r, s * 11, -9.4, PI); bench(r, s * 5.2, -13, s * PI / 2); for (const z of [-22, -4.4]) post(r, s * 6.4, z); post(r, s * 15.6, -13.5); for (const z of [-3.2]) { F.bigLeaf(k, [s * 3, 0, z + 1.6], 1.25); r.solid(s * 3 - .3, s * 3 + .3, z + 1.3, z + 1.9) } }
  // the edge of the square: low walls, so nobody walks into the town
  for (const s of [-1, 1]) { k.add('concrete', round(.4, .8, 26, .03), [s * 19.8, .4, -13], { color: '#cfc7ba' }); r.solid(s * 19.8 - .25, s * 19.8 + .25, -26, 0) } k.add('concrete', round(40, .8, .4, .03), [0, .4, -25.8], { color: '#cfc7ba' }); r.solid(-20, 20, -26, -25.55);
  // the tower: the walls next to the glass, a roof over the door, and the name
  for (const s of [-1, 1]) { k.add('stone', block(6, TALL + .6, .5), [s * 12, (TALL + .6) / 2, .2], { color: '#cbbda8' }); k.add('walnut', round(.5, TALL, .5, .02), [s * 9.1, TALL / 2, .1]); r.solid(s * 12 - 3, s * 12 + 3, -.1, .5); k.add('black', round(.12, 3.3, .12, .01), [s * 2.7, 1.65, -2.3], FRAME); r.solid(s * 2.7 - .1, s * 2.7 + .1, -2.4, -2.2) } k.add('stone', block(18, .6, .5), [0, TALL + .3, .2], { color: '#cbbda8' }); k.add('black', round(6, .16, 2.6, .02), [0, 3.36, -1.2], FRAME); k.add('walnut', round(5.8, .03, 2.4, .01), [0, 3.265, -1.2]); for (const x of [-1.8, 0, 1.8]) k.add('lampWarm', tube(.07, .012), [x, 3.245, -1.4]);
  r.image(nameplate(SIGNS.square, '#f6e2b8'), 5.2, .82, [0, 3.98, -.3], PI, [1024, 160], { clear: true }); k.add('black', round(5.7, .95, .08, .02), [0, 3.97, -.2], { color: '#2b2230' });
  r.image(windows(18, 18, 3), 30, 58, [0, TALL + .6 + 29, -.05], PI, [1024, 2048]); for (const s of [-1, 1]) r.image(windows(12, 18, 9), 20, TALL + 58.6, [s * 15, (TALL + 58.6) / 2, 10], s * PI / 2, [1024, 2048]);
  for (const [i, x] of [-13.6, -10.6, 10.6, 13.6].entries()) { k.add('brass', round(1.5, 2.1, .05, .01), [x, 2.3, -.1]); r.image(poster(i), 1.4, 2, [x, 2.3, -.135], PI, [500, 700]) }
  return r.finish();
}

function buildLobby(materials) {
  const r = new Room('lobby', materials, { at: [0, 0, 0], size: { x: [-9, 9], z: [0, 13] }, seed: 77 }), { k, top } = r; r.kind = 'lobby'; r.low = true; r.space.max.y = TALL; r.space.eye.y = 1.7;
  k.add('stone', block(18, .1, 13), [0, -.05, 6.5], { color: '#ece4d8' }); for (let z = 1.6; z < 13; z += 1.6) k.add('brass', block(18, .002, .012), [0, .001, z]); k.add('rug', round(2.6, .014, 9.6, .005), [0, .008, 5.6], { color: '#7c3440' }); k.add('rug', round(2.4, .016, 9.4, .005), [0, .009, 5.6], { color: '#9a4a52' });
  // the glass front, with an open door in the middle
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) k.add('black', round(.07, TALL, .12, .006), [s * (1.35 + i * 2.55), TALL / 2, 0], FRAME); for (const y of [.05, 2.7, TALL - .05]) k.add('black', round(7.7, .08, .12, .006), [s * 5.2, y, 0], FRAME); k.add('glass', new THREE.PlaneGeometry(7.6, TALL), [s * 5.2, TALL / 2, 0]); r.solid(s * 1.3, s * 9, -.1, .1) } k.add('black', round(2.8, .1, .12, .006), [0, 2.7, 0], FRAME); k.add('glass', new THREE.PlaneGeometry(2.7, TALL - 2.7), [0, (TALL + 2.7) / 2, 0]);
  for (const s of [-1, 1]) { k.add('wall', block(.2, TALL, 13), [s * 9.1, TALL / 2, 6.5]); for (let i = 0; i < 26; i++) k.add('walnut', round(.05, TALL - .3, .1, .01), [s * 8.97, TALL / 2, 5.4 + i * .28]); k.add('walnut', block(.03, TALL - .3, 7.5), [s * 8.985, TALL / 2, 8.9], { color: '#c9a184' }); r.solid(s * 9.2, s * 8.85, 0, 13) }
  // the lifts and the list of the companies
  k.add('walnut', block(18, TALL, .2), [0, TALL / 2, 13.1]); r.solid(-9, 9, 12.95, 13.3); for (const x of [-3, 0, 3]) k.at([x, 0, 12.98], PI, () => { k.add('steel', round(1.7, 2.5, .06, .01), [0, 1.25, 0], { color: '#8f939b' }); for (const s of [-1, 1]) k.add('steel', round(.72, 2.32, .03, .004), [s * .365, 1.17, .03], { color: '#d2d5db' }); k.add('black', round(.12, .26, .02, .006), [1.1, 1.15, 0], FRAME); k.add('signal', tube(.018, .01), [1.1, 1.2, .012], { turn: [PI / 2, 0, 0] }) });
  k.at([6.4, 0, 12.96], PI, () => { k.add('black', round(3, 2.6, .06, .015), [0, 1.95, 0], { color: '#1d1a26' }); r.list = r.image(directory([]), 2.86, 2.46, [0, 1.95, .035], 0, [1024, 880]) }); k.at([0, 0, 12.96], PI, () => r.image(nameplate(T(SIGNS.hall), '#f3d9a4'), 5.6, .88, [0, 3.55, .04], 0, [1024, 160], { clear: true }));
  k.at([-6.4, 0, 12.96], PI, () => { k.add('brass', round(1.9, 2.5, .05, .01), [0, 2, 0]); r.image(poster(2), 1.78, 2.38, [0, 2, .03], 0, [500, 700]) });
  // somebody could sit here
  k.at([-5.6, 0, 5.2], PI / 2, () => { F.sofa(k, [0, 0, -1.1], 0, 1.9, '#2f5a5c'); r.solid(-.95, .95, -1.55, -.65); F.lowTable(k, [0, 0, .1], .42); r.solid(-.4, .4, -.3, .5); F.sofa(k, [0, 0, 1.4], PI, 1.9, '#b5533c'); r.solid(-.95, .95, .95, 1.85) }); k.add('rug', round(3.4, .014, 2.6, .005), [-5.6, .008, 5.2], { color: '#d9c6a5' }); F.floorLamp(k, [-7.9, 0, 3.6]); r.solid(-8.1, -7.7, 3.4, 3.8);
  k.at([5.6, 0, 5.2], -PI / 2, () => { k.add('walnut', round(3.4, 1.06, .7, .02), [0, .53, 0]); k.add('stone', round(3.6, .06, .9, .012), [0, 1.09, 0]); k.add('brass', round(3.42, .03, .72, .004), [0, .12, 0]); r.solid(-1.8, 1.8, -.45, .45); F.lamp?.(k, [-1.3, 1.12, 0], .4); F.smallPlant(k, [1.35, 1.12, .05], 1.5); k.add('lampStrip', block(3.3, .012, .02), [0, 1.045, .37]) });
  for (const [x, z, h] of [[-8, 1, 3.2], [8, 1, 3.2], [-8, 11.9, 2.8], [8.1, 11.7, 2.6]]) { F.tree(k, [x, 0, z], h); r.solid(x - .25, x + .25, z - .25, z + .25) } for (const s of [-1, 1]) { F.swordPlant(k, [s * 1.75, 0, 12.6], 1.1); r.solid(s * 1.75 - .2, s * 1.75 + .2, 12.4, 12.8) }
  // light
  top.add('wall', block(18.4, .1, 13.2), [0, TALL + .05, 6.5], { color: '#fbf8f2' }); for (const x of [-5.6, 5.6]) for (const z of [3, 6.5, 10]) { top.add('lampOffice', block(2.6, .012, .12), [x, TALL - .01, z]) } for (const [x, y, z, s] of [[-.9, 3.3, 3.6, .24], [.8, 3.6, 5.2, .3], [-.4, 3.1, 7, .2], [.9, 3.4, 8.8, .26]]) { top.add('lampWarm', ball(s, 20), [x, y, z]); top.add('black', tube(.006, TALL - y), [x, (TALL + y) / 2, z], FRAME) } for (const s of [-1, 1]) top.add('lampStrip', block(.03, .012, 12.6), [s * 8.7, TALL - .012, 6.5]);
  return r.finish();
}

/** The list next to the lifts: only the companies whose owners are here. */
const directory = list => (pen, W, H) => {
  pen.fillStyle = '#1d1a26'; pen.fillRect(0, 0, W, H); pen.textBaseline = 'middle'; pen.fillStyle = '#f3d9a4'; pen.font = '700 60px Georgia'; pen.fillText(T('Şirketler'), 54, 76); pen.fillStyle = '#4a4356'; pen.fillRect(54, 126, W - 108, 4);
  if (!list.length) { pen.fillStyle = '#9b92a8'; pen.font = '40px "Segoe UI"'; pen.fillText(T('Şu an kimse yok'), 54, 200) } list.slice(0, 11).forEach((c, i) => { const y = 186 + i * 62; pen.fillStyle = '#9b92a8'; pen.font = '600 40px "Segoe UI"'; pen.fillText(c.number, 54, y, 70); pen.fillStyle = '#fff6e4'; pen.fillText(c.company, 140, y, 640); pen.fillStyle = c.open ? '#7ee2a8' : '#ffb98f'; pen.font = '32px "Segoe UI"'; pen.textAlign = 'right'; pen.fillText(c.open ? T('açık') : T('kapı kilitli'), W - 54, y); pen.textAlign = 'left' }); if (list.length > 11) { pen.fillStyle = '#9b92a8'; pen.font = '32px "Segoe UI"'; pen.fillText(T('ve {0} şirket daha', list.length - 11), 140, 186 + 11 * 62 - 14) }
};

function buildCabin(materials) {
  const r = new Room('cabin', materials, { at: [0, 0, 0], size: { x: [-1.15, 1.15], z: [0, 2.2] }, seed: 5 }), { k, top } = r, H = 2.5; r.kind = 'cabin'; r.space.max.y = H; r.space.eye.y = 1.35;
  k.add('stone', block(2.3, .06, 2.2), [0, -.03, 1.1], { color: '#d8cdbd' }); k.add('walnut', block(2.3, H, .08), [0, H / 2, 2.24]); for (const s of [-1, 1]) { k.add('walnut', block(.08, H, 2.3), [s * 1.19, H / 2, 1.1]); k.add('brass', tube(.022, 1.9), [s * 1.09, .95, 1.1], { turn: [PI / 2, 0, 0] }); k.add('steel', round(.6, 2.22, .04, .004), [s * .305, 1.11, .02], { color: '#cfd2d8' }); k.add('steel', round(.55, H, .08, .006), [s * .9, H / 2, -.01], { color: '#a9adb5' }); r.solid(s * 1.1, s * 1.4, -.2, 2.4) } k.add('steel', round(1.3, .32, .08, .006), [0, 2.36, -.01], { color: '#a9adb5' }); k.add('steel', round(1.7, 1.2, .02, .004), [0, 1.55, 2.19], { color: '#e6e8ec' });
  r.solid(-1.2, 1.2, -.3, .1); r.solid(-1.2, 1.2, 2.1, 2.5); r.shown = r.image(level(''), .5, .2, [0, 2.36, .04], 0, [320, 128]); k.add('black', round(.5, .75, .03, .01), [.88, 1.42, .05], { color: '#1d1a26' }); r.panel = r.image(directory([]), .46, .7, [.88, 1.42, .07], 0, [1024, 1400]);
  top.add('wall', block(2.4, .06, 2.3), [0, H + .03, 1.1], { color: '#fbf8f2' }); for (const x of [-.6, .6]) top.add('lampOffice', block(.1, .012, 1.7), [x, H - .004, 1.1]); return r.finish();
}
const level = text => pen => { pen.fillStyle = '#17141d'; pen.fillRect(0, 0, 320, 128); pen.fillStyle = '#ffb070'; pen.font = '700 84px Consolas, monospace'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(text, 160, 70) };

/** One place with its rooms. It answers the same questions as the floor of a company (residence.js). */
export class Place {
  constructor(game, name, rooms) { Object.assign(this, { game, name, rooms, low: !!rooms[0].low }); for (const r of rooms) game.scene.add(r.world, r.roof); const box = rooms.reduce((b, r) => b.union(r.box), new THREE.Box3()), before = ground(); setSolids(rooms.flatMap(r => r.solids), [box.min.x, box.max.x, box.min.z, box.max.z], name === 'lift' ? { x: 0, z: 1.1 } : { x: START.x, z: START.z }); this.ground = ground(); useGround(before); this.hide() }
  at(x, z) { return this.rooms.find(({ box: { min, max } }) => x >= min.x && x <= max.x && z >= min.z && z <= max.z) ?? this.rooms[0] }
  show() { for (const r of this.rooms) r.seen = r.world.visible = true }
  roof(on) { for (const r of this.rooms) r.roof.visible = on }
  hide() { for (const r of this.rooms) r.seen = r.world.visible = r.roof.visible = false }
}
const light = async (game, rooms, how) => { for (const r of rooms) await game.light.prepare(r, [], undefined, how) };
/** The places are built when you go online for the first time, so a normal start costs nothing. */
export async function openPlaces(game, how = { rays: 48, keep: !game.testing }) {
  const rooms = [buildSquare(game.materials), buildLobby(game.materials), buildCabin(game.materials)]; await light(game, rooms, how); return { plaza: new Place(game, 'plaza', rooms.slice(0, 2)), lift: new Place(game, 'lift', rooms.slice(2)) };
}
export const showList = ({ plaza, lift }, list) => { redraw(plaza.rooms[1].list, 1024, 880, directory(list)); redraw(lift.rooms[0].panel, 1024, 1400, directory(list)) };
export const showLevel = ({ lift }, text) => redraw(lift.rooms[0].shown, 320, 128, level(text));

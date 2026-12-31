// The second town outside: big blocks of concrete houses, much green between them, and a wide boulevard with a tram.
// It gives the same things as the first town in `city.js`, so the rooms, the light and the flight do not see a difference.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND, tiled } from './city.js';
import { random, setSeed, pick } from './parts.js';
import { town } from './shade.js';

const TILE = 152, ROAD = -48, SIDE = 76, BAY = 3.6, STOREY = 2.9, DEEP = 13; // one block with its streets, the middle of the boulevard and of the street, one flat, one floor, and how deep a long house is
const GREY = ['#ffffff', '#f1ede6', '#e6e8ea', '#f4e9dc'], WALLS = ['#b4b0a7', '#a9a8a4', '#b9b3a6', '#bcb7ac'], SPOT = .015; // SPOT: the place in the picture of the ground that has one plain color, for trees and cars
const inBlock = (v, middle) => ((v - middle) % TILE + TILE * 1.5) % TILE - TILE / 2;

// ---------- the pictures ----------
/** A wall of 8 flats and 16 floors. The first column has no windows: it is also the short end of a house. 0 has loggias, 1 long rows of windows, 2 painted panels, and 3 is our own building with its old windows. */
function wall(kind) {
  const [day, night] = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = 512; c.height = 1024; return c.getContext('2d') }), cols = kind === 3 ? 10 : 8, w = 512 / cols, h = 64, warm = [[255, 206, 138], [255, 224, 178], [255, 190, 110], [214, 230, 255]];
  day.fillStyle = WALLS[kind]; day.fillRect(0, 0, 512, 1024); night.fillStyle = '#000'; night.fillRect(0, 0, 512, 1024);
  const pane = (x, y, W, H, chance = .42) => { const s = random(-14, 14), g = day.createLinearGradient(0, y, 0, y + H); g.addColorStop(0, `rgb(${112 + s | 0},${144 + s | 0},${164 + s | 0})`); g.addColorStop(1, `rgb(${58 + s | 0},${80 + s | 0},${98 + s | 0})`); day.fillStyle = g; day.fillRect(x, y, W, H); if (random() < .3) { day.fillStyle = pick(['#e9dfcc99', '#d8c8b099', '#c9d3d899']); day.fillRect(x, y, W * random(.25, .6), H) } if (random() < chance) { const c = pick(warm), k = random(.35, 1); night.fillStyle = `rgb(${c.map(v => v * k | 0)})`; night.fillRect(x, y, W, H); if (random() < .5) { night.fillStyle = '#0006'; night.fillRect(x, y, W * random(.2, .6), H) } } };
  const frame = (x, y, W, H) => { day.fillStyle = '#ded9cd'; day.fillRect(x - 2, y - 2, W + 4, H + 4); pane(x, y, W, H); day.fillStyle = '#ded9cd'; day.fillRect(x + W * .5 - 1, y, 2, H); day.fillStyle = '#0003'; day.fillRect(x - 2, y + H + 2, W + 4, 3) };
  const paints = ['', '#b98a4e', '', '#a5634f', '', '#7e95a3', '#b98a4e', ''];
  for (let y = 0; y < 16; y++) for (let x = 0; x < cols; x++) {
    const X = x * w, Y = y * h; day.fillStyle = random() < .5 ? `rgba(255,250,240,${random(0, .09)})` : `rgba(40,42,48,${random(0, .08)})`; if (x || y < 15) day.fillRect(X, Y, w, h); // no two panels are the same grey
    if (kind === 3) frame(X + w * .2, Y + h * .24, w * .6, h * .56);
    else if (x && kind === 0 && 'BLLWLWLL'[x] === 'L') { // a loggia: a dark room, a door behind it, and a low wall in front
      const g = day.createLinearGradient(0, Y + 5, 0, Y + 44); g.addColorStop(0, '#2b2e36'); g.addColorStop(1, '#565a60'); day.fillStyle = g; day.fillRect(X + 4, Y + 5, w - 8, 42); pane(X + 10, Y + 13, w * .3, 32); pane(X + 36, Y + 13, w * .27, 26, .3); day.fillStyle = '#0005'; day.fillRect(X + 4, Y + 5, w - 8, 7);
      if (random() < .22) for (let i = 0; i < 4; i++) { day.fillStyle = pick(['#e8e4da', '#c96f5c', '#7fa0b8', '#d9b76a']); day.fillRect(X + 9 + i * 12, Y + 24, 9, random(9, 15)) } // washing
      day.fillStyle = x === 2 || x === 6 ? '#c3a274' : '#c8c3b8'; day.fillRect(X + 2, Y + 38, w - 4, 22); day.fillStyle = '#fff4'; day.fillRect(X + 2, Y + 38, w - 4, 2); day.fillStyle = '#0003'; day.fillRect(X + 2, Y + 58, w - 4, 3);
    } else if (x && kind === 0) frame(X + 13, Y + 17, w - 26, 27);
    else if (x && kind === 1) { day.fillStyle = '#8b7566'; day.fillRect(X, Y + 16, w, 27); frame(X + 5, Y + 17, w * .62, 25); day.fillStyle = '#c4bfb4'; day.fillRect(X, Y + 46, w, 15); day.fillStyle = '#fff3'; day.fillRect(X, Y + 46, w, 2); day.fillStyle = '#0003'; day.fillRect(X, Y + 13, w, 3) }
    else if (x && kind === 2) { if (paints[x]) { day.fillStyle = paints[x]; day.globalAlpha = .8; day.fillRect(X + 3, Y + 42, w - 6, 19); day.globalAlpha = 1 } frame(X + 13, Y + 14, w - 26, 26) }
    day.fillStyle = '#3a3b4055'; day.fillRect(X, Y, w, 2); day.fillRect(X + w - 2, Y, 2, h); // the joints of the panels
  }
  for (let i = 0; i < 26; i++) { const x = random(0, 500), y = random(0, 900), H = random(40, 170), g = day.createLinearGradient(0, y, 0, y + H); g.addColorStop(0, `rgba(48,46,44,${random(.08, .2)})`); g.addColorStop(1, 'rgba(48,46,44,0)'); day.fillStyle = g; day.fillRect(x, y, random(3, 10), H) } // rain on concrete
  day.fillStyle = WALLS[kind]; day.fillRect(0, 1016, 5, 8); night.fillStyle = '#000'; night.fillRect(0, 1016, 5, 8); // one plain place, for roofs and edges
  return town(tiled(day.canvas), tiled(night.canvas));
}

/** One block from above: the boulevard goes through the middle, a street crosses it, and the rest is green. */
function floorPicture() {
  const S = 2048, k = S / TILE, [day, night] = [0, 1].map(i => { const c = document.createElement('canvas'); c.width = c.height = S >> i; const p = c.getContext('2d'); p.scale(1 / (1 + i), 1 / (1 + i)); return p }), m = v => S / 2 + v * k; day.fillStyle = '#74875f'; day.fillRect(0, 0, S, S); night.fillStyle = '#000'; night.fillRect(0, 0, S, S);
  const box = (p, color, x0, x1, z0, z1) => { p.fillStyle = color; p.fillRect(m(x0), m(z0), (x1 - x0) * k, (z1 - z0) * k) }, dot = (p, color, x, z, r) => { p.fillStyle = color; for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) { const X = m(x) + a, Y = m(z) + b, R = r * k; if (X > -R && X < S + R && Y > -R && Y < S + R) { p.beginPath(); p.arc(X, Y, R, 0, 7); p.fill() } } };
  for (let i = 0; i < 130; i++) dot(day, pick(['#6c8157', '#7f9166', '#8a9569', '#66794f']), random(-SIDE, SIDE), random(-SIDE, SIDE), random(3, 9)); // the grass has spots
  for (const z of [27, 66, -30]) box(day, '#b3ab9a', -76, 76, z - 1.3, z + 1.3); for (const x of [-62, -34, 34, 62]) box(day, '#b3ab9a', x - 1.1, x + 1.1, -76, 76); for (const x of [-48, 48]) { box(day, '#a9a294', x - 8, x + 8, 50, 61); box(day, '#c79a62', x - 3.5, x + 3.5, 52.5, 58.5) } // ways, and places to play
  for (let i = 0; i < 240; i++) { const x = random(-76, 76), z = random(-76, 76); if (Math.abs(z) < 24 || Math.abs(x) < 15) continue; const r = random(1, 2.6); dot(day, '#3c4a3466', x + 1, z + 1.2, r); dot(day, pick(['#4f7346', '#5c8250', '#456a43', '#6b8f56']), x, z, r); dot(day, '#8fae6c55', x - r * .3, z - r * .3, r * .45) }
  box(day, '#aaa598', -12, 12, -76, 76); box(day, '#686a6e', -10, 10, -76, 76); box(day, '#5b5e64', -5, 5, -76, 76); // the street, with cars that stand on both sides
  for (const s of [-1, 1]) for (let z = -74; z < 75; z += 2.9) if (Math.abs(z) > 23) { box(day, '#c9c8c0', s * 7.6 - 2.4, s * 7.6 + 2.4, z - 1.45, z - 1.35); if (random() < .6) { box(day, '#2b2d3366', s * 7.6 - 2, s * 7.6 + 2.2, z - .8, z + 1.1); box(day, pick(['#d9d9d4', '#a83c34', '#3f5f94', '#c9a24a', '#3a3d45', '#8b9196']), s * 7.6 - 2, s * 7.6 + 2, z - .9, z + .9); box(day, '#46505c', s * 7.6 - .9, s * 7.6 + 1, z - .75, z + .75) } }
  box(day, '#b1ac9f', -76, 76, -21, 21); box(day, '#5b5e64', -76, 76, -17.5, 17.5); box(day, '#6d8058', -76, 76, -7, 7); box(day, '#8b8478', -76, 76, -4, 4); for (const z of [-3, -1.4, 1.4, 3]) box(day, '#4b4744', -76, 76, z - .12, z + .12); for (let x = -76; x < 76; x += 1.6) for (const z of [-2.2, 2.2]) box(day, '#6e675d', x, x + .5, z - 1.2, z + 1.2); // six lanes and the tram between them
  for (const s of [-1, 1]) for (const z of [10.5, 14]) for (let x = -76; x < 76; x += 8) box(day, '#e4e1d6', x, x + 3.4, s * z - .1, s * z + .1); box(day, '#5b5e64', -5, 5, -21, 21); for (const z of [-3, -1.4, 1.4, 3]) box(day, '#4b4744', -5, 5, z - .12, z + .12); for (const s of [-1, 1]) for (let z = -17; z < 17; z += 1.7) if (Math.abs(z + .4) > 7) box(day, '#e4e1d6', s * 8.6 - 1.6, s * 8.6 + 1.6, z, z + .85);
  for (const s of [-1, 1]) for (let x = -70; x < 76; x += 19) { if (Math.abs(x) < 9) continue; dot(day, '#ece6d2', x, s * 18.5, .35); dot(night, '#5a3c1c', x, s * 15.5, 5); dot(night, '#ffc070', x, s * 17.6, .9) } for (const s of [-1, 1]) for (let z = -70; z < 76; z += 23.3) if (Math.abs(z) > 23) { dot(night, '#4a3118', s * 10.6, z, 3.6); dot(night, '#ffc070', s * 11, z, .7) } for (const x of [-62, -34, 34, 62]) for (const z of [27, 58, -30, -55]) { dot(night, '#33240f', x, z, 3.4); dot(night, '#ffd29a', x, z, .5) }
  for (let i = 0; i < 26; i++) { const s = random() < .5 ? -1 : 1, x = random(-74, 74), z = s * pick([8.75, 12.25, 15.75]); box(night, s > 0 ? '#ffd9a0' : '#ff5a3c', x, x + .7, z - .7, z - .3); box(night, s > 0 ? '#ffd9a0' : '#ff5a3c', x, x + .7, z + .3, z + .7) }
  for (const [p, color] of [[day, '#7f8c74'], [night, '#000']]) { p.fillStyle = color; p.fillRect(S * SPOT - 6, S * (1 - SPOT) - 6, 12, 12) } // the plain place
  return [tiled(day.canvas, 8), tiled(night.canvas, 8)];
}

// ---------- the houses ----------
/** One box. Its long sides show the wall, and `blank` sides ('x', 'z') show the end of a house. Without a kind of its own the numbers are those of the first town. */
function piece(W, H, D, X, Y, Z, kind, tone, blank = '') {
  const g = new THREE.BoxGeometry(W, H, D), uv = g.attributes.uv, n = g.attributes.normal, own = kind === 3, bay = own ? 3.2 : BAY, floors = Math.max(1, Math.round(H / (own ? 3.4 : STOREY))) / 16; for (let i = 0; i < uv.count; i++) { const x = Math.abs(n.getX(i)) > .5; if (Math.abs(n.getY(i)) > .5 || blank === 'all') uv.setXY(i, .002, .003); else uv.setXY(i, uv.getX(i) * (blank === (x ? 'x' : 'z') ? 1 : Math.max(1, Math.round((x ? D : W) / bay))) / (own ? 10 : 8), uv.getY(i) * floors) }
  g.translate(X, Y, Z); const c = new THREE.Color(tone), data = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) data.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(data, 3)); return g;
}
function houses(columns, rows, seedValue) {
  setSeed(seedValue); const bins = [[], [], [], []], boxes = [];
  const add = (kind, g) => { const all = [...g.index.array]; all.splice(18, 6); g.setIndex(all); bins[kind].push(g) }; // nobody sees a house from below
  const put = (w, d, floors, x, z, kind, tone, blank) => { const h = floors * STOREY; add(kind, piece(w, h, d, x, GROUND + h / 2, z, kind, tone, blank)); if (Math.hypot(x, z) < 330) add(kind, piece(w + .5, .9, d + .5, x, GROUND + h + .45, z, kind, tone, 'all')); boxes.push([x - w / 2 - .25, x + w / 2 + .25, GROUND, GROUND + h + .9, z - d / 2 - .25, z + d / 2 + .25]); return GROUND + h };
  const onRoof = (w, h, d, x, y, z, kind, tone) => { add(kind, piece(w, h, d, x, y + h / 2, z, kind, tone, 'all')); boxes.push([x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2]) };
  /** A long house. `flats` is its length, and `floors` is one number or one for each part: then it goes up and down like stairs. */
  const long = (x, z, flats, floors, way, kind) => { const tone = pick(GREY), parts = [floors].flat(), step = flats * BAY / parts.length, turn = way === 'z'; parts.forEach((f, i) => { const off = (i - (parts.length - 1) / 2) * step, X = turn ? x : x + off, Z = turn ? z + off : z, top = put(turn ? DEEP : step, turn ? step : DEEP, f, X, Z, kind, tone, turn ? 'z' : 'x'); if (parts.length > 1) { if (f % 4 === 0) onRoof(4, 2.6, 4, X, top, Z, kind, tone) } else for (let q = 0; q < flats / 8; q++) { const o = (q + .5) * BAY * 8 - flats * BAY / 2; onRoof(turn ? 4.5 : 6, 2.8, turn ? 6 : 4.5, turn ? X : X + o, top, turn ? Z + o : Z, kind, tone) } }) };
  const tower = (x, z, floors, kind) => { const tone = pick(GREY), top = put(21.6, 21.6, floors, x, z, kind, tone); onRoof(8, 3.4, 8, x, top, z, kind, tone); if (random() < .35) onRoof(.5, 11, .5, x + 2, top + 3.4, z, kind, tone) }, low = (x, z, w, d) => put(w, d, 2, x, z, 1, pick(GREY));
  const high = () => Math.round(random(15, 24)), plans = [
    (x, z, s) => { long(x, z - 44, 32, Math.round(random(9, 13)), 'x', 0); long(x, z + 44, 32, Math.round(random(8, 12)), 'x', pick([0, 2])); tower(x - 40 * s, z, high(), 2); tower(x + 6 * s, z, high(), 2); low(x + 44 * s, z, 25.2, 18) },
    (x, z, s) => { [-51, -17, 17, 51].forEach((o, i) => { const up = [4, 6, 8, 10, 12, 10, 8]; long(x + o, z, 28, (i % 2 ? s > 0 : s < 0) ? up : [...up].reverse(), 'z', i % 2) }) },
    (x, z, s) => { for (const o of [-44, 0, 44]) for (const q of [-36, 36]) if (o || q * s > 0) tower(x + o, z + q, high() + (random() < .15 ? 4 : 0), pick([0, 2])); low(x, z - 36 * s, 36, 21.6) },
    (x, z, s) => { long(x, z - 44 * s, 32, Math.round(random(10, 13)), 'x', 1); for (const o of [-50, 50]) long(x + o, z + 11 * s, 16, Math.round(random(7, 10)), 'z', 0); tower(x, z + 18 * s, high(), 2) },
  ];
  for (const gx of columns) for (const gz of rows) { const x = gx * TILE, z = ROAD + SIDE + gz * TILE, s = random() < .5 ? -1 : 1, plan = plans[((gx * 3 + gz * 5) % 4 + 4) % 4]; if (!gx && !gz) { long(0, 70, 32, 10, 'x', 0); continue } plan(x, z, s) } // our own building stands in the middle of its block
  return { bins, boxes };
}
const meshes = (bins, kinds) => bins.flatMap((list, i) => list.length ? [new THREE.Mesh(mergeGeometries(list), kinds[i])] : []);

// ---------- trees, cars and the tram ----------
const paint = (g, color, bright = 1) => { const c = new THREE.Color(color).multiplyScalar(bright), n = g.attributes.position.count, tint = new Float32Array(n * 3); for (let i = 0; i < n; i++) tint.set([c.r, c.g, c.b], i * 3); g.attributes.uv.array.fill(SPOT); g.setAttribute('color', new THREE.BufferAttribute(tint, 3)); return g };
/** A ball with few sides that takes the light like a round one. */
const ball = () => { const { position: { array } } = new THREE.IcosahedronGeometry(1, 0).attributes, at = [], index = [], seen = new Map(); for (let i = 0; i < array.length; i += 3) { const p = [array[i], array[i + 1], array[i + 2]], key = p.map(v => v.toFixed(3)).join(); if (!seen.has(key)) { seen.set(key, at.length / 3); at.push(...p) } index.push(seen.get(key)) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(at.length / 3 * 2), 2)); g.setIndex(index); return g };
const LEAVES = ['#7fc25e', '#8cc46a', '#62ad5a', '#a3c268'], CARS = ['#ffffff', '#c9483a', '#3f74c9', '#e0b34a', '#3a3f4a', '#c9ced6'];
/** Is a tree or a car at this place in a house, in our building or on the square in front of it? */
const open = boxes => { const near = boxes.filter(b => b[0] < 340 && b[1] > -340 && b[4] < 340 && b[5] > -340); return (x, z, r) => !near.some(([x0, x1, , , z0, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) && !(Math.abs(x) < 66 && z > -30 && z < 17) };
/** `into(x, z)` gives the list for a tree at this place, or nothing when no tree has to be there. */
function trees(free, into, count, seedValue) {
  setSeed(seedValue); const crown = ball(), trunk = new THREE.CylinderGeometry(.16, .24, 1, 5, 1, true), plant = (x, z, big = 1) => { const h = random(2.4, 4) * big, r = random(1.7, 2.9) * big, list = into(x, z); if (!list || !free(x, z, r + .3)) return; list.push(paint(trunk.clone().scale(1, h, 1).translate(x, GROUND + h / 2, z), '#a07a58', 2), paint(crown.clone().rotateY(random(0, 6)).scale(r, r * random(1, 1.35), r).translate(x, GROUND + h + r * .7, z), pick(LEAVES))) };
  for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) for (let x = -304; x < 304; x += 9.5) if (Math.abs(inBlock(x, SIDE)) > 14) plant(x + random(-1, 1), ROAD + k * TILE + s * 22.8); // two rows along the boulevard
  for (let i = 0; i < count; i++) { const x = random(-305, 305), z = random(-305, 305); if (Math.abs(inBlock(x, SIDE)) > 15 && Math.abs(inBlock(z, ROAD)) > 26) plant(x, z, random(.9, 1.5)) }
}
const near = (x, z) => Math.abs(x) < 200 && z > -225 && z < 100;
/** What only somebody in the air sees: the trees farther away, cars, and the tram. In four parts, with the picture of the ground. */
function green(city, more) {
  const parts = [[], [], [], []], part = (x, z) => parts[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)], free = open([city.boxes, more].flat()), box = new THREE.BoxGeometry(1, 1, 1), add = (x, z, w, h, d, y, color, bright) => part(x, z).push(paint(box.clone().scale(w, h, d).translate(x, GROUND + y, z), color, bright)); trees(free, (x, z) => near(x, z) ? null : part(x, z), 900, 45);
  setSeed(9); for (let k = -2; k <= 2; k++) { for (const s of [-1, 1]) for (const lane of [8.75, 12.25, 15.75]) for (let x = -300; x < 300; x += random(16, 60)) { const z = ROAD + k * TILE + s * lane; if (Math.abs(inBlock(x, SIDE)) < 11) continue; add(x, z, 4.2, .75, 1.8, .65, pick(CARS), 4); add(x, z, 2.1, .6, 1.45, 1.3, '#8aa2b4', 1.6) }
    for (const s of [-1, 1]) { const x = random(-260, 260), z = ROAD + k * TILE + s * 2.2; for (let i = -1; i < 2; i++) { add(x + i * 9.6, z, 9.1, 1.5, 2.4, 1.15, '#c23f36', 3); add(x + i * 9.6, z, 9, 1, 2.3, 2.4, '#8aa2b4', 1.4); add(x + i * 9.6, z, 9.1, .5, 2.4, 3.15, '#efe6d2', 3) } } }
  return parts.filter(p => p.length).map(p => { const m = new THREE.Mesh(mergeGeometries(p), city.street); m.renderOrder = 11; return m });
}

export function belgrade() {
  setSeed(206); const kinds = [0, 1, 2, 3].map(wall), row = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), { bins, boxes } = houses(row(-4, 4), row(-4, 1), 45);
  const plane = new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2).translate(0, GROUND, 0), { position, uv } = plane.attributes; for (let i = 0; i < 4; i++) uv.setXY(i, (position.getX(i) - SIDE) / TILE + .5, .5 - (position.getZ(i) - ROAD) / TILE); plane.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
  const street = town(...floorPicture()), list = [plane]; trees(open(boxes), (x, z) => near(x, z) ? list : null, 900, 45); // the trees near us are one mesh with the ground
  /** The other side of the town, for somebody who flies. */
  const more = () => { const far = houses(row(-4, 4), row(2, 4), 70); return { boxes: far.boxes, meshes: meshes(far.bins, kinds).map(m => { m.renderOrder = 11; m.frustumCulled = false; return m }) } };
  return { name: 'belgrade', boxes, kinds, piece, more, green, street, meshes: [...meshes(bins, kinds), new THREE.Mesh(mergeGeometries(list), street)] };
}

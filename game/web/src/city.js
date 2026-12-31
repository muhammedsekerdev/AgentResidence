// The town outside: towers with real windows, streets, and a painted sky with clouds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { belgrade } from './belgrade.js';
import { random, seedNow, setSeed, pick } from './parts.js';
import { sky as skyLook, town } from './shade.js';

export const GROUND = -62; // our room is on the 18th floor
/** A picture that goes on over its edge. */
export const tiled = (c, sharp = 4) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = sharp; t.colorSpace = THREE.SRGBColorSpace; return t };

function front(kind) {
  const day = document.createElement('canvas'), night = document.createElement('canvas'); for (const c of [day, night]) { c.width = 256; c.height = 512 } const a = day.getContext('2d'), b = night.getContext('2d');
  a.fillStyle = ['#c9c1b6', '#9fb0b8', '#b98f78', '#e0dbd2'][kind]; a.fillRect(0, 0, 256, 512); b.fillStyle = '#000'; b.fillRect(0, 0, 256, 512); const cols = [8, 16, 8, 10][kind], rows = 16, w = 256 / cols, h = 512 / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const pad = kind === 1 ? 1 : w * .17, X = x * w + pad, Y = y * h + h * (kind === 1 ? .12 : .24), W = w - pad * 2, H = h * (kind === 1 ? .76 : .56), g = a.createLinearGradient(0, Y, 0, Y + H), shade = random(-14, 14);
    g.addColorStop(0, `rgb(${120 + shade},${160 + shade},${186 + shade})`); g.addColorStop(1, `rgb(${66 + shade},${94 + shade},${118 + shade})`); a.fillStyle = g; a.fillRect(X, Y, W, H); if (kind !== 1) { a.fillStyle = '#0002'; a.fillRect(X, Y, W, 3); a.fillStyle = '#fff5'; a.fillRect(X - 2, Y + H, W + 4, 2) }
    if (random() < .42) { const c = pick([[255, 206, 138], [255, 224, 178], [255, 190, 110], [214, 230, 255]]), s = random(.35, 1); b.fillStyle = `rgb(${c.map(v => v * s | 0)})`; b.fillRect(X, Y, W, H); b.fillStyle = '#0006'; if (random() < .5) b.fillRect(X, Y, W * random(.2, .6), H) }
  }
  return town(tiled(day), tiled(night));
}

function sky(stops, light, dark, sunAt, sunColor, seedValue, stars) {
  setSeed(seedValue); const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const p = c.getContext('2d'), g = p.createLinearGradient(0, 0, 0, H * .56); stops.forEach(([t, s]) => g.addColorStop(t, s)); p.fillStyle = g; p.fillRect(0, 0, W, H);
  const glow = p.createRadialGradient(sunAt[0] * W, sunAt[1] * H, 0, sunAt[0] * W, sunAt[1] * H, 420); glow.addColorStop(0, sunColor); glow.addColorStop(1, 'transparent'); p.fillStyle = glow; p.fillRect(0, 0, W, H); p.translate(W, 0); p.fillRect(-W, 0, W, H); p.translate(-W, 0); // it goes on over the seam
  if (stars) { for (let i = 0; i < 900; i++) { const y = H * .47 * Math.sqrt(random()); p.fillStyle = `rgba(${pick(['255,255,255', '205,222,255', '255,238,210'])},${random(.25, .95) * (1 - y / H * 1.5)})`; p.beginPath(); p.arc(random(0, W), y, random(.5, 1.25), 0, 7); p.fill() } const [x, y] = [sunAt[0] * W, sunAt[1] * H]; p.fillStyle = '#fdf8e6'; p.beginPath(); p.arc(x, y, 15, 0, 7); p.fill(); p.fillStyle = '#d9d3c255'; for (const [u, v, q] of [[-5, -3, 4], [4, 4, 5], [5, -6, 2.5], [-3, 7, 2.5]]) { p.beginPath(); p.arc(x + u, y + v, q, 0, 7); p.fill() } }
  const puff = (x, y, r, color, alpha) => { const q = p.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${color},${alpha})`); q.addColorStop(.55, `rgba(${color},${alpha * .7})`); q.addColorStop(1, `rgba(${color},0)`); p.fillStyle = q; for (const o of [-W, 0, W]) { p.setTransform(1, 0, 0, 1, o, 0); p.fillRect(x - r, y - r, r * 2, r * 2) } p.setTransform(1, 0, 0, 1, 0, 0) };
  // tall summer clouds near the horizon
  for (let i = 0; i < 15; i++) { const cx = random(0, W), base = H * random(.39, .485), w = random(90, 250), tall = w * random(.4, .85); for (let layer = 0; layer < 3; layer++) for (let n = 0; n < 46; n++) { const u = random(-1, 1), hump = Math.sqrt(1 - u * u) * (0.55 + .45 * Math.sin(u * 5 + i)), y = base - random(0, 1) * tall * hump; puff(cx + u * w + layer * 6, y + (2 - layer) * 11, random(15, 38) * (w / 190), layer === 2 ? light : layer === 1 ? light.split(',').map((v, q) => (+v * .6 + dark.split(',')[q] * .4) | 0).join() : dark, layer === 2 ? .34 : .3) } }
  for (let i = 0; i < 40; i++) { const x = random(0, W), y = H * random(.08, .3); for (let n = 0; n < 12; n++) puff(x + n * 26 + random(-8, 8), y + Math.sin(n * .5 + i) * 7, random(18, 42), light, .045) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** The first town: towers and streets. */
function towers() {
  setSeed(99); const group = new THREE.Group(), kinds = [0, 1, 2, 3].map(front), bins = [[], [], [], []];
  /** One box with windows on its sides. */
  const piece = (W, H, D, X, Y, Z, kind, tone) => { const g = new THREE.BoxGeometry(W, H, D), uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const side = Math.abs(n.getX(i)) > .5 ? D : W; if (Math.abs(n.getY(i)) > .5) uv.setXY(i, .002, .003); else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(side / 3.2)) / [8, 16, 8, 10][kind], uv.getY(i) * Math.round(H / 3.4) / 16) } g.translate(X, Y, Z); const c = new THREE.Color(tone), data = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) data.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(data, 3)); return g };
  let into = bins, boxes = []; const tower = (x, z, w, d, h, kind, tone) => {
    const put = (W, H, D, X, Y, Z) => { into[kind].push(piece(W, H, D, X, Y, Z, kind, tone)); boxes.push([X - W / 2, X + W / 2, Y - H / 2, Y + H / 2, Z - D / 2, Z + D / 2]) };
    put(w, h, d, x, GROUND + h / 2, z); if (random() < .5) put(w * .6, 9, d * .6, x, GROUND + h + 4.5, z); if (random() < .3) put(1, 16, 1, x, GROUND + h + 14, z);
  };
  for (let gx = -17; gx <= 17; gx++) for (let gz = -17; gz <= 6; gz++) { const x = gx * 38 + random(-5, 5), z = gz * 38 + random(-5, 5), far = Math.hypot(x, z); if (far < 58 || random() < .1) continue; const near = far < 150, h = near ? random(24, 58) : random(28, 74) + (random() < .1 ? random(30, 90) : 0); tower(x, z, random(17, 29), random(17, 29), h, Math.floor(random(0, 3.99)), pick(['#ffffff', '#f2e8dc', '#dfe6ea', '#e8d8cc'])) }
  bins.forEach((list, i) => group.add(new THREE.Mesh(mergeGeometries(list), kinds[i])));

  const c = document.createElement('canvas'); c.width = c.height = 512; const p = c.getContext('2d'), n = document.createElement('canvas'); n.width = n.height = 512; const q = n.getContext('2d'); p.fillStyle = '#7f8c74'; p.fillRect(0, 0, 512, 512); q.fillRect(0, 0, 512, 512);
  for (const [x, y, w, h] of [[0, 210, 512, 92], [210, 0, 92, 512]]) { p.fillStyle = '#b9b4ab'; p.fillRect(x - 6, y - 6, w + 12, h + 12); p.fillStyle = '#5d6066'; p.fillRect(x, y, w, h) } for (let i = 0; i < 90; i++) { p.fillStyle = pick(['#5f8a55', '#4c7748', '#75985f']); p.beginPath(); p.arc(random(0, 512), random(0, 512), random(8, 20), 0, 7); p.fill() } for (let i = 0; i < 26; i++) { const a = random(0, 512), s = random() < .5; q.fillStyle = s ? '#ffd9a0' : '#ff7a55'; q.fillRect(a, s ? 232 : 274, 8, 6); q.fillRect(s ? 232 : 274, a, 6, 8) } for (let i = 0; i < 8; i++) { q.fillStyle = '#ffc070'; q.beginPath(); q.arc(i * 64 + 10, 200, 7, 0, 7); q.arc(i * 64 + 10, 312, 7, 0, 7); q.fill() }
  const maps = [c, n].map(x => tiled(x, 8)), ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), town(...maps)); { const uv = ground.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 1600 / 38, uv.getY(i) * 1600 / 38); ground.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)) } ground.rotation.x = -Math.PI / 2; ground.position.y = GROUND; group.add(ground);
  /** The other side of the town. No window looks there, so it is made only for somebody who flies. */
  const more = () => { setSeed(7); const home = boxes; into = [[], [], [], []]; boxes = []; for (let gx = -17; gx <= 17; gx++) for (let gz = 7; gz <= 17; gz++) { if (random() < .1) continue; tower(gx * 38 + random(-5, 5), gz * 38 + random(-5, 5), random(17, 29), random(17, 29), random(24, 70), Math.floor(random(0, 3.99)), pick(['#ffffff', '#f2e8dc', '#dfe6ea', '#e8d8cc'])) } const made = { boxes, meshes: into.map((list, i) => { const m = new THREE.Mesh(mergeGeometries(list), kinds[i]); m.renderOrder = 11; m.frustumCulled = false; return m }) }; boxes = home; return made };
  return { name: 'city', boxes, kinds, piece, more, street: ground.material, meshes: group.children.slice() };
}

/** The town outside and the sky. There are two towns, and only the one that you chose is made. */
export function buildCity(name = 'city', say = () => {}) {
  const group = new THREE.Group(), city = { group }, still = o => { o.renderOrder = o.material.userData.order; o.frustumCulled = false; o.updateMatrix(); o.matrixAutoUpdate = false };
  const skies = {
    day: sky([[0, '#2f78c9'], [.45, '#6fb1e6'], [.8, '#b5dbf1'], [1, '#e6f1f3']], '255,255,255', '176,199,224', [.12, .24], 'rgba(255,250,225,.75)', 5),
    evening: sky([[0, '#232a5c'], [.38, '#59498c'], [.66, '#c46a80'], [.86, '#f29c6b'], [1, '#ffd08a']], '255,186,140', '104,74,122', [.12, .47], 'rgba(255,214,140,.95)', 12),
    morning: sky([[0, '#3f6fae'], [.42, '#8fb0d6'], [.7, '#e3bfc4'], [.88, '#f8c79f'], [1, '#ffe3b0']], '255,226,206', '150,140,178', [.12, .47], 'rgba(255,232,176,.95)', 21),
    night: sky([[0, '#050817'], [.5, '#0b1430'], [.85, '#1b2547'], [1, '#2c3358']], '52,62,98', '16,22,44', [.79, .36], 'rgba(170,190,240,.28)', 33, true),
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyLook(skies.day, skies.night)); group.add(dome); still(dome);
  city.set = mix => { const [[a], [b, part] = [a === 'night' ? 'evening' : 'night', 0]] = Object.entries(mix), u = dome.material.userData; u.node.value = skies[a]; u.next.value = skies[b]; u.part.value = part; u.power.value = Object.entries(mix).reduce((s, [k, v]) => s + v * (k === 'day' ? .95 : .8), 0) };
  /** Another town. When it cannot be made, the old one stays, and at the start you get the first town. Returns true when it is there. */
  city.change = next => {
    if (next === city.name) return true; const before = seedNow(); let made; try { made = next === 'belgrade' ? belgrade() : towers() } catch (e) { say(`the town ${next} could not be made: ${e.stack ?? e}`); setSeed(before); return false } setSeed(before);
    const { meshes: old = [], kinds = [], street } = city; for (const m of old) { m.removeFromParent(); m.geometry.dispose() } for (const m of [...kinds, street]) if (m) { for (const t of m.userData.pictures) t.dispose(); m.dispose() }
    made.meshes.forEach(still); group.add(...made.meshes); return !!Object.assign(city, { green: null }, made);
  };
  if (!city.change(name)) city.change('city'); return city;
}

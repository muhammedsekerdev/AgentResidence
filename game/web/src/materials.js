// Every texture here is made by code. Nothing is downloaded.
import * as THREE from 'three';
import { flat, glass, glowing, screen, still } from './shade.js';

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 };
const wrap = (v, n) => ((v % n) + n) % n;
/** Noise that repeats after `px`, `py` cells, so the texture has no seam. */
function noise(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const h = (i, j) => hash(wrap(xi + i, px), wrap(yi + j, py), s);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}
const cloud = (x, y, px, py, s, steps = 4) => { let sum = 0, amp = .5, all = 0; for (let i = 0; i < steps; i++) { sum += noise(x, y, px, py, s + i) * amp; all += amp; amp *= .5; x *= 2; y *= 2; px *= 2; py *= 2 } return sum / all };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** `paint(u, v)` gives { rgb, height, rough }. It returns color, normal and roughness textures. */
const wrapUp = (source, metres, srgb) => { const t = new THREE.CanvasTexture(source); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t };
/** Painting takes seconds, so the pictures are painted once and kept in assets/. `?paint` paints them again. */
export const painted = [], repaint = new URLSearchParams(location.search).has('paint'); let order = 0;
const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
/** The middle color of a picture. Light that jumps from this material takes this color. */
const middle = picture => { const c = new OffscreenCanvas(8, 8), p = c.getContext('2d'); p.imageSmoothingQuality = 'high'; p.drawImage(picture, 0, 0, 8, 8); const d = p.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0]; for (let i = 0; i < 256; i++) if (i % 4 < 3) sum[i % 4] += linear(d[i] / 255) / 64; return sum };
async function surface(size, metres, strength, paint) {
  const id = 's' + order++;
  if (!repaint) { const [map, bumps] = await Promise.all(['map', 'normalMap'].map(async part => createImageBitmap(await (await fetch(`./assets/${id}-${part}.webp`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))); return { average: middle(map), map: wrapUp(map, metres, true), bumps: wrapUp(bumps, metres), metres } }
  const color = new ImageData(size, size), normal = new ImageData(size, size), height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = paint(x / size, y / size), i = (y * size + x) * 4;
    color.data.set([...p.rgb, 255], i); height[y * size + x] = p.height;
  }
  const H = (x, y) => height[wrap(y, size) * size + wrap(x, size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * strength, dy = (H(x, y - 1) - H(x, y + 1)) * strength, l = Math.hypot(dx, dy, 1);
    normal.data.set([(dx / l * .5 + .5) * 255, (-dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], (y * size + x) * 4);
  }
  const make = (data, srgb, part) => {
    const c = new OffscreenCanvas(size, size); c.getContext('2d').putImageData(data, 0, 0); painted.push({ name: `${id}-${part}.webp`, canvas: c }); return wrapUp(c, metres, srgb);
  };
  return { average: [.5, .5, .5], map: make(color, true, 'map'), bumps: make(normal, false, 'normalMap'), metres };
}

const grain = (u, v, s) => {
  const wave = cloud(u * 2, v * 6, 2, 6, s, 3), line = cloud(u * 4, v * 90, 4, 90, s + 9, 3), ringy = Math.sin((v * 26 + wave * 7) * Math.PI) * .5 + .5;
  return ringy * .38 + line * .62;
};
const wood = (light, dark, rough) => surface(1024, 1.2, 1.6, (u, v) => {
  const g = grain(u, v, 3), pore = Math.max(0, cloud(u * 8, v * 220, 8, 220, 40, 2) - .62) * 2.2;
  return { rgb: blend(hex(light), hex(dark), Math.min(1, g * .85 + pore)), height: -pore * .8 - g * .12, rough: rough + pore * .3 + g * .08 };
});
const planks = (light, dark, rough, rows, metres) => surface(1024, metres, 5, (u, v) => {
  const row = Math.floor(v * rows), start = hash(row, 5, 1), along = wrap(u + start, 1) * 2, piece = Math.floor(along), tone = hash(row, piece, 2);
  const inRow = v * rows - row, gap = Math.min(inRow, 1 - inRow) / rows * metres, end = Math.min(along % 1, 1 - along % 1) / 2 * metres, groove = Math.min(gap, end) < .0016 ? 1 : 0;
  const g = grain(wrap(u + hash(row, piece, 7), 1), wrap(v + hash(row, piece, 8) * .5, 1), 21 + piece);
  return { rgb: blend(blend(hex(light), hex(dark), Math.min(1, g * .6 + tone * .42)), [20, 14, 10], groove * .72), height: groove ? -1.4 : -g * .07, rough: groove ? .9 : rough + g * .13 + cloud(u * 5, v * 5, 5, 5, 60, 3) * .1 };
});
const weave = (base, second, metres, threads, strength = 2.4) => surface(512, metres, strength, (u, v) => {
  const x = u * threads, y = v * threads, over = (Math.floor(x) + Math.floor(y)) % 2, a = over ? x % 1 : y % 1, bump = Math.sin(a * Math.PI), dust = cloud(u * 24, v * 24, 24, 24, 5, 3);
  return { rgb: blend(hex(base), hex(second), Math.min(1, (1 - bump) * .5 + dust * .55)), height: bump * .8 + dust * .3, rough: .92 };
});
const pile = (base, second, metres) => surface(512, metres, 3.2, (u, v) => {
  const t = noise(u * 230, v * 230, 230, 230, 3), big = cloud(u * 6, v * 6, 6, 6, 8, 3), stripe = Math.floor(v * 4) % 2 * .1;
  return { rgb: blend(hex(base), hex(second), Math.min(1, t * .6 + big * .3 + stripe)), height: t, rough: .97 };
});
const plaster = (base, second, metres, rough) => surface(512, metres, 1.1, (u, v) => {
  const n = cloud(u * 40, v * 40, 40, 40, 4, 4), big = cloud(u * 3, v * 3, 3, 3, 14, 4);
  return { rgb: blend(hex(base), hex(second), n * .3 + big * .5), height: n, rough };
});
const stone = () => surface(1024, 1.6, .15, (u, v) => {
  const w = cloud(u * 4, v * 4, 4, 4, 31, 5), vein = 1 - Math.min(1, Math.abs(cloud(u * 3 + w * 1.4, v * 3 + w, 3, 3, 77, 5) - .5) * 22);
  return { rgb: blend([236, 233, 228], [120, 116, 118], Math.max(0, vein) * .6 + w * .12), height: 0, rough: .16 + w * .08 };
});
const hide = base => surface(512, .35, 2.2, (u, v) => {
  let best = 9, next = 9; const n = 46, x = u * n, y = v * n;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = Math.floor(x) + i, b = Math.floor(y) + j, d = Math.hypot(a + hash(wrap(a, n), wrap(b, n), 1) - x, b + hash(wrap(a, n), wrap(b, n), 2) - y); if (d < best) { next = best; best = d } else if (d < next) next = d }
  const e = Math.min(1, (next - best) * 2.4); return { rgb: blend(hex(base), [12, 9, 8], (1 - e) * .5), height: e, rough: .42 + (1 - e) * .25 };
});

/** rough: 0 mirror, 1 dull. metal: 0 or 1. Parts without a picture share one material, so they are one draw. */
export async function makeMaterials() {
  const textured = async (name, rough, maps, more = {}) => { const m = await maps; return { baked: true, rough, metal: 0, average: m.average, material: still(name, { ...m, ...more }) } };
  const one = still('plain'), thin = still('thin', { both: true, shine: 0 }), plain = (rough, metal = 0, material = one) => ({ baked: true, rough, metal, average: [1, 1, 1], material }), lamp = (name, color) => ({ lamp: true, rough: 1, metal: 0, material: glowing(name, color) });
  const all = {
    floorOak: textured('floorOak', .32, planks('#dcbd95', '#ab8156', .34, 14, 2.1), { order: 6 }), floorWalnut: textured('floorWalnut', .26, planks('#a87a55', '#6b4730', .26, 12, 1.7), { order: 6 }),
    oak: textured('oak', .42, wood('#e4c79c', '#bd9364', .42)), walnut: textured('walnut', .34, wood('#a8744f', '#603d27', .34)),
    carpet: textured('carpet', 1, pile('#59646b', '#39434a', .8), { shine: 0, order: 5 }), rug: textured('rug', 1, pile('#d8cbb8', '#a99a86', .5), { shine: 0, order: 5 }),
    fabric: textured('fabric', 1, weave('#ffffff', '#b9b9b9', .16, 40), { shine: 0 }), mesh: textured('mesh', 1, weave('#3a3d44', '#15161a', .1, 40, 4), { shine: 0, both: true }),
    wall: textured('wall', 1, plaster('#f1ece3', '#e2dacd', 1.4, .93), { shine: 0, order: 7 }), accent: textured('accent', 1, plaster('#2f5a5c', '#234648', 1.4, .9), { shine: 0, order: 7 }), concrete: textured('concrete', 1, plaster('#a7a39d', '#77736f', 2.4, .82), { shine: 0, order: 7 }),
    stone: textured('stone', .16, stone(), { bumps: null }), leather: textured('leather', .45, hide('#5a3524')), blackLeather: textured('blackLeather', .45, hide('#26242a')),
    black: plain(.42), matte: plain(.72), satin: plain(.3), steel: { ...plain(.32, 1), tint: '#c4c8cf' }, brass: { ...plain(.26, 1), tint: '#dcae62' }, paper: plain(.88), ceramic: plain(.14), soil: plain(1), leaf: plain(1, 0, thin),
    glass: { rough: 0, metal: 0, material: glass() }, lampOffice: lamp('lampOffice', '#fff1dc'), lampWarm: lamp('lampWarm', '#ffc27a'), lampStrip: lamp('lampStrip', '#ffbe78'), signal: { ...lamp('signal', '#7ff0c4'), lamp: false },
  };
  return Object.fromEntries(await Promise.all(Object.entries(all).map(async ([name, m]) => [name, await m])));
}

// ---------- pictures drawn on a canvas ----------
const canvasOf = (width, height, draw) => { const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; draw(canvas.getContext('2d'), width, height); const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return map };
export const picture = (width, height, draw, more) => flat(canvasOf(width, height, draw), more);

const inks = ['#c792ea', '#82aaff', '#c3e88d', '#f78c6c', '#89ddff', '#ffcb6b', '#d6deeb', '#d6deeb'];
function codeSheet(seed, lines, width) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = lines * 17; const pen = canvas.getContext('2d'); let depth = 0;
  for (let i = 0; i < lines; i++) {
    const r = k => hash(i, k, seed); if (r(0) < .13) { depth = 0; continue }
    depth = Math.max(0, Math.min(5, depth + (r(1) < .3 ? 1 : r(1) > .72 ? -1 : 0))); let x = 34 + depth * 18; const y = i * 17 + 5;
    pen.fillStyle = '#4b5672'; pen.fillRect(8, y + 1, 12, 5);
    if (r(2) < .1) { pen.fillStyle = '#637777'; pen.fillRect(x, y, 90 + r(3) * 170, 7); continue }
    for (let w = 0, n = 2 + r(3) * 6 | 0; w < n; w++) { const long = 14 + r(10 + w) * 58; if (x + long > width - 10) break; pen.fillStyle = inks[r(30 + w) * inks.length | 0]; pen.beginPath(); pen.roundRect(x, y, long, 7, 2); pen.fill(); x += long + 8 }
  }
  return canvas;
}
/** An editor window. The code moves slowly. */
export function codeScreen(seed, accent = '#e4683c', speed = 0) {
  const W = 768, H = 432, lines = 120, sheet = codeSheet(seed, lines, 470), code = new THREE.CanvasTexture(sheet); code.wrapT = THREE.RepeatWrapping; code.colorSpace = THREE.SRGBColorSpace; code.anisotropy = 4;
  const frame = canvasOf(W, H, pen => {
    pen.fillStyle = '#131a2b'; pen.fillRect(0, 0, W, H); pen.fillStyle = '#0d1322'; pen.fillRect(0, 0, 150, H); pen.fillRect(0, 0, W, 24);
    for (let i = 0; i < 15; i++) { pen.fillStyle = i === seed % 9 + 2 ? '#26324f' : '#0d1322'; pen.fillRect(0, 34 + i * 20, 150, 18); pen.fillStyle = '#6f7fa8'; pen.fillRect(16 + (i % 4 ? 12 : 0), 40 + i * 20, 40 + hash(i, 3, seed) * 66, 6) }
    pen.fillStyle = '#1d2740'; pen.fillRect(150, 0, 120, 24); pen.fillStyle = accent; pen.fillRect(150, 0, 120, 2); pen.fillStyle = '#c6d0ea'; pen.fillRect(166, 9, 70, 6); pen.drawImage(sheet, 0, 0, 470, sheet.height, 640, 30, 110, 280);
    pen.fillStyle = '#0a0f1c'; pen.fillRect(150, 324, W - 150, 90); for (let i = 0; i < 4; i++) { pen.fillStyle = i === 3 ? '#7ee2a8' : '#8593b8'; pen.fillRect(166, 338 + i * 18, 90 + hash(i, 9, seed) * 260, 6) }
    pen.fillStyle = accent; pen.fillRect(0, 414, W, 18);
  });
  return screen(frame, code, speed, [150 / W, 1 - 322 / H, 470 / W, 296 / H], 296 / sheet.height);
}

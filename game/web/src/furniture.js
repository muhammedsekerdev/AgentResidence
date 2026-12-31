import * as THREE from 'three';
import { block, round, bar, tube, ball, ring, lathe, wire, bent, random, pick } from './parts.js';

const PI = Math.PI;
const inkBlue = '#2b4a6f', books = ['#8c3b2e', '#2f5a5c', '#c98b3a', '#3b4a6b', '#7a5a44', '#d8cdb8', '#5d6f4e', '#a8553f', '#20304a', '#e4dfd2', '#6b3f58'];

export function mug(k, at, color = '#e9e2d6', turn = 0) {
  k.at(at, turn, () => {
    k.add('ceramic', lathe([[0, 0], [.036, 0], [.04, .006], [.041, .09], [.038, .092], [.036, .085], [.035, .012], [0, .01]]), [], { color });
    k.add('ceramic', ring(.024, .0055, PI * 1.15), [.041, .048, 0], { turn: [0, 0, -PI * .57], color });
    k.add('satin', tube(.0355, .002), [0, .074, 0], { color: '#3a2114' });
  });
}
export function papers(k, [x, y, z], turn = 0, n = 5) {
  for (let i = 0; i < n; i++) k.add('paper', block(.21, .0012, .297), [x + random(-.006, .006), y + .001 + i * .0016, z + random(-.006, .006)], { turn: [0, turn + random(-.07, .07), 0], color: i % 3 ? '#f7f4ec' : '#efeae0' });
  k.at([x, y + .002 + n * .0016, z], turn, () => { for (let i = 0; i < 9; i++) k.add('paper', block(random(.08, .16), .0004, .004), [-.02, 0, -.1 + i * .02], { color: '#9a968e' }) });
}
export function notebook(k, [x, y, z], turn, color = inkBlue) {
  k.at([x, y, z], turn, () => { k.add('paper', block(.142, .012, .204), [0, .008, 0], { color: '#f3eee2' }); k.add('leather', round(.15, .004, .21, .002), [0, .016, 0], { color }); k.add('leather', round(.15, .004, .21, .002), [0, .002, 0], { color }); k.add('matte', block(.004, .001, .21), [.05, .0185, 0], { color: '#d9b36a' }) });
}
export function pen(k, [x, y, z], turn, color = '#1c1c22') { k.at([x, y + .005, z], turn, () => { k.add('satin', tube(.0045, .12), [], { turn: [PI / 2, 0, 0], color }); k.add('brass', tube(.0008, .016, .0042), [0, 0, .068], { turn: [-PI / 2, 0, 0] }); k.add('brass', block(.002, .002, .035), [0, .0055, -.035]) }) }
export function keyboard(k, at, turn, dark = true) {
  k.at(at, turn, () => {
    k.add(dark ? 'black' : 'satin', round(.44, .014, .135, .006), [0, .008, 0], { color: dark ? '#23242a' : '#d9d8d4' });
    const rows = [[15, 0], [14, .003], [13, .006], [12, .009], [8, .012]];
    rows.forEach(([n, off], r) => { const w = .42 / n; for (let i = 0; i < n; i++) { const wide = r === 4 && i === 3; k.add('matte', block(w - .004, .008, .019), [-.21 + w * (i + .5), .019, -.047 + r * .0235], { color: wide || i ? dark ? '#3a3c45' : '#f2f1ed' : '#d9775b' }) } });
  });
}
export function mouse(k, at, turn = 0, color = '#23242a') { k.at(at, turn, () => { k.add('satin', ball(.5, 12), [0, .012, 0], { scale: [.062, .034, .105], color }); k.add('matte', block(.006, .006, .016), [0, .027, -.025], { color: '#777' }) }) }
export function monitor(k, [x, y, z], turn, lean = 0, w = .6, work = false) {
  const h = w * .5625, screens = k.screens ??= [];
  k.at([x, y, z], turn, () => {
    k.add('steel', round(.22, .01, .17, .004), [0, .005, -.03], { color: '#9fa2a8' }); const y0 = .33 + (h - .3375) / 2; k.add('steel', round(.045, .3 + h - .3375, .02, .006), [0, .15 + (h - .3375) / 2, -.055], { color: '#9fa2a8' });
    k.add('black', round(w + .016, h + .022, .02, .006), [0, y0, -.02], { turn: [lean, 0, 0], color: '#17181d' }); k.add('matte', round(w * .5, h * .55, .03, .012), [0, y0, -.036], { color: '#1e2026' });
    screens.push({ matrix: k.stack.at(-1).clone().multiply(new THREE.Matrix4().makeTranslation(0, y0 + .004, -.0085)), w, h, work });
  });
}
export function chair(k, at, turn, { cloth = '#3f6f73', back = 'mesh', boss = false } = {}) {
  k.at(at, turn, () => {
    for (let i = 0; i < 5; i++) { const a = i * PI * .4; k.at([0, 0, 0], a, () => { k.add('steel', round(.035, .028, .3, .012), [0, .085, .15], { turn: [.1, 0, 0], color: '#b9bcc2' }); for (const s of [-1, 1]) k.add('black', tube(.027, .018), [s * .015, .028, .295], { turn: [0, 0, PI / 2], color: '#1b1b20' }) }) }
    k.add('steel', tube(.022, .27), [0, .23, 0]); k.add('black', tube(.034, .14), [0, .2, 0], { color: '#1b1b20' }); k.add('black', round(.2, .05, .26, .02), [0, .4, -.01], { color: '#1b1b20' });
    const seat = bent(round(.5, .085, .49, .035, 4), v => { v.y += -.05 * Math.max(0, v.z - .08) ** 1.5 * 6 + .1 * v.x * v.x - .012 * Math.cos(v.x * 5) });
    k.add(boss ? 'leather' : 'fabric', seat, [0, .475, 0], { color: boss ? '#fff' : cloth });
    const curve = v => { v.z += v.x * v.x * .75 - Math.sin((v.y + .33) * 4.6) * .035; if (boss) v.z += Math.cos(v.y * 42) * .004 };
    if (boss) k.add('leather', bent(bar(.52, .78, .085, 10, 26), curve), [0, .97, -.27], { turn: [-.13, 0, 0] });
    else { k.add('mesh', bent(bar(.45, .6, .012, 6, 7), curve), [0, .9, -.25], { turn: [-.12, 0, 0] }); for (const s of [-1, 1]) k.add('black', bent(bar(.025, .64, .03, 1, 7), v => { v.z += .036 - Math.sin((v.y + .33) * 4.6) * .035 }), [s * .23, .9, -.25], { turn: [-.12, 0, 0], color: '#1b1b20' }); for (const y of [.6, 1.2]) k.add('black', bent(bar(.46, .028, .03, 6, 1), v => { v.z += v.x * v.x * .75 }), [0, y, -.215 - (y - .6) * .13], { color: '#1b1b20' }); k.add('fabric', bent(bar(.34, .13, .04, 5, 2), v => { v.z += v.x * v.x * .6 }), [0, .72, -.225], { color: cloth }) }
    k.add('black', round(.06, .42, .02, .008), [0, .6, -.3], { turn: [-.1, 0, 0], color: '#1b1b20' });
    for (const s of [-1, 1]) { k.add('black', round(.03, .22, .045, .01), [s * .29, .57, -.02], { color: '#1b1b20' }); k.add('black', round(.05, .035, .05, .01), [s * .27, .46, -.02], { color: '#1b1b20' }); k.add(boss ? 'leather' : 'matte', round(.075, .03, .27, .012), [s * .29, .69, .01], { color: boss ? '#fff' : '#25262c' }) }
  });
}
export function lamp(k, at, turn, color = '#1d1e23') {
  k.at(at, turn, () => {
    k.add('satin', tube(.075, .016, .07), [0, .008, 0], { color }); k.add('brass', tube(.006, .36), [0, .18, .05], { turn: [.3, 0, 0] }); k.add('brass', ball(.014), [0, .35, .1]); k.add('brass', tube(.006, .34), [0, .43, .245], { turn: [1.05, 0, 0] });
    k.add('satin', lathe([[.018, .09], [.03, .085], [.075, 0], [.072, 0], [.026, .08], [0, .083]]), [0, .455, .4], { turn: [.35, 0, 0], color }); k.add('lampWarm', ball(.026), [0, .478, .405]);
  });
}
export function desk(k, at, turn, { w = 1.6, screens = 2, cloth = '#3f6f73', tidy = 0, empty = false, work = null } = {}) {
  k.at(at, turn, () => {
    k.add('oak', round(w, .032, .78, .006), [0, .735, 0]);
    for (const s of [-1, 1]) { k.add('black', round(.05, .7, .05, .006), [s * (w / 2 - .09), .36, .3], { color: '#1f2025' }); k.add('black', round(.05, .7, .05, .006), [s * (w / 2 - .09), .36, -.3], { color: '#1f2025' }); k.add('black', round(.05, .04, .66, .006), [s * (w / 2 - .09), .7, 0], { color: '#1f2025' }); k.add('black', round(.05, .025, .66, .006), [s * (w / 2 - .09), .02, 0], { color: '#1f2025' }) }
    k.add('black', round(w - .3, .05, .12, .01), [0, .64, -.26], { color: '#26272d' });
    k.at([w / 2 - .34, 0, -.02], 0, () => { k.add('satin', round(.38, .56, .52, .008), [0, .32, 0], { color: '#e8e4dc' }); for (let i = 0; i < 3; i++) { k.add('satin', round(.37, .172, .012, .004), [0, .145 + i * .182, .265], { color: '#f0ece4' }); k.add('steel', round(.1, .01, .014, .004), [0, .2 + i * .182, .277]) } });
    const top = .751;
    if (work) monitor(k, screens === 1 ? [-.5, top, -.14] : [0, top, -.2], screens === 1 ? .5 : 0, 0, screens === 1 ? .9 : 1.15, work); else if (screens === 2) { monitor(k, [-.33, top, -.2], .22); monitor(k, [.31, top, -.2], -.22) } else if (screens) monitor(k, [-.52, top, -.16], .5, 0, .66);
    k.add('matte', round(.82, .004, .32, .0018), [.02, top + .002, .16], { color: '#3a4048' }); keyboard(k, [-.03, top + .004, .15], 0, tidy % 2 === 0); mouse(k, [.31, top + .004, .16], -.1, tidy % 2 ? '#efeeea' : '#23242a');
    mug(k, [w / 2 - .14, top, .12 - tidy * .06], pick(['#d9775b', '#e9e2d6', '#3f6f73', '#e8b53c']), random(0, 6)); papers(k, [-w / 2 + .17, top, .16], .12 + tidy * .1, 4 + tidy); notebook(k, [-w / 2 + .18, top + .012, .14], .3, pick(books)); pen(k, [-w / 2 + .31, top, .2], .5);
    for (const [x, c] of [[w / 2 - .1, '#ffd966'], [w / 2 - .17, '#f7a1a1']]) k.add('paper', round(.07, .006, .07, .001), [x, top + .004, -.16 + tidy * .03], { turn: [0, x * 2, 0], color: c });
    if (tidy % 3 === 1) smallPlant(k, [-w / 2 + .1, top, -.24], .8); if (tidy % 3 === 0) { k.at([-w / 2 + .12, top, -.2], .4, () => { k.add('black', tube(.042, .1, .038), [0, .05, 0], { color: '#2f5a5c' }); for (let i = 0; i < 6; i++) k.add('satin', tube(.0035, .15), [random(-.02, .02), .11, random(-.02, .02)], { turn: [random(-.2, .2), 0, random(-.2, .2)], color: pick(['#e8b53c', '#d9775b', '#1d1e23', '#3f7fb5']) }) }) }
    if (tidy % 3 === 2) { k.add('black', ring(.085, .009, PI), [-w / 2 + .14, top + .1, -.2], { color: '#ddd8cd' }); for (const s of [-1, 1]) k.add('blackLeather', round(.035, .075, .06, .015), [-w / 2 + .14 + s * .085, top + .075, -.2], { color: '#fff' }) }
    k.add('matte', wire([[-.33, .8, -.27], [-.3, .72, -.33], [-.1, .62, -.3], [.2, .6, -.27], [.4, .5, -.3], [.42, .02, -.34]], .0045), [], { color: '#17181d' }); k.add('matte', wire([[.31, .8, -.27], [.28, .7, -.34], [.1, .6, -.29], [-.1, .63, -.27]], .0045), [], { color: '#17181d' }); k.add('matte', wire([[-.03, .757, .085], [0, .757, -.02], [.05, .757, -.2], [.04, .7, -.4]], .002), [], { color: '#17181d' });
  });
  if (!empty) return;
}

// ---------- plants ----------
const blade = (long, wide, sag, fold = .25) => { const g = new THREE.PlaneGeometry(1, 1, 2, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, side = p.getX(i) * 2, w = Math.sin(PI * Math.min(1, t * .96 + .04) ** .72) * wide / 2; p.setXYZ(i, side * w, t * long * (1 - sag * .22 * t), sag * long * t * t * .6 + Math.abs(side) * w * fold) } g.computeVertexNormals(); return g };
const greens = ['#3f7a45', '#4f8f50', '#356b40', '#5f9c55', '#2f5f3c'];
export function pot(k, r, h, color = '#d8cfc2') { k.add('ceramic', lathe([[0, 0], [r * .72, 0], [r * .8, h * .05], [r, h * .94], [r, h], [r * .92, h], [r * .88, h * .86], [0, h * .84]]), [], { color }); k.add('soil', tube(r * .9, .01), [0, h * .86, 0], { color: '#3a2a20' }) }
export function smallPlant(k, at, s = 1, color) { k.at(at, random(0, 6), () => { pot(k, .045 * s, .08 * s, color ?? pick(['#d9775b', '#e9e2d6', '#4a5b66'])); for (let i = 0; i < 15; i++) k.add('leaf', blade(random(.08, .14) * s, .032 * s, random(.3, 1)), [0, .07 * s, 0], { turn: [random(.1, .9), i * 2.4, 0], color: pick(greens) }) }) }
export function swordPlant(k, at, s = 1) { k.at(at, 0, () => { pot(k, .15 * s, .3 * s, '#ece6da'); for (let i = 0; i < 17; i++) { const a = i * 2.4; k.add('leaf', blade(random(.45, .85) * s, .075 * s, random(-.05, .16), .5), [Math.sin(a) * .06 * s, .25 * s, Math.cos(a) * .06 * s], { turn: [random(0, .22), a, 0], color: pick(['#4c7a4e', '#5d8d57', '#6e9a5c']) }) } }) }
export function bigLeaf(k, at, s = 1) { k.at(at, random(0, 6), () => { pot(k, .19 * s, .36 * s, '#3b3d44'); for (let i = 0; i < 20; i++) { const a = i * 2.4, up = random(.5, 1.25) * s, out = random(.12, .34) * s, end = [Math.sin(a) * out, .3 * s + up, Math.cos(a) * out]; k.add('leaf', wire([[0, .3 * s, 0], [Math.sin(a) * out * .3, .3 * s + up * .6, Math.cos(a) * out * .3], end], .006 * s, 8), [], { color: '#5a7f4a' }); k.add('leaf', blade(random(.3, .44) * s, .26 * s, random(.7, 1.3), .18), end, { turn: [random(.7, 1.25), a, 0], color: pick(greens) }) } }) }
export function tree(k, at, tall = 2.1) { k.at(at, random(0, 6), () => {
  k.add('fabric', lathe([[0, 0], [.2, 0], [.235, .1], [.23, .34], [.21, .37], [.19, .34], [0, .33]]), [], { color: '#c9b08a' }); const tips = [];
  for (let b = 0; b < 3; b++) { const a = b * 2.1, w = [[0, .3, 0], [Math.sin(a) * .06, tall * .35, Math.cos(a) * .06], [Math.sin(a + 1) * .12, tall * .6, Math.cos(a + 1) * .12], [Math.sin(a) * .26, tall * .85, Math.cos(a) * .26]]; k.add('walnut', wire(w, .016, 14), [], { color: '#a88b70' }); tips.push(w[2], w[3]); for (let i = 0; i < 3; i++) { const q = a + i * 2.1, base = w[2 + i % 2], tip = [base[0] + Math.sin(q) * .3, base[1] + random(.1, .4), base[2] + Math.cos(q) * .3]; k.add('walnut', wire([base, tip], .007, 4), [], { color: '#a88b70' }); tips.push(tip) } }
  for (const [x, y, z] of tips) for (let i = 0; i < 15; i++) k.add('leaf', blade(random(.13, .2), .075, random(.4, 1.2)), [x + random(-.1, .1), y + random(-.12, .14), z + random(-.1, .1)], { turn: [random(.4, 1.9), random(0, 6.28), 0], color: pick(greens) }) }) }
export function hanging(k, at, n = 9) { k.at(at, 0, () => { pot(k, .07, .1, '#e9e2d6'); for (let i = 0; i < n; i++) { const a = i * .7, far = random(.12, .5), points = [[0, .1, 0], [Math.sin(a) * .09, .12, Math.cos(a) * .09 + .02], [Math.sin(a) * .13, -far * .5, Math.cos(a) * .1 + .05], [Math.sin(a) * .14 + .02, -far, Math.cos(a) * .1 + .06]]; k.add('leaf', wire(points, .002, 10), [], { color: '#5a7f4a' }); const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))); for (let t = .15; t <= 1; t += .1) { const p = c.getPoint(t); k.add('leaf', blade(.05, .045, .5), [p.x, p.y, p.z], { turn: [random(1.6, 2.6), random(0, 6.3), 0], color: pick(greens) }) } } }) }

// ---------- shelves, seats, kitchen ----------
export function bookRow(k, x0, x1, y, z, high) { let x = x0; while (x < x1 - .02) { const w = random(.016, .042), h = random(.62, .93) * high, d = random(.14, .19); if (random() < .1) { x += random(.03, .1); continue } const lean = random() < .07 ? .16 : 0; k.add('matte', block(w - .001, h, d), [x + w / 2 + lean * h / 2, y + h / 2, z], { turn: [0, 0, -lean], color: pick(books) }); k.add('paper', block(w - .004, .004, d - .006), [x + w / 2 + lean * h, y + h - .001, z - .001], { turn: [0, 0, -lean], color: '#ece4d0' }); if (random() < .55) k.add('brass', block(w, .004, .001), [x + w / 2 + lean * h * .3, y + h * random(.7, .85), z + d / 2 + .0006], { turn: [0, 0, -lean] }); x += w + lean * h } }
export function shelf(k, at, turn, { w = 2, h = 2.2, rows = 5, cols = 3, wood = 'oak', lit = false, back = true } = {}) {
  k.at(at, turn, () => {
    const cw = w / cols, rh = h / rows; if (back) k.add(wood, block(w, h, .012), [0, h / 2 + .06, -.15], { color: '#cfc6ba' }); k.add('black', block(w - .04, .06, .28), [0, .03, 0], { color: '#1d1e23' });
    for (let i = 0; i <= cols; i++) k.add(wood, round(.024, h, .32, .003), [-w / 2 + i * cw, h / 2 + .06, 0]); for (let r = 0; r <= rows; r++) k.add(wood, round(w + .024, .024, .32, .003), [0, .06 + r * rh, 0]);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x0 = -w / 2 + c * cw + .02, x1 = x0 + cw - .04, y = .072 + r * rh, mid = (x0 + x1) / 2, kind = random();
      if (lit) k.add('lampStrip', block(cw - .06, .006, .012), [mid, y + rh - .03, .12]);
      if (kind < .56) bookRow(k, x0, kind < .3 ? x1 : mid + .06, y, .02, rh - .05); if (kind >= .3 && kind < .56) smallPlant(k, [x1 - .1, y, .02], 1.15);
      if (kind >= .56 && kind < .68) { for (let i = 0; i < 3; i++) k.add('matte', block(random(.2, .25), .03, .17), [mid + random(-.02, .02), y + .016 + i * .031, 0], { turn: [0, random(-.2, .2), 0], color: pick(books) }); k.add('ceramic', lathe([[0, 0], [.03, 0], [.055, .05], [.05, .1], [.018, .14], [.022, .17], [.016, .17]]), [mid, y + .094, 0], { color: pick(['#d9775b', '#f1ece3', '#2f5a5c']) }) }
      if (kind >= .68 && kind < .8) { for (const s of [-1, 1]) k.add('fabric', round(cw * .4, rh * .56, .26, .02), [mid + s * cw * .215, y + rh * .29, 0], { color: s > 0 ? '#c4b59c' : '#8fa3a0' }) }
      if (kind >= .8 && kind < .9) { k.add('brass', tube(.05, .012), [mid, y + .006, 0]); k.add('brass', tube(.008, .09), [mid, y + .05, 0]); k.add('brass', lathe([[.012, 0], [.05, .05], [.058, .12], [.05, .12], [.04, .055], [0, .02]]), [mid, y + .09, 0]) }
      if (kind >= .9) { k.add('walnut', round(.2, .26, .02, .004), [mid, y + .13, -.02], { turn: [-.12, 0, 0] }); k.add('paper', block(.165, .225, .004), [mid, y + .13, -.008], { turn: [-.12, 0, 0], color: pick(['#e3c7a0', '#9fb9bd', '#d8a08c']) }) }
    }
  });
}
export function sofa(k, at, turn, w = 1.9, color = '#c7b69c') { k.at(at, turn, () => {
  k.add('fabric', round(w, .16, .8, .03), [0, .25, 0], { color }); const n = Math.round(w / .8);
  for (let i = 0; i < n; i++) { const cw = (w - .3) / n, x = -w / 2 + .15 + cw * (i + .5); k.add('fabric', bent(round(cw - .01, .16, .62, .05, 5), v => { v.y += .018 * Math.cos(v.x * 4) * Math.cos(v.z * 4) }), [x, .4, .06], { color }); k.add('fabric', bent(round(cw - .015, .42, .17, .06, 5), v => { v.z += .02 * Math.cos(v.x * 4) }), [x, .64, -.26], { turn: [-.2, 0, 0], color }) }
  for (const s of [-1, 1]) { k.add('fabric', round(.15, .4, .82, .05, 2), [s * (w / 2 - .075), .4, 0], { color }); for (const z of [-.32, .32]) k.add('walnut', tube(.02, .17, .014), [s * (w / 2 - .12), .085, z]) }
  k.add('fabric', round(w, .5, .14, .05, 2), [0, .52, -.36], { color }); k.add('fabric', bent(round(.4, .4, .13, .06, 6), v => { v.x *= 1 - Math.abs(v.y) * .15; v.y *= 1 - Math.abs(v.x) * .15 }), [-w / 2 + .38, .62, -.05], { turn: [-.35, .3, .1], color: '#d07b52' }); k.add('fabric', bent(round(.36, .36, .12, .055, 6), v => { v.x *= 1 - Math.abs(v.y) * .15 }), [w / 2 - .36, .6, -.06], { turn: [-.35, -.25, -.12], color: '#2f5a5c' }) }) }
export function lowTable(k, at, r = .42) { k.at(at, 0, () => { k.add('stone', tube(r, .022), [0, .4, 0]); for (let i = 0; i < 3; i++) k.add('brass', tube(.012, .4), [Math.sin(i * 2.09) * r * .62, .2, Math.cos(i * 2.09) * r * .62], { turn: [.14 * Math.cos(i * 2.09), 0, -.14 * Math.sin(i * 2.09)] }); notebook(k, [-.1, .411, .05], .5, '#a8553f'); mug(k, [.17, .411, -.08], '#f1ece3', 2); smallPlant(k, [-.08, .411, -.2], .9, '#3b3d44') }) }
export function floorLamp(k, at) { k.at(at, 0, () => { k.add('brass', tube(.15, .018, .14), [0, .009, 0]); k.add('brass', tube(.01, 1.5), [0, .76, 0]); k.add('lampWarm', lathe([[.11, .3], [.19, 0], [.186, 0], [.106, .3]]), [0, 1.38, 0]) }) }
export function globeLamp(k, [x, y, z], top, r = .15) { k.add('matte', tube(.0035, top - y), [x, (top + y) / 2, z], { color: '#1d1e23' }); k.add('brass', tube(.03, .05), [x, y + r, z]); k.add('lampWarm', ball(r), [x, y, z]); k.add('brass', tube(.045, .02), [x, top - .01, z]) }
export function kitchen(k, at, turn, w = 2.3) { k.at(at, turn, () => {
  k.add('walnut', round(w, .84, .58, .006), [0, .5, 0]); k.add('black', block(w - .04, .08, .5), [0, .04, 0], { color: '#1d1e23' }); k.add('stone', round(w + .04, .035, .63, .006), [0, .937, .01]);
  for (let i = 0; i < 4; i++) { const cw = w / 4, x = -w / 2 + cw * (i + .5); k.add('walnut', round(cw - .008, .8, .016, .004), [x, .5, .295], { color: '#efe6dc' }); k.add('brass', round(.012, .16, .018, .004), [x + (i % 2 ? -1 : 1) * (cw / 2 - .05), .7, .312]) }
  const y = .955; k.at([-.62, y, -.02], 0, () => { k.add('steel', round(.38, .1, .36, .02), [0, .05, 0], { color: '#d7d9dd' }); k.add('steel', round(.38, .15, .3, .03), [0, .36, -.03], { color: '#d7d9dd' }); k.add('black', round(.35, .22, .16, .01), [0, .2, -.1], { color: '#22232a' }); k.add('black', block(.34, .008, .22), [0, .102, .05], { color: '#0f0f12' }); for (const s of [-1, 1]) { k.add('steel', tube(.03, .04), [s * .09, .27, .05]); k.add('black', round(.022, .022, .15, .008), [s * .09, .255, .13], { color: '#17171b' }); mug(k, [s * .09, .106, .05], '#f1ece3', s) } k.add('signal', ball(.007, 8), [.14, .37, .122]); k.add('steel', tube(.022, .012), [-.12, .37, .125], { turn: [PI / 2, 0, 0], color: '#444' }); for (let i = 0; i < 5; i++) mug(k, [-.14 + i * .07, .435, -.04], pick(['#f1ece3', '#d9775b', '#2f5a5c']), i) });
  k.at([-.22, y, -.04], 0, () => { k.add('black', round(.13, .22, .18, .02), [0, .11, 0], { color: '#22232a' }); k.add('glass', lathe([[.04, 0], [.075, .14], [.07, .15], [.036, .01]]), [0, .22, 0]); k.add('soil', tube(.052, .05, .06), [0, .26, 0], { color: '#3a2114' }) });
  k.at([.3, y, -.02], 0, () => { k.add('steel', block(.44, .004, .34), [0, .002, 0], { color: '#8d9095' }); k.add('steel', wire([[0, 0, -.13], [0, .26, -.13], [0, .32, -.07], [0, .3, 0], [0, .25, .01]], .011), [], {}) }); k.at([.75, y, -.05], .3, () => { k.add('walnut', round(.34, .018, .22, .006), [0, .009, 0]); for (let i = 0; i < 5; i++) k.add('matte', ball(.036, 10), [-.09 + i * .045, .05, .02 * (i % 2)], { color: pick(['#e0a13c', '#c9523a', '#8fae4e']) }) });
  for (const h of [1.62, 2.02]) { k.add('walnut', round(w, .03, .24, .004), [0, h, -.17]); k.add('lampStrip', block(w - .1, .006, .012), [0, h - .02, -.08]) }
  for (let i = 0; i < 8; i++) mug(k, [-w / 2 + .14 + i * .1, 1.636, -.17], pick(['#f1ece3', '#d9775b', '#e8b53c', '#7f9a95']), i); for (let i = 0; i < 5; i++) { const x = .1 + i * .16; k.add('glass', tube(.05, .15), [x, 1.71, -.17]); k.add('soil', tube(.046, .09), [x, 1.69, -.17], { color: pick(['#3a2114', '#7a5230', '#c9a36a']) }); k.add('oak', tube(.052, .02), [x, 1.795, -.17]) }
  hanging(k, [-w / 2 + .2, 2.035, -.14], 8); bookRow(k, -.4, .4, 2.035, -.17, .24); smallPlant(k, [.75, 2.035, -.17], 1.5) }) }
export function stool(k, at) { k.at(at, 0, () => { k.add('oak', tube(.17, .035, .165), [0, .66, 0]); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .78; k.add('black', tube(.012, .67), [Math.sin(a) * .15, .33, Math.cos(a) * .15], { turn: [.09 * Math.cos(a), 0, -.09 * Math.sin(a)], color: '#1d1e23' }) } k.add('black', ring(.16, .008), [0, .24, 0], { turn: [PI / 2, 0, 0], color: '#1d1e23' }) }) }

// ---------- tea ----------
/** A thin Turkish tea glass on its small plate, with a spoon and sugar. */
export function teaGlass(k, at, turn = 0, full = true) {
  k.at(at, turn, () => {
    k.add('ceramic', lathe([[0, .002], [.03, .002], [.052, .009], [.054, .011], [.03, .005], [0, .005]], 20), [], { color: '#f6f1e8' }); k.add('ceramic', ring(.047, .0022, PI * 2, 20), [0, .0095, 0], { turn: [PI / 2, 0, 0], color: '#b3372f' });
    if (full) k.add('satin', lathe([[0, .012], [.018, .012], [.0215, .025], [.0165, .045], [.0205, .066], [0, .067]], 14), [], { color: '#a3330f' });
    k.add('glass', lathe([[.019, .008], [.0235, .025], [.018, .046], [.0245, .082]], 16)); k.add('brass', ring(.0243, .0009, PI * 2, 18), [0, .082, 0], { turn: [PI / 2, 0, 0] });
    k.add('steel', round(.009, .002, .085, .001), [.034, .014, .012], { turn: [0, .5, 0] }); k.add('steel', ball(.009, 8), [.054, .014, .05], { scale: [1, .35, 1.3] }); for (const s of [0, 1]) k.add('paper', round(.013, .011, .013, .002), [-.034, .016, -.012 + s * .02], { turn: [0, s, 0], color: '#ffffff' });
  });
}
/** Two teapots, one on the other: water below, tea above. */
export function teapots(k, at, turn = 0) {
  k.at(at, turn, () => {
    const pot = (y, s) => { k.add('steel', lathe([[0, 0], [.085, 0], [.108, .02], [.112, .07], [.09, .115], [.066, .13], [.066, .137], [0, .137]], 26), [0, y, 0], { scale: s, color: '#e6e8ec' }); k.add('steel', wire([[.095, .045, 0], [.15, .075, 0], [.172, .13, 0], [.19, .137, 0]], .013, 10), [0, y, 0], { scale: s, color: '#e6e8ec' }); k.add('dark', wire([[-.09, .115, 0], [-.165, .125, 0], [-.175, .06, 0], [-.11, .03, 0]], .0095, 12), [0, y, 0], { scale: s, color: '#1b1b20' }) };
    pot(0, 1); pot(.137, .78); k.add('steel', lathe([[.052, 0], [.045, .014], [.014, .022], [0, .022]], 20), [0, .244, 0], { color: '#e6e8ec' }); k.add('dark', ball(.013), [0, .276, 0], { color: '#1b1b20' });
  });
}
/** The kitchen that everybody uses. The tea is always ready. */
export function teaKitchen(k, at, turn, w = 3.2) {
  k.at(at, turn, () => {
    k.add('walnut', round(w, .84, .58, .006), [0, .5, 0]); k.add('black', block(w - .04, .08, .5), [0, .04, 0], { color: '#1d1e23' }); k.add('stone', round(w + .04, .035, .63, .006), [0, .937, .01]); k.add('stone', block(w, .5, .015), [0, 1.2, -.29]);
    for (let i = 0; i < 6; i++) { const cw = w / 6, x = -w / 2 + cw * (i + .5); k.add('walnut', round(cw - .008, .8, .016, .004), [x, .5, .295], { color: '#efe6dc' }); k.add('brass', round(.012, .16, .018, .004), [x + (i % 2 ? -1 : 1) * (cw / 2 - .05), .7, .312]) }
    const y = .955; k.at([-.35, y, .01], 0, () => { k.add('dark', round(.62, .012, .46, .004), [0, .006, 0], { color: '#101116' }); for (const [x, z, r] of [[-.15, 0, .1], [.17, .08, .07], [.17, -.1, .07]]) k.add('steel', ring(r, .0025, PI * 2, 28), [x, .0135, z], { turn: [PI / 2, 0, 0], color: '#6d7078' }); k.add('lampStrip', ring(.075, .004, PI * 2, 28), [-.15, .0135, 0], { turn: [PI / 2, 0, 0] }); teapots(k, [-.15, .014, 0], .5) });
    k.at([.42, y, .06], 0, () => { k.add('steel', tube(.25, .008, .255, 36), [0, .006, 0], { color: '#dfe1e6' }); k.add('steel', ring(.252, .008, PI * 2, 36), [0, .016, 0], { turn: [PI / 2, 0, 0], color: '#dfe1e6' }); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; teaGlass(k, [Math.sin(a) * .165, .011, Math.cos(a) * .165], a, i < 4) } k.add('glass', lathe([[.03, 0], [.05, .012], [.052, .05]], 18), [0, .011, 0]); for (let i = 0; i < 9; i++) k.add('paper', round(.014, .012, .014, .002), [random(-.024, .024), .022 + (i / 5 | 0) * .013, random(-.024, .024)], { turn: [0, random(0, 1.5), 0], color: '#ffffff' }) });
    k.at([1.02, y, -.02], 0, () => { k.add('steel', block(.5, .004, .36), [0, .002, 0], { color: '#8d9095' }); k.add('steel', wire([[0, 0, -.13], [0, .26, -.13], [0, .32, -.07], [0, .3, 0], [0, .25, .01]], .011), [], {}) }); k.at([-1.15, y, -.05], .1, () => { k.add('oak', tube(.055, .13, .06), [0, .065, 0]); k.add('brass', tube(.058, .016), [0, .137, 0]); k.add('matte', round(.09, .15, .06, .008), [.16, .075, 0], { color: '#b3372f' }); k.add('paper', block(.06, .06, .002), [.16, .08, .031], { color: '#f7ecd2' }); mug(k, [-.17, 0, .04], '#e9e2d6', 1) });
    for (const h of [1.62, 2.02]) { k.add('walnut', round(w, .03, .24, .004), [0, h, -.17]); k.add('lampStrip', block(w - .1, .006, .012), [0, h - .02, -.08]) } for (let i = 0; i < 12; i++) teaGlass(k, [-w / 2 + .16 + i * .125, 1.636, -.17], i, false); for (let i = 0; i < 6; i++) mug(k, [.35 + i * .2, 1.636, -.17], pick(['#f1ece3', '#d9775b', '#e8b53c', '#7f9a95']), i);
    for (let i = 0; i < 5; i++) { const x = -.9 + i * .16; k.add('glass', tube(.05, .15), [x, 2.11, -.17]); k.add('soil', tube(.046, .09), [x, 2.09, -.17], { color: ['#5a2a14', '#7a5230', '#c9a36a', '#3a2114', '#8a3a1c'][i] }); k.add('oak', tube(.052, .02), [x, 2.195, -.17]) } hanging(k, [-w / 2 + .2, 2.035, -.14], 8); bookRow(k, .1, .8, 2.035, -.17, .24); smallPlant(k, [1.2, 2.035, -.17], 1.5);
  });
}

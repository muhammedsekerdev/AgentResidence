// One office ("Kitap Kulübü") and the Patron's room in front of it. Units are metres.
import * as THREE from 'three';
import { Atlas, Kit, block, round, tube, ball, ring, random, setSeed } from './parts.js';
import * as F from './furniture.js';
import { codeScreen, picture } from './materials.js';
import { samples, WorkScreen } from './work.js';

const PI = Math.PI, HIGH = 3.1;
export const seats = {
  manager: { at: [3.32, 0, -4.1], turn: -.22 }, worker: { at: [-3.72, 0, -2.35], turn: PI / 2 },
  visitorLeft: { at: [-.72, 0, 1.35], turn: .12 }, visitorRight: { at: [.78, 0, 1.2], turn: -.16 },
};

const hand = '"Segoe Print", "Segoe UI"';
/** The rules of this project. Everybody in this office follows them. The text is only a sample. */
const board = rules => pen => {
  pen.fillStyle = '#fbfbf8'; pen.fillRect(0, 0, 1024, 512); pen.fillStyle = '#c9523a'; pen.font = `46px ${hand}`; pen.fillText('Ofis kuralları', 48, 76); pen.strokeStyle = '#c9523a'; pen.lineWidth = 5; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(48, 96); pen.quadraticCurveTo(210, 86, 372, 98); pen.stroke();
  pen.font = `34px ${hand}`; rules.forEach((t, i) => { pen.fillStyle = '#2f6f73'; pen.fillText(`${i + 1}.`, 52, 168 + i * 72); pen.fillStyle = '#2b2f3a'; pen.fillText(t, 104, 168 + i * 72) });
};
/** One rule for one person: one sticky note. */
const sticky = (text, color) => pen => { pen.fillStyle = color; pen.fillRect(0, 0, 256, 256); pen.fillStyle = '#0000000f'; pen.fillRect(0, 0, 256, 34); pen.fillStyle = '#2b2430'; pen.font = `34px ${hand}`; const lines = ['']; for (const w of text.split(' ')) { const next = `${lines.at(-1)} ${w}`.trim(); if (pen.measureText(next).width > 220) lines.push(w); else lines[lines.length - 1] = next } lines.forEach((l, i) => pen.fillText(l, 18, 82 + i * 46)) };
const poster = kind => pen => {
  const g = pen.createLinearGradient(0, 0, 0, 700); const set = [['#f0c795', '#c86b4a', '#6b3a4a'], ['#cfe3dd', '#6fa09c', '#25484a'], ['#f3e4c8', '#e0a13c', '#8c3b2e']][kind]; set.forEach((c, i) => g.addColorStop(i / 2, c)); pen.fillStyle = g; pen.fillRect(0, 0, 500, 700);
  pen.fillStyle = '#fff4dc'; pen.beginPath(); pen.arc(kind === 1 ? 330 : 210, 190, 66, 0, 7); pen.fill();
  for (let i = 0; i < 4; i++) { pen.fillStyle = `rgba(30,24,44,${.16 + i * .17})`; pen.beginPath(); pen.moveTo(0, 700); for (let x = 0; x <= 500; x += 10) pen.lineTo(x, 380 + i * 70 + Math.sin(x * .012 * (1 + i * .3) + i * 2 + kind) * 46 + Math.sin(x * .05 + i) * 9); pen.lineTo(500, 700); pen.fill() }
};
const sign = (text, color, size = 92) => pen => { pen.clearRect(0, 0, 1024, 192); pen.font = `600 ${size}px Georgia`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = color; pen.fillText(text, 512, 100) };

export function buildRoom(materials) {
  setSeed(20261231);
  const world = new THREE.Group(), roof = new THREE.Group(), atlas = new Atlas(), k = new Kit(materials, atlas), top = new Kit(materials, atlas), pictures = [];
  const image = (draw, w, h, [x, y, z], turn, [cw, ch], more) => { const material = picture(cw, ch, draw, more), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); m.position.set(x, y, z); m.rotation.y = turn; m.renderOrder = more?.clear ? 21 : 3; world.add(m); pictures.push({ material, at: [x, y, z], turn }) };

  // floors, walls
  k.add('floorOak', block(11, .1, 8), [0, -.05, -4]); k.add('floorWalnut', block(7.6, .1, 5.7), [0, -.05, 2.85]); k.add('concrete', block(11.6, .3, 14.2), [0, -.26, -1.15]);
  k.add('carpet', round(4.6, .012, 5.2, .004), [-2.7, .006, -3.55]); k.add('carpet', round(3.1, .012, 2.9, .004), [3.35, .006, -3.7], { color: '#c9b8a8' });
  k.add('accent', block(.14, HIGH, 5.4), [5.5, HIGH / 2, -2.7]); k.add('wall', block(.14, HIGH, 2.66), [5.5, HIGH / 2, -6.7]); k.add('wall', block(7.74, HIGH, .14), [0, HIGH / 2, 5.72]);
  k.add('wall', block(1.74, HIGH, .14), [4.63, HIGH / 2, 0]); k.add('wall', block(1.74, HIGH, .14), [-4.63, HIGH / 2, 0]);
  k.add('walnut', block(.1, HIGH, 5.7), [3.82, HIGH / 2, 2.85]); for (let i = 0; i < 15; i++) if (i < 3 || i > 11) k.add('walnut', round(.03, HIGH - .2, .05, .004), [3.755, HIGH / 2, .22 + i * .38]);
  for (const [w, x, z, t] of [[11, 0, -7.92, 0], [7.5, 0, 5.63, 0], [5.6, 3.74, 2.85, 1], [7.9, 5.41, -4, 1]]) k.add('satin', block(t ? .02 : w, .09, t ? w : .02), [x, .045, z], { color: '#26272d' });

  // big windows: at the back and on the left side
  const windows = (at, turn, length, parts) => k.at(at, turn, () => {
    k.add('stone', block(length, .035, .34), [0, .3, .08]); k.add('wall', block(length, .3, .16), [0, .15, 0]);
    for (let i = 0; i <= parts; i++) k.add('black', round(.06, HIGH - .3, .12, .006), [-length / 2 + i * length / parts, .3 + (HIGH - .3) / 2, 0], { color: '#25262c' });
    for (const y of [.335, 2.42, HIGH - .04]) k.add('black', round(length, .055, .1, .006), [0, y, 0], { color: '#25262c' });
    k.add('glass', new THREE.PlaneGeometry(length, HIGH - .34), [0, .3 + (HIGH - .3) / 2, 0]);
    for (let i = 0; i < parts; i++) { const w = length / parts, x = -length / 2 + (i + .5) * w; k.add('fabric', tube(.035, w - .1), [x, HIGH - .1, .1], { turn: [0, 0, PI / 2], color: '#e9e2d6' }); const drop = random(.18, .34); k.add('fabric', block(w - .1, drop, .004), [x, HIGH - .1 - drop / 2, .135], { color: '#e9e2d6' }); k.add('steel', tube(.008, w - .1), [x, HIGH - .1 - drop, .135], { turn: [0, 0, PI / 2] }) }
  });
  windows([0, 0, -8], 0, 11, 6); windows([-5.5, 0, -4], PI / 2, 8, 5); windows([-3.8, 0, 2.85], PI / 2, 5.7, 3);
  for (const [x, z] of [[-5.5, -8], [5.5, -8], [-5.5, 0], [-3.8, 0]]) k.add('concrete', block(.34, HIGH, .34), [x, HIGH / 2, z], { color: '#d9d4cc' });

  // glass wall with an open door between the two rooms
  for (const [a, b] of [[-3.75, -.75], [.75, 3.75]]) { const w = b - a, x = (a + b) / 2, n = 3; for (let i = 0; i <= n; i++) k.add('black', round(.04, 2.6, .07, .004), [a + i * w / n, 1.3, 0], { color: '#1d1e23' }); for (const y of [.03, 1.02, 2.58]) k.add('black', round(w, .035, .07, .004), [x, y, 0], { color: '#1d1e23' }); k.add('glass', new THREE.PlaneGeometry(w, 2.56), [x, 1.3, 0]) }
  k.add('black', round(7.6, .05, .09, .004), [0, 2.6, 0], { color: '#1d1e23' }); k.add('wall', block(7.6, HIGH - 2.62, .1), [0, (HIGH + 2.62) / 2, 0]);
  k.at([.79, 0, .085], 0, () => { for (const x of [.03, 1.42]) k.add('black', round(.05, 2.52, .045, .004), [x - 0, 1.3, 0], { color: '#1d1e23' }); for (const y of [.06, 2.54]) k.add('black', round(1.42, .06, .045, .004), [.72, y, 0], { color: '#1d1e23' }); k.add('glass', new THREE.PlaneGeometry(1.36, 2.42), [.72, 1.3, 0]); for (const s of [-1, 1]) k.add('brass', round(.02, .5, .02, .008), [1.3, 1.1, s * .05]) });
  image(sign('Kitap Kulübü', '#fff6e4'), 1.9, .36, [-2.25, 1.86, .012], 0, [1024, 192], { clear: true });

  // desks
  F.desk(k, [-3.02, 0, -2.35], -PI / 2, { tidy: 0, work: 'deniz' }); F.desk(k, [-2.2, 0, -2.35], PI / 2, { tidy: 1, cloth: '#c98b3a' }); F.desk(k, [-3.02, 0, -4.15], -PI / 2, { tidy: 2 }); F.desk(k, [-2.2, 0, -4.15], PI / 2, { tidy: 4 });
  for (const z of [-2.35, -4.15]) { k.add('fabric', round(.04, .62, 1.56, .012), [-2.61, 1.1, z], { color: '#4f8286' }); k.add('black', round(.045, .02, 1.56, .004), [-2.61, 1.415, z], { color: '#1d1e23' }) }
  F.chair(k, [-3.72, 0, -2.35], PI / 2); F.chair(k, [-1.45, 0, -2.2], -PI / 2 - .35, { cloth: '#c98b3a' }); F.chair(k, [-3.78, 0, -4.25], PI / 2 + .3); F.chair(k, [-1.42, 0, -4.2], -PI / 2 + .2, { cloth: '#c98b3a' });
  F.desk(k, [3.18, 0, -3.42], PI - .22, { w: 1.9, screens: 1, tidy: 3, work: 'selin' }); F.chair(k, seats.manager.at, seats.manager.turn, { cloth: '#b5533c' });

  // rules for one person hang at the end of that person's desk, one note for each rule
  k.add('fabric', round(.76, .44, .02, .006), [-3.02, .47, -1.535], { color: '#4f8286' }); [['Renkleri palet dosyasından al', '#ffe27a'], ['Mobil görünümü de dene', '#ffb3a7'], ['İş bitince ekran görüntüsü getir', '#a9e2c8']].forEach(([t, c], i) => image(sticky(t, c), .215, .215, [-3.265 + i * .245, .475 + (i % 2) * .03, -1.5235], 0, [256, 256]));

  // the character of this office: books everywhere
  F.shelf(k, [5.25, 0, -3.6], -PI / 2, { w: 3.1, h: 2.5, rows: 6, cols: 4, back: false }); F.shelf(k, [-.35, 0, -6.6], 0, { w: 2.3, h: 1.35, rows: 3, cols: 3 }); F.smallPlant(k, [.4, 1.42, -6.6], 2); F.hanging(k, [-1.1, 1.42, -6.55], 7);
  image(board(['Önce test yaz, sonra kodu yaz.', 'Paket kurmadan önce Patrona sor.', 'Metinler sade ve Türkçe olsun.', 'Her commit tek bir iş yapsın.', 'main dalına doğrudan yazma.']), 1.8, .92, [5.415, 1.55, -1.1], -PI / 2, [1024, 512]); for (const y of [1.08, 2.02]) k.add('steel', round(.025, .025, 1.86, .005), [5.41, y, -1.1]); k.add('steel', round(.07, .012, .8, .004), [5.38, 1.065, -1.1]); for (let i = 0; i < 4; i++) k.add('satin', tube(.009, .12), [5.37, 1.085, -1.35 + i * .15], { turn: [PI / 2, 0, 0], color: ['#c9523a', '#2f6f73', '#26272d', '#3b4a8b'][i] });
  F.kitchen(k, [4.05, 0, -7.3], 0, 2.3); F.stool(k, [3.5, 0, -6.25]); F.stool(k, [4.35, 0, -6.2]);
  F.sofa(k, [-3.3, 0, -6.9], .12, 1.9, '#b98a5e'); F.lowTable(k, [-2.9, 0, -5.85], .4); k.add('rug', round(2.7, .014, 1.9, .005), [-3.1, .008, -6.2]); F.tree(k, [-4.9, 0, -7.35], 2.2); F.bigLeaf(k, [-5.0, 0, -.65], 1); F.swordPlant(k, [1.55, 0, -.42], 1); F.bigLeaf(k, [5.0, 0, -5.5], .9); F.floorLamp(k, [-4.75, 0, -5.9]);
  for (const [x, z] of [[-2.6, -1.7], [-2.6, -3.25], [-2.6, -4.8], [3.1, -3.5]]) F.globeLamp(k, [x, 2.22, z], HIGH, .14);

  // the Patron's room
  k.add('rug', round(4.4, .016, 3.5, .005), [0, .009, 2.35]); k.add('rug', round(4.1, .018, 3.2, .005), [0, .0095, 2.35], { color: '#6f7d86' }); k.add('rug', round(3.9, .02, 3, .005), [0, .01, 2.35], { color: '#f2ead9' });
  k.at([0, 0, 3.15], 0, () => {
    k.add('walnut', round(2.3, .05, 1, .012), [0, .745, 0]); k.add('leather', round(1.1, .004, .5, .002), [0, .772, .2], { color: '#a06a50' }); k.add('brass', round(2.22, .008, .92, .003), [0, .715, 0]);
    for (const s of [-1, 1]) { k.add('walnut', round(.46, .66, .86, .008), [s * .86, .375, 0]); k.add('brass', round(.47, .02, .87, .004), [s * .86, .035, 0]); for (let i = 0; i < 3; i++) { k.add('walnut', round(.42, .185, .016, .004), [s * .86, .16 + i * .2, .435], { color: '#e8dccf' }); k.add('brass', round(.12, .012, .018, .005), [s * .86, .16 + i * .2, .45]) } }
    k.add('walnut', round(1.3, .5, .03, .004), [0, .47, -.36]); for (let i = 0; i < 9; i++) k.add('walnut', round(.03, .5, .02, .004), [-.56 + i * .14, .47, -.38], { color: '#d9c8b8' });
    const y = .77; F.lamp(k, [-.95, y, -.2], .9); F.mug(k, [.52, y, .02], '#2f5a5c', .8); k.add('leather', tube(.055, .005), [.52, y + .002, .02]); F.notebook(k, [-.42, y + .004, .16], .14, '#5a3524'); F.pen(k, [-.27, y + .004, .18], .2, '#1c1c22'); F.papers(k, [.78, y, -.12], -.14, 7);
    k.add('leather', round(.24, .012, .32, .004), [.79, y + .02, -.12], { turn: [0, -.2, 0], color: '#d07b52' }); F.smallPlant(k, [-.62, y, -.33], 1.25, '#e9e2d6');
    k.at([.18, y, -.36], 0, () => { k.add('walnut', round(.36, .062, .055, .008), [0, .032, 0]); k.add('brass', round(.32, .042, .003, .001), [0, .034, -.029]); k.add('brass', round(.32, .042, .003, .001), [0, .034, .029]) });
    k.at([1.0, y, .24], -.3, () => { k.add('walnut', round(.09, .02, .09, .004), [0, .01, 0]); k.add('brass', tube(.008, .07), [0, .055, 0]); k.add('brass', ball(.035, 20), [0, .12, 0]); k.add('brass', ring(.05, .004), [0, .12, 0], { turn: [0, .6, .4] }) });
    k.at([-.98, y, .28], .5, () => { k.add('satin', round(.076, .008, .155, .004), [0, .005, 0], { color: '#1a1b20' }) });
  });
  image(sign('PATRON', '#3b2416', 118), .3, .056, [.18, .804, 3.15 - .36 + .0315], 0, [1024, 192], { clear: true });
  const bossChair = new THREE.Group(), c = new Kit(materials, atlas); F.chair(c, [0, 0, 4.25], PI, { boss: true }); world.add(bossChair);
  F.shelf(k, [3.6, 0, 2.55], -PI / 2, { w: 3.0, h: 2.6, rows: 6, cols: 4, wood: 'walnut', lit: true });
  F.sofa(k, [-2.75, 0, 1.55], PI / 2 + .1, 1.7, '#8f9ba0'); F.lowTable(k, [-1.75, 0, 1.15], .34); F.bigLeaf(k, [-3.2, 0, .5], .95); F.tree(k, [-3.2, 0, 4.9], 2.15); F.floorLamp(k, [-3.25, 0, 2.95]); F.swordPlant(k, [3.3, 0, .55], .95);
  [[-1.4, 0], [0, 1], [1.4, 2]].forEach(([x, i]) => { k.add('walnut', round(.86, 1.16, .035, .006), [x, 1.72, 5.63]); image(poster(i), .74, 1.04, [x, 1.72, 5.61], PI, [500, 700]) }); k.at([0, 0, 5.4], PI, () => { k.add('walnut', round(3.2, .6, .42, .008), [0, .4, 0]); for (let i = 0; i < 4; i++) { k.add('walnut', round(.78, .54, .016, .004), [-1.2 + i * .8, .4, .215], { color: '#e8dccf' }); k.add('brass', round(.012, .16, .02, .004), [-.88 + i * .8, .5, .228]) } F.smallPlant(k, [1.2, .7, 0], 2.2); F.bookRow(k, -1.3, -.6, .7, 0, .28) });

  // ceiling: hidden when we look from above
  top.add('wall', block(11, .1, 8), [0, HIGH + .05, -4], { color: '#fbf8f2' }); top.add('wall', block(7.7, .1, 5.8), [0, HIGH + .05, 2.85], { color: '#fbf8f2' });
  for (let i = 0; i < 26; i++) top.add('oak', block(.045, .09, 4.9), [-4.35 + i * .14, HIGH - .06, -3.4]);
  for (const [x, z, w, d] of [[1.35, -4, .09, 6.2], [4.3, -4.2, .09, 4.4]]) { top.add('black', round(w + .03, .07, d + .03, .01), [x, HIGH - .05, z], { color: '#1d1e23' }); top.add('lampOffice', block(w, .01, d), [x, HIGH - .09, z]) }
  top.add('black', block(3.5, .1, .1), [0, HIGH - .03, 1.7], { color: '#1d1e23' }); for (const [x, z, w, d] of [[0, .75, 5.6, .03], [0, 4.6, 5.6, .03], [-2.8, 2.68, .03, 3.85], [2.8, 2.68, .03, 3.85]]) top.add('lampStrip', block(w, .012, d), [x, HIGH - .012, z]);
  for (const [x, z] of [[-1.7, 1.6], [0, 1.6], [1.7, 1.6], [-1.7, 3.9], [1.7, 3.9], [.6, -6.6], [2.6, -6.9]]) { top.add('black', tube(.05, .03, .045), [x, HIGH - .012, z], { color: '#1d1e23' }); top.add('lampOffice', tube(.036, .006), [x, HIGH - .03, z]) }
  for (const [x, z] of [[2.7, -1.5], [2.7, -5.8]]) { top.add('satin', round(.5, .02, .5, .004), [x, HIGH - .008, z], { color: '#ece8e0' }); for (let i = 0; i < 7; i++) top.add('satin', block(.44, .012, .02), [x, HIGH - .024, z - .19 + i * .064], { color: '#cfcac0' }) }

  // all computer screens share four materials, and the code on two of them moves
  const screens = [codeScreen(3, '#e4683c', .012), codeScreen(11, '#2f8f8f', .008), codeScreen(23, '#c98b3a'), codeScreen(41, '#7a62c9')];
  const works = {}; k.screens.forEach((s, i) => { const work = s.work && (works[s.work] = new WorkScreen()), m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), work ? work.material : screens[i % 4]); if (work) { work.mesh = m; work.w = s.w; work.h = s.h; work.show(samples[s.work]()) } m.applyMatrix4(s.matrix); m.renderOrder = 2; world.add(m) });
  atlas.pack(); k.finish(world); top.finish(roof); c.finish(bossChair);
  return { world, roof, bossChair, atlas, pictures, screens, works };
}

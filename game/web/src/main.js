import * as THREE from 'three';
import { makeMaterials, painted, repaint } from './materials.js';
import { buildRoom, seats } from './room.js';
import { buildCity } from './city.js';
import { levels, makePicture } from './quality.js';
import { makePerson, looks } from './people.js';
import { Staff } from './visits.js';
import { push } from './walk.js';
import { exposure, haze, lightMap, night, RANGE, raw, sunWay, takeReflections } from './shade.js';
import { bake, PROBES, SIDES } from './bake.js';

const ask = new URLSearchParams(location.search), host = window.chrome?.webview, wait = ms => new Promise(r => setTimeout(r, ms));
const tell = message => host?.postMessage(message), note = text => { console.log(text); tell({ type: 'log', text }) };
addEventListener('error', e => note('ERROR ' + e.message)); addEventListener('unhandledrejection', e => note('ERROR ' + (e.reason?.stack ?? e.reason)));
for (const kind of ['warn', 'error']) { const old = console[kind]; console[kind] = (...a) => { old(...a); tell({ type: 'log', text: kind + ' ' + a.map(x => x?.message ?? x).join(' ').slice(0, 600) }) } }

const state = { view: ask.get('view') ?? 'desk', time: ask.get('time') ?? 'day', quality: ask.get('quality') ?? localStorage.quality ?? 'medium' };
const began = performance.now(), testing = ['shot', 'check', 'limits'].some(key => ask.has(key));
const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance', forceWebGL: ask.has('webgl') });
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; document.body.prepend(renderer.domElement); // our materials make the screen colors themselves
await renderer.init(); const lap = (() => { let from = performance.now(); return name => { const n = performance.now(); note(`  ${name}: ${Math.round(n - from)} ms`); from = n } })(); note(`page and renderer: ${Math.round(performance.now())} ms`);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .05, 1800);
const materials = await makeMaterials(); lap('textures'); const room = buildRoom(materials); lap('room'); const city = buildCity(); lap('city'); scene.add(room.world, room.roof, city.group);

// ---------- light ----------
const times = {
  day: { exposure: 1.5, haze: '#cfe3ee', lamps: { lampOffice: 2.4, lampWarm: 2, lampStrip: 2.2 }, power: .55, screen: 1, sun: { way: [-13, 12.5, -7.5], color: [4.6, 4.1, 3.3], soft: .035 }, sky: [2.6, 2.6, 2.7] },
  evening: { exposure: 1.5, haze: '#b98391', lamps: { lampOffice: 3, lampWarm: 3.2, lampStrip: 3 }, power: 1.15, screen: 1.1, sun: { way: [-15, 3.6, -9], color: [2.1, 1.0, .5], soft: .05 }, sky: [1.1, 1.05, 1.2] },
};
const lampKinds = { lampOffice: { color: [1, .88, .72], perMetre: .5, least: .35, down: 1.2 }, lampWarm: { color: [1, .68, .38], perMetre: 0, least: .55, down: 0 }, lampStrip: { color: [1, .7, .4], perMetre: .16, least: .012, down: 0 } };
const kept = {}, stamp = `${room.atlas.charts.length}-${room.atlas.density.toFixed(3)}`;
const useLight = (name, picture, probes) => { const t = picture instanceof ImageBitmap ? new THREE.Texture(picture) : new THREE.CanvasTexture(picture); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; kept[name] = { map: t, probes } };
/** What you see through the windows, as six small pictures. It lights the rooms. */
async function lookOutside() {
  const eye = new THREE.PerspectiveCamera(90, 1, .5, 1800), target = new THREE.RenderTarget(32, 32, { type: THREE.HalfFloatType }), out = new Float32Array(6 * 1024 * 4), only = new THREE.Scene(); only.add(city.group); raw.value = 1;
  for (const [i, [way, up]] of [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]].entries()) { eye.position.set(0, 1.5, -4); eye.up.set(...up); eye.lookAt(way[0], 1.5 + way[1], -4 + way[2]); renderer.setRenderTarget(target); renderer.render(only, eye); renderer.setRenderTarget(null); const data = await renderer.readRenderTargetPixelsAsync(target, 0, 0, 32, 32); for (let q = 0; q < 4096; q++) out[i * 4096 + q] = data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(data[q]) : data[q] }
  raw.value = 0; scene.add(city.group); target.dispose(); return out;
}
async function makeLight() {
  const jobs = {}; for (const [name, t] of Object.entries(times)) { setSky(name); const l = Math.hypot(...t.sun.way); jobs[name] = { sun: { ...t.sun, way: t.sun.way.map(v => v / l) }, sky: t.sky, outside: await lookOutside(), lamps: room.atlas.lamps.map(({ name: kind, box }) => { const s = lampKinds[kind], size = box.getSize(new THREE.Vector3()), long = Math.max(size.x, size.y, size.z); return { box, color: s.color, down: s.down, power: t.power * (long < .1 && kind === 'lampOffice' ? .8 : Math.max(s.least, long * s.perMetre)) } }) } }
  const made = await bake(room.atlas, materials, jobs, { rays: +(ask.get('rays') ?? 96), say: note }), S = room.atlas.size;
  for (const [name, { light, probes }] of Object.entries(made)) {
    const c = new OffscreenCanvas(S, S), d = new ImageData(S, S), code = v => Math.round(Math.sqrt(Math.min(1, Math.max(0, v) / RANGE)) * 255); for (let i = 0; i < S * S; i++) { for (let q = 0; q < 3; q++) d.data[i * 4 + q] = code(light[i * 4 + q]); d.data[i * 4 + 3] = 255 } c.getContext('2d').putImageData(d, 0, 0); const air = new Uint8Array(probes.length).map((_, i) => i % 4 === 3 ? probes[i] * 255 : code(probes[i])); useLight(name, c, air);
    if (ask.has('bake')) { const send = async (file, bytes) => { let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); tell({ type: 'file', name: file, data: btoa(text) }) }; await send(`light-${name}.webp`, new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 1 })).arrayBuffer())); await send(`light-${name}.bin`, air); await send('light.txt', new TextEncoder().encode(stamp)) }
  }
}
function setSky(name) { const t = times[name]; night.value = name === 'evening' ? 1 : 0; haze.value.set(t.haze); sunWay.value.set(...t.sun.way).normalize(); city.set(name) }
async function loadLight() {
  try { if (ask.has('bake') || (await (await fetch('./assets/light.txt')).text()).trim() !== stamp) throw 0; await Promise.all(Object.keys(times).map(async name => { const [p, a] = await Promise.all([fetch(`./assets/light-${name}.webp`), fetch(`./assets/light-${name}.bin`)]); useLight(name, await createImageBitmap(await p.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), new Uint8Array(await a.arrayBuffer())) })) }
  catch (e) { if (e) note('light files: ' + (e.message ?? e)); note('making the light of the room'); await makeLight() }
}
/** The light in the air at one place, from six sides. */
const air = Array.from({ length: 6 }, () => new THREE.Color());
function lightAt(x, y, z) {
  const { from, step, size } = PROBES, p = kept[state.time].probes, at = [x, y, z].map((v, i) => Math.max(0, Math.min(size[i] - 1.001, (v - from[i]) / step))), low = at.map(Math.floor); let all = 0; for (const c of air) c.setRGB(0, 0, 0);
  for (let i = 0; i < 8; i++) { const q = [i & 1, i >> 1 & 1, i >> 2], w = q.reduce((s, o, a) => s * (o ? at[a] - low[a] : 1 - at[a] + low[a]), 1), n = (((low[2] + q[2]) * size[1] + low[1] + q[1]) * size[0] + low[0] + q[0]) * 6; for (let s = 0; s < 6; s++) { const o = (n + s) * 4, k = w * (p[o + 3] / 255); if (!s) all += k; const f = v => (v / 255) ** 2 * RANGE * k; air[s].r += f(p[o]); air[s].g += f(p[o + 1]); air[s].b += f(p[o + 2]) } }
  for (const c of air) c.multiplyScalar(1 / Math.max(.05, all)); return air;
}
const bright = c => c.r * .3 + c.g * .59 + c.b * .11, tint = new THREE.Color(), way = new THREE.Vector3();
function lightPerson(p, dt) {
  const g = p.group.position, a = lightAt(g.x, 1.35, g.z), k = 1 - Math.exp(-dt * 6), { low, high, key } = p.light, middle = tint.setRGB(0, 0, 0); way.set(0, .25, 0); let top = a[0]; for (let i = 0; i < 6; i++) { middle.r += a[i].r / 6; middle.g += a[i].g / 6; middle.b += a[i].b / 6; way.addScaledVector(new THREE.Vector3(...SIDES[i]), bright(a[i])); if (bright(a[i]) > bright(top)) top = a[i] }
  const m = bright(middle), even = 1 / Math.max(.25, Math.min(1, m / .42)) ; low.value.lerp(new THREE.Color(middle.r, middle.g, middle.b).multiplyScalar(.62 * even), k); high.value.lerp(new THREE.Color(middle.r, middle.g, middle.b).multiplyScalar(.86 * even), k); const strong = Math.min(1.1, Math.max(.4, bright(top) / Math.max(.05, m) - .8)) * m * even / Math.max(.05, bright(top)); key.value.lerp(new THREE.Color(top.r, top.g, top.b).multiplyScalar(strong * .75), k); p.light.way.value.lerp(way.normalize(), k).normalize();
}
function setTime(name) {
  const t = times[name]; state.time = name; setSky(name); exposure.value = t.exposure; lightMap.value = kept[name].map; for (const [kind, v] of Object.entries(t.lamps)) materials[kind].material.userData.power.value = v; materials.signal.material.userData.power.value = 2; for (const m of room.screens) m.userData.power.value = t.screen;
  for (const { material, at, turn } of room.pictures) { const s = Math.sin(turn), c = Math.cos(turn), a = lightAt(at[0] + s * .3, at[1], at[2] + c * .3); material.userData.light.value.copy(Math.abs(s) > Math.abs(c) ? a[s > 0 ? 0 : 1] : a[c > 0 ? 4 : 5]) }
  const people = staff?.people ?? []; room.roof.visible = true; for (const p of people) p.group.visible = false; takeReflections(renderer, scene); for (const p of people) { p.group.visible = true; lightPerson(p, 9) } room.roof.visible = state.view !== 'above';
}

const views = {
  desk: { eye: [0, 1.32, 4.2], at: [0, 1.1, 0], fov: 56 }, talk: { eye: [0, 1.32, 4.2], at: [.1, 1.24, 1.9], fov: 40 }, face: { eye: [.1, 1.5, 3.02], at: [.1, 1.43, 1.95], fov: 34 }, office: { eye: [1.9, 1.62, -.75], at: [-1.9, 1.02, -4.6], fov: 60 },
  zoom: { eye: [0, 1.64, 1.9], at: [0, 1.5, 0], fov: 66 }, corner: { eye: [-4.6, 1.75, -7.2], at: [2.4, .95, -2.6], fov: 58 }, room: { eye: [2.9, 1.7, 4.9], at: [-1.6, .85, .4], fov: 58 }, above: { eye: [0, 11.8, 9.6], at: [0, 0, -1.9], fov: 46 }, walk: { eye: [0, 1.64, 1.9], at: [0, 1.5, 0], fov: 66 },
};
let picture, staff; const goal = { eye: new THREE.Vector3(), at: new THREE.Vector3() }, now = { eye: new THREE.Vector3(), at: new THREE.Vector3() };
function setView(name, jump) { state.view = name; const v = views[name]; goal.eye.set(...v.eye); goal.at.set(...v.at); if (jump) { now.eye.copy(goal.eye); now.at.copy(goal.at); camera.fov = v.fov; camera.updateProjectionMatrix() } room.roof.visible = name !== 'above'; room.bossChair.visible = name !== 'desk' }
function setQuality(name) { state.quality = name; const level = levels[name]; picture?.dispose(); resize(); picture = makePicture(renderer, scene, camera, level) }
function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(levels[state.quality].million * 1e6 / (innerWidth * innerHeight)))); renderer.setSize(innerWidth, innerHeight) }
addEventListener('resize', resize);


// ---------- your own steps ----------
let walking = false, beat = 0, jump = 0; const me = { at: new THREE.Vector3(0, 0, 1.9), eye: new THREE.Vector3(0, 1.64, 1.9), turn: 0, pitch: -.03, speed: 0, sway: 0 }, keys = new Set(), canvas = renderer.domElement;
function step(dt) {
  const f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')), r = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft')), any = f || r, fast = keys.has('ShiftLeft') || keys.has('ShiftRight'); me.speed += ((any ? fast ? 3.4 : 1.9 : 0) - me.speed) * (1 - Math.exp(-dt * 10));
  if (any) { const l = Math.hypot(f, r), s = Math.sin(me.turn), c = Math.cos(me.turn); me.dx = (-s * f + c * r) / l; me.dz = (-c * f - s * r) / l } if (me.speed > .02) { me.at.x += (me.dx ?? 0) * me.speed * dt; me.at.z += (me.dz ?? 0) * me.speed * dt; push(me.at); me.sway += dt * me.speed * 4.4 }
  me.eye.set(me.at.x, me.eye.y + (1.64 + Math.sin(me.sway * 2) * .012 * Math.min(1, me.speed) - me.eye.y) * (1 - Math.exp(-dt * 9)), me.at.z);
}
function getUp() { if (walking) return; walking = true; me.at.set(1.55, 0, 3.7); me.eye.set(camera.position.x, camera.position.y, camera.position.z); me.turn = .25; me.pitch = -.05; push(me.at); room.bossChair.visible = true; room.roof.visible = true; state.view = 'walk'; mark() }
function sitDown() { walking = false; now.eye.copy(camera.position); now.at.copy(camera.position).add(new THREE.Vector3(-Math.sin(me.turn), 0, -Math.cos(me.turn))); setView('desk'); mark() }
addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'KeyF' || zoom.on && e.code === 'Escape') return toggleZoom(); if (zoom.on) return; keys.add(e.code); if (!walking && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) getUp(); if (e.code === 'KeyE') walking ? Math.hypot(me.at.x, me.at.z - 3.6) < 2.2 && sitDown() : getUp(); if (e.code === 'Digit1' || e.code === 'Digit2') document.querySelectorAll('#card button')[+e.code.at(-1) - 1]?.click() });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); canvas.addEventListener('click', () => walking && canvas.requestPointerLock?.()); let drag = false; canvas.addEventListener('pointerdown', () => { drag = true }); addEventListener('pointerup', () => { drag = false });
addEventListener('mousemove', e => { if (walking && !zoom.on && (document.pointerLockElement === canvas || drag)) { me.turn -= e.movementX * .0021; me.pitch = Math.max(-1.35, Math.min(1.35, me.pitch - e.movementY * .0021)) } });

// ---------- the big computers: go near, press F, look closer with the mouse ----------
const hint = document.getElementById('hint'), zoom = { on: null, near: null, x: 0, y: 0, far: 1, eye: new THREE.Vector3(), at: new THREE.Vector3() }, face = new THREE.Vector3(), side = new THREE.Vector3(), rise = new THREE.Vector3(0, 1, 0);
const placeOf = work => { work.mesh.updateWorldMatrix(true, false); face.setFromMatrixColumn(work.mesh.matrixWorld, 2).normalize(); side.setFromMatrixColumn(work.mesh.matrixWorld, 0).normalize(); return zoom.at.setFromMatrixPosition(work.mesh.matrixWorld) };
function findScreen() { zoom.near = null; if (walking && !zoom.on) for (const work of Object.values(room.works)) { const p = placeOf(work), dx = p.x - me.eye.x, dz = p.z - me.eye.z, d = Math.hypot(dx, dz), front = -(dx * face.x + dz * face.z) > .1, looks = (-Math.sin(me.turn) * dx - Math.cos(me.turn) * dz) / d > .5; if (d < 2 && front && looks) zoom.near = work } const text = zoom.on ? 'Fareyle gez · Tekerlek yakınlaştırır · F kapatır' : zoom.near ? 'F · Yakınlaştır' : ''; if (hint.textContent !== text) { hint.textContent = text; hint.hidden = !text } }
function toggleZoom() { if (zoom.on) { zoom.on = null; return } if (!zoom.near) return; Object.assign(zoom, { on: zoom.near, x: 0, y: 0, far: 1 }); zoom.eye.copy(me.eye); keys.clear(); me.speed = 0 }
function lookClose(dt) { const w = zoom.on, p = placeOf(w), fit = Math.max(w.h / 2, w.w / 2 / camera.aspect) / Math.tan(camera.fov * Math.PI / 360) * 1.06, d = fit * zoom.far, reach = 1 - zoom.far; zoom.x = Math.max(-1, Math.min(1, zoom.x)); zoom.y = Math.max(-1, Math.min(1, zoom.y)); p.addScaledVector(side, zoom.x * w.w / 2 * reach).addScaledVector(rise, zoom.y * w.h / 2 * reach); zoom.eye.lerp(face.multiplyScalar(d).add(p), 1 - Math.exp(-dt * 10)); camera.position.copy(zoom.eye); camera.up.copy(rise); camera.lookAt(zoom.eye.x - (zoom.eye.x - p.x), p.y, p.z) }
addEventListener('wheel', e => { if (zoom.on) zoom.far = Math.max(.25, Math.min(1, zoom.far * Math.exp(e.deltaY * .0012))) }); addEventListener('mousemove', e => { if (zoom.on) { zoom.x += e.movementX * .003; zoom.y -= e.movementY * .003 } });

// ---------- people. This is a sample: the names and the news are made up ----------
const cardBox = document.getElementById('card');
function card(p, news) { cardBox.replaceChildren(); cardBox.hidden = !p; if (!p) return; const add = (tag, text, parent = cardBox) => { const e = document.createElement(tag); e.textContent = text; parent.append(e); return e }; add('b', `${p.name} · ${p.job}`); add('p', news.text); if (news.code) add('pre', news.code); const row = add('div', ''), since = performance.now(); news.choices.forEach((c, i) => { const b = add('button', c.label, row); b.className = c.kind; b.dataset.key = i + 1; b.onclick = () => performance.now() - since > 500 && staff.answer(p, c) }) }
staff = new Staff(card); const selin = makePerson(looks.selin), deniz = makePerson(looks.deniz); lap('people'); const spotOf = s => ({ x: s.at[0], z: s.at[2] });
staff.add(selin, { name: 'Selin', job: 'Müdür', seat: spotOf(seats.manager), turn: seats.manager.turn }); staff.add(deniz, { name: 'Deniz', job: 'Arayüz', seat: spotOf(seats.worker), turn: seats.worker.turn }); scene.add(selin.group, deniz.group);
const news = {
  done: () => staff.send(selin, { text: 'Patron, giriş sayfası bitti. Testlerin hepsi geçti, bakmak ister misin?', choices: [{ label: 'Eline sağlık', kind: 'yes' }, { label: 'Sonra bakarım', kind: 'plain' }] }),
  ask: () => staff.send(deniz, { urgent: true, text: 'Patron, devam etmek için bir paket kurmam gerekiyor. İzin verir misin?', code: 'Komut:   npm install --save-dev vitest\nKlasör:  ornek/kitap-kulubu', choices: [{ label: 'İzin ver', kind: 'yes' }, { label: 'İzin verme', kind: 'no' }] }),
};
// ---------- how many pictures in a second ----------
const rateBox = document.getElementById('rate'), meter = { since: 0, n: 0, work: 0, slow: 0, last: 0 };
function count(ms, work) { meter.n++; meter.work += work; if (meter.last) meter.slow = Math.max(meter.slow, ms - meter.last); meter.last = ms; if (ms - meter.since < 500) return; if (!rateBox.hidden) rateBox.textContent = `${Math.round(meter.n * 1000 / (ms - meter.since))} fps · en yavaş kare ${meter.slow.toFixed(1)} ms`; Object.assign(meter, { since: ms, n: 0, work: 0, slow: 0 }) }
if (ask.has('unlimited')) { rateBox.hidden = false; document.querySelector('[data-do^=limit]').setAttribute('aria-pressed', true) }

let last = 0;
function frame(ms) {
  if (!document.hasFocus() && !testing && ms / 1000 - last < 1 / 31) return; // half asleep while you use another program
  const from = performance.now();
  const t = ms / 1000, dt = Math.min(.05, t - last); last = t; const v = views[state.view], ease = 1 - Math.exp(-dt * 3.2);
  if (v) now.eye.lerp(goal.eye, ease); now.at.lerp(goal.at, ease); if (Math.abs(camera.fov - v.fov) > .01) { camera.fov += (v.fov - camera.fov) * ease; camera.updateProjectionMatrix() }
  findScreen(); for (const work of Object.values(room.works)) work.tick(dt); for (const p of staff.people) { p.group.visible = !(zoom.on && p.group.position.distanceTo(zoom.at) < 1.6); p.outline.visible = p.group.position.distanceTo(camera.position) < 4.5 }
  if (zoom.on) lookClose(dt); else if (walking) { step(dt); camera.position.copy(me.eye); camera.rotation.set(me.pitch, me.turn, 0, 'YXZ') } else { camera.position.copy(now.eye); if (state.view === 'desk' && !ask.has('shot')) { camera.position.x += Math.sin(t * .5) * .008; camera.position.y += Math.sin(t * .9) * .004 } if (state.view === 'desk') camera.up.set(0, 1, 0); camera.lookAt(now.at) }
  const boss = walking ? { x: me.at.x, z: me.at.z, eye: me.eye, seated: false } : { x: 0, z: 3.9, eye: camera.position, seated: true }; staff.update(jump || dt, boss); for (const p of staff.people) lightPerson(p, jump || dt);
  picture.draw(); count(ms, performance.now() - from);
}
window.residence = { zoom, room, staff, me, news, getUp, sitDown, state, setTime, setView, setQuality, views, renderer, scene, camera };
await loadLight(); setView(state.view, true); setTime(state.time); lap('light'); setQuality(state.quality);
if (repaint) { for (const { name, canvas } of painted) { const blob = await canvas.convertToBlob({ type: 'image/webp', quality: .9 }), bytes = new Uint8Array(await blob.arrayBuffer()); let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); tell({ type: 'file', name, data: btoa(text) }) } await wait(1500); tell({ type: 'end', ok: true }) }
for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => { const [what, value] = b.dataset.do.split(':'); ({ view: v => { walking = false; zoom.on = null; setView(v) }, time: setTime, quality: v => { localStorage.quality = v; setQuality(v) }, rate: () => { rateBox.hidden = !rateBox.hidden }, limit: () => tell({ type: 'limit' }), news: v => news[v](), walk: getUp })[what](value); mark() };
const mark = () => { for (const b of document.querySelectorAll('[data-do]')) { const [what, value] = b.dataset.do.split(':'); if (what in state) b.setAttribute('aria-pressed', state[what] === value) } }; mark();
// Nobody chose a level yet: time a few frames, and take a lighter level if this card would not reach 300 in a second.
if (!ask.has('quality') && !localStorage.quality) { const timer = new THREE.GPUTimer(renderer), all = []; for (let i = 0; i < 14; i++) { await new Promise(requestAnimationFrame); timer.begin(); picture.draw(); all.push((await timer.end())?.delta ?? 0) } const ms = all.slice(4).sort((a, b) => a - b)[5]; note(`graphics card needs ${ms.toFixed(2)} ms for one frame`); if (ms > 3) setQuality('low'); mark() }
renderer.setAnimationLoop(frame); document.body.classList.add('ready');
{ const info = (await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }))?.info; note(`graphics: ${info?.vendor} ${info?.architecture} ${info?.description}`) }
note(`ready in ${Math.round(performance.now() - began)} ms, ${renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'}`);

if (ask.has('bake')) { await wait(500); tell({ type: 'end', ok: true }) }

if (ask.has('limits')) { note(ask.has('unlimited') ? 'opened again without the limit' : 'with the limit'); await wait(1500); if (ask.has('unlimited')) { note(rateBox.textContent); tell({ type: 'end', ok: true }) } else document.querySelector('[data-do^=limit]').click() }
if (ask.has('check')) { const { check } = await import('./check.js'); const ok = await check({ staff, me, news, state, zoom, room, step, keys, frame, renderer, walking: () => walking }, note); await wait(300); tell({ type: 'end', ok }) }

// Development only: take pictures and measure, then close.
if (ask.has('shot')) {
  const triangles = g => { let n = 0; g.traverse(o => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 }); return n }; note(`triangles: room ${triangles(room.world) + triangles(room.roof)}, town ${triangles(city.group)}, people ${staff.people.map(p => triangles(p.group)).join(' + ')}`);
  const frames = n => new Promise(done => { const step = () => n-- ? requestAnimationFrame(step) : done(); step() }); await frames(30);
  for (const item of ask.get('shot').split(',')) {
    const [view, time, quality, act] = item.split('.'); if (quality !== state.quality) setQuality(quality); if (time !== state.time) setTime(time); walking = false; zoom.on = null; setView(view, true); if (view === 'zoom') { getUp(); const p = placeOf(room.works.deniz); me.at.set(p.x + face.x * 1.2, 0, p.z + 1.1); me.turn = Math.atan2(me.at.x - p.x, me.at.z - p.z); me.eye.set(me.at.x, 1.64, me.at.z); await wait(9000); if (act !== 'near') { zoom.near = room.works.deniz; toggleZoom() } await wait(500) } if (view === 'walk') { getUp(); me.at.set(0, 0, -.9); me.turn = .35 } await frames(12); if (act in { done: 1, ask: 1, both: 1 }) { news[act === 'both' ? 'done' : act](); if (act === 'both') news.ask(); jump = .05; for (let i = 0; i < 700 && !staff.talking; i++) await frames(1); jump = 0; await frames(25) } mark(); await frames(12);
    const works = [], gpu = [], gaps = [], timer = new THREE.GPUTimer(renderer); let seen = 0; await new Promise(done => { let start = 0; const step = t => { start ||= t; if (seen) gaps.push(t - seen); seen = t; if (t - start < 1500) requestAnimationFrame(step); else done() }; requestAnimationFrame(step) });
    for (let i = 0; i < 12; i++) { await frames(1); timer.begin(); const a = performance.now(); picture.draw(); works.push(performance.now() - a); gpu.push((await timer.end())?.delta ?? 0) } const mid = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0, fps = 1000 * gaps.length / gaps.reduce((a, b) => a + b, 0);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()); note(`${item}: ${fps.toFixed(0)} fps, slowest 1% ${(gaps.sort((a, b) => b - a)[gaps.length / 100 | 0]).toFixed(1)} ms, graphics card ${mid(gpu).toFixed(2)} ms, script ${mid(works).toFixed(2)} ms, ${size.x}x${size.y}, ${renderer.info.render.triangles} triangles, ${renderer.info.render.drawCalls} draws`);
    if (!ask.has('nopic')) { const heard = new Promise(done => host?.addEventListener('message', done, { once: true })); tell({ type: 'shot', name: item }); await Promise.race([heard, wait(12000)]) }
  }
  tell({ type: 'end', ok: true });
}

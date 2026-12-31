import * as THREE from 'three';
import { makeMaterials, painted, repaint } from './materials.js';
import { buildRoom, seats } from './room.js';
import { buildCity } from './city.js';
import { levels, makePicture } from './quality.js';
import { makePerson } from './people.js';
import { lookOf, sample } from './looks.js';
import { Maker } from './maker.js';
import { samples } from './work.js';
import { Staff } from './visits.js';
import { push } from './walk.js';
import { exposure, haze, lightMap, night, RANGE, raw, sunWay, takeReflections } from './shade.js';
import { bake, PROBES, SIDES } from './bake.js';

const ask = new URLSearchParams(location.search), host = window.chrome?.webview, wait = ms => new Promise(r => setTimeout(r, ms));
const tell = message => host?.postMessage(message), note = text => { console.log(text); tell({ type: 'log', text }) };
addEventListener('error', e => note('ERROR ' + e.message)); addEventListener('unhandledrejection', e => note('ERROR ' + (e.reason?.stack ?? e.reason)));
for (const kind of ['warn', 'error']) { const old = console[kind]; console[kind] = (...a) => { old(...a); tell({ type: 'log', text: kind + ' ' + a.map(x => x?.message ?? x).join(' ').slice(0, 600) }) } }

const state = { view: ask.get('view') ?? 'desk', time: ask.get('time') ?? 'day', quality: ask.get('quality') ?? localStorage.quality ?? 'medium' };
const began = performance.now(), testing = ['shot', 'check', 'limits', 'lock', 'bake'].some(key => ask.has(key));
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
  const people = [...staff?.people ?? [], ...preview ? [preview] : []]; room.roof.visible = true; for (const p of people) p.group.visible = false; takeReflections(renderer, scene); for (const p of people) { p.group.visible = true; lightPerson(p, 9) } room.roof.visible = state.view !== 'above';
}

const views = {
  desk: { eye: [0, 1.32, 4.2], at: [0, 1.1, 0], fov: 56 }, talk: { eye: [0, 1.32, 4.2], at: [.1, 1.24, 1.9], fov: 40 }, face: { eye: [.1, 1.5, 3.02], at: [.1, 1.43, 1.95], fov: 34 }, office: { eye: [1.9, 1.62, -.75], at: [-1.9, 1.02, -4.6], fov: 60 },
  studio: { eye: [.3, 1.3, -.5], at: [.3, .93, -3.5], fov: 45 }, zoom: { eye: [0, 1.64, 1.9], at: [0, 1.5, 0], fov: 66 }, corner: { eye: [-4.6, 1.75, -7.2], at: [2.4, .95, -2.6], fov: 58 }, room: { eye: [2.9, 1.7, 4.9], at: [-1.6, .85, .4], fov: 58 }, above: { eye: [0, 11.8, 9.6], at: [0, 0, -1.9], fov: 46 }, walk: { eye: [0, 1.64, 1.9], at: [0, 1.5, 0], fov: 66 },
};
let picture, staff, preview; const goal = { eye: new THREE.Vector3(), at: new THREE.Vector3() }, now = { eye: new THREE.Vector3(), at: new THREE.Vector3() };
function setView(name, jump) { state.view = name; const v = views[name]; goal.eye.set(...v.eye); goal.at.set(...v.at); if (jump) { now.eye.copy(goal.eye); now.at.copy(goal.at); camera.fov = v.fov; camera.updateProjectionMatrix() } room.roof.visible = name !== 'above'; room.bossChair.visible = name !== 'desk' }
function setQuality(name) { state.quality = name; const level = levels[name]; picture?.dispose(); resize(); picture = makePicture(renderer, scene, camera, level) }
function resize() { camera.aspect = innerWidth / innerHeight; aside(); renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(levels[state.quality].million * 1e6 / (innerWidth * innerHeight)))); renderer.setSize(innerWidth, innerHeight) }
addEventListener('resize', resize);
/** While the questions are open, the middle of the picture moves to the free part of the window. */
function aside() { const w = maker?.open ? Math.min(430, innerWidth / 2) : 0; if (w) camera.setViewOffset(innerWidth, innerHeight, w / 2, 0, innerWidth, innerHeight); else camera.clearViewOffset(); camera.updateProjectionMatrix() }


// ---------- your own steps ----------
let walking = false, jump = 0, tall = 1.64, maker; const me = { at: new THREE.Vector3(0, 0, 1.9), eye: new THREE.Vector3(0, 1.64, 1.9), turn: 0, pitch: -.03, speed: 0, sway: 0 }, keys = new Set(), canvas = renderer.domElement;
function step(dt) {
  const f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')), r = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft')), any = f || r, fast = keys.has('ShiftLeft') || keys.has('ShiftRight'); me.speed += ((any ? fast ? 3.4 : 1.9 : 0) - me.speed) * (1 - Math.exp(-dt * 10));
  if (any) { const l = Math.hypot(f, r), s = Math.sin(me.turn), c = Math.cos(me.turn); me.dx = (-s * f + c * r) / l; me.dz = (-c * f - s * r) / l } if (me.speed > .02) { me.at.x += (me.dx ?? 0) * me.speed * dt; me.at.z += (me.dz ?? 0) * me.speed * dt; push(me.at); me.sway += dt * me.speed * 4.4 }
  me.eye.set(me.at.x, me.eye.y + (tall + Math.sin(me.sway * 2) * .012 * Math.min(1, me.speed) - me.eye.y) * (1 - Math.exp(-dt * 9)), me.at.z);
}
function getUp() { if (walking) return; walking = true; me.at.set(1.55, 0, 3.7); me.eye.set(camera.position.x, camera.position.y, camera.position.z); me.turn = .25; me.pitch = -.05; push(me.at); room.bossChair.visible = true; room.roof.visible = true; state.view = 'walk'; mark(); holdMouse() }
function sitDown() { walking = false; freeMouse(); now.eye.copy(camera.position); now.at.copy(camera.position).add(new THREE.Vector3(-Math.sin(me.turn), 0, -Math.cos(me.turn))); setView('desk'); mark() }
/** The mouse turns your head, with no button pressed. Escape gives the mouse back, a click takes it again. */
function holdMouse() { if (walking && !zoom.on && !maker.open && document.pointerLockElement !== canvas) try { canvas.requestPointerLock()?.catch?.(() => {}) } catch { /* the next click tries again */ } }
function freeMouse() { if (document.pointerLockElement) document.exitPointerLock() }
addEventListener('keydown', e => {
  if (e.repeat || e.target.closest?.('input, textarea')) return; if (e.code === 'Digit1' || e.code === 'Digit2') return document.querySelectorAll('#card button')[+e.code.at(-1) - 1]?.click();
  if (maker.open || busy) return; if (e.code === 'KeyF' || zoom.on && e.code === 'Escape') return toggleZoom(); if (zoom.on) { if (e.code === 'ArrowDown') zoom.on.scroll(3); if (e.code === 'ArrowUp') zoom.on.scroll(-3); return }
  keys.add(e.code); if (!walking && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) getUp(); if (e.code === 'KeyE') walking ? Math.hypot(me.at.x, me.at.z - 3.6) < 2.2 && sitDown() : getUp();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); let drag = false; canvas.addEventListener('pointerdown', () => { drag = true }); addEventListener('pointerup', () => { drag = false }); canvas.addEventListener('click', () => { if (zoom.on) { const i = tabUnderMouse(); if (i >= 0) zoom.on.open(i) } else holdMouse() });
addEventListener('mousemove', e => {
  const dx = Math.max(-150, Math.min(150, e.movementX)), dy = Math.max(-150, Math.min(150, e.movementY)); // Windows sometimes reports one very big step
  if (preview && drag) spin += dx * .01; else if (zoom.on) { zoom.x = e.clientX / innerWidth * 2 - 1; zoom.y = 1 - e.clientY / innerHeight * 2; document.body.classList.toggle('hand', tabUnderMouse() >= 0) }
  else if (walking && (document.pointerLockElement === canvas || drag)) { me.turn -= dx * .0021; me.pitch = Math.max(-1.35, Math.min(1.35, me.pitch - dy * .0021)) }
});

// ---------- the big computers: go near, press F, look closer with the mouse ----------
const hint = document.getElementById('hint'), zoom = { on: null, near: null, x: 0, y: 0, far: 1, eye: new THREE.Vector3(), at: new THREE.Vector3() }, face = new THREE.Vector3(), side = new THREE.Vector3(), rise = new THREE.Vector3(0, 1, 0);
const placeOf = work => { work.mesh.updateWorldMatrix(true, false); face.setFromMatrixColumn(work.mesh.matrixWorld, 2).normalize(); side.setFromMatrixColumn(work.mesh.matrixWorld, 0).normalize(); return zoom.at.setFromMatrixPosition(work.mesh.matrixWorld) };
function findScreen() { zoom.near = null; if (walking && !zoom.on) for (const work of Object.values(room.works)) { if (!work.pages.length) continue; const p = placeOf(work), dx = p.x - me.eye.x, dz = p.z - me.eye.z, d = Math.hypot(dx, dz), front = -(dx * face.x + dz * face.z) > .1, looks = (-Math.sin(me.turn) * dx - Math.cos(me.turn) * dz) / d > .5; if (d < 2 && front && looks) zoom.near = work } const text = zoom.on ? `${zoom.on.pages.length > 1 ? 'Sekmeye tıkla · ' : ''}${zoom.on.long ? 'Tekerlek kaydırır · Ctrl + tekerlek yakınlaştırır' : 'Tekerlek yakınlaştırır'} · F kapatır` : zoom.near ? 'F · Yakınlaştır' : walking && !testing && !document.pointerLockElement ? 'Etrafa bakmak için tıkla' : ''; if (hint.textContent !== text) { hint.textContent = text; hint.hidden = !text } }
function toggleZoom() { if (zoom.on) { zoom.on.leave(); zoom.on = null; document.body.classList.remove('close', 'hand'); holdMouse(); return } if (!zoom.near) return; Object.assign(zoom, { on: zoom.near, x: 0, y: 0, far: 1 }); zoom.eye.copy(me.eye); keys.clear(); me.speed = 0; freeMouse(); document.body.classList.add('close') }
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); function tabUnderMouse() { ray.setFromCamera(mouse.set(zoom.x, zoom.y), camera); const hit = ray.intersectObject(zoom.on.mesh)[0]; return hit ? zoom.on.tabAt(hit.uv.x, hit.uv.y) : -1 }
function lookClose(dt) { const w = zoom.on, p = placeOf(w), fit = Math.max(w.h / 2, w.w / 2 / camera.aspect) / Math.tan(camera.fov * Math.PI / 360) * 1.06, d = fit * zoom.far, reach = 1 - zoom.far; zoom.x = Math.max(-1, Math.min(1, zoom.x)); zoom.y = Math.max(-1, Math.min(1, zoom.y)); p.addScaledVector(side, zoom.x * w.w / 2 * reach).addScaledVector(rise, zoom.y * w.h / 2 * reach); zoom.eye.lerp(face.multiplyScalar(d).add(p), 1 - Math.exp(-dt * 10)); camera.position.copy(zoom.eye); camera.up.copy(rise); camera.lookAt(p.x, p.y, p.z) }
addEventListener('wheel', e => { if (!zoom.on) return; e.preventDefault(); if (zoom.on.long && !e.ctrlKey) zoom.on.scroll(Math.sign(e.deltaY) * 3); else zoom.far = Math.max(.25, Math.min(1, zoom.far * Math.exp(e.deltaY * .0012))) }, { passive: false });

// ---------- people. This is a sample: the names and the news are made up ----------
const cardBox = document.getElementById('card');
function card(p, news) { cardBox.replaceChildren(); cardBox.hidden = !p; if (!p) return; const add = (tag, text, parent = cardBox) => { const e = document.createElement(tag); e.textContent = text; parent.append(e); return e }; add('b', `${p.name} · ${p.job}`); add('p', news.text); if (news.code) add('pre', news.code); const row = add('div', ''), since = performance.now(); news.choices.forEach((c, i) => { const b = add('button', c.label, row); b.className = c.kind; b.dataset.key = i + 1; b.onclick = () => performance.now() - since > 500 && staff.answer(p, c) }) }
staff = new Staff(card); const spotOf = s => ({ x: s.at[0], z: s.at[2] });
const news = {
  done: () => { const p = staff.people.find(p => p.record.role === 'manager'); return !!p && staff.send(p, { text: 'Patron, giriş sayfası bitti. Testlerin hepsi geçti, bakmak ister misin?', choices: [{ label: 'Eline sağlık', kind: 'yes' }, { label: 'Sonra bakarım', kind: 'plain' }] }) },
  ask: () => { const p = staff.people.find(p => p.record.role === 'worker'); return !!p && staff.send(p, { urgent: true, text: 'Patron, devam etmek için bir paket kurmam gerekiyor. İzin verir misin?', code: 'Komut:   npm install --save-dev vitest\nKlasör:  ornek/kitap-kulubu', choices: [{ label: 'İzin ver', kind: 'yes' }, { label: 'İzin verme', kind: 'no' }] }) },
};

// ---------- the team: who works here, and how they look. The answers stay on this computer ----------
const real = !testing || ask.has('first'), team = { version: 1, people: [] }, STUDIO = { x: .3, z: -3.5 }; let spin = 0, busy = false;
const keepTeam = () => { if (!real) return; const data = JSON.stringify(team); host ? tell({ type: 'save', data }) : localStorage.team = data }, bossOf = () => team.people.find(p => p.role === 'patron');
async function readTeam() { if (!real) return Object.assign(team, { people: [{ id: 'a', role: 'patron', answers: sample.patron, active: true }, { id: 'b', role: 'manager', answers: sample.manager, active: true }, { id: 'c', role: 'worker', seat: 0, answers: sample.worker, active: true }] }); const found = host ? await fetch('./data/team.json').then(r => r.ok ? r.json() : null) : JSON.parse(localStorage.team ?? 'null'); if (found?.people) team.people = found.people }
const freeSeat = () => [0, 1, 2, 3].find(i => !team.people.some(p => p.active && p.role === 'worker' && p.seat === i)), screenOf = r => r.role === 'manager' ? 'manager' : 'w' + (r.seat + 1), bossSize = () => { tall = (bossOf()?.answers.height ?? 175) / 100 * .937 };
/** A person starts to work. With `walk` they go to the desk from the place where they were drawn. */
function hire(record, person = makePerson(lookOf(record.answers)), walk) {
  const seat = record.role === 'manager' ? seats.manager : seats.workers[record.seat], { name, job } = record.answers; staff.add(person, { name, job, seat: spotOf(seat), turn: seat.turn }); person.record = record; if (!person.group.parent) scene.add(person.group); const work = room.works[screenOf(record)]; if (!work.pages.length) work.show(samples[screenOf(record)]());
  if (walk) { person.group.position.set(STUDIO.x, 0, STUDIO.z); person.turn = person.group.rotation.y; person.pose = 'stand'; staff.goToDesk(person) } if (kept[state.time]) lightPerson(person, 9); return person;
}
const personOf = record => staff.people.find(p => p.record === record), drop = person => { if (person) { staff.remove(person); person.dispose() } };
/** A small picture of the face, for the list. */
async function portrait(person, record) {
  const S = 128, target = new THREE.RenderTarget(S, S, { samples: 4 }), eye = new THREE.PerspectiveCamera(24, 1, .1, 60), { x, z } = person.group.position, high = person.bones.head.getWorldPosition(new THREE.Vector3()).y + .07, turn = person.group.rotation.y; person.group.rotation.y = 0; eye.position.set(x + .12, high + .02, z + 1.05); eye.lookAt(x, high, z);
  renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(null); person.group.rotation.y = turn; const data = await renderer.readRenderTargetPixelsAsync(target, 0, 0, S, S); target.dispose(); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, S * S * 4), S, S), 0, 0); record.picture = c.toDataURL('image/webp', .85); keepTeam();
}
maker = new Maker(document.getElementById('maker'), {
  draw(answers) { const from = performance.now(), old = preview; preview = makePerson(lookOf(answers)); preview.group.position.set(STUDIO.x, 0, STUDIO.z); preview.pose = 'stand'; if (old) { preview.time = old.time; preview.blink = old.blink; old.dispose() } scene.add(preview.group); lightPerson(preview, 9); drawing = performance.now() - from },
  save(role, answers, id) {
    const old = team.people.find(p => p.id === id), record = old ?? { id: crypto.randomUUID(), role, active: true }; record.answers = answers; if (!old) { if (role === 'worker') record.seat = freeSeat(); team.people.push(record) } preview.update(0, null); portrait(preview, record).catch(e => note('ERROR picture ' + e.message)); keepTeam(); const person = preview; preview = null;
    if (role === 'patron') { setTimeout(() => person.dispose(), 50); bossSize() } else { const before = personOf(record), open = before && ['come', 'arrive', 'talk'].includes(before.state) ? before.news : null; drop(before); hire(record, person, true).next = open } return record;
  },
  stop() { preview?.dispose(); preview = null; aside() },
}); let drawing = 0;
const pause = s => new Promise(done => { rest = { left: s, done } }); let rest = null, follow = null; // counts with the clock of the game
const studio = () => { walking = false; zoom.on = null; keys.clear(); freeMouse(); if (state.view !== 'studio') setView('studio'); spin = 0; document.body.classList.add('busy'); aside() }, used = () => team.people.map(p => p.answers.name);
const question = o => new Promise(done => { maker.ask({ ...o, used: used(), saved: record => { maker.close(); done(record) }, cancel: o.optional && (() => done(null)) }); studio() });
/** You see the new person walk to the desk and sit down. */
async function watch(record) { const p = personOf(record); if (!p) return pause(.4); follow = p; for (let i = 0; i < 24 && p.state !== 'seat'; i++) await pause(.4); await pause(.9); follow = null; goal.at.set(...views.studio.at) }
async function firstDay() { busy = true; for (const [i, role] of ['patron', 'manager', 'worker'].entries()) if (!team.people.some(p => p.role === role && p.active)) await watch(await question({ role, step: `${i + 1} / 3` })); busy = false; openTeam() }
function openTeam() {
  const again = async work => { busy = true; await work(); busy = false; openTeam() };
  maker.team({ people: team.people, free: freeSeat() !== undefined, close: () => { maker.close(); document.body.classList.remove('busy'); setView('desk'); mark() },
    edit: record => again(async () => { const p = personOf(record); if (p) p.away = true; const done = await question({ role: record.role, id: record.id, answers: record.answers, optional: true }); if (done) await watch(done); else if (p) p.away = false }),
    add: () => again(async () => { const done = await question({ role: 'worker', optional: true }); if (done) await watch(done) }),
    remove: record => { drop(personOf(record)); room.works[screenOf(record)].show([]); record.active = false; delete record.seat; keepTeam(); openTeam() },
    back: record => again(async () => { maker.close(); record.active = true; record.seat = freeSeat(); keepTeam(); hire(record, undefined, true); await watch(record) }),
    forget: record => { team.people = team.people.filter(p => p !== record); keepTeam(); openTeam() } }); studio();
}
await readTeam(); for (const record of team.people) if (record.active && record.role !== 'patron') hire(record); bossSize(); lap('people');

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
  findScreen(); for (const work of Object.values(room.works)) work.tick(dt); for (const p of staff.people) { p.group.visible = !p.away && !(zoom.on && p.group.position.distanceTo(zoom.at) < 1.6); p.outline.visible = p.group.position.distanceTo(camera.position) < 4.5 }
  if (rest && (rest.left -= jump || dt) <= 0) { const { done } = rest; rest = null; done() } if (follow) goal.at.set(follow.group.position.x, .9, follow.group.position.z); if (preview) { preview.group.rotation.y = spin; preview.update(dt, camera.position); lightPerson(preview, dt) }
  if (zoom.on) lookClose(dt); else if (walking) { step(dt); camera.position.copy(me.eye); camera.rotation.set(me.pitch, me.turn, 0, 'YXZ') } else { camera.position.copy(now.eye); if (state.view === 'desk' && !ask.has('shot')) { camera.position.x += Math.sin(t * .5) * .008; camera.position.y += Math.sin(t * .9) * .004 } if (state.view === 'desk') camera.up.set(0, 1, 0); camera.lookAt(now.at) }
  const boss = walking ? { x: me.at.x, z: me.at.z, eye: me.eye, seated: false } : { x: 0, z: 3.9, eye: camera.position, seated: true }; staff.update(jump || dt, boss); for (const p of staff.people) lightPerson(p, jump || dt);
  picture.draw(); count(ms, performance.now() - from);
}
window.residence = { team, maker, zoom, room, staff, me, news, getUp, sitDown, state, setTime, setView, setQuality, views, renderer, scene, camera };
await loadLight(); setView(state.view, true); setTime(state.time); lap('light'); setQuality(state.quality);
if (repaint) { for (const { name, canvas } of painted) { const blob = await canvas.convertToBlob({ type: 'image/webp', quality: .9 }), bytes = new Uint8Array(await blob.arrayBuffer()); let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); tell({ type: 'file', name, data: btoa(text) }) } await wait(1500); tell({ type: 'end', ok: true }) }
for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => { const [what, value] = b.dataset.do.split(':'); ({ view: v => { walking = false; freeMouse(); setView(v) }, team: openTeam, time: setTime, quality: v => { localStorage.quality = v; setQuality(v) }, rate: () => { rateBox.hidden = !rateBox.hidden }, limit: () => tell({ type: 'limit' }), news: v => news[v](), walk: getUp })[what](value); mark() };
const mark = () => { for (const b of document.querySelectorAll('[data-do]')) { const [what, value] = b.dataset.do.split(':'); if (what in state) b.setAttribute('aria-pressed', state[what] === value) } }; mark();
// Nobody chose a level yet: time a few frames, and take a lighter level if this card would not reach 300 in a second.
if (!ask.has('quality') && !localStorage.quality) { const timer = new THREE.GPUTimer(renderer), all = []; for (let i = 0; i < 14; i++) { await new Promise(requestAnimationFrame); timer.begin(); picture.draw(); all.push((await timer.end())?.delta ?? 0) } const ms = all.slice(4).sort((a, b) => a - b)[5]; note(`graphics card needs ${ms.toFixed(2)} ms for one frame`); if (ms > 3) setQuality('low'); mark() }
renderer.setAnimationLoop(frame); if (real && !['patron', 'manager', 'worker'].every(role => team.people.some(p => p.role === role && p.active))) firstDay(); document.body.classList.add('ready');
{ const info = (await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }))?.info; note(`graphics: ${info?.vendor} ${info?.architecture} ${info?.description}`) }
note(`ready in ${Math.round(performance.now() - began)} ms, ${renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'}`);

if (ask.has('bake')) { await wait(500); tell({ type: 'end', ok: true }) }

if (ask.has('lock')) { getUp(); await wait(300); const tryIt = async name => { try { await canvas.requestPointerLock(); await wait(200); note(name + ': ' + (document.pointerLockElement === canvas)) } catch (e) { note(name + ': ' + e.name + ' ' + e.message) } }; note('focus ' + document.hasFocus()); await tryIt('plain'); host.postMessage({ type: 'front' }); await wait(700); note('focus ' + document.hasFocus()); for (const type of ['mousePressed', 'mouseReleased']) tell({ type: 'input', method: 'Input.dispatchMouseEvent', data: { type, x: 500, y: 500, button: 'left', clickCount: 1 } }); await wait(500); note('after a click: ' + (document.pointerLockElement === canvas)); const before = me.turn; for (let i = 1; i < 6; i++) { tell({ type: 'input', method: 'Input.dispatchMouseEvent', data: { type: 'mouseMoved', x: 500 + i * 30, y: 500, button: 'none' } }); await wait(40) } await wait(150); note('turned without a button: ' + (before - me.turn).toFixed(2)); tell({ type: 'end', ok: true }) }
if (ask.has('limits')) { note(ask.has('unlimited') ? 'opened again without the limit' : 'with the limit'); await wait(1500); if (ask.has('unlimited')) { note(rateBox.textContent); tell({ type: 'end', ok: true }) } else document.querySelector('[data-do^=limit]').click() }
if (ask.has('check')) { const { check } = await import('./check.js'); const ok = await check({ staff, me, news, state, zoom, room, step, keys, frame, renderer, camera, canvas, tell, team, maker, openTeam, walking: () => walking, drawing: () => drawing, preview: () => preview }, note); await wait(300); tell({ type: 'end', ok }) }

// Development only: take pictures and measure, then close.
if (ask.has('shot')) {
  const cast = [['kadin', 158, 48, 'kut', 'siyah', 'acik', 'kazak', 'bordo'], ['kadin', 170, 84, 'uzun', 'kumral', 'bugday', 'gomlek', 'mavi', 'yok', 1], ['kadin', 164, 60, 'basortusu', 'koyu', 'bugday', 'ceket', 'yesil'], ['kadin', 175, 63, 'atkuyrugu', 'sari', 'acik', 'gomlek', 'krem'], ['kadin', 160, 58, 'kivircik', 'kizil', 'acik', 'kazak', 'yesil', 'yok', 1], ['kadin', 167, 70, 'topuz', 'kir', 'bugday', 'ceket', 'gri'], ['kadin', 152, 95, 'kisa', 'koyu', 'esmer', 'kazak', 'hardal'], ['erkek', 192, 75, 'kisa', 'siyah', 'bugday', 'ceket', 'lacivert', 'kirli'], ['erkek', 178, 118, 'cokkisa', 'koyu', 'esmer', 'gomlek', 'gri', 'sakal', 1], ['erkek', 168, 62, 'kivircik', 'kahve', 'koyu', 'kazak', 'krem'], ['erkek', 183, 88, 'kel', 'kumral', 'acik', 'gomlek', 'siyah', 'sakal'], ['erkek', 173, 80, 'kisa', 'kir', 'acik', 'ceket', 'gri', 'biyik', 1], ['erkek', 200, 140, 'kisa', 'kizil', 'acik', 'kazak', 'mavi', 'sakal'], ['erkek', 160, 52, 'kisa', 'sari', 'acik', 'gomlek', 'yesil']].map(([gender, height, weight, hair, hairColor, skin, outfit, color, beard = 'yok', glasses], i) => ({ gender, height, weight, hair, hairColor, skin, outfit, color, beard, glasses: !!glasses, seed: i + 3 }));
  const triangles = g => { let n = 0; g.traverse(o => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 }); return n }; note(`triangles: room ${triangles(room.world) + triangles(room.roof)}, town ${triangles(city.group)}, people ${staff.people.map(p => triangles(p.group)).join(' + ')}`);
  const frames = n => new Promise(done => { const step = () => n-- ? requestAnimationFrame(step) : done(); step() }); await frames(30);
  for (const item of ask.get('shot').split(',')) {
    const [view, time, quality, act] = item.split('.'); if (quality !== state.quality) setQuality(quality); if (time !== state.time) setTime(time); walking = false; zoom.on = null; setView(view, true); if (view === 'zoom') { getUp(); const p = placeOf(room.works.w1); me.at.set(p.x + face.x * 1.2, 0, p.z + 1.1); me.turn = Math.atan2(me.at.x - p.x, me.at.z - p.z); me.eye.set(me.at.x, 1.64, me.at.z); await wait(9000); if (act !== 'near') { zoom.near = room.works.w1; toggleZoom() } await wait(500) } if (act === 'cast' || act === 'cast2') { for (const p of staff.people) p.away = true; const all = act === 'cast' ? cast.slice(0, 7) : cast.slice(7); for (const [i, a] of all.entries()) { const p = makePerson(lookOf(a)); p.group.position.set(-1.75 + i * .7, 0, -3.5); p.pose = 'stand'; p.seat = { x: 0, z: 0 }; p.state = 'seat'; p.turn = 0; p.record = {}; staff.people.push(p); scene.add(p.group); lightPerson(p, 9) } } if (act === 'team') openTeam(); if (view === 'walk') { getUp(); me.at.set(0, 0, -.9); me.turn = .35 } await frames(12); if (act in { done: 1, ask: 1, both: 1 }) { news[act === 'both' ? 'done' : act](); if (act === 'both') news.ask(); jump = .05; for (let i = 0; i < 700 && !staff.talking; i++) await frames(1); jump = 0; await frames(25) } mark(); await frames(12);
    const works = [], gpu = [], gaps = [], timer = new THREE.GPUTimer(renderer); let seen = 0; await new Promise(done => { let start = 0; const step = t => { start ||= t; if (seen) gaps.push(t - seen); seen = t; if (t - start < 1500) requestAnimationFrame(step); else done() }; requestAnimationFrame(step) });
    for (let i = 0; i < 12; i++) { await frames(1); timer.begin(); const a = performance.now(); picture.draw(); works.push(performance.now() - a); gpu.push((await timer.end())?.delta ?? 0) } const mid = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0, fps = 1000 * gaps.length / gaps.reduce((a, b) => a + b, 0);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()); note(`${item}: ${fps.toFixed(0)} fps, slowest 1% ${(gaps.sort((a, b) => b - a)[gaps.length / 100 | 0]).toFixed(1)} ms, graphics card ${mid(gpu).toFixed(2)} ms, script ${mid(works).toFixed(2)} ms, ${size.x}x${size.y}, ${renderer.info.render.triangles} triangles, ${renderer.info.render.drawCalls} draws`);
    if (!ask.has('nopic')) { const heard = new Promise(done => host?.addEventListener('message', done, { once: true })); tell({ type: 'shot', name: item }); await Promise.race([heard, wait(12000)]) }
  }
  tell({ type: 'end', ok: true });
}

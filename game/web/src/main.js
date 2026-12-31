import * as THREE from 'three';
import { makeMaterials, painted, repaint } from './materials.js';
import { buildCity } from './city.js';
import { levels, makePicture } from './quality.js';
import { Light, STREET } from './light.js';
import { useGround } from './walk.js';
import { Online } from './online.js';
import { Residence } from './residence.js';
import { clockAt, EUROPE, here, mixAt } from './sun.js';
import { Team } from './team.js';
import { Crew, STUDIO } from './crew.js';
import { You } from './you.js';
import { Mirror } from './mirror.js';
import { Gadgets } from './gadgets.js';
import { Decor } from './things.js';
import { Sound } from './sound.js';
import { Tea } from './tea.js';
import { Flight } from './fly.js';
import { lang, speak, T } from './words.js';

const ask = new URLSearchParams(location.search), host = window.chrome?.webview, wait = ms => new Promise(r => setTimeout(r, ms));
const testing = ['shot', 'check', 'limits', 'lock', 'bake'].some(key => ask.has(key));
const tell = message => host?.postMessage(message), note = text => { console.log(text); tell({ type: 'log', text }) };
const broke = text => { note('ERROR ' + text); if (testing) setTimeout(() => tell({ type: 'end', ok: false }), 800) };
addEventListener('error', e => broke(e.error?.stack ?? e.message)); addEventListener('unhandledrejection', e => broke(e.reason?.stack ?? e.reason));
for (const kind of ['warn', 'error']) { const old = console[kind]; console[kind] = (...a) => { old(...a); tell({ type: 'log', text: kind + ' ' + a.map(x => x?.message ?? x).join(' ').slice(0, 600) }) } }
const send = (type, name, bytes) => tell({ type, name, data: bytes.toBase64?.() ?? btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')) });

const state = { lang, view: ask.get('view') ?? 'desk', time: ask.get('time') ?? (testing ? 'day' : 'real'), quality: ask.get('quality') ?? localStorage.quality ?? 'medium', outside: ask.has('bake') ? 'city' : ask.get('outside') ?? localStorage.outside ?? 'city' }; // the light files are always made with the first town
const began = performance.now(); document.documentElement.lang = lang; for (const e of document.querySelectorAll('nav button, nav span, #help')) e.textContent = T(e.textContent); document.getElementById('maker').setAttribute('aria-label', T('Kişi'));
const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance', forceWebGL: ask.has('webgl') });
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; document.body.prepend(renderer.domElement); // our materials make the screen colors themselves
await renderer.init(); const lap = (() => { let from = performance.now(); return name => { const n = performance.now(); note(`  ${name}: ${Math.round(n - from)} ms`); from = n } })(); note(`page and renderer: ${Math.round(performance.now())} ms`);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .05, 1800), canvas = renderer.domElement;
const team = new Team(host, tell, (!testing || ask.has('first') || ask.has('saved')) && !ask.has('sample')); await team.read(); if (ask.has('sample')) team.pretend(ask.get('sample')); if (testing && ask.has('chief') && team.chief) Object.assign(team.chief.answers, JSON.parse(ask.get('chief'))); if (ask.has('empty')) { team.projects = []; team.people = [] }
const materials = await makeMaterials(); lap('textures'); const city = buildCity(state.outside, note); state.outside = city.name; scene.add(city.group); lap('town');
const files = { async read(name) { for (const from of ['./assets/light/', './data/light/']) { const r = await fetch(from + name).catch(() => null); if (r?.ok) return r } return null }, async keep(name, bytes) { send(ask.has('bake') ? 'file' : 'light', name, bytes) } };
const light = new Light(renderer, city, materials, files, note), floor = new Residence(scene, materials, light, note);
/** Questions to the program: the list of projects, or a folder that you choose. */
let nth = 0; const waiting = new Map(); host?.addEventListener('message', e => { const m = e.data; if (m?.web) return game.gadgets.hear(m.web, m); if (m?.online) return game.online.hear(m.online); if (m?.voice) return game.online.voice.hear(m.voice, m.data); if (m?.agent) return game.crew.link.hear(m.agent, m.event); if (m?.reply && waiting.has(m.reply)) { waiting.get(m.reply)(m.data); waiting.delete(m.reply) } }); const question = (type, title, more) => new Promise(done => { if (!host) return done(null); waiting.set(++nth, done); tell({ type, title, reply: nth, ...more }) });
const game = { here: floor, question, host, tell, note, testing, ask, state, scene, camera, renderer, canvas, materials, light, floor, team, city, lap }; window.residence = game;

// ---------- where the camera is ----------
const views = game.views = {
  desk: { eye: [0, 1.32, 7.42], at: [0, 1.1, 3.2], fov: 56 }, talk: { eye: [0, 1.32, 7.4], at: [.1, 1.24, 5.1], fov: 40 }, face: { eye: [.1, 1.5, 6.22], at: [.1, 1.43, 5.15], fov: 34 }, studio: { eye: [STUDIO.x, 1.3, STUDIO.z + 3], at: [STUDIO.x, .93, STUDIO.z], fov: 45 }, room: { eye: [2.9, 1.7, 8.1], at: [-1.6, .85, 3.6], fov: 58 }, chief: { eye: [-1.5, 1.4, 6.9], at: [-4.0, 1.0, 5.3], fov: 48 }, rest: { eye: [8.4, 1.6, .7], at: [7.0, 1.4, 3.2], fov: 56 }, mirror: { eye: [3.3, 1.6, 4.35], at: [5.4, 1.4, 4.2], fov: 66 },
  hall: { eye: [-9, 1.65, 1.6], at: [6, 1.2, 1.7], fov: 62 }, kitchen: { eye: [12.6, 1.6, .75], at: [12.55, 1.15, 2.9], fov: 58 }, tea: { eye: [13.0, 1.5, 2.05], at: [12.55, 1.03, 2.9], fov: 40 }, zoom: { eye: [0, 1.64, 5.1], at: [0, 1.5, 3.2], fov: 66 }, walk: { eye: [0, 1.64, 5.1], at: [0, 1.5, 3.2], fov: 66 }, above: { eye: [0, 25, 25], at: [0, 0, .6], fov: 44 },
};
/** Pictures of one office: `office:2` is the second project. The numbers are in the room's own directions. */
const inRoom = { office: { eye: [1.9, 1.62, -.75], at: [-1.9, 1.02, -4.6], fov: 62 }, corner: { eye: [-4.6, 1.75, -7.2], at: [2.4, .95, -2.6], fov: 60 }, back: { eye: [0, 1.7, -1.2], at: [1.2, 1.0, -7], fov: 64 }, right: { eye: [-3.4, 1.65, -.8], at: [4.6, 1.1, -4.6], fov: 62 } };
const viewOf = name => { if (views[name]) return views[name]; const [kind, n] = name.split(':'), room = floor.offices.get(team.projects[(n ?? 1) - 1]?.id), v = inRoom[kind]; return room ? { fov: v.fov, eye: room.point(...v.eye).toArray(), at: room.point(...v.at).toArray() } : views.desk };
const V3 = () => new THREE.Vector3(), goal = game.goal = { eye: V3(), at: V3() }, now = game.now = { eye: V3(), at: V3() };
game.setView = (name, jump) => { state.view = name; const v = viewOf(name); goal.eye.set(...v.eye); goal.at.set(...v.at); goal.fov = v.fov; if (jump) { now.eye.copy(goal.eye); now.at.copy(goal.at); camera.fov = v.fov; camera.updateProjectionMatrix() } if (floor.boss) floor.boss.chair.visible = name !== 'desk'; mark() };
let picture; game.setQuality = name => { state.quality = name; picture?.dispose(); resize(); picture = game.picture = makePicture(renderer, scene, camera, levels[name]) };
function resize() { camera.aspect = innerWidth / innerHeight; game.aside(); renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(levels[state.quality].million * 1e6 / (innerWidth * innerHeight)))); renderer.setSize(innerWidth, innerHeight) } addEventListener('resize', resize);
/** While the questions are open, the middle of the picture moves to the free part of the window. */
game.aside = () => { const w = crew?.maker.open ? Math.min(430, innerWidth / 2) : 0; if (w) camera.setViewOffset(innerWidth, innerHeight, w / 2, 0, innerWidth, innerHeight); else camera.clearViewOffset(); camera.updateProjectionMatrix() };
/** What the light of a place was made for: the town and the time. */
const litBy = () => city.name + JSON.stringify(game.mix());
/** The sun, the lamps, the pictures on the walls and the reflections. */
game.relight = (only = game.here.rooms, place = game.here) => { place.lit = litBy(); const people = [...crew.staff.people, ...(crew.preview ? [crew.preview] : [])], shown = people.map(p => p.group.visible); light.set(game.mix(), place.rooms); for (const r of only) r.mirrored = light.now; for (const p of people) p.group.visible = false; mirror.mesh.visible = false; place.show(camera, true); for (const c of place.closed?.values() ?? []) c.group.visible = false; place.roof(true); game.online?.shown(false); game.flight?.shown(false); light.reflect(scene, only); mirror.mesh.visible = true; people.forEach((p, i) => { p.group.visible = shown[i]; crew.lightUp(p, 9) }); game.online?.shown(true); game.flight?.shown(true); (place === floor ? game.decor : place.things)?.relight(); if (place !== game.here) place.hide() };
/** You are now in another place: your floor, the square, the lift, or the floor of somebody else. */
game.enter = (place, x, z, turn) => { const old = game.here; if (old !== place) { old.hide(); game.here = place; floor.away = place !== floor; useGround(place.ground); city.group.position.y = place.low ? STREET : 0; if (place.lit !== litBy()) game.relight(place.rooms, place); game.tea.leave() } you.getUp(); you.put(x, z, turn, -.03); you.body.y = you.body.vy = 0; you.eye.y = you.height = you.tall };
/** The town that you see outside. It is only for you: nobody online hears of it. */
game.setOutside = name => { flight.home(); if (city.name !== name && city.change(name)) { light.seen = null; flight.renew(); game.relight() } state.outside = localStorage.outside = city.name; mark() };
game.setTime = name => { if (name === 'real' && state.time === 'real') localStorage.zone = zone() === EUROPE ? here : EUROPE; state.time = name; game.relight(); game.showClock(); mark() };
/** The outside has the real time. Central Europe is the start, a second click on the clock takes the clock of the computer. */
const zone = game.zone = () => localStorage.zone || EUROPE; game.date = () => ask.has('clock') ? new Date(ask.get('clock')) : new Date(); game.mix = () => state.time === 'real' ? mixAt(game.date(), zone()) : { [state.time]: 1 };
game.showClock = () => { const b = document.querySelector('[data-do="time:real"]'), europe = zone() === EUROPE; b.textContent = `${europe ? T('Avrupa') : T('Bilgisayar')} ${clockAt(game.date(), zone(), lang)}`; b.title = here === EUROPE ? '' : europe ? T('Bilgisayarının saati için bir daha bas') : T('Avrupa saati için bir daha bas') };
/** The light goes on in small steps. The reflections need more time, so one room gets them in one step. */
game.goOn = () => {
  game.showClock(); if (state.time !== 'real') return; const next = game.mix(), far = (a, b) => Math.max(...[...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => Math.abs((a[k] ?? 0) - (b[k] ?? 0)))); if (far(next, light.now) > .015) light.set(next, game.here.rooms);
  const least = Object.keys(next).length > 1 ? .12 : .015, room = game.here.rooms.find(r => far(r.mirrored ?? {}, next) > least); if (room) game.relight([room]);
}; if (!testing) setInterval(game.goOn, 5000);

let crew; crew = game.crew = new Crew(game); const you = game.you = new You(game);
const step = t => { document.getElementById('wait').textContent = T('Rezidans hazırlanıyor… %{0}', Math.round(t * 100)) }; const later = await floor.open(team.projects, team.rules, ask.has('bake') && ask.get('bake') !== 'plaza' ? { rays: +(ask.get('rays') ?? 96), fresh: !ask.has('missing'), keep: true, all: true } : { rays: 48, keep: !testing, all: !team.real }, step); lap('rooms and light');
game.sound = new Sound(game); const tea = game.tea = new Tea(game); const gadgets = game.gadgets = new Gadgets(game); gadgets.start(); const mirror = game.mirror = new Mirror(floor.boss.mirror); scene.add(mirror.mesh); crew.hireAll(); const decor = game.decor = new Decor(game), online = game.online = new Online(game), flight = game.flight = new Flight(game); lap('people'); tell({ type: 'words', close: T('Ajanlar şu an çalışıyor. Kapatırsan işleri yarım kalır, sonraki açılışta sürdürebilirsin. Yine de kapatılsın mı?') });

// ---------- how many pictures in a second ----------
const rateBox = document.getElementById('rate'), meter = { since: 0, n: 0, slow: 0, last: 0 };
function count(ms) { meter.n++; if (meter.last) meter.slow = Math.max(meter.slow, ms - meter.last); meter.last = ms; if (ms - meter.since < 500) return; if (!rateBox.hidden) rateBox.textContent = T('{0} fps · en yavaş kare {1} ms', Math.round(meter.n * 1000 / (ms - meter.since)), meter.slow.toFixed(1)); Object.assign(meter, { since: ms, n: 0, slow: 0 }) }
if (ask.has('unlimited')) { rateBox.hidden = false; document.querySelector('[data-do^=limit]').setAttribute('aria-pressed', true) }

let last = 0, turn = 0;
function draw() { const above = state.view === 'above'; const room = game.here.boss; mirror.mesh.visible = !!room; camera.updateMatrixWorld(); if (room?.world.visible && !above && flight.phase !== 'free') mirror.draw(renderer, scene, camera, on => { if (!you.person) return; you.person.group.visible = on || you.armed; you.person.only(!on && you.armed); const old = floor.boss.chair.visible; if (on) { game.chairWas = old; floor.boss.chair.visible = true } else floor.boss.chair.visible = game.chairWas }); picture.draw() }
function frame(ms) {
  if ((!document.hasFocus() || gadgets.open) && !testing && ms / 1000 - last < 1 / 31) return; // half asleep while you use another program
  const t = ms / 1000, dt = Math.min(.05, Math.max(0, t - last)); last = t; const ease = 1 - Math.exp(-dt * 3.2), { view } = state;
  now.eye.lerp(goal.eye, ease); now.at.lerp(goal.at, ease); if (Math.abs(camera.fov - goal.fov) > .01) { camera.fov += (goal.fov - camera.fov) * ease; camera.updateProjectionMatrix() }
  you.findScreen(); if (gadgets.looking) gadgets.head(dt); else if (you.zoom) you.lookClose(dt); else if (you.walking) { you.step(dt); camera.position.copy(you.eye); camera.rotation.set(you.pitch, you.turn, you.roll ?? 0, 'YXZ') } else { camera.position.copy(now.eye); if (view === 'desk' && !ask.has('shot')) { camera.position.x += Math.sin(t * .5) * .008; camera.position.y += Math.sin(t * .9) * .004 } camera.up.set(0, 1, 0); camera.lookAt(now.at) }
  crew.slaps.shake(camera, dt); camera.updateMatrixWorld(); const { here } = game; if (here === floor) { if (flight.on) flight.rooms(camera); else { floor.show(camera, view === 'above'); floor.roof(view !== 'above') } crew.update(dt, game.jump) } else { floor.hide(); here.show(camera); here.roof(true); useGround(floor.ground); crew.update(dt, game.jump); useGround(here.ground) } online.update(dt); decor.update(dt); gadgets.update(dt); tea.update(dt); flight.update(dt);
  const works = here.rooms.filter(r => r.seen).flatMap(r => Object.values(r.works)); for (const w of works) w.debt = (w.debt ?? 0) + dt; const w = works[turn++ % (works.length || 1)]; if (w) { w.tick(Math.min(2, w.debt)); w.debt = 0 } // one screen for each frame
  if (you.person) { you.person.group.visible = you.armed; you.person.only(you.armed) } if (mirror.on || you.armed) you.showBody(dt, here.at(you.at.x, you.at.z)); if (gadgets.open) mirror.on = false; else if (!game.dry) draw(); else mirror.on = !!here.boss?.seen && mirror.seen(camera); count(ms);
}
Object.assign(game, { frame, draw, viewOf, resize });
const mark = () => { for (const b of document.querySelectorAll('[data-do]')) { const [what, value] = b.dataset.do.split(':'); if (what in state) b.setAttribute('aria-pressed', state[what] === value) } };
for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => { b.blur(); const [what, value] = b.dataset.do.split(':'); if (['view', 'team', 'order', 'walk', 'use', 'decor', 'online'].includes(what)) { flight.home(); if (gadgets.looking && what !== 'use') gadgets.leave() } ({ view: v => { if (online.home()) { you.stop(); game.setView(v) } }, team: () => online.home() && crew.openTeam(), order: () => crew.openOrder(), time: game.setTime, outside: game.setOutside, quality: v => { localStorage.quality = v; game.setQuality(v); mark() }, rate: () => { rateBox.hidden = !rateBox.hidden }, limit: () => tell({ type: 'limit' }), sound: () => { game.sound.volume(game.sound.loud ? 0 : .7); showSound() }, lang: speak, news: v => crew.news(v), walk: () => you.getUp(), use: v => online.home() && gadgets.use(v), decor: () => decor.toggle(), online: () => online.open() })[what](value) };
const showSound = () => document.querySelector('[data-do^=sound]').setAttribute('aria-pressed', game.sound.loud > 0); showSound(); game.setView(state.view, true); game.setQuality(state.quality); game.setTime(state.time); lap('first picture');
if (repaint) { for (const { name, canvas } of painted) send('file', name, new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: .9 })).arrayBuffer())); await wait(1500); tell({ type: 'end', ok: true }) }
// Nobody chose a level yet: time a few frames, and take a lighter level if this card would not reach 300 in a second.
if (!ask.has('quality') && !localStorage.quality) { const timer = new THREE.GPUTimer(renderer), all = []; for (let i = 0; i < 50; i++) { await new Promise(requestAnimationFrame); timer.begin(); picture.draw(); all.push((await timer.end())?.delta ?? 0) } const ms = all.slice(36).sort((a, b) => a - b)[7]; note(`graphics card needs ${ms.toFixed(2)} ms for one frame`); if (ms > 3) game.setQuality('low'); mark() }
renderer.setAnimationLoop(frame); if (team.real) { if (later.length) crew.build(later); crew.link.morning(); if (team.missing().length) crew.firstDay() } document.body.classList.add('ready');
{ const info = (await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }))?.info; note(`graphics: ${info?.vendor} ${info?.architecture} ${info?.description}`) }
note(`ready in ${Math.round(performance.now() - began)} ms, ${renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'}`);
if (testing) await (await import('./tests.js')).run(game);

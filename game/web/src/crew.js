// The people of the residence: who works where, the questions about them, new offices, and your orders.
import * as THREE from 'three';
import { anybody, lookOf } from './looks.js';
import { makePerson } from './people.js';
import { Maker } from './maker.js';
import { overview, samplesFor } from './work.js';
import { Link } from './agents.js';
import { Staff } from './visits.js';
import { redraw } from './build.js';
import { restText } from './shared.js';
import { Slaps } from './slap.js';
import { T } from './words.js';

export const STUDIO = { x: 3.1, z: 4.4 }; // a free place in the Patron's room. New people stand here first
const $ = id => document.getElementById(id);

export class Crew {
  constructor(game) {
    this.game = game; this.busy = false; this.spin = 0; this.preview = null; this.drawing = 0; this.building = null; this.line = []; this.out = null; this.gate = 0; this.staff = new Staff((p, news) => this.card(p, news), (p, q, text, seconds) => this.say(p, q, text, seconds), [{ x: .1, z: 5.15 }, { x: -1.05, z: 5.15 }]);
    this.maker = new Maker($('maker'), { draw: answers => this.draw(answers), save: (...a) => this.save(...a), stop: () => { this.preview?.dispose(); this.preview = null; game.aside() } }); this.link = new Link(this); this.slaps = new Slaps(game);
  }
  get team() { return this.game.team }

  // ---------- cards and speech ----------
  card(p, news) { this.showCard(p, news); this.game.gadgets?.visitor(p); this.game.gadgets?.refresh() }
  showCard(p, news) {
    const box = $('card'); box.replaceChildren(); box.hidden = !p; if (!p) return; const add = (tag, text, parent = box, more = {}) => { const e = Object.assign(document.createElement(tag), more); if (text) e.textContent = text; parent.append(e); return e }; add('b', `${p.name} · ${T(p.job)}`); add('p', news.text);
    // everything that a request wants to do is here, nothing is cut. A long one says how long it is
    if (news.code || news.lines) { const pre = add('pre', news.code); for (const [sign, text] of news.lines ?? []) add('span', `${sign} ${text}`, pre, { className: sign === '+' ? 'new' : sign === '-' ? 'old' : '' }); const n = (news.code ?? '').split('\n').length + (news.lines?.length ?? 0); if (n > 14) add('small', T('{0} satır, tekerlekle kaydır', n)) }
    const answers = {}, forms = news.questions?.map(q => this.questionForm(q, answers, box)), note = news.note && add('input', '', box, { type: 'text', placeholder: T('İzin vermezsen nedenini yazabilirsin'), maxLength: 500 }); if (forms) this.game.you.release();
    const row = add('div', ''), since = performance.now(); news.choices.forEach((c, i) => { const b = add('button', c.label, row); b.className = c.kind; b.dataset.key = i + 1; b.onclick = () => { if (performance.now() - since <= 500) return; if (forms && c.kind === 'yes' && !forms.every(f => f())) return box.classList.add('miss'); box.classList.remove('miss'); this.staff.answer(p, c, forms ? answers : note?.value) } }); box.classList.remove('miss');
  }
  /** One question of an agent: ready answers, or your own words. */
  questionForm(q, answers, box) {
    const set = document.createElement('fieldset'), legend = document.createElement('legend'), own = Object.assign(document.createElement('input'), { type: 'text', placeholder: T('Ya da kendi cevabını yaz'), maxLength: 2000 }), chosen = new Set(), buttons = (q.options ?? []).map(o => { const b = document.createElement('button'), t = document.createElement('span'); b.type = 'button'; b.className = 'option'; b.textContent = o.label; t.textContent = o.description ?? ''; b.append(t); b.onclick = () => { if (q.multiSelect) chosen.has(o.label) ? chosen.delete(o.label) : chosen.add(o.label); else { chosen.clear(); chosen.add(o.label); own.value = '' } buttons.forEach((x, i) => x.setAttribute('aria-pressed', chosen.has(q.options[i].label))) }; return b });
    own.oninput = () => { if (!q.multiSelect) { chosen.clear(); buttons.forEach(b => b.setAttribute('aria-pressed', false)) } }; legend.textContent = q.question; set.append(legend, ...buttons, own); box.append(set); return () => { const all = [...chosen, ...(own.value.trim() ? [own.value.trim()] : [])]; answers[q.question] = all.join(', '); return all.length > 0 };
  }
  say(p, q, text, seconds) { const box = $('speech'); box.replaceChildren(Object.assign(document.createElement('b'), { textContent: `${p.name} → ${q?.name ?? T('Patron')}` }), ` ${text}`); box.hidden = false; this.quiet = seconds; this.said = (this.said ?? 0) + 1 }
  /** Made-up news, to see how it looks. */
  news(kind) {
    const role = kind === 'done' ? 'manager' : 'worker', p = this.staff.people.find(p => p.record.role === role && this.game.floor.offices.has(p.record.project)); if (!p || p.news || p.mail.length) return false;
    return this.staff.send(p, kind === 'done' ? { text: T('Patron, giriş sayfası bitti. Testlerin hepsi geçti, bakmak ister misin?'), choices: [{ label: T('Eline sağlık'), kind: 'yes' }, { label: T('Sonra bakarım'), kind: 'plain' }] } : { urgent: true, text: T('Patron, devam etmek için bir paket kurmam gerekiyor. İzin verir misin?'), code: T('Komut:   npm install --save-dev vitest\nKlasör:  ornek/kitap-kulubu'), choices: [{ label: T('İzin ver'), kind: 'yes' }, { label: T('İzin verme'), kind: 'no' }] });
  }

  // ---------- people at their desks ----------
  roomOf(record) { return record.role === 'chief' ? this.game.floor.boss : this.game.floor.offices.get(record.project) }
  deskOf(record) { return record.role === 'worker' ? 'w' + (record.seat + 1) : record.role }
  personOf(record) { return this.staff.people.find(p => p.record === record) }
  /** A person starts to work. With `walk` they go to the desk from the place where they were drawn. */
  hire(record, person, walk) {
    const room = this.roomOf(record), desk = this.deskOf(record); if (!room) return person?.dispose(); person ??= makePerson(lookOf(record.answers)); const { name, job } = record.answers, from = person.group.position.clone(); this.staff.add(person, { name, job, seat: room.seats[desk], busy: !this.link.real || this.link.busy(record) }); person.record = record; if (!person.group.parent) this.game.scene.add(person.group);
    const work = room.works[desk], project = this.team.projects.find(p => p.id === record.project); if (work && !work.pages.length && !this.link.real) work.show(samplesFor(project?.kind, desk, this.team)); else if (record.role === 'chief') this.overview(); if (walk) { person.group.position.copy(from); person.turn = person.group.rotation.y; person.pose = 'stand'; this.staff.goToDesk(person) } this.lightUp(person, 9); if (this.link.real) this.link.arrive(record); this.game.gadgets?.refresh(); return person;
  }
  showCosts() { const { link, game } = this, work = game.floor.boss?.works.costs; if (!work) return; const { chosen } = work; work.show([{ note: '', name: T('Harcama'), picture: link.costs.picture(r => link.busy(r)) }]); work.chosen = chosen }
  /** The screen of the head coordinator: who works now. */
  overview() { const { link, team, game } = this; this.showCosts(); game.gadgets?.refresh(); if (!link.real) return; const work = game.floor.boss?.works.chief; if (!work) return; const { chosen } = work; work.show([{ note: '', name: T('projeler'), picture: overview(team, q => { const n = [team.managerOf(q), ...team.workersOf(q)].filter(r => link.busy(r)).length; return { on: n > 0, text: n ? T('{0} kişi çalışıyor', n) : T('Boşta') } }) }]); work.chosen = chosen }
  lightUp(p, dt) { const { x, z } = p.group.position; this.game.light.person(p, this.game.floor.at(x, z), dt) }
  drop(person) { if (person) { this.staff.remove(person); person.dispose() } }
  hireAll() { for (const b of document.querySelectorAll('[data-do^=news]')) b.parentElement.hidden = this.link.real; for (const r of this.team.people) if (r.active && r.role !== 'patron' && r.answers && !this.personOf(r)) this.hire(r); this.game.you.dress(this.team.patron?.answers); this.showCosts() }

  // ---------- the break room: a new person gets ready behind the door, then comes out ----------
  getReady(record) { if (!this.line.includes(record) && this.out?.record !== record) this.line.push(record) }
  door(dt) {
    const { hall } = this.game.floor, { inside, outside } = hall.restDoor; let open = false; const o = this.out;
    if (!o) { const i = this.line.findIndex(r => this.roomOf(r)); const next = this.line[0]; if (i >= 0) { const [record] = this.line.splice(i, 1); this.out = { record, t: 0 } } this.sign((this.out?.record ?? next)?.answers.name ?? null) }
    else { o.t += dt; if (!o.record.active) { o.person?.dispose(); this.out = null } else if (!o.person) { if (o.t > 3) { const p = o.person = makePerson(lookOf(o.record.answers)); p.group.position.copy(inside); p.group.rotation.y = p.turn = Math.PI; p.pose = 'stand'; p.step = 0; p.outline.visible = false; this.game.scene.add(p.group); this.lightUp(p, 9); o.t = 0 } } else {
      open = true; const p = o.person; if (o.t > .55) { const k = Math.min(1, (o.t - .55) / 1.25); p.group.position.lerpVectors(inside, outside, k); p.pose = 'walk'; p.step += dt * 4.6; if (k === 1) { this.sign(null); this.out = null; this.portrait(p, o.record, true).catch(e => this.game.note('ERROR picture ' + e.message)); this.hire(o.record, p, true) } } p.group.visible = hall.seen; p.update(dt, null); this.lightUp(p, dt) } }
    this.gate += ((open || this.closing > 0 ? 1 : 0) - this.gate) * (1 - Math.exp(-dt * 6)); this.closing = open ? 1 : Math.max(0, (this.closing ?? 0) - dt); for (const l of hall.leaves) l.group.position.x = -l.way * this.gate * .5; // the wall stands turned, so left is right
  }
  sign(name) { const { hall } = this.game.floor, key = name + hall.space.target.uuid; if (this.signed === key) return; this.signed = key; redraw(hall.restSign, 1024, 224, restText(name)) }

  // ---------- the drawing next to the questions ----------
  draw(answers) { const from = performance.now(), old = this.preview, p = this.preview = makePerson(lookOf(answers)); p.group.position.set(STUDIO.x, 0, STUDIO.z); p.pose = 'stand'; if (old) { p.time = old.time; p.blink = old.blink; old.dispose() } this.game.scene.add(p.group); this.lightUp(p, 9); this.drawing = performance.now() - from }
  save(role, answers, id, more) {
    const { team } = this, record = team.people.find(p => p.id === id) ?? team.newPerson(role, this.asked); record.answers = answers; Object.assign(record, more); team.save(); const person = this.preview; this.preview = null; if (!person) { this.getReady(record); return record } person.update(0, null); this.portrait(person, record).catch(e => this.game.note('ERROR picture ' + e.message));
    if (role === 'patron') { setTimeout(() => person.dispose(), 50); this.game.you.dress(answers) } else if (!this.roomOf(record)) setTimeout(() => person.dispose(), 50); else { const before = this.personOf(record), open = before ? [...(before.news && ['come', 'arrive', 'talk'].includes(before.state) ? [before.news] : []), ...before.mail] : []; this.drop(before); const now = this.hire(record, person, true); for (const news of open) if (!this.staff.has(now, news)) this.staff.send(now, news) } return record;
  }
  /** A small picture of the face, for the list. */
  async portrait(person, record, away) {
    const { renderer, scene, floor } = this.game, S = 128, target = new THREE.RenderTarget(S, S, { samples: 4 }), eye = new THREE.PerspectiveCamera(24, 1, .1, 60), { x, z } = person.group.position, high = person.bones.head.getWorldPosition(new THREE.Vector3()).y + .07, turn = person.group.rotation.y, seen = person.group.visible; person.group.visible = true; { const face = away ? turn : 0; person.group.rotation.y = face; eye.position.set(x + Math.sin(face) * 1.05 + Math.cos(face) * .12, high + .02, z + Math.cos(face) * 1.05 - Math.sin(face) * .12) } eye.lookAt(x, high, z); eye.updateMatrixWorld(); floor.show(eye);
    renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(null); person.group.rotation.y = turn; person.group.visible = seen; const data = await renderer.readRenderTargetPixelsAsync(target, 0, 0, S, S); target.dispose(); person.group.updateMatrixWorld(); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, S * S * 4), S, S), 0, 0); record.picture = c.toDataURL('image/webp', .85); this.team.save();
  }

  // ---------- questions, one after another ----------
  pause(s) { return new Promise(done => { this.rest = { left: s, done } }) } // counts with the clock of the game
  studio() { const { game } = this; game.you.stop(); if (game.state.view !== 'studio') game.setView('studio'); this.spin = 0; document.body.classList.add('busy'); game.aside() }
  question(o) { this.asked = o.project; return new Promise(done => { this.maker.ask({ ...o, used: this.team.people.map(p => p.answers.name), saved: record => { this.maker.close(); done(record) }, cancel: o.optional && (() => done(null)), rest: o.rest && (() => { this.maker.close(); done('rest') }) }); if (o.hidden) this.desk(); else this.studio() }) }
  /** You see the new person walk out to the desk. */
  async watch(record) { const p = this.personOf(record); if (!p) return this.pause(.4); this.follow = p; for (let i = 0; i < 14 && p.state !== 'seat'; i++) await this.pause(.4); this.follow = null; this.game.goal.at.set(...this.game.views.studio.at) }
  async asking(work) { this.busy = true; try { await work() } finally { this.busy = false } }
  /** The first day: you, the head coordinator, then the projects that you mark. The offices are built while you answer. */
  async firstDay() {
    await this.asking(async () => {
      if (!this.team.patron) await this.pause0(await this.question({ role: 'patron', step: T('Sen') })); if (!this.team.chief) await this.question({ role: 'chief', step: T('Ana koordinatör'), hidden: true }); if (!this.team.projects.length) await this.newProjects({}); else for (const p of this.team.projects) await this.askPeople(p);
    }); this.goBack();
  }
  pause0() { return this.pause(.3) }
  /** Which projects, what they are about, and who works there. */
  async newProjects(o) {
    const known = new Set(this.team.projects.map(p => p.path?.toLowerCase()).filter(Boolean)), list = (this.game.testing ? madeUp : await this.game.question('projects') ?? []).filter(p => !known.has(p.path.toLowerCase())), chosen = await new Promise(done => { this.maker.choose({ ...o, list, step: o.cancel ? '' : T('Projeler'), saved: done, cancel: o.optional && (() => done(null)), folder: () => this.game.question('folder', T('Projenin klasörünü seç')) }); this.desk() }); if (!chosen) return;
    const made = []; for (const [i, found] of chosen.entries()) { const answers = await new Promise(done => { this.maker.project({ found, step: chosen.length > 1 ? T('Proje {0} / {1}', i + 1, chosen.length) : '', saved: done, cancel: () => done(null) }); this.desk() }); this.maker.close(); if (answers) made.push(this.team.addProject(answers)) } if (!made.length) return; this.team.save(); this.build(made); this.rest0 = false; for (const p of made) await this.askPeople(p);
  }
  async askPeople(project) { for (const role of ['manager', 'worker']) { if (role === 'manager' ? this.team.managerOf(project) : this.team.workersOf(project).length) continue; if (this.rest0) { this.automatic(role, project); continue } const done = await this.question({ role, project, hidden: true, rest: true }); if (done === 'rest') { this.rest0 = true; this.automatic(role, project) } } }
  automatic(role, project) { const used = this.team.people.map(p => p.answers?.name).filter(Boolean), record = this.team.newPerson(role, project); record.answers = anybody({ used, job: role === 'manager' ? T('Koordinatör') : undefined }); this.team.save(); this.getReady(record); return record }
  desk() { const { game } = this; game.you.stop(); if (game.state.view !== 'desk') game.setView('desk'); document.body.classList.add('busy'); game.aside() }
  goBack() { this.maker.close(); document.body.classList.remove('busy'); this.game.setView('desk') }

  // ---------- new offices ----------
  /** The offices are built while the game goes on. Until the first one is ready, you wait in your room and drink tea. */
  build(projects) {
    const { game } = this, { floor, team } = game, box = $('build'), from = performance.now(), before = this.building ?? Promise.resolve(), show = text => { box.hidden = false; box.textContent = text }; show(T('Ofisler hazırlanıyor')); if (!floor.offices.size) { floor.lock(true); const p = game.you.at; if (game.here === floor && game.you.walking && floor.at(p.x, p.z) !== floor.boss) game.you.put(0, 5.1, 0) }
    const mine = this.building = before.then(() => floor.grow(projects, team.projects.filter(p => floor.offices.has(p.id) || floor.closed.has(p.id) || projects.includes(p)), team.rules, { rays: 40, keep: !game.testing, gentle: true }, {
      step: (p, t) => show([p ? T('{0} ofisi yapılıyor', p.name) : T('Koridor hazırlanıyor'), T('%{0}', Math.round(t * 100)), ...(floor.locked ? [T('Bu arada çayını iç, kapı ilk ofis bitince açılır')] : [])].join(' · ')), hall: () => { this.signed = null; game.relight([floor.hall], floor) },
      ready: (p, room, again) => { floor.lock(false); game.relight([room], floor); game.note(`${p.kind} office is ready after ${((performance.now() - from) / 1000).toFixed(1)} s`); this.opened = p.name; for (const r of team.people) if (r.active && r.project === p.id) if (again) { this.drop(this.personOf(r)); this.hire(r) } else if (r.answers && !this.personOf(r)) this.getReady(r) } })).catch(e => game.note('ERROR office ' + (e.stack ?? e))).finally(() => { if (this.building !== mine) return; this.building = null; floor.lock(false); show(projects.length > 1 ? T('Bütün ofisler hazır, gezebilirsin') : T('{0} ofisi hazır, gezebilirsin', projects[0].name)); setTimeout(() => { if (!this.building) box.hidden = true }, 5000) }); return mine;
  }

  openTeam() {
    if (!this.game.online.home()) return;
    const { team, floor } = { team: this.team, floor: this.game.floor }, again = async work => { await this.asking(work); this.openTeam() };
    this.maker.team({ people: team.people, projects: team.projects, workers: p => team.workersOf(p).length, building: !!this.building, close: () => this.goBack(),
      edit: record => again(async () => { const p = this.personOf(record); if (p) p.away = true; const done = await this.question({ role: record.role, id: record.id, answers: record.answers, photo: record.photo, wish: record.wish, project: team.projects.find(p => p.id === record.project), optional: true }); if (done) await this.watch(done); else if (p) p.away = false }),
      add: project => again(async () => { await this.question({ role: 'worker', project, optional: true, hidden: true }) }),
      project: () => again(() => this.newProjects({ optional: true })),
      remove: record => { const room = this.roomOf(record); this.drop(this.personOf(record)); room?.works[this.deskOf(record)]?.show([]); this.link.forget(record); record.active = false; delete record.seat; team.save(); this.openTeam() },
      back: (record, project) => again(async () => { this.maker.close(); Object.assign(record, { active: true, role: 'worker', project: project.id, seat: team.freeSeat(project) }); team.save(); this.getReady(record) }),
      talk: record => { this.goBack(); this.openTalk(record) },
      forget: record => { team.people = team.people.filter(p => p !== record); team.save(); this.openTeam() } }); this.studio();
  }

  // ---------- your orders go from the head coordinator to the project, and from there to the workers ----------
  openOrder() { if (this.busy || this.maker.open || !this.personOf(this.team.chief ?? {})) return; const { you } = this.game, walked = you.walking; you.release(); you.keys.clear(); this.maker.order({ name: this.team.chief.answers.name, projects: this.team.projects.filter(p => this.game.floor.offices.has(p.id) && this.team.managerOf(p)), find: text => this.team.find(text), close: () => { this.maker.close(); if (walked) you.hold() }, real: this.link.real, send: async (text, project) => { this.maker.close(); if (this.link.real) { if (!await this.link.ready(project)) return; this.link.order(text, project) } this.order(text, project); if (walked && you.walking) you.hold() } }); this.game.aside() }
  /** You talk to one person. */
  openTalk(record) { const p = this.personOf(record), { you } = this.game, { link, maker } = this; if (this.busy || maker.open || !p) return; if (this.slaps.resting(record)) return this.say(p, null, T('Moladayım, {0} saniye sonra gel.', this.slaps.left(record)), 3); const walked = you.walking; you.release(); you.keys.clear(); const back = () => { maker.close(); if (walked) you.hold() }, go = async work => { maker.close(); if (await link.ready(link.projectOf(record))) work(); if (walked && you.walking) you.hold() }; maker.talk({ name: record.answers.name, job: record.answers.job, real: link.real, last: record.agent?.last, now: record.agent?.now?.text, summary: record.role !== 'worker' && (() => go(() => link.summary(record))), send: text => go(() => link.say(record, text)), stop: () => { link.stop(record); back() }, close: back, slap: p.state === 'seat' && [...this.staff.people.filter(q => q !== p && !q.away && (q.record.project === record.project || record.role === 'chief' || q.record.role === 'chief')).map(q => ({ name: q.name, go: () => { back(); this.slaps.send(p, q) } })), { name: T('Bana (Patrona)'), go: () => { back(); this.slaps.send(p, null) } }] }); this.game.aside() }
  order(text, project) {
    const chief = this.personOf(this.team.chief ?? {}), manager = this.personOf(this.team.managerOf(project) ?? {}), workers = this.team.workersOf(project).map(r => this.personOf(r)).filter(Boolean); if (!chief || !manager) return false; const { real } = this.link; const short = text.length > 90 ? text.slice(0, 88) + '…' : text;
    this.say(chief, null, T('Tamam Patron, {0} ekibine hemen iletiyorum.', project.name), 3); this.staff.errand(chief, [{ to: manager, text: T('Patronun emri var: {0}', short), then: () => !real && this.staff.errand(manager, workers.map((to, i) => ({ to, text: T(i ? 'Patron istiyor: {0} Sen de yardım et.' : 'Patron istiyor: {0} Bununla sen başla.', short), then: () => { to.busy = true; Object.assign(to.mood, { smile: .5, brow: .2 }); if (to.state === 'seat') to.pose = 'type'; if (i === workers.length - 1) this.done = (this.done ?? 0) + 1 } }))) }]); return true;
  }

  /** Who stands or sits in front of you? */
  facing() { const { you } = this.game; let best = null, near = 2.3; for (const p of this.staff.people) { if (!p.group.visible || p.record.role === 'patron') continue; const dx = p.group.position.x - you.eye.x, dz = p.group.position.z - you.eye.z, d = Math.hypot(dx, dz); if (d < near && (-Math.sin(you.turn) * dx - Math.cos(you.turn) * dz) / d > .8) { best = p; near = d } } return best }

  update(dt, jump) {
    const { game, staff } = this, { you, camera } = game, time = jump || dt; if (this.rest && (this.rest.left -= time) <= 0) { const { done } = this.rest; this.rest = null; done() } if (this.follow) { const g = this.follow.group.position; game.goal.at.set(g.x, .9, g.z) } if (this.quiet && (this.quiet -= time) <= 0) { this.quiet = 0; $('speech').hidden = true }
    if (this.preview) { this.preview.group.rotation.y = this.spin; this.preview.update(dt, camera.position); this.lightUp(this.preview, dt) }
    this.door(time); { const { door } = game.floor.boss; door.visible = game.floor.locked && !staff.people.some(p => Math.hypot(p.group.position.x, p.group.position.z - 3.2) < 1.3) }
    const boss = you.walking && game.here === game.floor ? { x: you.at.x, z: you.at.z, eye: you.eye, seated: false } : { x: 0, z: 7.1, eye: camera.position, seated: true }; this.slaps.update(time); staff.update(time, boss, p => p.shown !== false);
    for (const p of staff.people) { const g = p.group.position, room = game.floor.at(g.x, g.z), far = g.distanceTo(camera.position); p.shown = room.seen && !p.away; p.group.visible = p.shown && !(you.zoom && g.distanceTo(you.zoom.mesh.getWorldPosition(V)) < 1.6); p.outline.visible = far < 4.5; if (p.shown) game.light.person(p, room, time) }
  }
}
const V = new THREE.Vector3();
/** Only for tests: no real project of this computer is shown there. */
const madeUp = [{ name: 'kitap-kulubu', path: 'C:\\ornek\\kitap-kulubu', about: T('Kitap okuyanlar için gezi ve tanışma sitesi.') }, { name: 'strateji-oyunu', path: 'C:\\ornek\\strateji-oyunu', about: T('Kararlarla oynanan çok oyunculu ülke oyunu.') }, { name: 'kasa-defteri', path: 'C:\\ornek\\kasa-defteri', about: T('Küçük dükkanlar için fatura ve muhasebe raporu.') }];

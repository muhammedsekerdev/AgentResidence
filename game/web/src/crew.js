// The people of the residence: who works where, the questions about them, new offices, and your orders.
import * as THREE from 'three';
import { anybody, lookOf } from './looks.js';
import { makePerson } from './people.js';
import { Maker } from './maker.js';
import { overview, samplesFor } from './work.js';
import { Link } from './agents.js';
import { Staff } from './visits.js';
import { redraw } from './build.js';
import { plan, system } from './design.js';
import { restText } from './shared.js';
import { Slaps } from './slap.js';
import { FEW, MOST } from './team.js';
import { T } from './words.js';

export const STUDIO = { x: 3.1, z: 4.4 }; // a free place in the Patron's room. New people stand here first
const $ = id => document.getElementById(id);

export class Crew {
  constructor(game) {
    this.game = game; this.busy = false; this.spin = 0; this.preview = null; this.drawing = 0; this.building = null; this.line = []; this.out = null; this.gate = 0; this.after = this.told = null; this.wider = new Set(); this.staff = new Staff((p, news) => this.card(p, news), (p, q, text, seconds) => this.say(p, q, text, seconds), [{ x: .1, z: 5.15 }, { x: -1.05, z: 5.15 }]);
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
    this.shownAt = performance.now(); const row = add('div', ''); news.choices.forEach((c, i) => { const b = add('button', c.label, row); b.className = c.kind; b.dataset.key = i + 1; b.onclick = () => { if (performance.now() - this.shownAt <= 500) return; if (forms && c.kind === 'yes' && !forms.every(f => f())) return box.classList.add('miss'); box.classList.remove('miss'); this.staff.answer(p, c, forms ? answers : note?.value) } }); box.classList.remove('miss');
    if (!forms) add('button', T('Cevap ver'), row, { onclick: () => { if (performance.now() - this.shownAt > 500) this.reply(p, news) } }).dataset.key = news.choices.length === 1 ? '2 / Y' : 'Y'; // a question has its own field for your words
  }
  /** You answer somebody: this only opens the talk window with the words that you heard. A card with one button is news, and your answer closes it. A card that wants a decision stays open: it waits while you write, and then it is there again. */
  reply(p, news, heard = news?.talk?.text ?? wordsOf(news)) {
    const { staff, maker, game: { gadgets, you, flight } } = this, who = news?.talk && this.link.record(news.talk.who), record = who && this.personOf(who) && !this.slaps.resting(who) ? who : p.record, { open } = gadgets, over = news?.choices.length === 1; if (this.busy || maker.open || flight?.on || !news && open || !this.personOf(record)) return;
    this.after = { p, news: over ? null : news, gadget: open ?? (gadgets.again ? 'tv' : null), loose: you.loose }; if (open) gadgets.leave(); if (over) staff.answer(p, news.choices[0]); else if (news) $('card').hidden = true; else this.hush(); this.openTalk(record, { heard, open: !over && !!news });
  }
  /** The talk window is closed: the open card is back, and you are where you were. The computer waits until nothing else is asked. */
  goOn() {
    const { after, staff, game: { gadgets, you } } = this; if (this.sending || this.busy) return; this.after = null; if (after.news) { if (staff.talking === after.p && after.p.news === after.news) { $('card').hidden = false; this.shownAt = performance.now(); gadgets.layout() } }
    if (after.gadget === 'tv' && staff.talking) gadgets.again = true; else if (after.gadget === 'pc' || after.gadget === 'tv' && gadgets.tvMode === 'small') gadgets.use(after.gadget); else if (after.loose) you.release();
  }
  /** One question of an agent: ready answers, or your own words. */
  questionForm(q, answers, box) {
    const set = document.createElement('fieldset'), legend = document.createElement('legend'), own = Object.assign(document.createElement('input'), { type: 'text', placeholder: T('Ya da kendi cevabını yaz'), maxLength: 2000 }), chosen = new Set(), buttons = (q.options ?? []).map(o => { const b = document.createElement('button'), t = document.createElement('span'); b.type = 'button'; b.className = 'option'; b.textContent = o.label; t.textContent = o.description ?? ''; b.append(t); b.onclick = () => { if (q.multiSelect) chosen.has(o.label) ? chosen.delete(o.label) : chosen.add(o.label); else { chosen.clear(); chosen.add(o.label); own.value = '' } buttons.forEach((x, i) => x.setAttribute('aria-pressed', chosen.has(q.options[i].label))) }; return b });
    own.oninput = () => { if (!q.multiSelect) { chosen.clear(); buttons.forEach(b => b.setAttribute('aria-pressed', false)) } }; legend.textContent = q.question; set.append(legend, ...buttons, own); box.append(set); return () => { const all = [...chosen, ...(own.value.trim() ? [own.value.trim()] : [])]; answers[q.question] = all.join(', '); return all.length > 0 };
  }
  /** answer: these are words of an agent for you. They stay longer, and you can answer them. When two agents talk at that moment, their words do not take the place. */
  say(p, q, text, seconds, answer) {
    const box = $('speech'); this.said = (this.said ?? 0) + 1; if (q && this.told && (this.told.fresh > 0 || this.pointed())) return; this.told = answer ? { fresh: 4 } : null; box.replaceChildren(Object.assign(document.createElement('b'), { textContent: `${p.name} → ${q?.name ?? T('Patron')}` }), ` ${text}`); box.hidden = false; this.quiet = answer ? Math.max(seconds, 5 + text.length * .05) : seconds;
    if (answer) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: T('Cevap ver'), onclick: () => this.reply(p, null, text) }); b.dataset.key = 'Y'; box.append(b) }
  }
  pointed() { return !this.game.you.held && $('speech').matches(':hover') }
  hush() { this.quiet = 0; this.told = null; $('speech').hidden = true }
  /** Made-up news, to see how it looks. */
  news(kind) {
    const role = kind === 'done' ? 'manager' : 'worker', p = this.staff.people.find(p => p.record.role === role && this.game.floor.offices.has(p.record.project)); if (!p || p.news || p.mail.length) return false;
    return this.staff.send(p, kind === 'done' ? { text: T('Patron, giriş sayfası bitti. Testlerin hepsi geçti, bakmak ister misin?'), choices: [{ label: T('Eline sağlık'), kind: 'yes' }] } : { urgent: true, text: T('Patron, devam etmek için bir paket kurmam gerekiyor. İzin verir misin?'), code: T('Komut:   npm install --save-dev vitest\nKlasör:  ornek/kitap-kulubu'), choices: [{ label: T('İzin ver'), kind: 'yes' }, { label: T('İzin verme'), kind: 'no' }] });
  }

  // ---------- people at their desks ----------
  roomOf(record) { return record.role === 'chief' ? this.game.floor.boss : this.game.floor.offices.get(record.project) }
  deskOf(record) { return record.role === 'worker' ? 'w' + (record.seat + 1) : record.role }
  personOf(record) { return this.staff.people.find(p => p.record === record) }
  /** A person starts to work. With `walk` they go to the desk from the place where they were drawn. */
  hire(record, person, walk) {
    const room = this.roomOf(record), desk = this.deskOf(record); if (!room) return person?.dispose(); if (!room.seats[desk]) { person?.dispose(); return this.getReady(record) } person ??= makePerson(lookOf(record.answers)); const { name, job } = record.answers, from = person.group.position.clone(); room.label?.(desk, name, T(job ?? '')); this.staff.add(person, { name, job, seat: room.seats[desk], busy: !this.link.real || this.link.busy(record) }); person.record = record; if (!person.group.parent) this.game.scene.add(person.group);
    const work = room.works[desk], project = this.team.projects.find(p => p.id === record.project); if (work && !work.pages.length && !this.link.real) work.show(samplesFor(project?.kind, desk, this.team)); else if (record.role === 'chief') this.overview(); if (walk) { person.group.position.copy(from); person.turn = person.group.rotation.y; person.pose = 'stand'; this.staff.goToDesk(person) } this.lightUp(person, 9); if (this.link.real) this.link.arrive(record); this.game.gadgets?.refresh(); return person;
  }
  /** The room of this person was built again: the same person with the same news gets the new desk, and the screen shows the same pages. */
  moveIn(record, room, old) { const p = this.personOf(record), desk = this.deskOf(record); p ? this.sitAt(record, room, old.works[desk]?.pages ?? []) : record.answers && this.getReady(record) }
  sitAt(record, room, pages) {
    const p = this.personOf(record), desk = this.deskOf(record), work = room.works[desk]; if (p) p.seat = room.seats[desk]; room.label?.(desk, record.answers.name, T(record.answers.job ?? '')); if (pages.length || work.pages.length) { work.show(pages); if (pages.length) work.open(0); work.leave() } if (!p) return; p.job = record.answers.job; if (p.state === 'seat') this.staff.sit(p); else { p.way = []; p.again = 0 }
  }
  /** This worker becomes the coordinator, and the old coordinator goes on as a worker at that desk. Both keep their talk and their open work. */
  promote(record) {
    const project = this.team.projects.find(p => p.id === record.project), old = this.team.managerOf(project), room = this.roomOf(record), { seat } = record, pages = r => [...room?.works[this.deskOf(r)]?.pages ?? []], mine = pages(record), before = old && pages(old), free = this.deskOf(record);
    if (old) { Object.assign(old, { role: 'worker', seat }); if (['Koordinatör', T('Koordinatör')].includes(old.answers.job)) old.answers.job = T('Çalışan') } record.role = 'manager'; delete record.seat; this.team.save(); if (!room) return; this.sitAt(record, room, mine); if (old) this.sitAt(old, room, before); else { room.works[free]?.show([]); room.label?.(free) } this.game.gadgets?.refresh();
  }
  showCosts() { const { link, game } = this, work = game.floor.boss?.works.costs; if (!work) return; const { chosen } = work; work.show([{ note: '', name: T('Harcama'), picture: link.costs.picture(r => link.busy(r)) }]); work.chosen = chosen }
  /** The screen of the head coordinator: who works now. */
  overview() { const { link, team, game } = this; this.showCosts(); game.gadgets?.refresh(); if (!link.real) return; const work = game.floor.boss?.works.chief; if (!work) return; const { chosen } = work; work.show([{ note: '', name: T('projeler'), picture: overview(team, q => { const n = [team.managerOf(q), ...team.workersOf(q)].filter(r => link.busy(r)).length; return { on: n > 0, text: n ? T('{0} kişi çalışıyor', n) : this.team.everybody(q).length ? T('Boşta') : T('Henüz kimse yok') } }) }]); work.chosen = chosen }
  lightUp(p, dt) { const { x, z } = p.group.position; this.game.light.person(p, this.game.floor.at(x, z), dt) }
  drop(person) { if (person) { this.staff.remove(person); person.dispose() } }
  hireAll() { for (const b of document.querySelectorAll('[data-do^=news]')) b.parentElement.hidden = this.link.real; for (const r of this.team.people) if (r.active && r.role !== 'patron' && r.answers && !this.personOf(r)) this.hire(r); this.game.you.dress(this.team.patron?.answers); this.showCosts() }

  // ---------- the rules on the boards ----------
  rulesOf(project) { return (project ? project.rules : this.team.rules) ?? [] }
  /** The list after a change. `remove` are the words of a rule, or a part of them. */
  changed(rules, { add = [], remove = [] }) {
    const plain = t => String(t).replace(/\s+/g, ' ').trim(), key = t => plain(t).toLocaleLowerCase('tr').replace(/[.!]+$/, ''), list = [...rules], many = v => Array.isArray(v) ? v : [v]; for (const t of many(remove)) { const k = key(t); if (!k) continue; let i = list.findIndex(x => key(x) === k || key(T(x)) === k); if (i < 0) i = list.findIndex(x => key(x).includes(k) || key(T(x)).includes(k)); if (i >= 0) list.splice(i, 1) }
    for (const t of many(add).map(t => plain(t).slice(0, 200))) if (t && !list.some(x => key(x) === key(t))) list.push(t); return list.slice(0, 12);
  }
  changeRules(project, change) { return this.setRules(project, this.changed(this.rulesOf(project), change)) }
  /** The board shows it at once. An agent who works now hears it with the next message. */
  setRules(project, rules) { const old = this.rulesOf(project).length; if (project) project.rules = rules; else this.team.rules = rules; this.team.save(); const room = project ? this.game.floor.offices.get(project.id) : this.game.floor.hall; room?.works.rules?.draw(rules); return rules.length - old }
  /** "Kural ekle: …" and "kural sil: 2" work without an agent, so they cost nothing. Other sentences go to the agent. */
  ruleCommand(text, project) {
    const t = text.trim(), m = t.match(/^(?:(rezidans|genel|residence)\p{L}*\s+)?(?:yeni\s+)?(?:kural\p{L}*|rules?)\s+(?:olarak\s+)?(ekle|sil|kaldır|çıkar|add|remove|delete)\s*(?::\s*(.+)|(\d+))$/isu) ?? t.match(/^()(add|remove|delete)\s+(?:a\s+)?(?:new\s+)?rule\s*(?::\s*(.+)|(\d+))$/is); if (!m) return false; const where = m[1] ? null : project, on = /ekle|add/i.test(m[2]), what = (m[3] ?? m[4]).trim(), rules = this.rulesOf(where), n = /^\d+$/.test(what) ? +what : 0; const name = where?.name ?? T('Rezidans');
    if (on) this.toast(this.changeRules(where, { add: [what] }) ? T('{0} tahtasına yazıldı: {1}', name, what) : T('Tahtaya yazılmadı: bu kural var ya da tahta dolu.')); else { const gone = n ? rules[n - 1] : rules.find(x => !this.changed([x], { remove: [what] }).length); if (gone) { this.setRules(where, rules.filter(x => x !== gone)); this.toast(T('{0} tahtasından silindi: {1}', name, T(gone))) } else this.toast(T('Tahtada böyle bir kural bulamadım.')) } return true;
  }
  toast(text) { const box = $('build'); box.hidden = false; box.textContent = text; clearTimeout(this.toasting); this.toasting = setTimeout(() => { if (!this.building) box.hidden = true }, 5000) }
  /** You stand in front of a board, or you come from the team window. */
  openRules(project, after) { if (this.busy || this.maker.open && !after) return; const { you } = this.game; you.release(); you.keys.clear(); const back = () => { this.maker.close(); if (after) after(); else you.hold() }; this.maker.rules({ name: project ? project.name : T('Rezidans'), rules: () => this.rulesOf(project), change: c => this.changeRules(project, c), drop: i => this.setRules(project, this.rulesOf(project).filter((_, q) => q !== i)), close: back }); this.game.aside() }

  // ---------- the break room: a new person gets ready behind the door, then comes out ----------
  getReady(record) { const project = this.team.projects.find(p => p.id === record.project); if (project) this.fit(project); if (!this.line.includes(record) && this.out?.record !== record) this.line.push(record) }
  /** More people than desks: the office is built again with more of them, while everybody goes on. New people wait in the break room until then. */
  fit(project, workers) { const desks = this.team.desksFor(project, workers); if (desks > FEW) project.desks = desks; const { floor } = this.game; if (!floor.offices.has(project.id) || floor.enough(project) || this.wider.has(project.id)) return; this.wider.add(project.id); this.build([project]) }
  door(dt) {
    const { hall } = this.game.floor, { inside, outside } = hall.restDoor; let open = false; const o = this.out;
    if (!o) { const i = this.line.findIndex(r => this.roomOf(r)?.seats[this.deskOf(r)]); const next = this.line[0]; if (i >= 0) { const [record] = this.line.splice(i, 1); this.out = { record, t: 0 } } this.sign((this.out?.record ?? next)?.answers.name ?? null) }
    else { o.t += dt; if (!o.record.active) { o.person?.dispose(); this.out = null } else if (!o.person) { if (o.t > 3) { const p = o.person = makePerson(lookOf(o.record.answers)); p.group.position.copy(inside); p.group.rotation.y = p.turn = Math.PI; p.pose = 'stand'; p.step = 0; p.outline.visible = false; this.game.scene.add(p.group); this.lightUp(p, 9); o.t = 0 } } else {
      open = true; const p = o.person; if (o.t > .55) { const k = Math.min(1, (o.t - .55) / 1.25); p.group.position.lerpVectors(inside, outside, k); p.pose = 'walk'; p.step += dt * 4.6; if (k === 1) { this.sign(null); this.out = null; this.portrait(p, o.record, true).catch(e => this.game.note('ERROR picture ' + e.message)); this.hire(o.record, p, true) } } p.group.visible = hall.seen; p.update(dt, null); this.lightUp(p, dt) } }
    this.gate += ((open || this.closing > 0 ? 1 : 0) - this.gate) * (1 - Math.exp(-dt * 6)); this.closing = open ? 1 : Math.max(0, (this.closing ?? 0) - dt); for (const l of hall.leaves) l.group.position.x = -l.way * this.gate * .5; // the wall stands turned, so left is right
  }
  sign(name) { const { hall } = this.game.floor, key = name + hall.space.target.uuid; if (this.signed === key) return; this.signed = key; redraw(hall.restSign, 1024, 224, restText(name)) }

  // ---------- the drawing next to the questions ----------
  draw(answers) { const from = performance.now(), old = this.preview, p = this.preview = makePerson(lookOf(answers)); p.group.position.set(STUDIO.x, 0, STUDIO.z); p.pose = 'stand'; if (old) { p.time = old.time; p.blink = old.blink; old.dispose() } this.game.scene.add(p.group); this.lightUp(p, 9); this.drawing = performance.now() - from }
  /** The agent is a talk that you have in Claude: the same memory, the same messages. The game and Claude write to one talk. */
  takeOver(record, talk) { if (record.agent?.session === talk.id) return; this.link.forget(record); record.agent = { session: talk.id, kept: true, title: talk.title, folder: talk.folder }; this.link.watch(); this.link.past(talk.id).then(past => { const said = past?.said.findLast(s => !s.you); if (said && record.agent && !record.agent.last) { record.agent.last = said.text; this.team.save() } }) }
  save(role, answers, id, more) {
    const { team } = this, record = team.people.find(p => p.id === id) ?? team.newPerson(role, this.asked); if (record.project) { const same = team.everybody({ id: record.project }).filter(p => p !== record && p.answers).map(p => p.answers.name), { name } = answers; for (let i = 2; same.includes(answers.name); i++) answers = { ...answers, name: `${name} ${i}` } } record.answers = answers; { const { talk, mode, ...rest } = more ?? {}; Object.assign(record, rest); if (mode !== undefined) this.link.modes.one(record, mode || undefined); if (talk) this.takeOver(record, talk) } team.save(); const person = this.preview; this.preview = null; if (!person) { this.getReady(record); return record } person.update(0, null); this.portrait(person, record).catch(e => this.game.note('ERROR picture ' + e.message));
    if (role === 'patron') { setTimeout(() => person.dispose(), 50); this.game.you.dress(answers) } else if (!this.roomOf(record)?.seats[this.deskOf(record)]) { setTimeout(() => person.dispose(), 50); this.getReady(record) } else { const before = this.personOf(record), open = before ? [...(before.news && ['come', 'arrive', 'talk'].includes(before.state) ? [before.news] : []), ...before.mail] : []; this.drop(before); const now = this.hire(record, person, true); for (const news of open) if (!this.staff.has(now, news)) this.staff.send(now, news) } return record;
  }
  /** A small picture of the face, for the list. */
  async portrait(person, record, away) {
    const { renderer, scene, floor } = this.game, S = 128, target = new THREE.RenderTarget(S, S, { samples: 4 }), eye = new THREE.PerspectiveCamera(24, 1, .1, 60), { x, z } = person.group.position, high = person.bones.head.getWorldPosition(new THREE.Vector3()).y + .07, turn = person.group.rotation.y, seen = person.group.visible; person.group.visible = true; { const face = away ? turn : 0; person.group.rotation.y = face; eye.position.set(x + Math.sin(face) * 1.05 + Math.cos(face) * .12, high + .02, z + Math.cos(face) * 1.05 - Math.sin(face) * .12) } eye.lookAt(x, high, z); eye.updateMatrixWorld(); floor.show(eye);
    renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(null); person.group.rotation.y = turn; person.group.visible = seen; const data = await renderer.readRenderTargetPixelsAsync(target, 0, 0, S, S); target.dispose(); person.group.updateMatrixWorld(); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, S * S * 4), S, S), 0, 0); record.picture = c.toDataURL('image/webp', .85); this.team.save();
  }

  // ---------- questions, one after another ----------
  pause(s) { return new Promise(done => { this.rest = { left: s, done } }) } // counts with the clock of the game
  studio() { const { game } = this; game.you.stop(); if (game.state.view !== 'studio') game.setView('studio'); this.spin = 0; document.body.classList.add('busy'); game.aside() }
  taken() { return new Set(this.team.people.filter(p => p.active).map(p => p.agent?.session).filter(Boolean)) }
  question(o) { this.asked = o.project; const record = o.id && this.team.people.find(p => p.id === o.id), taken = this.taken(), talks = !o.talk && (o.role === 'manager' || o.role === 'worker') ? this.link.talks(o.project).then(all => all.filter(t => !taken.has(t.id))) : null; return new Promise(done => { this.maker.ask({ ...o, talks, mode: record?.mode ?? '', modes: this.link.modes, duty: record?.duty, now: record && this.link.titleOf(record), used: this.team.people.map(p => p.answers.name), saved: record => { this.maker.close(); done(record) }, cancel: o.optional && (() => done(null)), enough: o.enough && (() => { this.maker.close(); done('enough') }), rest: o.rest && (() => { this.maker.close(); done('rest') }) }); if (o.hidden) this.desk(); else this.studio() }) }
  /** You see the new person walk out to the desk. */
  async watch(record) { const p = this.personOf(record); if (!p) return this.pause(.4); this.follow = p; for (let i = 0; i < 14 && p.state !== 'seat'; i++) await this.pause(.4); this.follow = null; this.game.goal.at.set(...this.game.views.studio.at) }
  async asking(work) { this.busy = true; try { await work() } finally { this.busy = false } }
  /** The first day: you, the head coordinator, then the projects that you mark. The offices are built while you answer. */
  async firstDay() {
    await this.asking(async () => {
      if (!this.team.patron) await this.pause0(await this.question({ role: 'patron', step: T('Sen') })); if (!this.team.chief) await this.question({ role: 'chief', step: T('Ana koordinatör'), hidden: true }); if (!this.team.projects.length) await this.newProjects({}); else for (const p of this.team.projects) if (!this.team.complete(p)) await this.askPeople(p);
    }); this.goBack();
  }
  pause0() { return this.pause(.3) }
  /** Which projects, what they are about, and who works there. */
  async newProjects(o) {
    const known = new Set(this.team.projects.map(p => p.path?.toLowerCase()).filter(Boolean)), list = (this.game.testing ? madeUp : await this.game.question('projects') ?? []).filter(p => !known.has(p.path.toLowerCase())), chosen = await new Promise(done => { this.maker.choose({ ...o, list, step: o.cancel ? '' : T('Projeler'), saved: done, cancel: o.optional && (() => done(null)), folder: () => this.game.question('folder', T('Projenin klasörünü seç')) }); this.desk() }); if (!chosen) return;
    const made = []; for (const [i, found] of chosen.entries()) { const answers = await new Promise(done => { this.maker.project({ found, step: chosen.length > 1 ? T('Proje {0} / {1}', i + 1, chosen.length) : '', saved: done, cancel: () => done(null) }); this.desk() }); this.maker.close(); if (answers) made.push(this.team.addProject(answers)) } if (!made.length) return; this.team.save(); this.build(made); this.rest0 = false; for (const p of made) await this.askPeople(p);
  }
  /** The agents that you already have in Claude come first. You only choose how they look. `back`: you came from the team list, so you can go back there. */
  async bring(project, back) {
    const taken = this.taken(), here = this.team.workersOf(project).length, free = MOST + 1 - (this.team.managerOf(project) ? 1 : 0) - here, talks = (await this.link.talks(project)).filter(t => !taken.has(t.id)); if (!talks.length || free < 1) return; const chosen = await new Promise(done => { this.maker.talks({ project, talks, free, lead: !this.team.managerOf(project), saved: done, [back ? 'cancel' : 'enough']: () => done(null) }); this.desk() }); this.maker.close(); if (!chosen) return back ? 0 : 'enough'; this.fit(project, here + chosen.filter(c => !c.lead).length);
    for (const { talk, lead } of chosen.sort((a, b) => b.lead - a.lead)) { const role = lead ? 'manager' : 'worker', used = this.team.people.map(p => p.answers?.name).filter(Boolean), answers = { ...anybody({ used }), job: talk.title.slice(0, 40).trim() }; if (this.rest0) { this.takeOver(this.automatic(role, project, answers), talk); continue } const done = await this.question({ role, project, talk, answers, hidden: true, rest: true, [back ? 'optional' : 'enough']: true }); if (!done || done === 'enough') return back ? 0 : 'enough'; if (done === 'rest') { this.rest0 = true; this.takeOver(this.automatic(role, project, answers), talk) } } this.team.save(); return chosen.length;
  }
  async askPeople(project) { const enough = () => { project.settled = true; this.team.save() }, came = await this.bring(project); if (came === 'enough') return enough(); if (came && this.team.managerOf(project)) return; for (const role of ['manager', 'worker']) { if (role === 'manager' ? this.team.managerOf(project) : this.team.workersOf(project).length) continue; if (this.rest0) { this.automatic(role, project); continue } const done = await this.question({ role, project, hidden: true, rest: true, enough: true }); if (done === 'enough') return enough(); if (done === 'rest') { this.rest0 = true; this.automatic(role, project) } } }
  automatic(role, project, answers) { const used = this.team.people.map(p => p.answers?.name).filter(Boolean), record = this.team.newPerson(role, project); record.answers = answers ?? anybody({ used, job: role === 'manager' ? T('Koordinatör') : undefined }); this.team.save(); this.getReady(record); return record }
  desk() { const { game } = this; game.you.stop(); if (game.state.view !== 'desk') game.setView('desk'); document.body.classList.add('busy'); game.aside() }
  goBack() { this.maker.close(); this.game.you.loose = false; document.body.classList.remove('busy'); this.game.setView('desk') }

  // ---------- new offices ----------
  /** The offices are built while the game goes on. Until the first one is ready, you wait in your room and drink tea. */
  build(projects) {
    const { game } = this, { floor, team } = game, box = $('build'), from = performance.now(), before = this.building ?? Promise.resolve(), show = text => { box.hidden = false; box.textContent = text }; show(T('Ofisler hazırlanıyor')); if (!floor.offices.size) { floor.lock(true); const p = game.you.at; if (game.here === floor && game.you.walking && floor.at(p.x, p.z) !== floor.boss) game.you.put(0, 5.1, 0) }
    const mine = this.building = before.then(() => this.design(projects, show)).then(() => projects.every(p => floor.enough(p)) ? null : floor.grow(projects, team.projects.filter(p => floor.offices.has(p.id) || floor.closed.has(p.id) || projects.includes(p)), team.rules, { rays: 40, keep: !game.testing, gentle: true }, {
      step: (p, t) => show([p ? T(floor.offices.has(p.id) ? '{0} ofisine masa ekleniyor' : '{0} ofisi yapılıyor', p.name) : T('Koridor hazırlanıyor'), T('%{0}', Math.round(t * 100)), ...(floor.locked ? [T('Bu arada çayını iç, kapı ilk ofis bitince açılır')] : [])].join(' · ')), hall: () => { this.signed = null; game.relight([floor.hall], floor) },
      ready: (p, room, old) => { floor.lock(false); if (old) { const works = Object.values(old.works); if (works.includes(game.you.zoom)) game.you.leaveScreen(); if (works.includes(game.you.touched)) game.you.touched = null; room.works.rules?.draw(this.rulesOf(p)) } game.relight([room], floor); game.note(`${p.kind} office is ready after ${((performance.now() - from) / 1000).toFixed(1)} s`); this.opened = p.name; this.wider.delete(p.id); for (const r of team.people) if (r.active && r.project === p.id) if (old) this.moveIn(r, room, old); else if (r.answers && !this.personOf(r)) this.getReady(r); this.fit(p) } })).catch(e => game.note('ERROR office ' + (e.stack ?? e))).finally(() => { for (const p of projects) this.wider.delete(p.id); if (this.building !== mine) return; this.building = null; floor.lock(false); show([projects.length > 1 ? T('Bütün ofisler hazır, gezebilirsin') : T('{0} ofisi hazır, gezebilirsin', projects[0].name), ...(projects.length === 1 && projects[0].design?.idea ? [projects[0].design.idea] : []), ...(projects.some(p => p.plain) ? [T('Claude tasarımı alınamadı, hazır parçalar kullanıldı')] : [])].join(' · ')); for (const p of projects) delete p.plain; team.save(); setTimeout(() => { if (!this.building) box.hidden = true }, 5000) }); return mine;
  }

  /** Claude draws the offices whose topic you left open. Without Claude they get ready parts that fit the words. */
  async design(projects, show) {
    const open = projects.filter(p => p.wish && !p.design); if (!open.length) return; const c = this.link.real && await this.game.question('claude'); if (c?.found && c.signedIn) { show(T('{0} ofisi tasarlanıyor, bir iki dakika sürebilir', open.map(p => p.name).join(', ')));
      await Promise.all(open.map(async p => { for (let turn = 0; turn < 2 && !p.design; turn++) { const from = performance.now(); let answer; try { answer = JSON.parse(await this.game.question('design', '', { system, text: `Name: ${p.name}\nDescription: ${p.about}${p.accent ? `\nThe owner wants this accent color: ${p.accent}` : ''}${p.floor ? `\nThe owner wants this floor: ${p.floor}` : ''}` })) } catch { continue } this.link.costs.extra(answer.total_cost_usd); p.design = plan(String(answer.result ?? '')); this.game.note(`design of an office: ${((performance.now() - from) / 1000).toFixed(0)} s, ${p.design ? `${p.design.big.length} big and ${p.design.small.length} small things, ${p.design.pictures.length} pictures` : 'not usable: ' + String(answer.result ?? answer.subtype).slice(0, 200)}`) } })); this.showCosts() }
    for (const p of open) { p.plain = !p.design; delete p.wish } this.team.save();
  }

  openTeam() {
    if (!this.game.online.home()) return;
    const { team, floor } = { team: this.team, floor: this.game.floor }, again = async work => { await this.asking(work); this.openTeam() };
    this.maker.team({ people: team.people, projects: team.projects, workers: p => team.workersOf(p).length, building: !!this.building, close: () => this.goBack(),
      edit: record => again(async () => { const p = this.personOf(record); if (p) p.away = true; const done = await this.question({ role: record.role, id: record.id, answers: record.answers, photo: record.photo, wish: record.wish, project: team.projects.find(p => p.id === record.project), optional: true }); if (done) await this.watch(done); else if (p) p.away = false }),
      bring: project => again(async () => { this.rest0 = false; if (await this.bring(project, true) === undefined) this.toast(T('Bu projede oyuna alınmamış başka konuşma yok.')) }),
      add: project => again(async () => { await this.question({ role: team.managerOf(project) ? 'worker' : 'manager', project, optional: true, hidden: true }) }),
      project: () => again(() => this.newProjects({ optional: true })),
      remove: record => { const room = this.roomOf(record); this.drop(this.personOf(record)); room?.works[this.deskOf(record)]?.show([]); room?.label?.(this.deskOf(record)); this.link.forget(record); record.active = false; delete record.seat; team.save(); this.openTeam() },
      lead: record => { this.promote(record); this.openTeam() },
      back: (record, project) => again(async () => { this.maker.close(); Object.assign(record, { active: true, role: 'worker', project: project.id, seat: team.freeSeat(project) }); team.save(); this.getReady(record) }),
      talk: record => { this.goBack(); this.openTalk(record) }, title: record => this.link.titleOf(record), rules: project => { this.maker.close(); this.openRules(project, () => this.openTeam()) },
      modes: this.link.modes, all: mode => { this.link.modes.all(mode); this.openTeam() },
      forget: record => { team.people = team.people.filter(p => p !== record); team.save(); this.openTeam() } }); this.studio();
  }

  // ---------- your orders go from the head coordinator to the project, and from there to the workers ----------
  openOrder() { if (this.busy || this.maker.open || !this.personOf(this.team.chief ?? {})) return; const { you } = this.game; you.release(); you.keys.clear(); this.maker.order({ name: this.team.chief.answers.name, projects: this.team.projects.filter(p => this.game.floor.offices.has(p.id)), find: text => this.team.find(text), close: () => { this.maker.close(); you.hold() }, real: this.link.real, send: async (text, project) => { this.maker.close(); if (this.ruleCommand(text, project)) { you.hold(); return } if (!this.team.managerOf(project)) { this.toast(T('{0} ofisinde koordinatör yok. Ekip listesinden ekle.', project.name)); you.hold(); return } if (this.link.real) { if (!await this.link.ready(project, this.team.everybody(project))) return; this.link.order(text, project) } this.order(text, project); you.hold() } }); this.game.aside() }
  /** You talk to one person. heard: the words that you answer. open: this person still waits for a decision on a card, and writing here is no decision. */
  openTalk(record, { heard, open } = {}) { const p = this.personOf(record), { you } = this.game, { link, maker } = this; if (this.busy || maker.open || !p) return; if (this.slaps.resting(record)) return this.say(p, null, T('Moladayım, {0} saniye sonra gel.', this.slaps.left(record)), 3); you.release(); you.keys.clear(); const back = () => { maker.close(); you.hold() }, go = async work => { maker.close(); this.sending = true; try { if (await link.ready(link.projectOf(record), record.role === 'manager' ? this.team.everybody(link.projectOf(record)) : [record])) work() } finally { this.sending = false } you.hold() }; maker.talk({ name: record.answers.name, job: record.answers.job, real: link.real, last: record.agent?.last, now: record.agent?.now?.text, outside: !!record.agent?.outside, past: link.real && record.agent?.session && (size => link.past(record.agent.session, size)), summary: record.role !== 'worker' && (() => go(() => link.summary(record, open))), send: text => { if (this.ruleCommand(text, link.projectOf(record))) return back(); go(() => link.say(record, text, 'boss', text, open)) }, heard, open: open && [T('Kart açık kalır ve sonra geri gelir. Buraya yazdığın evet ya da hayır sayılmaz.'), ...(record.agent?.blocked ? [T('Yazdığın, sen karar verince ona ulaşır.')] : [])].join(' '), title: link.titleOf(record), stop: () => { link.stop(record); back() }, close: back, slap: p.state === 'seat' && [...this.staff.people.filter(q => q !== p && !q.away && (q.record.project === record.project || record.role === 'chief' || q.record.role === 'chief')).map(q => ({ name: q.name, go: () => { back(); this.slaps.send(p, q) } })), { name: T('Bana (Patrona)'), go: () => { back(); this.slaps.send(p, null) } }] }); this.game.aside() }
  order(text, project) {
    const chief = this.personOf(this.team.chief ?? {}), manager = this.personOf(this.team.managerOf(project) ?? {}), workers = this.team.workersOf(project).map(r => this.personOf(r)).filter(Boolean); if (!chief || !manager) return false; const { real } = this.link; const short = text.length > 90 ? text.slice(0, 88) + '…' : text;
    this.say(chief, null, T('Tamam Patron, {0} ekibine hemen iletiyorum.', project.name), 3, true); this.staff.errand(chief, [{ to: manager, text: T('Patronun emri var: {0}', short), then: () => !real && this.staff.errand(manager, workers.map((to, i) => ({ to, text: T(i ? 'Patron istiyor: {0} Sen de yardım et.' : 'Patron istiyor: {0} Bununla sen başla.', short), then: () => { to.busy = true; Object.assign(to.mood, { smile: .5, brow: .2 }); if (to.state === 'seat') to.pose = 'type'; if (i === workers.length - 1) this.done = (this.done ?? 0) + 1 } }))) }]); return true;
  }

  /** The name over the head of the person that you look at, or that the mouse is on. */
  names() {
    const { you, camera, canvas } = this.game, box = $('who'), busy = document.body.classList.contains('busy') || document.body.classList.contains('covered') || you.zoom || this.maker.open; let best = null, near = 14; if (!busy) {
      if (you.held) RAY.set(camera.position, camera.getWorldDirection(DIR)); else { M2.set(you.mouse.x, you.mouse.y); CAST.setFromCamera(M2, camera); RAY.copy(CAST.ray) }
      for (const p of this.staff.people) { if (!p.group.visible || p.record.role === 'patron') continue; const g = p.group.position; LOW.set(g.x, .25, g.z); HEAD.copy(p.bones.head.getWorldPosition(V)); HEAD.y += .15; const far = LOW.distanceTo(camera.position); if (far > near) continue; if (Math.sqrt(RAY.distanceSqToSegment(HEAD, LOW)) < .3 + (far < 2 ? .15 : 0)) { best = p; near = far } } if (you.walking) best ??= this.facing() }
    if (!best) { if (!box.hidden) box.hidden = true; this.named = null; return } const { record } = best, title = this.link.titleOf(record), job = T(record.answers.job ?? ''), key = [record.answers.name, job, title, this.link.busy(record), this.link.modes.now(record)].join('|'); if (this.named !== key) { this.named = key; const line = (tag, text) => Object.assign(document.createElement(tag), { textContent: text }); box.replaceChildren(line('b', record.answers.name), line('span', job), ...(title && !title.startsWith(job) ? [line('em', title)] : []), ...(this.link.busy(record) ? [line('i', T('Çalışıyor'))] : []), ...(this.link.modes.now(record) === 'auto' ? [Object.assign(line('i', T('Otomatik izin')), { className: 'auto' })] : [])) }
    best.bones.head.getWorldPosition(V); V.y += .34; V.project(camera); box.hidden = false; const wide = canvas.clientWidth, high = canvas.clientHeight; box.style.transform = `translate(-50%, -100%) translate(${Math.round((V.x + 1) / 2 * wide)}px, ${Math.round(Math.max(120, (1 - V.y) / 2 * high))}px)`;
  }

  /** Who stands or sits in front of you? */
  facing() { const { you } = this.game; let best = null, near = 2.3; for (const p of this.staff.people) { if (!p.group.visible || p.record.role === 'patron') continue; const dx = p.group.position.x - you.eye.x, dz = p.group.position.z - you.eye.z, d = Math.hypot(dx, dz); if (d < near && (-Math.sin(you.turn) * dx - Math.cos(you.turn) * dz) / d > .8) { best = p; near = d } } return best }

  update(dt, jump) {
    this.names();
    const { game, staff } = this, { you, camera } = game, time = jump || dt; if (this.rest && (this.rest.left -= time) <= 0) { const { done } = this.rest; this.rest = null; done() } if (this.follow) { const g = this.follow.group.position; game.goal.at.set(g.x, .9, g.z) } if (this.after && !this.maker.open) this.goOn();
    if (this.quiet) { const { told } = this, under = !!game.flight?.on || !$('card').hidden, unseen = under || game.gadgets?.open || this.maker.open; if (told) { if (!unseen) told.fresh -= time; $('speech').hidden = under } if (!(told && (unseen || this.pointed())) && (this.quiet -= time) <= 0) this.hush() } // while you fly, read a card, write or look at a screen, words for you wait
    if (this.preview) { this.preview.group.rotation.y = this.spin; this.preview.update(dt, camera.position); this.lightUp(this.preview, dt) }
    this.door(time); { const { door } = game.floor.boss; door.visible = game.floor.locked && !staff.people.some(p => Math.hypot(p.group.position.x, p.group.position.z - 3.2) < 1.3) }
    const boss = you.walking && game.here === game.floor ? { x: you.at.x, z: you.at.z, eye: you.eye, seated: false, away: !!game.flight?.on } : { x: 0, z: 7.1, eye: camera.position, seated: true }; this.slaps.update(time); this.link.reports.move(time); staff.update(time, boss, p => p.shown !== false);
    for (const p of staff.people) { const g = p.group.position, room = game.floor.at(g.x, g.z), far = g.distanceTo(camera.position); p.shown = room.seen && !p.away; p.group.visible = p.shown && !(you.zoom && g.distanceTo(you.zoom.mesh.getWorldPosition(V)) < 1.6); p.outline.visible = far < 4.5; if (p.shown) game.light.person(p, room, time) }
  }
}
const V = new THREE.Vector3();
/** Everything that is on a card, for the talk window. */
const wordsOf = news => [news.text, news.code, ...(news.lines ?? []).map(l => l.join(' '))].filter(Boolean).join('\n');
const RAY = new THREE.Ray(), DIR = new THREE.Vector3(), LOW = new THREE.Vector3(), HEAD = new THREE.Vector3(), M2 = new THREE.Vector2(), CAST = new THREE.Raycaster();
/** Only for tests: no real project of this computer is shown there. */
const madeUp = [{ name: 'kitap-kulubu', path: 'C:\\ornek\\kitap-kulubu', about: T('Kitap okuyanlar için gezi ve tanışma sitesi.') }, { name: 'strateji-oyunu', path: 'C:\\ornek\\strateji-oyunu', about: T('Kararlarla oynanan çok oyunculu ülke oyunu.') }, { name: 'kasa-defteri', path: 'C:\\ornek\\kasa-defteri', about: T('Küçük dükkanlar için fatura ve muhasebe raporu.') }];

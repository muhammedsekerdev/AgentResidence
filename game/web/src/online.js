// The online building: you, the other people, the lift, the doors, and visitors in your office.
// This file asks; only the program (Online.cs) talks to the server, with a fixed list of messages.
import * as THREE from 'three';
import { complete, lookOf } from './looks.js';
import { kinds } from './office.js';
import { makePerson } from './people.js';
import { canvasOf } from './materials.js';
import { flat } from './shade.js';
import { Residence } from './residence.js';
import { Shown } from './things.js';
import { LIFT, openPlaces, showLevel, showList, START } from './plaza.js';
import { pagesFor } from './pretend.js';
import { HIT, NEAR, struck, swing } from './slap.js';
import { play } from './sounds.js';
import { Voice } from './voice.js';
import { CHAIR } from './you.js';
import { WIDE } from './shared.js';
import { FEW, sizeFor } from './team.js';
import { T } from './words.js';

const el = (tag, more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), more); e.append(...inside); return e }, $ = id => document.getElementById(id), button = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
const five = v => Math.round(v / 5) * 5, tidy = v => Math.round(v * 100) / 100, angle = a => { const d = a % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d }, poses = new Set(['stand', 'walk', 'run', 'sit', 'type', 'explain', 'crouch']), wait = ms => new Promise(r => setTimeout(r, ms)), white = new THREE.Color(1, 1, 1);
/** Only simple words and rounded numbers. A face that was made from a photo stays here. */
export const lookFor = answers => { const { gender, height, weight, mood, hair, hairColor, skin, eyes, outfit, color, trousers, beard, glasses, seed } = complete(answers); return { gender, height: five(height), weight: five(weight), mood, hair, hairColor, skin, eyes, outfit, color, ...(trousers ? { trousers } : {}), beard, glasses: !!glasses, seed: Math.abs(Math.round(seed)) % 99999 } };

/** Somebody whose steps come over the network. */
class Body {
  constructor(game, look, at) { this.game = game; this.person = makePerson(lookOf(look)); this.person.step = 0; this.goal = { x: 0, y: 0, z: 0, turn: 0, pose: 'stand', ...at }; game.scene.add(this.person.group); this.jump() }
  jump() { const { x, y = 0, z, turn } = this.goal; this.person.group.position.set(x, y, z); this.person.group.rotation.y = turn; this.fresh = 9 }
  to(goal) { const far = Math.hypot(goal.x - this.goal.x, goal.z - this.goal.z); this.goal = { y: 0, ...goal }; if (far > 4) this.jump() }
  update(dt, place, watch) {
    const { person: p, goal, game } = this, g = p.group.position, k = 1 - Math.exp(-dt * 11), dx = (goal.x - g.x) * k, dz = (goal.z - g.z) * k; g.x += dx; g.z += dz; g.y += ((goal.y ?? 0) - g.y) * (1 - Math.exp(-dt * 18)); p.group.rotation.y += angle(goal.turn - p.group.rotation.y) * k; const speed = dt ? Math.hypot(dx, dz) / dt : 0; p.pose = goal.pose; p.step += dt * speed * Math.PI / (speed > 2.4 ? 1.2 : .7);
    const room = place.at(g.x, g.z), far = g.distanceTo(game.camera.position); p.group.visible = !!room.seen && !this.hidden && !(game.you.zoom && far < 1.4); p.outline.visible = far < 5; if (!p.group.visible) { p.time += dt; return } p.update(dt, far < 3.5 ? watch : null); game.light.person(p, room, this.fresh || dt); this.fresh = 0;
  }
  dispose() { this.person.dispose() }
}
/** Another player, with the name over the head. */
class Guest extends Body {
  constructor(game, card) { super(game, card.look, card); this.card = card; this.talk = 0; this.hidden = card.x === 0 && card.z === 0; const m = this.tag = new THREE.Mesh(new THREE.PlaneGeometry(.92, .23), flat(true)); m.userData = { map: canvasOf(736, 184, (p, w) => { p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillStyle = '#1d1a26c8'; p.beginPath(); p.roundRect(8, 8, w - 16, 168, 40); p.fill(); p.fillStyle = '#fff8ec'; p.font = '600 70px "Segoe UI"'; p.fillText(card.name, w / 2, 66, w - 70); p.fillStyle = '#ffb98f'; p.font = '46px "Segoe UI"'; p.fillText(card.company, w / 2, 132, w - 70) }), light: white }; m.renderOrder = 28; game.scene.add(m); const d = this.dot = new THREE.Mesh(new THREE.PlaneGeometry(.12, .12), flat(true)); d.userData = { map: canvasOf(64, 64, p => { p.fillStyle = '#4fd08c'; p.beginPath(); p.arc(32, 32, 28, 0, 7); p.fill() }), light: white }; d.renderOrder = 29; game.scene.add(d) }
  to(goal) { this.hidden = false; super.to(goal) }
  update(dt, place, watch) { super.update(dt, place, watch); const { person: p, tag, dot, game } = this, on = p.group.visible; this.talk = Math.max(0, this.talk - dt); tag.visible = on && p.group.position.distanceTo(game.camera.position) < 16; dot.visible = tag.visible && this.talk > 0; p.talking = this.talk > 0; if (!tag.visible) return; p.bones.head.getWorldPosition(tag.position); const size = Math.max(.42, Math.min(1.5, .16 + tag.position.distanceTo(game.camera.position) * .16)); tag.scale.setScalar(size); dot.scale.setScalar(size); tag.position.y += .3 + .13 * size; tag.quaternion.copy(game.camera.quaternion); dot.position.copy(tag.position).y += .19 * size; dot.quaternion.copy(tag.quaternion) }
  dispose() { super.dispose(); for (const m of [this.tag, this.dot]) { m.removeFromParent(); m.geometry.dispose(); m.userData.map.dispose() } }
}

/** The floor of somebody else, built again from a short plan. The names, rules and screens are made up here. */
export class Visit {
  constructor(game, owner) { Object.assign(this, { game, owner, workers: new Map(), floor: null, key: '' }) }
  /** One plan after another. */
  read(plan) { return this.line = (this.line ?? Promise.resolve()).then(() => this.gone ? null : this.use(plan)) }
  async use(plan) {
    const { game } = this, key = JSON.stringify(plan.offices); if (key !== this.key) { this.key = key; await this.build(plan.offices) } if (this.gone) return; const { floor } = this;
    floor.things?.clear(); const things = floor.things = new Shown(game, floor); for (const { slot, ...t } of plan.things) things.add({ ...t, room: slot === -1 ? 'boss' : slot === -2 ? 'hall' : 's' + slot }); floor.solids();
    const old = this.workers; this.workers = new Map(); for (const w of plan.workers) { const room = w.slot < 0 ? floor.boss : floor.offices.get('s' + w.slot), seat = room?.seats[w.desk]; if (!seat) continue; const same = old.get(w.n); if (same && JSON.stringify(same.look) === JSON.stringify(w.look)) { old.delete(w.n); this.workers.set(w.n, same); continue } const b = new Body(game, w.look, same?.goal ?? { ...seat, pose: 'type' }); b.look = w.look; this.workers.set(w.n, b) } for (const b of old.values()) b.dispose(); this.screens();
  }
  async build(offices) {
    const { game } = this, floor = new Residence(game.scene, game.materials, game.light, game.note), sorted = [...offices].sort((a, b) => a.slot - b.slot), projects = sorted.map((o, i) => ({ id: 's' + o.slot, slot: o.slot, name: T('Ofis {0}', i + 1), kind: o.kind ?? 'studio', accent: o.accent, floor: o.floor, desks: o.desks ? sizeFor(o.desks) : FEW, hidden: o.hidden, rules: made })), open = projects.filter(p => !p.hidden), how = { rays: 40, keep: !game.testing, gentle: true };
    floor.away = true; const later = await floor.open(open, made, how); for (const p of projects) if (p.hidden) { floor.close({ ...p, name: '' }); floor.closed.get(p.id).sign.visible = false } floor.solids(); floor.hide(); if (this.gone) return floor.dispose(); const old = this.floor; this.floor = floor; if (old) { if (game.here === old) { const { x, z } = game.you.at; game.enter(floor, x, z, game.you.turn) } old.things?.clear(); old.dispose() }
    if (later.length) this.growing = floor.grow(later, open, made, how, { step() {}, hall: () => floor.gone || game.relight([floor.hall], floor), ready: () => { if (!floor.gone) { floor.lit = null; game.relight(floor.rooms, floor); this.screens(); floor.things?.relight() } } }).catch(e => game.note('visit ' + e.message)); // offices without light open one after another
  }
  /** Every screen shows something else, and nothing is real. */
  screens() { let n = this.owner * 5; const { floor } = this; for (const r of floor.rooms) for (const [name, w] of Object.entries(r.works)) { n++; if (!w.pages.length && (r === floor.boss || [...this.workers.values()].some(b => floor.at(b.goal.x, b.goal.z) === r))) w.show(pagesFor(name === 'costs' ? n * 3 + 1 : n)) } }
  crew(list) { for (const { n, x, z, turn, pose } of list) this.workers.get(n)?.to({ x, z, turn, pose }) }
  update(dt) { this.floor?.things?.update(); for (const b of this.workers.values()) b.update(dt, this.floor, this.game.you.eye) }
  dispose() { this.gone = true; for (const b of this.workers.values()) b.dispose(); this.floor?.things?.clear(); this.floor?.dispose() }
}
const made = [T('Önce çay, sonra kod.'), T('Bitmeyen işe bitti denmez.'), T('Gelen misafire yer gösterilir.')];

export class Online {
  /** state: 'off', 'wait' or 'on'. place: 'plaza', 'lift' or 'floor'. */
  constructor(game) {
    Object.assign(this, { game, state: 'off', me: 0, floors: [], people: new Map(), visitors: new Set(), knocks: [], numbers: new Map(), sent: new Map(), place: null, choice: null, going: 0, said: '', saidFor: 0 }); this.voice = new Voice(this); this.settings = { name: '', company: '', address: '', code: '', local: true, open: false, jokes: false, blocked: [], ...game.team.online };
  }
  get on() { return this.state === 'on' } get away() { return this.game.here !== this.game.floor }
  tell(act, more) { this.game.tell({ type: 'online', act, ...more }) } send(type, more = {}) { if (this.on) this.tell('send', { data: { type, ...more } }) }
  save() { this.game.team.online = this.settings; this.game.team.save() }
  say(text, seconds = 5) { this.said = text; this.saidFor = seconds }
  /** Some buttons need you at home. */
  home() { if (this.away) this.say(T('Önce kendi ofisine dön: asansöre bin.')); return !this.away }
  name(id) { return this.people.get(id)?.card.name ?? '' }

  // ---------- the window with the settings and the people ----------
  open() {
    const { game, settings: s } = this, { maker } = game.crew; if (game.crew.busy || maker.open || game.gadgets.open || game.decor.on) return; const { you } = game, walked = you.walking; you.release(); you.keys.clear(); const back = () => { maker.close(); if (walked) you.hold() }, tick = (label, value, on) => { const i = el('input', { type: 'checkbox', checked: value, onchange: () => on(i.checked) }); return el('label', { className: 'check' }, i, label) };
    const doors = [tick(T('Kapım açık: herkes sormadan girebilir'), s.open, v => { s.open = v; this.save(); this.send('door', { open: v }) }), tick(T('Şakalara açığım: başka kişilerle tokatlaşabilirim'), s.jokes, v => { s.jokes = v; this.save(); this.send('jokes', { yes: v }) })], shown = game.team.projects.length ? [el('h3', { textContent: T('Ziyaretçiler hangi ofisleri görsün?') }), el('p', { textContent: T('Ofisin adı, işler, kodlar ve istekler hiç gönderilmez. Kapattığın ofis bakımda görünür.') }), ...game.team.projects.map(p => tick(p.name, !p.hidden, v => { p.hidden = !v; game.team.save(); this.changed() }))] : [];
    if (this.on) {
      const row = (p, here) => { const { id, name, company, tag } = p.card, li = el('li', { className: 'person' }, el('b', { textContent: `${name} · ${company}` }), button(this.voice.muted.has(id) ? T('Sesini aç') : T('Sustur'), () => { const yes = !this.voice.muted.has(id); yes ? this.voice.muted.add(id) : this.voice.muted.delete(id); this.send('mute', { id, yes }); again() }), button(T('Engelle'), () => { s.blocked = [...s.blocked.filter(b => b.tag !== tag), { tag, name }].slice(-200); this.save(); this.send('block', { id, yes: true }); setTimeout(again, 200) })); if (here) li.append(button(T('Dışarı çıkar'), () => { this.send('kick', { id }); setTimeout(again, 200) }, 'stop')); return li }, again = () => { back(); this.open() }, list = [...this.people.values()], mine = this.place === 'floor' && this.where === this.me;
      maker.box.replaceChildren(el('div', {}, el('h2', { textContent: T('Çevrimiçi') }), el('p', { textContent: T('Binadaki şirket sayısı: {0}. Konuşmak için C tuşunu basılı tut.', this.floors.length) }), ...doors, el('h3', { textContent: T('Yanındaki kişiler') }), list.length ? el('ul', {}, ...list.map(p => row(p, mine))) : el('p', { textContent: T('Burada senden başka kimse yok.') }), ...this.blocks(again), ...shown, el('div', { className: 'row end' }, button(T('Binadan çık'), () => { back(); this.leave() }, 'stop'), button(T('Kapat'), back, 'yes')))); maker.box.hidden = false; return game.aside();
    }
    const input = (label, key, more = {}) => { const i = el('input', { value: s[key], ...more }); i.oninput = () => { s[key] = i.value }; return el('label', {}, label, i) }, far = el('div', { hidden: s.local }, input(T('Sunucu adresi'), 'address', { placeholder: 'ornek.com' }), input(T('Davet kodu (varsa)'), 'code', { maxLength: 24 })), where = v => { s.local = v; far.hidden = v; for (const b of row.children) b.setAttribute('aria-pressed', (b.value === 'here') === v) }, row = el('div', { className: 'row' }, ...[['here', T('Bu bilgisayarda dene')], ['far', T('Bir sunucuya bağlan')]].map(([value, t]) => { const b = button(t, () => where(value === 'here')); b.value = value; return b }));
    const form = el('form', {}, el('h2', { textContent: T('Çevrimiçi kuluçka merkezi') }), el('p', { textContent: T('Herkes binanın önünde buluşur. Her şirketin bir katı var. Adını ve şirketinin adını sen yazarsın, Claude hesabından hiçbir şey okunmaz.') }), input(T('Adın'), 'name', { required: true, minLength: 2, maxLength: 24 }), input(T('Şirketinin adı'), 'company', { required: true, minLength: 2, maxLength: 24, placeholder: T('Örnek: közcan') }), el('fieldset', {}, el('legend', { textContent: T('Nereye bağlanalım?') }), row), far, ...doors, ...shown, el('div', { className: 'row end' }, button(T('Vazgeç'), back), el('button', { type: 'submit', className: 'yes', textContent: T('Bağlan') }))); where(s.local);
    form.onsubmit = e => { e.preventDefault(); back(); this.connect() }; maker.box.replaceChildren(form); maker.box.hidden = false; game.aside();
  }
  blocks(again) { const { settings: s } = this; return s.blocked.length ? [el('h3', { textContent: T('Engellediğin kişiler') }), el('ul', {}, ...s.blocked.map(b => el('li', {}, el('div', { textContent: b.name }), button(T('Engeli kaldır'), () => { s.blocked = s.blocked.filter(x => x !== b); this.save(); this.say(T('Engel, bir sonraki bağlanışta kalkar.')); again() }))))] : [] }

  // ---------- coming and going ----------
  async connect() {
    const { settings: s, game } = this; if (this.state !== 'off') return; this.save(); this.state = 'wait'; this.say(T('Bağlanıyor…'), 20);
    this.tell('connect', { local: s.local, address: s.address, hello: { name: s.name, company: s.company, look: lookFor(game.team.patron?.answers ?? {}), open: s.open, jokes: s.jokes, code: s.local ? '' : s.code.trim(), blocked: s.blocked.map(b => b.tag) } });
  }
  leave() { this.tell('leave') }
  /** Black for a moment, while the place changes. */
  async fade(work) { const box = $('fade'); box.classList.add('on'); await wait(this.game.testing ? 20 : 300); try { await work() } finally { await wait(this.game.testing ? 5 : 80); box.classList.remove('on') } }
  async ready() { return this.places ??= await openPlaces(this.game) }
  hear(m) {
    const p = this.people.get(m.id); this.log?.push(m); switch (m.type) {
      case 'welcome': this.state = 'on'; this.me = m.id; this.voice.muted.clear(); play('yes'); break;
      case 'place': this.arrive(m); break;
      case 'floors': this.floors = m.list; if (this.places) showList(this.places, m.list); this.drawLift(); { const mine = m.list.find(f => f.id === this.me), others = (mine?.people ?? 0) - (this.place === 'floor' && this.where === this.me ? 1 : 0); if (others < 1) this.visitors.clear() } break;
      case 'enter': p?.dispose(); if (m.id !== this.me) this.people.set(m.id, new Guest(this.game, m)); break;
      case 'leave': p?.dispose(); this.people.delete(m.id); this.voice.forget(m.id); break;
      case 'moves': for (const g of m.list) this.people.get(g.id)?.to(g); break;
      case 'jokes': if (p) p.card.jokes = m.yes; break;
      case 'visit': this.visitors.add(m.id); this.sent.clear(); this.sendPlan(m.id); { const f = this.floors.find(f => f.id === m.id); this.say(T('{0} katına geldi', f?.company ?? T('Bir misafir'))); play('ding') } break;
      case 'knock': this.knocks = this.knocks.filter(k => k.id !== m.id); if (m.on) { this.knocks.push(m); play('knock') } this.drawKnock(); break;
      case 'wait': this.asked = m.floor; this.say(T('Kapıyı çaldın, cevap bekleniyor…'), 62); play('knock', .6); this.drawLift(); break;
      case 'no': this.asked = 0; play('no'); this.say(reasons()[m.why] ?? ''); this.drawLift(); break;
      case 'plan': this.visit?.read(m).then(() => this.planned?.()); break;
      case 'crew': this.visit?.crew(m.list); break;
      case 'slap': this.slapped(m.from, m.to); break;
      case 'off': this.closed(m.why); break;
      case 'refused': this.game.note(`the program refused a message: ${m.what}`); break;
    }
  }
  closed(why) {
    const was = this.state; this.state = 'off'; this.asked = 0; this.clear(); this.visitors.clear(); this.knocks = []; this.drawKnock(); this.floors = []; this.place = null; this.trip = (this.trip ?? 0) + 1; $('lift').hidden = true; this.voice.stop();
    if (this.away) this.fade(() => { const { floor } = this.game; this.game.enter(floor, floor.hall.x0 + 1.2, WIDE / 2, -Math.PI / 2); this.endVisit() }); else this.endVisit(); this.say(why === 'left' ? T('Binadan çıktın') : reasons()[why === 'gone' && was === 'wait' ? 'refused' : why] ?? T('Bağlantı koptu'), 6);
  }
  clear() { for (const p of this.people.values()) p.dispose(); this.people.clear() }
  endVisit() { const { visit } = this; this.visit = null; this.planned = null; visit?.dispose() }

  /** The server says where you are now. */
  async arrive({ to, floor, why }) {
    const { game } = this, trip = this.trip = (this.trip ?? 0) + 1, before = this.place, still = () => trip === this.trip && this.on; this.clear(); this.asked = 0; this.place = to; this.where = floor; this.moved = null; this.say('', 0); this.drawLift(); if (why === 'kick') this.say(T('Kat sahibi seni dışarı çıkardı.')); if (why === 'gone') this.say(T('Kat sahibi gitti, şirket kapandı.'));
    const places = await this.ready(); if (!still()) return; showList(places, this.floors); if (to === 'floor' && floor !== this.me) { this.endVisit(); this.visit = new Visit(game, floor); const known = new Promise(r => { this.planned = r }); await Promise.race([known, wait(45000)]); if (!still()) return; if (!this.visit?.floor) return this.send('go', { to: 'lift', floor: 0 }) }
    await this.fade(() => { if (!still()) return; if (to === 'plaza') before === 'lift' ? game.enter(places.plaza, LIFT.x, LIFT.z - 1.2, 0) : game.enter(places.plaza, START.x + (this.me * 7 % 5 - 2) * .8, START.z, START.turn); else if (to === 'lift') { this.level = before === 'plaza' || !before ? 0 : this.numberOf(this.last); showLevel(places, String(this.level)); game.enter(places.lift, 0, 1.45, 0) } else { const place = floor === this.me ? game.floor : this.visit.floor; game.enter(place, place.hall.x0 + 1.2, WIDE / 2, -Math.PI / 2); this.last = floor } this.choice = null; if (to !== 'floor' || floor === this.me) this.endVisit(); this.drawLift(); if (to !== 'plaza' || before) play('ding'); this.step(9) });
  }
  numberOf(id) { return this.floors.find(f => f.id === id)?.number ?? 0 }

  // ---------- the lift ----------
  /** Are you in front of a lift? */
  nearLift() { const { you, here, floor } = this.game; if (!you.walking || this.place === 'lift') return false; if (here === floor || here === this.visit?.floor) return you.at.x < here.hall.x0 + 1.9 && here.at(you.at.x, you.at.z) === here.hall; return here === this.places?.plaza && you.at.z > 11 && Math.abs(you.at.x) < 4.2 }
  drawLift() {
    const box = $('lift'), show = this.on && this.place === 'lift' && this.game.here === this.places?.lift; box.hidden = !show; if (!show) return; this.game.you.release(); const list = [{ id: 0, number: 0, company: T('Giriş ve meydan'), open: true }, ...this.floors], row = f => { const b = el('button', { type: 'button', onclick: () => { b.blur(); this.ride(f) } }, el('b', { textContent: f.number }), el('span', { textContent: f.company }), el('i', { textContent: !f.id ? '' : f.id === this.me ? T('senin katın') : f.open ? T('açık') : T('kapı kilitli') })); b.setAttribute('aria-pressed', this.choice?.id === f.id); return b };
    box.replaceChildren(el('h2', { textContent: T('Hangi kat?') }), ...list.map(row), el('p', { textContent: this.asked ? T('Kapıyı çaldın, cevap bekleniyor…') : this.at && this.choice ? T('Kapı kilitli. F · Kapıyı çal') : T('Tıkla ya da numarasına bas') }));
  }
  async ride(f) {
    if (this.going || this.asked || !this.on || this.place !== 'lift') return; const trip = this.trip, { places } = this, from = this.level ?? 0, to = f.number, steps = Math.min(8, Math.max(1, Math.abs(to - from))); this.going = 1; this.at = false; this.choice = f; this.drawLift(); play('ride'); for (let i = 1; i <= steps; i++) { await wait(this.game.testing ? 5 : 1700 / steps); showLevel(places, String(Math.round(from + (to - from) * i / steps))) } this.level = to; this.going = 0; if (trip !== this.trip || !this.on) return; play('ding'); this.at = true; const now = this.floors.find(x => x.id === f.id); if (!f.id) this.send('go', { to: 'plaza', floor: 0 }); else if (f.id === this.me || now?.open) this.send('go', { to: 'floor', floor: f.id }); else if (!now) { this.choice = null; this.say(T('Bu şirket artık burada değil.')) } this.drawLift();
  }
  knock() { if (this.at && this.choice?.id && !this.asked) this.send('go', { to: 'floor', floor: this.choice.id }) }
  /** Keys, before the game uses them. */
  press(code) {
    if (code === 'KeyF') { if (this.nearLift()) { if (!this.on) this.open(); else this.send('go', { to: 'lift', floor: 0 }); return true } if (this.place === 'lift' && this.away) { this.knock(); return true } } if (code === 'KeyP' && this.on) { this.open(); return true }
    if (this.place === 'lift' && this.away && /^Digit\d$/.test(code)) { const n = +code.at(-1), f = n ? this.floors.find(f => f.number === n) : { id: 0, number: 0 }; if (f) this.ride(f); return true } if (code === 'KeyQ' && this.on && this.slap()) return true; return this.away && ['KeyB', 'KeyO', 'KeyE'].includes(code) && (this.home(), true);
  }
  hint() { if (!this.game.you.walking) return ''; if (this.saidFor > 0) return this.said; if (this.nearLift()) return this.on ? T('F · Asansöre bin') : T('F · Çevrimiçi binaya bağlan'); const g = this.on && this.facing(); return g ? g.card.jokes && this.settings.jokes ? `${g.card.name} · ${T('Q · Tokat')}` : g.card.name : '' }

  // ---------- somebody is at your door ----------
  drawKnock() {
    const box = $('knock'), k = this.knocks[0]; box.hidden = !k; if (!k) return box.replaceChildren(); const answer = yes => { this.send('answer', { id: k.id, yes }); this.knocks = this.knocks.filter(x => x !== k); this.drawKnock() }, buttons = [button(T('İçeri al'), () => answer(true), 'yes'), button(T('Şimdi olmaz'), () => answer(false))]; buttons.forEach((b, i) => { b.dataset.key = i + 1 }); box.replaceChildren(el('p', { textContent: T('{0} ({1}) kapını çalıyor. İçeri girsin mi?', k.name, k.company) }), ...buttons);
  }

  // ---------- what a visitor gets ----------
  /** Places, looks and colors. No names, no jobs, no rules, no work. */
  planOf() {
    const { team, floor, crew, decor } = this.game, projects = team.projects.filter(p => floor.offices.has(p.id) || floor.closed.has(p.id)), slot = new Map(projects.filter(p => !p.hidden && floor.offices.has(p.id)).map(p => [p.id, p.slot])), place = r => r.role === 'chief' ? -1 : slot.get(r.project);
    // an office that was drawn from the words of the owner shows its topic, so a guest gets a plain one with the same desks and colors
    const room = ({ kind = 'studio', accent, floor: ground, design: d }) => { if (d) { kind = Object.keys(kinds).reverse().find(k => kinds[k].desks === d.desks) ?? 'studio'; accent ??= d.accent; ground ??= d.floor } return { kind, ...(accent ? { accent } : {}), ...(ground ? { floor: ground } : {}) } };
    return { offices: projects.map(p => slot.has(p.id) ? { slot: p.slot, hidden: false, ...room(p), ...(floor.offices.get(p.id).desks > FEW ? { desks: floor.offices.get(p.id).desks } : {}) } : { slot: p.slot, hidden: true }), workers: crew.staff.people.filter(p => place(p.record) !== undefined).slice(0, 200).map(p => ({ n: this.number(p), slot: place(p.record), desk: crew.deskOf(p.record), look: lookFor(p.record.answers) })), things: decor.list.map(t => t.record).filter(t => t.room === 'boss' || t.room === 'hall' || slot.has(t.room)).map(({ kind, room, color = 0, x, y, z, turn }) => ({ kind, slot: room === 'boss' ? -1 : room === 'hall' ? -2 : slot.get(room), color, x, y, z, turn: tidy(angle(turn)) })) };
  }
  number(p) { if (!this.numbers.has(p.record)) this.numbers.set(p.record, this.numbers.size % 999); return this.numbers.get(p.record) }
  sendPlan(to) { this.send('plan', { to, ...this.planOf() }) }
  /** Something changed on your floor: the visitors get a new plan a moment later. */
  changed() { if (this.visitors.size) this.fresh = 1 }

  // ---------- slaps, only when both said yes ----------
  facing() { const { you } = this.game; let best = null, near = 2.4; for (const g of this.people.values()) { if (!g.person.group.visible) continue; const { x, z } = g.person.group.position, dx = x - you.eye.x, dz = z - you.eye.z, d = Math.hypot(dx, dz); if (d < near && (-Math.sin(you.turn) * dx - Math.cos(you.turn) * dz) / d > .8) { best = g; near = d } } return best }
  slap() { const g = this.facing(); if (!g) return false; if (!this.settings.jokes) this.say(T('Önce "Şakalara açığım" seçeneğini aç (P).')); else if (!g.card.jokes) this.say(T('{0} şakalara açık değil.', g.card.name)); else { this.step(9); this.send('slap', { id: g.card.id }) } return true }
  slapped(from, to) {
    const { crew, you } = this.game, { slaps } = crew, a = this.people.get(from), b = this.people.get(to), hit = () => { if (b) { struck(b.person); slaps.clap(slaps.cheek(b.person), slaps.loud(b.person.group.position)) } else if (to === this.me) slaps.hurt() }; if (from === this.me && b) return slaps.arm(hit, b.person.group.position, b.person.bones.head.getWorldPosition(new THREE.Vector3()).y);
    if (a) { swing(a.person); play('swing', slaps.loud(a.person.group.position)); let t = 0; slaps.going.push({ tick: dt => (t += dt) > HIT && (hit(), true) }) } this.gotSlap = (this.gotSlap ?? 0) + 1;
  }

  // ---------- every frame ----------
  /** Where you are, ten times a second, and only when it changed. */
  step(dt) {
    if (!this.on || !this.place || this.place === 'lift' || (this.since = (this.since ?? 0) + dt) < .1) return; const { you, here, floor } = this.game, should = this.place === 'plaza' ? this.places?.plaza : this.where === this.me ? floor : this.visit?.floor; if (here !== should) return; this.since = 0;
    const sits = !you.walking, m = sits ? { x: CHAIR.x, y: 0, z: CHAIR.z, turn: 3.14, pose: 'sit' } : { x: tidy(you.at.x), y: tidy(Math.max(0, you.body.y)), z: tidy(you.at.z), turn: tidy(angle(you.turn + Math.PI)), pose: you.low ? 'crouch' : you.body.y > .02 || you.speed > 2.6 ? 'run' : you.speed > .15 ? 'walk' : 'stand' }, key = JSON.stringify(m); if (key !== this.moved) { this.moved = key; this.send('move', m) }
  }
  update(dt) {
    this.saidFor = Math.max(0, this.saidFor - dt); const { game } = this; if (!this.on) return; this.step(dt); this.voice.update(dt); for (const g of this.people.values()) g.update(dt, game.here, game.you.eye); this.visit?.update(dt);
    if (this.fresh && (this.fresh -= dt) <= 0) { this.fresh = 0; this.sent.clear(); for (const id of this.visitors) this.sendPlan(id) }
    if (this.visitors.size && (this.steps = (this.steps ?? 0) - dt) <= 0) { this.steps = .2; const count = `${game.crew.staff.people.length} ${[...game.floor.offices.values()].map(r => r.world.id)}`; if (count !== this.count) { if (this.count !== undefined) this.changed(); this.count = count } const list = []; for (const p of game.crew.staff.people) { const n = this.number(p), { x, z } = p.group.position, pose = p.pose === 'ask' ? 'explain' : poses.has(p.pose) ? p.pose : 'stand', one = { n, x: tidy(x), z: tidy(z), turn: tidy(angle(p.group.rotation.y)), pose }, key = JSON.stringify(one), hidden = p.record.project && game.team.projects.find(q => q.id === p.record.project)?.hidden; if (!hidden && this.sent.get(n) !== key) { this.sent.set(n, key); list.push(one) } } if (list.length) this.send('crew', { list }) }
  }
  /** The small pictures for the reflections are taken without people. */
  shown(yes) { for (const g of [...this.people.values(), ...(this.visit?.workers.values() ?? [])]) { g.person.group.visible = yes && !g.hidden; if (g.tag) g.tag.visible = g.dot.visible = false } }
}
const reasons = () => ({ version: T('Sürümler farklı: ikinizin de programı aynı sürüm olmalı.'), code: T('Davet kodu yanlış.'), full: T('Bina şu an dolu.'), name: T('Bu şirket adı şu an kullanılıyor ya da uygun değil. Başka bir ad yaz.'), banned: T('Bu sunucuya giremezsin.'), busy: T('Kapıyı açan olmadı.'), wait: T('Biraz beklemen gerekiyor.'), closed: T('Bu şirket artık burada değil.'), answer: T('Şimdi müsait değil.'), far: T('Çok uzaksın.'), jokes: T('İkinizin de "Şakalara açığım" demesi gerekiyor.'), address: T('Sunucu adresi doğru görünmüyor.'), form: T('Adını ve şirket adını kontrol et: 2-24 harf.'), unreachable: T('Sunucuya ulaşılamadı.'), refused: T('Sunucu bağlantıyı kabul etmedi.'), gone: T('Bağlantı koptu') });

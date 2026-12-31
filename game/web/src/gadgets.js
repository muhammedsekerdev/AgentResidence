// The computer on your desk and the television on the wall. Both use a real browser that belongs to the program (Web.cs):
// it lies over the page, so this file only says where it is. The computer also shows what every agent does.
import * as THREE from 'three';
import { T } from './words.js';

const el = (tag, more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), more); e.append(...inside); return e }, button = (textContent, onclick, more) => el('button', { type: 'button', textContent, onclick, ...more });
const BAR = 52;

export class Gadgets {
  /** open: 'pc', 'tv' or null, the one that fills your window. tvMode: 'off', 'full', 'small' (in the corner) or 'wall'. */
  constructor(game) {
    Object.assign(this, { game, open: null, moving: null, tvMode: 'off', app: 'agents', home: { tv: 'https://www.youtube.com/', pc: 'https://www.google.com/' }, volume: +(localStorage.tvVolume ?? .6), state: { pc: { tabs: [] }, tv: { tabs: [] } }, sent: {}, frames: 0 });
    this.box = document.getElementById('gadget'); this.bar = document.getElementById('small'); game.tell({ type: 'web', act: 'reset' }); addEventListener('resize', () => this.layout()); setInterval(() => { if (this.open === 'pc') this.clock() }, 5000);
  }
  get works() { return this.game.floor.boss?.works ?? {} }
  tell(on, act, more) { this.game.tell({ type: 'web', act, on, ...more }) }

  // ---------- what the two screens show in the room ----------
  start() {
    const make = (work, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; work.mesh.userData.map = map; return { pen: c.getContext('2d', { alpha: false }), map, w, h } }, { pc, tv } = this.works; if (!pc) return; pc.gadget = 'pc'; tv.gadget = 'tv'; tv.reach = 6; this.works.costs.reach = 3.6; this.pcView = make(pc, 1280, 720); this.tvView = make(tv, 960, 540); this.refresh(); this.rest();
  }
  /** A television that you put somewhere shows the same as the big one. */
  hang(thing) { if (!thing.work || !this.tvView) return; thing.work.gadget = 'tv'; thing.work.reach = 5; thing.work.mesh.userData.map = this.tvView.map }
  /** All televisions that you can see now, and the next one. */
  get sets() { const { decor, floor } = this.game, all = [[this.works.tv, floor.boss]]; for (const t of decor?.list ?? []) if (t.work && decor.roomOf(t)) all.push([t.work, decor.roomOf(t)]); return all.filter(s => s[0]) }
  /** The television without a video. */
  rest() { const { pen, map, w, h } = this.tvView; const g = pen.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1c2136'); g.addColorStop(1, '#0c0f1a'); pen.fillStyle = g; pen.fillRect(0, 0, w, h); pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#eef2ff'; pen.font = '600 54px "Segoe UI"'; pen.fillText(T('Televizyon'), w / 2, h / 2 - 20); pen.fillStyle = '#8f9cc4'; pen.font = '28px "Segoe UI"'; pen.fillText(T('Yakınına gel ve F tuşuna bas'), w / 2, h / 2 + 44); map.needsUpdate = true }
  async frame(data) { if (this.tvMode === 'off') return; const picture = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + data)).blob()); if (this.tvMode !== 'off') { const { pen, map, w, h } = this.tvView, k = Math.min(w / picture.width, h / picture.height); pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h); pen.drawImage(picture, (w - picture.width * k) / 2, (h - picture.height * k) / 2, picture.width * k, picture.height * k); map.needsUpdate = true; this.frames++ } picture.close() }

  // ---------- every agent and what it does ----------
  agents() {
    const { team, crew } = this.game, { link } = crew, state = r => { const p = crew.personOf(r); if (!p) return ['wait', T('Hazırlanıyor')]; if (p.news?.urgent || p.mail.some(n => n.urgent)) return ['ask', T('Seni bekliyor')]; if (link.busy(r)) return ['on', T('Çalışıyor')]; if (r.agent?.tasks?.length) return ['wait', T('Ekibini bekliyor')]; if (p.news || p.mail.length || link.reports.has(r)) return ['ask', T('Haberi var')]; return ['', T('Boşta')] };
    const row = r => { const [kind, text] = state(r); return { record: r, kind, text, now: link.busy(r) ? r.agent.now.text : r.agent?.last ?? '' } }, groups = [{ name: T('Rezidans'), rows: [team.chief].filter(Boolean).map(row) }, ...team.projects.map(q => ({ name: q.name, rows: [team.managerOf(q), ...team.workersOf(q)].filter(Boolean).map(row) }))]; return groups.filter(g => g.rows.length);
  }
  refresh() { this.old = true }
  redraw() {
    this.old = false; if (!this.pcView) return; const groups = this.agents(), all = groups.flatMap(g => g.rows), n = k => all.filter(r => r.kind === k).length, { pen, map, w, h } = this.pcView; pen.fillStyle = '#131a2b'; pen.fillRect(0, 0, w, h); pen.textAlign = 'left'; pen.textBaseline = 'middle'; pen.fillStyle = '#eef2ff'; pen.font = '600 52px "Segoe UI"'; pen.fillText(T('Ajanlar'), 50, 70); pen.font = '30px "Segoe UI"'; pen.fillStyle = '#93a1c6'; pen.fillText(T('{0} çalışıyor · {1} seni bekliyor', n('on'), n('ask')), 330, 74, 900);
    const many = all.length > 18, across = many ? 4 : 3, wide = many ? 300 : 400, high = many ? 64 : 94; // more people get smaller cards
    all.slice(0, many ? 36 : 18).forEach((r, i) => { const x = 50 + (i % across) * wide, y = 130 + Math.floor(i / across) * high, h = high - 14, w = wide - 20; pen.fillStyle = '#1d2740'; pen.fillRect(x, y, w, h); pen.fillStyle = colors[r.kind]; pen.fillRect(x, y, 8, h); pen.fillStyle = '#eef2ff'; pen.font = `600 ${many ? 22 : 28}px "Segoe UI"`; pen.fillText(r.record.answers.name, x + 26, y + h * .34, w - 50); pen.fillStyle = '#93a1c6'; pen.font = `${many ? 18 : 23}px "Segoe UI"`; pen.fillText(r.text, x + 26, y + h * .72, w - 50) }); map.needsUpdate = true;
    if (this.open === 'pc' && this.app === 'agents') this.showAgents();
  }

  // ---------- sit down at the computer, or look at the television ----------
  /** First the camera goes near, then the screen fills the window. */
  use(kind, work = this.works[kind]) {
    if (kind === 'rules') { const { floor, you, crew, team } = this.game, room = floor.at(you.eye.x, you.eye.z); crew.openRules(team.projects.find(p => floor.offices.get(p.id) === room) ?? null); return true }
    const { game } = this, { you, crew } = game; if (!work || this.open || this.moving || crew.busy || crew.maker.open) return false; if (!you.walking && game.state.view !== 'desk') game.setView('desk', true);
    you.zoom = work; you.far = 1; you.mouse.x = you.mouse.y = 0; you.zoomEye.copy(game.camera.position); you.look = game.camera.quaternion.clone(); you.turned = 0; you.keys.clear(); you.body.vx = you.body.vz = 0; you.release(); document.body.classList.add('close'); this.moving = { kind, left: 1.1 }; return true;
  }
  update(dt) {
    if ((this.wait = (this.wait ?? 0) - dt) <= 0 && this.old) { this.wait = .3; this.redraw() }
    if (this.moving && (this.moving.left -= dt) <= 0) { const { kind } = this.moving; this.moving = null; this.fill(kind) }
    if (this.tvMode === 'wall' || this.tvMode === 'small') { const seen = this.game.here === this.game.floor && this.sets.some(s => s[1].seen) && this.open !== 'pc'; if (seen !== this.watched) { this.watched = seen; this.tell('tv', 'watch', { yes: seen }) } if (this.tvMode === 'wall' && (this.ear = (this.ear ?? 0) - dt) <= 0) { this.ear = .5; this.loud() } }
  }
  fill(kind) {
    this.open = kind; document.body.classList.add('covered', kind); this.box.hidden = false; if (kind === 'pc') { this.showPc(); if (this.app === 'web') this.browse() } else { this.tvMode = 'full'; if (this.watched) { this.watched = false; this.tell('tv', 'watch', { yes: false }) } this.tell('tv', 'fill', { yes: !!this.only }); this.showTv(); this.loud(); if (!this.state.tv.tabs.length) this.tell('tv', 'go', { url: this.home.tv }) } this.layout();
  }
  /** Back to the room. The camera goes back from the screen to your eyes. */
  leave(tv = 'small') {
    const { you, game } = this, { open } = this; if (this.moving) { this.moving = null; return this.back() } if (!open) return; this.open = null; document.body.classList.remove('covered', 'pc', 'tv'); this.box.hidden = true; this.box.replaceChildren(); if (open === 'tv') this.setTv(tv); this.layout(); game.tell({ type: 'focus' }); this.back();
  }
  get you() { return this.game.you }
  back() { const { game } = this, { you } = game; you.leaveScreen(); if (!you.walking) { game.now.eye.copy(game.camera.position); game.now.at.copy(game.camera.position).add(game.camera.getWorldDirection(new THREE.Vector3())) } else you.hold() }
  setTv(mode) { this.tvMode = mode; if (mode === 'off') { this.tell('tv', 'close'); this.state.tv = { tabs: [] }; this.watched = false; this.rest() } else this.tell('tv', 'fill', { yes: true }); this.loud() }
  /** On the wall it is less loud when you are far away. */
  loud() { const { you, here, floor } = this.game; let v = this.volume; if (this.tvMode === 'wall' && you.walking) v *= here === floor ? Math.max(0, ...this.sets.map(([work, room]) => Math.max(room.seen ? .12 : 0, Math.min(1, 1.3 - you.place(work).p.distanceTo(you.eye) / 11)))) : 0; v = Math.round(v * 50) / 50; if (v !== this.heard) { this.heard = v; this.tell('tv', 'volume', { value: v }) } }

  // ---------- somebody comes to you ----------
  /** A big television makes room for the person. After your answer it is big again. The computer shows the card at its side. */
  visitor(p) { if (p && this.open === 'tv') { this.again = true; this.leave('small') } else if (!p && this.again) { this.again = false; if (this.tvMode === 'small') setTimeout(() => { if (!this.game.crew.staff.talking && this.tvMode === 'small') this.use('tv') }, 900) } this.layout() }

  // ---------- where the real browser lies ----------
  layout() {
    const W = innerWidth, H = innerHeight, k = devicePixelRatio, put = (on, mode, x, y, w, h) => { const place = { mode, x: Math.round(x * k), y: Math.round(y * k), w: Math.round(w * k), h: Math.round(h * k) }, key = JSON.stringify(place); if (this.sent[on] !== key) { this.sent[on] = key; this.tell(on, 'place', place) } }, full = on => this.state[on].full, card = this.open === 'pc' && !document.getElementById('card').hidden;
    document.body.classList.toggle('side', card); if (this.open === 'pc' && this.app === 'web' && !this.panel && this.state.pc.tabs.length) full('pc') && !card ? put('pc', 'front', 0, 0, W, H) : put('pc', 'front', 0, 84, W - (card ? 440 : 0), H - 84 - BAR); else if (this.sent.pc) put('pc', 'hidden', 0, 84, W, H - 84 - BAR);
    if (this.tvMode === 'full') full('tv') ? put('tv', 'front', 0, 0, W, H) : put('tv', 'front', 0, BAR, W, H - BAR); else if (this.tvMode === 'small') { const w = Math.min(420, W * .3), h = w * .5625, y = this.open === 'pc' ? H - BAR - h - 12 : 100; put('tv', 'front', 18, y, w, h); Object.assign(this.bar.style, { left: '18px', top: `${y - 40}px`, width: `${w}px` }) } else if (this.tvMode === 'wall') put('tv', 'behind', 0, 0, 1280, 720); this.bar.hidden = this.tvMode !== 'small'; if (!this.bar.hidden && !this.bar.children.length) this.showSmall();
  }
  slider() { const s = el('input', { type: 'range', min: 0, max: 100, value: this.volume * 100, title: T('Ses') }); s.setAttribute('aria-label', T('Ses')); s.oninput = () => { this.volume = s.value / 100; localStorage.tvVolume = this.volume; for (const o of document.querySelectorAll('#gadget [type=range], #small [type=range]')) o.value = s.value; this.loud() }; return s }
  address(on) { const input = el('input', { type: 'text', spellcheck: false, placeholder: T('Ara ya da adres yaz'), value: this.state[on].url ?? '' }); input.setAttribute('aria-label', T('Adres')); input.onfocus = () => input.select(); const form = el('form', { className: 'address', onsubmit: e => { e.preventDefault(); this.panel = false; this.tell(on, 'go', { url: input.value }); input.blur(); if (on === 'pc') this.browse() } }, input); this.input = input; return form }
  showTv() { this.box.replaceChildren(el('div', { className: 'tools' }, button('YouTube', () => this.tell('tv', 'go', { url: this.home.tv })), button('‹', () => this.tell('tv', 'back'), { title: T('Geri') }), this.address('tv'), el('label', {}, T('Ses'), this.slider()), (b => { b.setAttribute('aria-pressed', !!this.only); b.onclick = () => { this.only = !this.only; b.setAttribute('aria-pressed', this.only); this.tell('tv', 'fill', { yes: this.only }) }; return b })(button(T('Yalnız video'))), button(T('Küçült'), () => this.leave('small')), button(T('Duvarda bırak'), () => this.leave('wall')), button(T('Kapat'), () => this.leave('off'), { className: 'red' }))) }
  showSmall() { this.bar.replaceChildren(button(T('Büyüt'), () => this.use('tv') || this.leave()), this.slider(), button(T('Duvara al'), () => { this.setTv('wall'); this.layout() }), button('×', () => { this.setTv('off'); this.layout() }, { title: T('Kapat') })) }

  // ---------- the computer ----------
  showPc() {
    const app = (name, text) => { const b = button(text, () => { this.panel = false; this.app = name; this.showPc(); if (name === 'web') this.browse(); this.layout() }); b.setAttribute('aria-pressed', this.app === name); return b }; this.time = el('time'); this.main = el('main');
    this.box.replaceChildren(this.main, el('div', { className: 'task' }, app('agents', T('Ajanlar')), app('web', T('Tarayıcı')), button(T('Emir ver'), () => { this.leave(); this.game.crew.openOrder() }), button(T('Televizyon'), () => { this.leave(); this.use('tv') }), this.time, button(T('Bilgisayardan kalk'), () => this.leave(), { className: 'red' }))); this.clock(); if (this.app === 'agents') this.showAgents(); else this.showBrowser();
  }
  clock() { if (this.time) this.time.textContent = new Date().toLocaleTimeString(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' }) }
  showAgents() {
    this.game.crew.link.readTitles();
    const { crew } = this.game, at = this.main.scrollTop, talk = r => { this.leave(); setTimeout(() => crew.openTalk(r), 50) };
    this.main.className = 'agents'; this.main.replaceChildren(...this.agents().map(g => el('section', {}, el('h2', { textContent: g.name }), ...g.rows.map(r => el('article', { className: r.kind }, r.record.picture ? el('img', { src: r.record.picture, alt: '' }) : '', el('div', {}, el('b', { textContent: r.record.answers.name }), ` ${T(r.record.answers.job)}`, crew.link.titleOf(r.record) ? el('span', { className: 'title', textContent: crew.link.titleOf(r.record) }) : '', el('p', { textContent: r.now.length > 240 ? r.now.slice(0, 239) + '…' : r.now })), el('i', { textContent: r.text }), button(T('Konuş'), () => talk(r.record)), ...(crew.link.busy(r.record) ? [button(T('İşi durdur'), () => crew.link.stop(r.record), { className: 'red' })] : [])))))); this.main.scrollTop = at;
  }
  /** The first page of the day opens by itself. */
  browse() { if (this.open !== 'pc') return; this.app = 'web'; if (!this.state.pc.tabs.length && !this.asked) { this.asked = true; this.tell('pc', 'open', { url: this.home.pc }) } this.showBrowser(); this.layout() }
  showBrowser() {
    const { state: { pc } } = this, typing = document.activeElement === this.input && this.box.contains(this.input) ? this.input.value : null, tab = t => { const e = el('div', { className: t.on ? 'on' : '', title: t.title }, button((t.sound ? '♪ ' : '') + (t.title || T('Yeni sekme')), () => { this.panel = false; this.tell('pc', 'select', { tab: t.id }); this.layout() }), button('×', () => this.tell('pc', 'shut', { tab: t.id }), { title: T('Sekmeyi kapat') })); return e };
    const back = button('‹', () => this.tell('pc', 'back'), { title: T('Geri'), disabled: !pc.back }), on = button('›', () => this.tell('pc', 'forward'), { title: T('İleri'), disabled: !pc.forward }), form = this.address('pc'); this.main.className = 'web';
    this.main.replaceChildren(el('div', { className: 'tabs' }, ...pc.tabs.map(tab), button('+', () => { this.panel = false; this.tell('pc', 'new', { url: this.home.pc }) }, { title: T('Yeni sekme') })), el('div', { className: 'tools' }, back, on, button(pc.loading ? '…' : '⟳', () => this.tell('pc', 'reload'), { title: T('Yenile') }), form, button(T('Geçmiş'), () => this.panel ? (this.panel = false, this.showBrowser(), this.layout()) : this.showHistory())), this.panel || ''); if (typing !== null) { this.input.value = typing; this.input.focus(); this.input.setSelectionRange(typing.length, typing.length) }
  }
  async showHistory(find = '') {
    const list = await this.game.question('web', '', { act: 'history', find }) ?? [], sure = (text, all) => { const b = button(text, () => { if (!b.sure) { b.sure = true; b.textContent = T('Emin misin?'); return } this.game.tell({ type: 'web', act: 'forget', all }); setTimeout(() => this.showHistory(), 300) }, { className: 'red' }); return b }; if (this.open !== 'pc' || this.app !== 'web') return;
    if (!this.panel) { const search = el('input', { type: 'search', placeholder: T('Geçmişte ara') }); search.oninput = () => { clearTimeout(this.later); this.later = setTimeout(() => this.showHistory(search.value), 200) }; this.panel = el('div', { className: 'history' }, el('h2', { textContent: T('Geçmiş') }), el('div', {}, search, sure(T('Geçmişi sil'), false), sure(T('Geçmişi, çerezleri ve girişleri sil'), true)), el('ul')) }
    this.panel.lastChild.replaceChildren(...list.map(h => el('li', {}, el('time', { textContent: new Date(h.t).toLocaleString(document.documentElement.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }), button(h.title || h.url, () => { this.panel = false; this.tell('pc', 'go', { url: h.url }); this.browse() }), el('span', { textContent: h.url })))); if (!list.length) this.panel.lastChild.append(el('li', { textContent: T('Geçmiş boş') })); if (!this.panel.isConnected) this.showBrowser(); this.layout();
  }

  // ---------- news from the browser ----------
  hear(on, { event, frame, said }) {
    if (said) return this.game.note('browser: ' + said);
    if (frame) return this.frame(frame); this.state[on] = event; if (on === 'pc') { if (event.tabs.length) this.asked = false; else if (this.open === 'pc' && this.app === 'web' && !this.asked) { this.app = 'agents'; this.showPc() } if (this.open === 'pc' && this.app === 'web') this.showBrowser() } else if (this.open === 'tv' && this.input && document.activeElement !== this.input) this.input.value = event.url ?? ''; this.layout();
  }
}
const colors = { on: '#2f9f74', ask: '#e4683c', wait: '#c9a13c', '': '#56618a' };

// The computer on your desk and the television on the wall. Both use a real browser that belongs to the program (Web.cs):
// it lies over the page, so this file only says where it is. The computer also shows what every agent does.
import * as THREE from 'three';
import { T } from './words.js';

const el = (tag, more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), more); e.append(...inside); return e }, button = (textContent, onclick, more) => el('button', { type: 'button', textContent, onclick, ...more });
const BAR = 52, CENTER = new THREE.Vector2(), RAY = new THREE.Raycaster(), TURN = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3();

export class Gadgets {
  /** open: 'pc', 'tv' or null, the one that fills your window. tvMode: 'off', 'full', 'small' (in the corner) or 'wall'. */
  constructor(game) {
    Object.assign(this, { game, open: null, moving: null, tvMode: 'off', app: 'agents', home: { tv: 'https://www.youtube.com/', pc: 'https://www.google.com/' }, volume: +(localStorage.tvVolume ?? .6), state: { pc: { tabs: [] }, tv: { tabs: [] } }, sent: {}, frames: 0 });
    this.box = document.getElementById('gadget'); this.bar = document.getElementById('small'); game.tell({ type: 'web', act: 'reset' }); addEventListener('resize', () => this.layout()); setInterval(() => { if (this.open === 'pc') this.clock() }, 5000);
    this.looking = this.kept = null; document.addEventListener('pointerlockchange', () => this.locked());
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
    const row = r => { const [kind, text] = state(r); return { record: r, kind, text, ...this.duty(r), now: r.agent?.now?.text ?? r.agent?.last ?? '' } }, groups = [{ name: T('Rezidans'), rows: [team.chief].filter(Boolean).map(row) }, ...team.projects.map(q => ({ name: q.name, rows: [team.managerOf(q), ...team.workersOf(q)].filter(Boolean).map(row) }))]; return groups.filter(g => g.rows.length);
  }
  /** What is this person for? The job that you wrote. A talk from Claude brings its title, and the title says more than the short job that was made of it. */
  duty(r) {
    const job = T(r.answers.job ?? '').trim(), title = this.game.crew.link.titleOf(r).trim(), plain = !job || [T('Koordinatör'), T('Çalışan'), 'Koordinatör', 'Çalışan'].includes(job), what = title && (title.startsWith(job) || plain && r.agent?.kept) ? title : job, role = r.role === 'manager' && !leads(what) ? T('Koordinatör') : '';
    return { role, what, title: title === what ? '' : title };
  }
  refresh() { this.old = true }
  /** The screen on your desk: one heading for each project, and everybody with a name, a title and what they do now. */
  redraw() {
    this.old = false; if (!this.pcView) return; const groups = this.agents(), all = groups.flatMap(g => g.rows), n = k => all.filter(r => r.kind === k).length, { pen, map, w, h } = this.pcView, write = (text, x, y, room, font, color) => { pen.font = font; pen.fillStyle = color; pen.fillText(fit(pen, text, room), x, y) };
    pen.fillStyle = '#131a2b'; pen.fillRect(0, 0, w, h); pen.textAlign = 'left'; pen.textBaseline = 'middle'; write(T('Ajanlar'), 30, 40, 260, '600 42px "Segoe UI"', '#eef2ff'); write(T('{0} çalışıyor · {1} seni bekliyor', n('on'), n('ask')), 300, 43, 940, '28px "Segoe UI"', n('ask') ? '#ff9b74' : '#93a1c6');
    const top = 78, { size, columns } = plan(groups, h - top - 8), { row, name, small } = size, wide = (w - 40) / size.columns; this.shown = columns.flat(); columns.forEach((list, c) => {
      const x = 20 + c * wide, W = wide - 16; let y = top; for (const item of list) {
        if (item.head) { const { head } = item, asks = head.rows.filter(r => r.kind === 'ask').length, H = size.head, mark = asks ? H * .72 : 0; write(head.name, x + 2, y + H * .56, W - mark - 10, `600 ${name}px "Segoe UI"`, '#ffb070'); if (asks) { pen.fillStyle = colors.ask; pen.beginPath(); pen.arc(x + W - mark / 2, y + H * .54, mark / 2, 0, 7); pen.fill(); pen.textAlign = 'center'; write(String(asks), x + W - mark / 2, y + H * .56, mark, `600 ${small}px "Segoe UI"`, '#fff'); pen.textAlign = 'left' } y += H; continue }
        if (item.more) { write(T('+{0} kişi daha', item.more), x + 16, y + size.head * .5, W - 20, `${small}px "Segoe UI"`, '#93a1c6'); y += size.head; continue }
        const { r } = item, H = row - 5; pen.fillStyle = r.kind === 'ask' ? '#4a2a2b' : '#1d2740'; pen.fillRect(x, y, W, H); pen.fillStyle = colors[r.kind]; pen.fillRect(x, y, 7, H); pen.font = `${small}px "Segoe UI"`; const state = Math.min(W * .5, pen.measureText(r.text).width);
        pen.textAlign = 'right'; write(r.text, x + W - 8, y + H * .3, W * .5, pen.font, tones[r.kind]); pen.textAlign = 'left'; write(r.record.answers.name, x + 16, y + H * .3, W - state - 34, `600 ${name}px "Segoe UI"`, '#eef2ff'); write([r.role, r.what].filter(Boolean).join(' · '), x + 16, y + H * .74, W - 24, `${small}px "Segoe UI"`, '#b4c0e4'); y += row;
      }
    }); map.needsUpdate = true;
    if (this.open === 'pc' && this.app === 'agents') this.showAgents();
  }

  // ---------- sit down at the computer, or look at the television ----------
  /** First the camera goes near, then the screen fills the window. */
  use(kind, work = this.works[kind]) {
    if (kind === 'rules') { const { floor, you, crew, team } = this.game, room = floor.at(you.eye.x, you.eye.z); crew.openRules(team.projects.find(p => floor.offices.get(p.id) === room) ?? null); return true }
    const { game } = this, { you, crew } = game; if (!work || this.open || this.moving || crew.busy || crew.maker.open) return false; if (!you.walking && game.state.view !== 'desk') game.setView('desk', true); this.see(null);
    you.zoom = work; you.far = 1; you.mouse.x = you.mouse.y = 0; you.zoomEye.copy(game.camera.position); you.look = game.camera.quaternion.clone(); you.turned = 0; you.keys.clear(); you.body.vx = you.body.vz = 0; you.release(); document.body.classList.add('close'); this.moving = { kind, left: this.kept && kind === 'pc' ? .7 : 1.1 }; return true;
  }
  update(dt) {
    if (this.looking) { const { crew, you, state } = this.game; if (crew.busy || you.walking || state.view !== 'desk') { if (this.kept) this.kept.stood = false; this.leave() } } // something else needs you or the camera
    if ((this.wait = (this.wait ?? 0) - dt) <= 0 && this.old) { this.wait = .3; this.redraw() }
    if (this.moving && (this.moving.left -= dt) <= 0) { const { kind } = this.moving; this.moving = null; this.fill(kind) }
    if (this.tvMode === 'wall' || this.tvMode === 'small') { const seen = this.game.here === this.game.floor && this.sets.some(s => s[1].seen) && this.open !== 'pc'; if (seen !== this.watched) { this.watched = seen; this.tell('tv', 'watch', { yes: seen }) } if (this.tvMode === 'wall' && (this.ear = (this.ear ?? 0) - dt) <= 0) { this.ear = .5; this.loud() } }
  }
  fill(kind) {
    if (kind === 'pc' && this.kept) try { return this.goOn() } catch (e) { this.game.note('look around: ' + e); this.kept = null } this.box.classList.remove('away'); this.open = kind; document.body.classList.add('covered', kind); this.box.hidden = false; if (kind === 'pc') { this.showPc(); if (this.app === 'web') this.browse() } else { this.tvMode = 'full'; if (this.watched) { this.watched = false; this.tell('tv', 'watch', { yes: false }) } this.tell('tv', 'fill', { yes: !!this.only }); this.showTv(); this.loud(); if (!this.state.tv.tabs.length) this.tell('tv', 'go', { url: this.home.tv }) } this.layout();
  }
  /** Back to the room. The camera goes back from the screen to your eyes. */
  leave(tv = 'small') { try { this.goAway(tv) } catch (e) { this.game.note('leave: ' + e); this.out() } }
  goAway(tv) {
    const { game } = this, { open, looking, moving } = this; if (moving?.kind === 'tv' && this.kept) return this.sit(); if (moving || looking) { this.moving = null; this.see(null); this.stand(); this.empty(); return this.back() } if (!open) return; this.open = null; document.body.classList.remove('covered', 'pc', 'tv'); this.box.hidden = true; this.box.replaceChildren(); if (open === 'tv') this.setTv(tv); this.layout(); game.tell({ type: 'focus' }); if (this.kept) this.sit(); else this.back();
  }
  get you() { return this.game.you }
  back() { const { game } = this, { you } = game; you.leaveScreen(); if (!you.walking) { you.release(); game.now.eye.copy(game.camera.position); game.now.at.copy(game.camera.position).add(game.camera.getWorldDirection(new THREE.Vector3())) } else you.hold() }
  setTv(mode) { this.tvMode = mode; if (mode === 'off') { this.tell('tv', 'close'); this.state.tv = { tabs: [] }; this.watched = false; this.rest() } else this.tell('tv', 'fill', { yes: true }); this.loud() }
  /** On the wall it is less loud when you are far away. */
  loud() { const { you, here, floor } = this.game; let v = this.volume; if (this.tvMode === 'wall' && you.walking) v *= here === floor ? Math.max(0, ...this.sets.map(([work, room]) => Math.max(room.seen ? .12 : 0, Math.min(1, 1.3 - you.place(work).p.distanceTo(you.eye) / 11)))) : 0; v = Math.round(v * 50) / 50; if (v !== this.heard) { this.heard = v; this.tell('tv', 'volume', { value: v }) } }

  // ---------- look around from the chair, and go on where you were ----------
  /** F8 or the button. The window goes away, but everything in it is kept: the list, the page, and a word that you did not finish. */
  look() {
    const { crew } = this.game; if (this.open !== 'pc' || crew.busy || crew.maker.open) return false; try { this.keep(); this.sit(); this.game.tell({ type: 'focus' }) } catch (e) { this.game.note('look around: ' + e); this.out() } return true;
  }
  keep() {
    const { box, you, input } = this, at = document.activeElement, focus = box.contains(at) ? at : null, typed = this.app === 'web' && input?.isConnected && (focus === input || input.value !== (this.state.pc.url ?? '')) ? input.value : null;
    this.kept = { nodes: [...box.childNodes], input, focus, marked: focus?.selectionStart != null ? [focus.selectionStart, focus.selectionEnd] : null, typed, scroll: [...box.querySelectorAll('main, .history')].map(e => [e.className, e.scrollTop]), stood: you.walking };
    this.open = null; document.body.classList.remove('covered', 'pc'); box.classList.add('away'); if (you.walking) { you.walking = false; this.game.setView('desk') }
  }
  /** The camera goes to your chair, and then the mouse turns your head. First you see the computer. */
  sit() {
    const { you, game: { camera, views } } = this; this.moving = null; you.leaveScreen(); you.keys.clear(); const to = this.works.pc.mesh.getWorldPosition(V).sub(W.set(...views.desk.eye));
    this.see({ turn: Math.atan2(-to.x, -to.z), pitch: Math.atan2(to.y, Math.hypot(to.x, to.z)), way: 0, eye: camera.position.clone(), look: camera.quaternion.clone(), loose: false, locked: false, tip: 0 }); this.layout(); this.grab();
  }
  see(looking) { this.looking = looking; document.body.classList.toggle('looking', !!looking); if (!looking) document.body.classList.remove('hand') }
  /** When the key came from a web page, the game gets the keyboard a moment later: so it asks twice. */
  grab(again = true) { const l = this.looking, { you, game: { canvas } } = this, no = () => { if (again) setTimeout(() => { if (l && this.looking === l && !l.loose && !you.held) this.grab(false) }, 250) }; try { canvas.requestPointerLock()?.catch?.(no) } catch { no() } }
  /** The browser takes the first Escape to give the mouse back. Here it leaves the computer, as always. When another window takes the mouse, you only get it back. */
  locked() {
    const l = this.looking, { you } = this; if (!l) { if (you.held && (this.open || this.moving)) you.release(); return } if (you.held) { l.locked = true; l.loose = false; return } if (performance.now() - (you.gave ?? -1e9) < 500) { l.loose = true; return }
    setTimeout(() => { if (this.looking !== l || you.held || l.loose) return; if (document.hasFocus()) this.leave(); else l.loose = true }, 120);
  }
  head(dt) { const l = this.looking, { camera, views } = this.game; l.way = Math.min(1, l.way + dt * 1.6); l.tip = Math.max(0, l.tip - dt); const k = l.way * l.way * (3 - 2 * l.way); Q.setFromEuler(TURN.set(l.pitch, l.turn, 0)); camera.up.set(0, 1, 0); camera.position.lerpVectors(l.eye, V.set(...views.desk.eye), k); camera.quaternion.slerpQuaternions(l.look, Q, k) }
  /** When the browser did not give the mouse to the game, moving it over the room turns your head too. */
  turn(dx, dy, target) { const l = this.looking, { you, game: { canvas } } = this; if (you.held || !l.locked && !l.loose && target === canvas) { l.turn -= dx * .0021; l.pitch = Math.max(-1.2, Math.min(1.2, l.pitch - dy * .0021)) } if (!you.held) document.body.classList.toggle('hand', target === canvas && !!this.aim()) }
  /** The screen under the mouse pointer, or about in the middle of what you see: the computer, the television or null. */
  aim() {
    const { you, works, game: { camera, floor } } = this, all = [{ kind: 'pc', work: works.pc }, ...this.sets.filter(s => s[1] === floor.boss).map(s => ({ kind: 'tv', work: s[0] }))]; RAY.setFromCamera(you.held ? CENTER : you.mouse, camera); let best = null, far = 99; for (const s of all) { const hit = RAY.intersectObject(s.work.mesh)[0]; if (hit && hit.distance < far) { best = s; far = hit.distance } } if (best || !you.held) return best;
    const way = camera.getWorldDirection(V); let near = .97; for (const s of all) { const n = s.work.mesh.getWorldPosition(W).sub(camera.position).normalize().dot(way); if (n > near) { best = s; near = n } } return best;
  }
  click() { const on = this.aim(); if (on) this.use(on.kind, on.work); else { this.looking.loose = false; this.grab() } }
  /** Keys while you look around. true: nobody else gets this key. Escape is in you.js, before everything else. */
  press(e) {
    const { code } = e, l = this.looking, { you, game: { crew } } = this; if (code === 'F8') { if (!l && this.open !== 'pc') return false; if (!e.repeat) this.toggle(); return true }
    if (!l || crew.maker.open || e.target.closest?.('input, textarea') || /^Digit/.test(code)) return false; if (e.repeat) return true;
    if (code === 'Tab') { document.activeElement?.blur?.(); if (you.held) you.release(); else { l.loose = false; this.grab() } } else if (/^(Key[WASDE]|Space|Arrow\w+)$/.test(code)) l.tip = 2.5; return true;
  }
  /** Also called by the program, when you press F8 in a web page. A key that is held down counts once. */
  toggle() { const now = performance.now(), again = now - (this.pressed ?? -1e9) < 300; this.pressed = now; if (!again) this.looking ? this.use('pc') : this.look() }
  hint() { const l = this.looking, on = this.aim()?.kind; if (!document.getElementById('card').hidden) return ''; if (l.tip) return T('Sandalyede oturuyorsun · Kalkmak için Escape'); return [...(on === 'tv' ? [T('Tıkla · Televizyonu izle')] : []), on === 'pc' ? T('Tıkla ya da F8 · Bilgisayara dön') : T('F8 · Bilgisayara dön'), ...(l.loose ? [T('Tab · Etrafa bak')] : [])].join(' · ') }
  /** You stand again where you stood before you looked around. */
  stand() { if (this.kept?.stood) { this.you.walking = true; this.game.setView('walk') } this.kept = null }
  empty() { this.box.hidden = true; this.box.classList.remove('away'); this.box.replaceChildren() }
  /** The same window again. Only what is new since then is drawn. */
  goOn() {
    const { box, kept } = this, { input, focus, marked, typed } = kept; this.stand(); this.open = 'pc'; document.body.classList.add('covered', 'pc'); box.replaceChildren(...kept.nodes); box.hidden = false; box.classList.remove('away'); this.input = input; this.clock(); if (this.app === 'agents') this.showAgents(); else this.browse(); this.layout();
    if (typed !== null && this.input?.isConnected) this.input.value = typed; const field = focus && focus === input ? this.input : focus; if (field?.isConnected) { field.focus(); if (marked) field.setSelectionRange(...marked) } for (const [name, top] of kept.scroll) { const e = [...box.querySelectorAll('main, .history')].find(e => e.className === name); if (e) e.scrollTop = top } this.tell('pc', 'resume');
  }
  /** The way out that always works: nothing is open, and you are in the room. */
  out() { Object.assign(this, { open: null, moving: null, kept: null }); this.see(null); document.body.classList.remove('covered', 'pc', 'tv', 'side'); this.empty(); if (this.tvMode === 'full') this.tvMode = 'small'; this.you.leaveScreen(); this.you.release(); this.layout(); this.game.tell({ type: 'focus' }) }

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
    this.box.replaceChildren(this.main, el('div', { className: 'task' }, app('agents', T('Ajanlar')), app('web', T('Tarayıcı')), button(T('Emir ver'), () => { this.leave(); this.game.crew.openOrder() }), button(T('Televizyon'), () => { this.leave(); this.use('tv') }), button(T('Etrafa bak'), () => this.look(), { title: 'F8', onmousedown: e => e.preventDefault() }), this.time, button(T('Bilgisayardan kalk'), () => this.leave(), { className: 'red' }))); this.clock(); if (this.app === 'agents') this.showAgents(); else this.showBrowser();
  }
  clock() { if (this.time) this.time.textContent = new Date().toLocaleTimeString(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' }) }
  showAgents() {
    this.game.crew.link.readTitles();
    const { crew } = this.game, at = this.main.scrollTop, talk = r => { this.leave(); setTimeout(() => crew.openTalk(r), 50) };
    const line = r => { const short = r.now.length > 240 ? r.now.slice(0, 239) + '…' : r.now, { record } = r; return el('article', { className: r.kind }, record.picture ? el('img', { src: record.picture, alt: '' }) : '', el('div', {}, el('b', { textContent: record.answers.name }), r.role ? el('small', { textContent: r.role }) : '', crew.link.modes.now(record) === 'auto' ? el('small', { textContent: T('Otomatik izin') }) : '', el('span', { className: 'title', textContent: [r.what, record.agent?.kept && r.title].filter(Boolean).join(' · ') }), short ? el('p', {}, el('em', { textContent: (record.agent?.now ? T('Şimdi') : T('Son sözü')) + ': ' }), short) : ''), el('i', { textContent: r.text }), button(T('Konuş'), () => talk(record)), ...(crew.link.busy(record) ? [button(T('İşi durdur'), () => crew.link.stop(record), { className: 'red' })] : [])) };
    this.main.className = 'agents'; this.main.replaceChildren(...this.agents().map(g => { const asks = g.rows.filter(r => r.kind === 'ask').length; return el('section', {}, el('h2', { textContent: g.name }, asks ? el('span', { className: 'asks', textContent: T('{0} kişi seni bekliyor', asks) }) : ''), ...g.rows.map(line)) })); this.main.scrollTop = at;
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
// ---------- the list on the screen: big letters for a small team, smaller ones when there are many people ----------
const leads = text => [text.toLowerCase(), text.toLocaleLowerCase('tr')].some(t => /ko+rdinat|coordinat/.test(t));
function fit(pen, text, room) { if (pen.measureText(text).width <= room) return text; let a = 0, b = text.length; while (a < b) { const m = (a + b + 1) >> 1; if (pen.measureText(text.slice(0, m).trimEnd() + '…').width <= room) a = m; else b = m - 1 } return text.slice(0, a).trimEnd() + '…' }
const sizes = [[2, 96, 58, 38, 32], [3, 82, 50, 34, 29], [3, 76, 47, 32, 28], [3, 70, 44, 30, 26], [3, 60, 38, 26, 23], [4, 56, 36, 25, 22], [4, 50, 32, 23, 20], [5, 50, 32, 22, 20], [5, 43, 28, 20, 18]].map(([columns, row, head, name, small]) => ({ columns, row, head, name, small }));
/** Groups stay together when there is room. A long group goes on in the next column, with its name again. null: it does not fit. */
function lay(groups, size, high, split) {
  const columns = [[]]; let y = 0; const next = () => { columns.push([]); y = 0 }, put = (item, h) => { columns.at(-1).push(item); y += h }; for (const g of groups) {
    const { head, row } = size, all = head + g.rows.length * row + (g.more ? head : 0); if (y && y + all > high && (!split && all <= high && columns.length < size.columns || y + head + row > high)) next(); put({ head: g }, head);
    for (const r of g.rows) { if (y + row > high) { next(); put({ head: g }, head) } put({ r }, row) } if (g.more) { if (y + head > high) { next(); put({ head: g }, head) } put({ more: g.more }, head) } if (y) y += 6;
  } return columns.length <= size.columns ? columns : null;
}
/** The biggest letters that fit. When nothing fits, the biggest teams get shorter, and a line says how many are left out. Who waits for you stays. */
export function plan(groups, high) {
  for (const size of sizes) { const columns = lay(groups, size, high) ?? (size.columns > 3 ? lay(groups, size, high, true) : null); if (columns) return { size, columns } } const size = sizes.at(-1), less = groups.map(g => ({ ...g, rows: [...g.rows], more: 0 }));
  for (;;) { const g = less.reduce((a, b) => b.rows.length > a.rows.length ? b : a), i = g.rows.findLastIndex(r => r.kind !== 'ask'); if (g.rows.length < 2) { const columns = lay(less, { ...size, columns: 99 }, high).slice(0, size.columns); columns.at(-1).splice(-3); columns.at(-1).push({ more: groups.flatMap(q => q.rows).length - columns.flat().reduce((n, i) => n + (i.r ? 1 : i.more ?? 0), 0) }); return { size, columns } } g.rows.splice(i < 0 ? g.rows.length - 1 : i, 1); g.more++; const columns = lay(less, size, high); if (columns) return { size, columns } }
}
const tones = { on: '#6fd6ad', ask: '#ff9b74', wait: '#e6c56a', '': '#8290b8' };
const colors = { on: '#2f9f74', ask: '#e4683c', wait: '#c9a13c', '': '#56618a' };

// The big computer of an agent. It shows the code that the agent changes now, and the pictures it made.
// The page is drawn again only when something changes, so it costs almost nothing.
import * as THREE from 'three';
import { screenPage } from './shade.js';
import { T } from './words.js';

const W = 1600, H = 900, FONT = '25px Consolas, "Cascadia Mono", monospace', ROW = 35, ROWS = 21;
const words = /(\/\/.*$|'[^']*'|`[^`]*`|"[^"]*")|\b(import|from|export|default|function|const|let|return|if|else|await|async|new|test|expect)\b|\b(\d+)\b|([A-Za-z_]\w*)(?=\()/g;

let dark; const offMap = () => { if (!dark) { dark = new THREE.DataTexture(new Uint8Array([9, 12, 19, 255]), 1, 1); dark.colorSpace = THREE.SRGBColorSpace; dark.needsUpdate = true } return dark };

export class WorkScreen {
  constructor(w, h) { this.w = w; this.h = h; this.pages = []; this.tabs = []; this.at = 0; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenPage()); this.mesh.userData.map = offMap(); this.mesh.renderOrder = 2 }
  start() {
    const c = document.createElement('canvas'); c.width = W; c.height = H; this.pen = c.getContext('2d', { alpha: false }); this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8; this.pages = []; this.tabs = []; this.chosen = false; this.top = null; this.at = 0; this.since = 0; this.shown = 0; this.mesh.userData.map = this.map;
  }
  /** pages: { file, lines: [[' ' | '+' | '-', text]] } for code, or { name, picture: canvas or image } */
  show(pages) { if (!pages.length) { this.pages = []; this.tabs = []; this.mesh.userData.map = offMap(); return this.map?.dispose() } if (!this.pen) this.start(); this.mesh.userData.map = this.map; this.pages = pages; this.at = 0; this.chosen = false; this.begin() }
  /** One page is new or has changed. The screen goes to it, but not while you read another one. */
  put(page) {
    if (!this.pages.length) return this.show([page]); const name = page.file ?? page.name, i = this.pages.findIndex(p => (p.file ?? p.name) === name), old = this.pages[i]; if (old) this.pages[i] = page; else this.pages.push(page); if (this.pages.length > 7) { this.pages.shift(); this.at = Math.max(0, this.at - 1) }
    const at = this.pages.indexOf(page); if (this.chosen) { if (this.at === at) this.shown = page.lines?.length ?? 0; return this.draw() } this.at = at; this.begin(); if (page.lines) { this.shown = Math.min(page.lines.length, Math.max(6, (old?.lines?.length ?? 0) - 2)); this.draw() }
  }
  /** You chose a file: the whole file is shown, and the screen stays on it until you leave. */
  open(i) { if (!this.pages[i]) return; this.at = i; this.chosen = true; this.top = null; this.shown = this.pages[i].lines?.length ?? 0; this.draw() }
  leave() { if (!this.pen) return; this.chosen = false; this.top = null; this.since = 0; this.draw() }
  /** Which tab is at this place? u, v: 0 to 1 from the lower left corner. */
  tabAt(u, v) { const x = u * W, y = (1 - v) * H; return y > 62 ? -1 : this.tabs.findIndex(t => x >= t.x && x < t.x + t.w) }
  get long() { return (this.pages[this.at]?.lines?.length ?? 0) > ROWS }
  scroll(n) { const all = this.pages[this.at]?.lines?.length ?? 0; if (all <= ROWS) return; this.top = Math.max(0, Math.min(all - ROWS, (this.top ?? all - ROWS) + n)); this.draw() }
  begin() { this.since = 0; const p = this.pages[this.at]; this.shown = p?.lines ? Math.min(6, p.lines.length) : 0; this.draw() }
  /** New lines come one after another, then the next page follows. */
  tick(dt, busy = true) {
    const p = this.pages[this.at]; if (!p || this.chosen) return; this.since += dt;
    if (p.lines && this.shown < p.lines.length) { if (busy && this.since > .55) { this.since = 0; this.shown = Math.min(p.lines.length, this.shown + Math.ceil((p.lines.length - this.shown) / 40)); this.draw() } return }
    if (this.pages.length > 1 && this.since > (p.lines ? 9 : 7)) { this.at = (this.at + 1) % this.pages.length; this.begin() }
  }
  draw() {
    const p = this.pen, page = this.pages[this.at]; p.fillStyle = '#121826'; p.fillRect(0, 0, W, H); p.textBaseline = 'middle';
    p.fillStyle = '#0c111c'; p.fillRect(0, 0, W, 58); let x = 0; p.font = '23px "Segoe UI"';
    this.tabs = []; this.pages.forEach((q, i) => { const t = q.file ?? q.name, w = Math.min(p.measureText(t).width + 52, W / this.pages.length); this.tabs.push({ x, w }); if (i === this.at) { p.fillStyle = '#1b2437'; p.fillRect(x, 0, w, 58); p.fillStyle = '#e4683c'; p.fillRect(x, 0, w, 4) } p.fillStyle = i === this.at ? '#eef2ff' : '#7f8db3'; p.fillText(t, x + 26, 31, w - 40); x += w });
    if (page?.picture) { const { width, height } = page.picture, s = Math.min((W - 80) / width, (H - 138) / height), w = width * s, h = height * s; p.drawImage(page.picture, (W - w) / 2, 58 + (H - 98 - h) / 2, w, h) }
    if (page?.lines) {
      p.font = FONT; const first = this.top ?? Math.max(0, this.shown - ROWS), end = Math.min(this.shown, first + ROWS); let number = 1; for (let i = 0; i < first; i++) if (page.lines[i][0] !== '-') number++;
      for (let i = first; i < end; i++) {
        const [sign, text] = page.lines[i], y = 84 + (i - first) * ROW; if (sign !== ' ') { p.fillStyle = sign === '+' ? '#1d4a37' : '#54282f'; p.fillRect(0, y - ROW / 2, W, ROW) }
        p.fillStyle = '#5f6c90'; p.textAlign = 'right'; if (sign !== '-') p.fillText(number++, 74, y); p.textAlign = 'left'; p.fillStyle = sign === '+' ? '#7ee2a8' : '#ff9a9a'; if (sign !== ' ') p.fillText(sign, 92, y);
        let from = 0, at = 124; const put = (t, color) => { p.fillStyle = color; p.fillText(t, at, y); at += p.measureText(t).width }; for (const m of text.matchAll(words)) { put(text.slice(from, m.index), '#dbe3f5'); put(m[0], m[1] ? m[1].startsWith('//') ? '#7f8db3' : '#c3e88d' : m[2] ? '#c792ea' : m[3] ? '#f78c6c' : '#82aaff'); from = m.index + m[0].length } put(text.slice(from), '#dbe3f5');
        if (i === this.shown - 1 && this.shown < page.lines.length) { p.fillStyle = '#ffcb6b'; p.fillRect(at + 3, y - 14, 3, 28) }
      }
    }
    const add = page?.lines?.slice(0, this.shown).filter(l => l[0] === '+').length ?? 0, less = page?.lines?.slice(0, this.shown).filter(l => l[0] === '-').length ?? 0; p.fillStyle = '#e4683c'; p.fillRect(0, H - 40, W, 40); p.fillStyle = '#fff'; p.font = '600 22px "Segoe UI"'; p.fillText(page?.lines ? `+${add}  −${less}` : page?.picture ? page.note ?? T('Ekran görüntüsü') : '', 26, H - 19); this.map.needsUpdate = true;
  }
}

// ---------- samples. All of this is made up ----------
const lines = text => text.replace(/^\n/, '').split('\n').map(l => [l[0], l.slice(1)]);
const loginPicture = () => {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const p = c.getContext('2d'), g = p.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, '#f4e3c8'); g.addColorStop(1, '#d98f6b'); p.fillStyle = g; p.fillRect(0, 0, 1280, 720);
  for (let i = 0; i < 26; i++) { p.fillStyle = ['#8c3b2e', '#2f5a5c', '#c98b3a', '#3b4a6b', '#5d6f4e'][i * 7 % 5]; const h = 150 + i * 53 % 90; p.fillRect(40 + i * 21, 610 - h, 18, h) } p.fillStyle = '#6b4730'; p.fillRect(30, 610, 560, 14); p.fillStyle = '#fffaf1'; p.beginPath(); p.roundRect(720, 110, 430, 500, 26); p.fill();
  p.fillStyle = '#2a2433'; p.font = '600 40px Georgia'; p.fillText(T('Kitap Kulübü'), 768, 190); p.font = '22px "Segoe UI"'; p.fillStyle = '#6b6275'; p.fillText(T('Okuduklarını arkadaşlarınla paylaş.'), 768, 228); for (const [y, t] of [[270, T('E-posta')], [360, T('Şifre')]]) { p.fillStyle = '#4a4254'; p.font = '18px "Segoe UI"'; p.fillText(t, 768, y); p.strokeStyle = '#d3c7b6'; p.lineWidth = 2; p.beginPath(); p.roundRect(768, y + 12, 334, 46, 10); p.stroke() }
  p.fillStyle = '#2f7f5b'; p.beginPath(); p.roundRect(768, 462, 334, 54, 12); p.fill(); p.fillStyle = '#fff'; p.font = '600 22px "Segoe UI"'; p.fillText(T('Giriş yap'), 890, 496); return c;
};
const code = (file, text) => ({ file, lines: lines(text) });
const api = code('session.ts', `
 import { http } from './http';
 
-export function signIn(email) {
-  return http.post('/login', { email });
+export async function signIn(email, password) {
+  const answer = await http.post('/login', { email, password });
+  if (answer.status === 401) return { ok: false };
+  return { ok: true, user: answer.body.user };
 }
+
+export const signOut = () => http.post('/logout');`), style = code('login.css', `
 .login {
   display: grid;
-  gap: 8px;
+  gap: 16px;
+  max-width: 420px;
+  margin-inline: auto;
 }
+
+.login [role='alert'] {
+  color: #a8322a;
+  font-weight: 600;
+}`), form = code('LoginForm.tsx', `
 import { useState } from 'react';
-import { Button } from './Button';
+import { Button, TextField } from './ui';
+import { signIn } from '../api/session';
 
 export function LoginForm({ onDone }) {
   const [email, setEmail] = useState('');
+  const [password, setPassword] = useState('');
+  const [error, setError] = useState('');
 
-  const send = () => onDone(email);
+  async function send(event) {
+    event.preventDefault();
+    const result = await signIn(email, password);
+    if (result.ok) return onDone(result.user);
+    setError('${T('E-posta ya da şifre yanlış.')}');
+  }
 
   return (
-    <form>
+    <form onSubmit={send}>
+      <TextField label="${T('E-posta')}" value={email} onChange={setEmail} />
+      <TextField label="${T('Şifre')}" type="password" onChange={setPassword} />
+      {error && <p role="alert">{error}</p>}
       <Button>${T('Giriş yap')}</Button>
     </form>
   );
 }`), test = code('LoginForm.test.tsx', `
 import { render, screen } from './setup';
 import { LoginForm } from './LoginForm';
 
+test('${T('yanlış şifrede uyarı çıkar')}', async () => {
+  const { user } = render(<LoginForm onDone={fail} />);
+  await user.type(screen.getByLabelText('${T('E-posta')}'), 'a@example.test');
+  await user.click(screen.getByText('${T('Giriş yap')}'));
+  expect(screen.getByRole('alert')).toBeVisible();
+});
+
+test('${T('doğru şifrede ana sayfa açılır')}', async () => {
+  const done = watch();
+  render(<LoginForm onDone={done} />);
+  expect(done).toHaveBeenCalledTimes(1);
+});`), setup = code('setup.ts', `
 import { createUser, renderPage } from './tools';
 
-export const render = renderPage;
+export function render(page) {
+  return { ...renderPage(page), user: createUser() };
+}`), table = code('0007_books.sql', `
+create table books (
+  id        integer primary key,
+  title     text not null,
+  author    text not null,
+  pages     integer check (pages > 0)
+);
+
+create index books_author on books (author);`), books = code('books.ts', `
 import { db } from './db';
 
+export const byAuthor = name =>
+  db.all('select * from books where author = ?', [name]);
+
 export const allBooks = () => db.all('select * from books');`);
const game = code('turn.ts', `
 import { cards, roll } from './deck';
 
 export function endTurn(game) {
-  game.turn++;
+  for (const land of game.lands) {
+    land.gold += land.tax - land.army * 2;
+    if (land.gold < 0) land.trust -= 5;
+  }
+  game.card = roll(cards, game.seed);
+  game.turn += 1;
   return game;
 }`), balance = code('turn.test.ts', `
 import { endTurn } from './turn';
 
+test('${T('ordu büyürse altın azalır')}', () => {
+  const land = { gold: 10, tax: 4, army: 6, trust: 50 };
+  endTurn({ lands: [land], turn: 1, seed: 7 });
+  expect(land.gold).toBe(2);
+});`), lessonPage = code('lesson.ts', `
 export const lesson = {
   title: '${T('Fonksiyon nedir?')}',
-  steps: [],
+  steps: [
+    '${T('Fonksiyon bir tariftir.')}',
+    '${T('Girdi alır, iş yapar, sonuç verir.')}',
+    '${T('Aynı tarif tekrar tekrar kullanılır.')}',
+  ],
+  example: '${T('const topla = (a, b) => a + b;')}',
 };`), quiz = code('quiz.ts', `
 import { lesson } from './lesson';
 
+export function check(answer) {
+  const right = answer.includes('=>');
+  return right ? '${T('Doğru!')}' : '${T('Bir daha dene: ok işareti eksik.')}';
+}`);
let picture; const samples = { manager: () => [test, setup], w1: () => [form, api, style, { name: T('giris-sayfasi.png'), picture: picture ??= loginPicture() }], w2: () => [table, books], w3: () => [api, test], w4: () => [style, { name: T('giris-sayfasi.png'), picture: picture ??= loginPicture() }] };

/** Made-up pages for a desk. The project decides what they are about. */
export function samplesFor(kind, desk, team) {
  if (desk === 'chief') return [{ name: T('projeler'), picture: overview(team) }]; if (desk[0] === 'w') desk = 'w' + ((desk.slice(1) - 1) % 4 + 1); const set = { strategy: [[game, balance], [balance, game], [game], [balance]], learning: [[lessonPage, quiz], [quiz, lessonPage], [lessonPage], [quiz]] }[kind]; if (!set) return samples[desk](); return desk === 'manager' ? [balance, quiz].slice(kind === 'learning' ? 1 : 0, kind === 'learning' ? 2 : 1) : set[desk[1] - 1];
}
/** The head coordinator sees all projects. */
export function overview(team, state) {
  const c = document.createElement('canvas'); c.width = 1520; c.height = 760; const p = c.getContext('2d'); p.fillStyle = '#121826'; p.fillRect(0, 0, 1520, 760); p.fillStyle = '#eef2ff'; p.font = '600 44px "Segoe UI"'; p.fillText(T('Bütün projeler'), 40, 70);
  team.projects.slice(0, 5).forEach((q, i) => { const y = 120 + i * 124; p.fillStyle = '#1b2437'; p.beginPath(); p.roundRect(40, y, 1440, 104, 16); p.fill(); p.fillStyle = '#e4683c'; p.fillRect(40, y + 20, 7, 64); p.fillStyle = '#eef2ff'; p.font = '600 32px "Segoe UI"'; p.fillText(q.name, 76, y + 46, 560); p.fillStyle = '#93a1c6'; p.font = '24px "Segoe UI"'; p.fillText(q.about, 76, y + 82, 900); const n = team.workersOf(q).length; p.fillText(T('{0} çalışan', n), 1010, y + 62); if (state) { const t = state(q); p.fillStyle = t.on ? '#2f9f74' : '#6b7694'; p.beginPath(); p.arc(1200, y + 53, 11, 0, 7); p.fill(); p.fillStyle = '#dbe3f5'; p.fillText(t.text, 1226, y + 62, 230) } else for (let k = 0; k < 10; k++) { p.fillStyle = k < 3 + (i * 7 + 4) % 7 ? '#2f9f74' : '#2b3650'; p.fillRect(1190 + k * 27, y + 40, 20, 26) } }); return c;
}

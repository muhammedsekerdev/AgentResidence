// The questions about you and about every agent, and the list of the team.
import { anybody, choices, complete, read } from './looks.js';

const el = (tag, more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), more); e.append(...inside); return e };
const questions = [['gender', 'Cinsiyet'], ['mood', 'Tip'], ['hair', 'Saç'], ['hairColor', 'Saç rengi'], ['skin', 'Ten'], ['eyes', 'Göz'], ['beard', 'Sakal'], ['outfit', 'Kıyafet'], ['color', 'Kıyafet rengi']];
const titles = { patron: ['Önce seni tanıyalım', 'Ofisin patronu sensin. Nasıl görünüyorsun?'], manager: ['Ofis müdürü', 'Haberleri sana müdür getirir. Nasıl biri olsun?'], worker: ['Çalışan', 'Bu agent nasıl biri olsun?'] };

export class Maker {
  /** on: { draw(answers, role), save(role, answers, id), stop() } */
  constructor(box, on) { this.box = box; this.on = on; this.timer = 0 }
  get open() { return !this.box.hidden }
  close() { this.box.hidden = true; this.box.replaceChildren(); this.on.stop() }

  /** Asks about one person. The drawing changes with every answer. */
  ask({ role, id, answers, step, used = [], cancel, saved }) {
    const a = this.answers = complete(answers ?? anybody({ used, gender: undefined, job: role === 'manager' ? 'Müdür' : undefined })); if (role === 'patron' && !answers) Object.assign(a, { name: '', job: '' });
    const draw = () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.on.draw(complete(a), role), 90) }, fill = () => { this.ask({ role, id, answers: a, step, used, cancel, saved }) };
    const text = (key, label, more = {}) => { const input = el('input', { value: a[key], ...more }); input.oninput = () => { a[key] = input.value; draw() }; return el('label', {}, label, input) };
    const slide = (key, label, unit, min, max) => { const out = el('output', { textContent: `${a[key]} ${unit}` }), input = el('input', { type: 'range', min, max, value: a[key] }); input.oninput = () => { a[key] = +input.value; out.textContent = `${a[key]} ${unit}`; draw() }; return el('label', { className: 'slide' }, label, out, input) };
    const pick = ([key, label]) => { const man = a.gender === 'erkek'; if (key === 'beard' && !man) return ''; const row = el('div', { className: 'row' }); for (const [value, name] of Object.entries(choices[key])) { if (value === 'basortusu' && man) continue; const color = Array.isArray(name) && name[1], b = el('button', { type: 'button', textContent: color ? '' : name, title: color ? name[0] : '' }); if (color) { b.className = 'dot'; b.style.background = color; b.setAttribute('aria-label', name[0]) } b.setAttribute('aria-pressed', a[key] === value); b.dataset.pick = `${key}:${value}`; b.onclick = () => { a[key] = value; if (key === 'gender') { const c = complete({ ...a, hair: undefined, height: value === 'erkek' ? 178 : 166, weight: value === 'erkek' ? 78 : 61 }); Object.assign(a, c); fill() } else for (const x of row.children) x.setAttribute('aria-pressed', x === b); draw() }; row.append(b) } return el('fieldset', {}, el('legend', { textContent: label }), row) };
    const own = el('textarea', { rows: 2, placeholder: 'Örnek: 1,82 boyunda 85 kilo, kumral, gözlüklü ve sakallı bir erkek, siyah kazak giyer' }), told = el('button', { type: 'button', textContent: 'Cümleden çiz' }); told.dataset.go = 'read'; told.onclick = () => { const found = read(own.value); if (!Object.keys(found).length) { own.setCustomValidity('Boy, kilo, saç ya da kıyafet yazabilirsin.'); own.reportValidity(); own.setCustomValidity(''); return } Object.assign(a, complete({ ...(found.gender && found.gender !== a.gender ? { name: a.name, job: a.job, seed: a.seed } : a), ...found })); fill() };
    const auto = el('button', { type: 'button', textContent: 'Otomatik' }); auto.dataset.go = 'auto'; auto.onclick = () => { const n = anybody({ used, job: a.job || undefined }); Object.assign(a, role === 'patron' ? { ...n, name: a.name, job: '' } : n); fill() };
    const glasses = el('input', { type: 'checkbox', checked: a.glasses }); glasses.onchange = () => { a.glasses = glasses.checked; draw() };
    const save = el('button', { type: 'submit', className: 'yes', textContent: role === 'patron' ? 'Bu benim' : 'Tamam, işe başlasın' }), form = el('form', {}, el('small', { textContent: step ?? '' }), el('h2', { textContent: titles[role][0] }), el('p', { textContent: titles[role][1] }),
      el('div', { className: 'two' }, text('name', role === 'patron' ? 'Adın' : 'Adı', { required: true, maxLength: 24 }), role === 'patron' ? '' : text('job', 'Görevi', { maxLength: 24 })), el('label', {}, 'Kendi cümlenle anlat', own), el('div', { className: 'row' }, told, auto),
      slide('height', 'Boy', 'cm', 145, 205), slide('weight', 'Kilo', 'kg', 40, 150), ...questions.map(pick), el('label', { className: 'check' }, glasses, 'Gözlük takıyor'), el('div', { className: 'row end' }, ...(cancel ? [Object.assign(el('button', { type: 'button', textContent: 'Vazgeç' }), { onclick: () => { this.close(); cancel() } })] : []), save));
    form.onsubmit = e => { e.preventDefault(); if (!a.name.trim()) return; a.name = a.name.trim(); clearTimeout(this.timer); saved(this.on.save(role, complete(a), id)) }; const at = this.box.scrollTop; this.box.replaceChildren(form); this.box.hidden = false; this.box.scrollTop = at; this.on.draw(complete(a), role);
  }

  /** The team: change, delete, and use a saved drawing again. */
  team({ people, free, edit, add, remove, back, forget, close }) {
    const card = (p, ...buttons) => el('li', {}, p.picture ? el('img', { src: p.picture, alt: '' }) : '', el('div', {}, el('b', { textContent: p.answers.name }), el('span', { textContent: p.role === 'patron' ? 'Patron' : p.answers.job })), el('div', { className: 'row' }, ...buttons)), button = (textContent, onclick, go) => { const b = el('button', { type: 'button', textContent, onclick }); b.dataset.go = go; return b };
    const sure = (p, b) => { if (b.dataset.sure) return forget(p); b.dataset.sure = 1; b.textContent = 'Emin misin?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Tamamen sil' }, 4000) }, here = people.filter(p => p.active), old = people.filter(p => !p.active);
    this.box.replaceChildren(el('div', {}, el('h2', { textContent: 'Ekip' }), el('ul', {}, ...here.map(p => card(p, button('Düzenle', () => edit(p), 'edit'), p.role === 'worker' ? button('Sil', () => remove(p), 'remove') : ''))), free ? button('Yeni çalışan', add, 'add') : el('p', { textContent: 'Bütün masalar dolu.' }),
      el('h3', { textContent: 'Kayıtlı karakterler' }), old.length ? el('ul', {}, ...old.map(p => card(p, ...(free ? [button('İşe al', () => back(p), 'back')] : []), button('Tamamen sil', e => sure(p, e.target), 'forget')))) : el('p', { textContent: 'Sildiğin çalışanların çizimi burada durur. İstediğin zaman yeniden işe alırsın.' }), el('div', { className: 'row end' }, button('Kapat', close, 'close')))); this.box.hidden = false;
  }
}

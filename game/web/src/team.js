// The projects and the people. Everything stays in one file on this computer.
import { complete, sample } from './looks.js';
import { T } from './words.js';

/** How many workers have a desk: a small office, or the same room with long tables. */
export const FEW = 4, MOST = 11; const sizes = [FEW, 8, MOST]; export const sizeFor = n => sizes.find(s => s >= n) ?? MOST;

const NONE = 'Bu projenin kuralı henüz yok.'; // older versions wrote this on an empty board
const id = () => crypto.randomUUID(), person = (role, answers, more) => ({ id: id(), role, answers: complete(answers), active: true, ...more });
/**
 * Everybody except the Patron is one agent. `agent` is the Claude Code session of that person: null until the
 * connection is ready.
 */
/** The Patron, the head coordinator, and for every project one coordinator and up to eleven workers. */
export class Team {
  constructor(host, tell, real) { Object.assign(this, { host, tell, real, version: 2, people: [], projects: [], things: [], reports: [], rules: [T('Ne yaptığını kısa ve sade anlat.'), T('İzin isteyen koşarak gelir.'), T('Şifre ve anahtar kimseye verilmez.'), T('Bitmeyen işe bitti denmez.'), T('Çayı biten yenisini demler.')] }) }
  async read() {
    if (!this.real) return this.useSample(); const found = this.host ? await fetch('./data/team.json').then(r => r.ok ? r.json() : null) : JSON.parse(localStorage.team ?? 'null'); if (!found?.people) return;
    this.people = found.people; this.projects = found.projects ?? []; for (const p of this.projects) p.rules = (p.rules ?? []).filter(t => ![NONE, T(NONE)].includes(t)); this.rules = found.rules ?? this.rules; this.costs = found.costs; this.things = found.things ?? []; this.online = found.online; this.reports = found.reports ?? []; this.auto = found.auto; this.sitTogether();
  }
  save() { if (!this.real) return; const data = JSON.stringify({ version: this.version, rules: this.rules, projects: this.projects, people: this.people, costs: this.costs, things: this.things, online: this.online, reports: this.reports, auto: this.auto }); this.host ? this.tell({ type: 'save', data }) : localStorage.team = data }
  /** A made-up team for trying the online building: `sample=1` and `sample=2` are two different companies. No claude runs, and nothing is saved. */
  pretend(which) {
    const second = which === '2'; this.online = { name: second ? 'Defne' : 'Muhtar', company: second ? 'Fırın' : 'közcan' }; if (!second) return; Object.assign(this.patron.answers, { name: 'Defne', gender: 'kadin', height: 168, weight: 60, hair: 'uzun', hairColor: 'kizil', beard: 'yok', outfit: 'kazak', color: 'yesil', glasses: true, seed: 71 }); this.projects[2].hidden = true;
    this.things = [{ kind: 'sofa', color: 3, room: 'hall', x: 4, y: 0, z: .75, turn: 0 }, { kind: 'tv', color: 0, room: 'boss', x: 2.6, y: 0, z: 4.1, turn: -2.6 }];
  }
  useSample() {
    this.projects = sampleProjects(); const look = (name, job, gender, more) => ({ name, job, gender, ...more }); this.people = [person('patron', sample.patron), person('chief', look('Ece', T('Ana koordinatör'), 'kadin', { height: 170, weight: 64, hair: 'uzun', hairColor: 'kumral', skin: 'acik', eyes: 'kahve', outfit: 'gomlek', color: 'krem', seed: 12 }))];
    const add = (p, manager, ...workers) => { this.people.push(person('manager', manager, { project: p.id })); workers.forEach((w, seat) => this.people.push(person('worker', w, { project: p.id, seat }))) }, [a, b, c] = this.projects;
    add(a, { ...sample.manager, job: T('Koordinatör') }, sample.worker, look('Zeynep', 'Test', 'kadin', { height: 162, weight: 55, hair: 'kut', hairColor: 'siyah', outfit: 'kazak', color: 'bordo', seed: 31 }));
    add(b, look('Kerem', T('Koordinatör'), 'erkek', { height: 186, weight: 88, hair: 'kisa', hairColor: 'koyu', beard: 'sakal', outfit: 'ceket', color: 'lacivert', seed: 8 }), look('Defne', T('Oyun kuralları'), 'kadin', { hair: 'atkuyrugu', hairColor: 'kahve', outfit: 'gomlek', color: 'yesil', seed: 17 }), look('Ozan', T('Harita'), 'erkek', { height: 171, weight: 74, hair: 'kivircik', outfit: 'kazak', color: 'gri', glasses: true, seed: 44 }));
    add(c, look('Derya', T('Koordinatör'), 'kadin', { height: 164, weight: 66, hair: 'basortusu', outfit: 'ceket', color: 'yesil', seed: 9 }), look('Can', T('Ders yazarı'), 'erkek', { height: 180, weight: 77, hair: 'cokkisa', skin: 'esmer', outfit: 'gomlek', color: 'mavi', seed: 13 }), look('Melis', T('Eklenti'), 'kadin', { height: 158, weight: 52, hair: 'topuz', hairColor: 'sari', outfit: 'kazak', color: 'hardal', glasses: true, seed: 27 }));
  }
  get patron() { return this.people.find(p => p.role === 'patron') }
  get chief() { return this.people.find(p => p.role === 'chief' && p.active) }
  managerOf(project) { return this.people.find(p => p.role === 'manager' && p.active && p.project === project.id) }
  everybody(project) { return [this.managerOf(project), ...this.workersOf(project)].filter(Boolean) }
  workersOf(project) { return this.people.filter(p => p.role === 'worker' && p.active && p.project === project.id) }
  /** The name that agents use for a colleague. A task goes to a name, so the second person with one name in an office gets a number. */
  called(record) { const { name } = record.answers, i = record.project ? this.people.filter(p => p.active && p.project === record.project && p.answers?.name === name).indexOf(record) : 0; return i > 0 ? `${name} ${i + 1}` : name }
  freeSeat(project) { return [...Array(MOST).keys()].find(i => !this.workersOf(project).some(p => p.seat === i)) }
  /** The desks that this team needs: as many as people work here, and as many as the room has already. */
  desksFor(project, workers = 0) { return Math.max(project.desks ?? FEW, sizeFor(Math.max(workers, 0, ...this.workersOf(project).map(p => (p.seat ?? 0) + 1)))) }
  /** At the start of the game a team that got smaller gets its small room back, so people from the far desks move. */
  sitTogether() { for (const project of this.projects) { const all = this.workersOf(project), desks = sizeFor(all.length); for (const p of all) if (!(p.seat < desks)) { p.seat = undefined; p.seat = this.freeSeat(project) } if (desks > FEW) project.desks = desks; else delete project.desks } }
  /** Which project does this sentence talk about? */
  find(text) { const t = text.toLocaleLowerCase('tr'); return this.projects.find(p => t.includes(p.name.toLocaleLowerCase('tr'))) }
  addProject(answers) { const taken = new Set(this.projects.map(p => p.slot)), project = { id: id(), slot: [...Array(64).keys()].find(i => !taken.has(i)), ...answers }; this.projects.push(project); return project }
  newPerson(role, project) { const record = { id: id(), role, active: true, agent: null, ...(project ? { project: project.id } : {}) }; if (role === 'worker') record.seat = this.freeSeat(project); this.people.push(record); return record }
  /** An office with a coordinator is complete, also without workers. So is one where you said "go on like this". */
  complete(project) { return !!this.managerOf(project) || !!project.settled }
  /** What is still missing on the first day, in the order of the questions. */
  missing() { const list = []; if (!this.patron) list.push({ role: 'patron' }); if (!this.chief) list.push({ role: 'chief' }); if (!this.projects.length) list.push({ role: 'project' }); for (const project of this.projects) if (!this.complete(project)) list.push({ role: 'manager', project }); return list }
}
/** Made-up projects for the test pictures. Their light is ready in assets/light. */
export const sampleProjects = () => [
  { id: 'a', slot: 0, name: T('Kitap Kulübü'), about: T('Kitap okuyanlar için gezi ve tanışma sitesi'), kind: 'books', rules: [T('Önce test yaz, sonra kodu yaz.'), T('Paket kurmadan önce Patrona sor.'), T('Metinler sade ve Türkçe olsun.'), T('Her commit tek bir iş yapsın.'), T('main dalına doğrudan yazma.')] },
  { id: 'b', slot: 1, name: T('Strateji Oyunu'), about: T('Kararlarla oynanan çok oyunculu ülke oyunu'), kind: 'strategy', rules: [T('Kural değişince belgeyi de değiştir.'), T('Denge testini her seferinde çalıştır.'), T('Botlara gizli kaynak verme.'), T('Türkçe ve İngilizce birlikte gider.')] },
  { id: 'c', slot: 2, name: T('Öğrenme Atölyesi'), about: T('Kod yazarken öğreten araç'), kind: 'learning', rules: [T('Anlatım kısa ve basit olsun.'), T('Her dersin bir örneği olsun.'), T('Kullanıcının kodu dışarı çıkmaz.'), T('Yeni kelimeyi önce açıkla.')] },
];

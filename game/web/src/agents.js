// Every person is a real agent: one Claude Code session. This file decides who hears what. The program (Agents.cs)
// starts `claude` and passes the messages. Nothing starts before the Patron writes something and says yes to the project.
import { Costs } from './costs.js';
import { Modes } from './modes.js';
import { Reports } from './reports.js';
import { lang, languages, T } from './words.js';

export const short = (t, n = 90) => t.length > n ? t.slice(0, n - 1) + '…' : t; const nameOf = path => String(path).split(/[\\/]/).pop();
/** Letters that nobody can see could hide something in a request, so they become visible. */
export const honest = text => String(text).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, c => c === '\r' ? '' : `[U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}]`);

const FILES = ['Write', 'Edit', 'MultiEdit'], wordsOf = c => Array.isArray(c.content) ? c.content.map(p => p.text ?? '').join('\n') : String(c.content ?? '');
/** Two spellings of one folder. */
const same = (a, b) => { const plain = p => String(p ?? '').replaceAll('/', '\\').replace(/\\+$/, '').toLowerCase(); return plain(a) === plain(b) };

/** Which lines are new and which are gone. */
export function changes(before, after) {
  const a = before === '' ? [] : before.split('\n'), b = after === '' ? [] : after.split('\n'); if (a.length * b.length > 4e5) return [...a.map(t => ['-', t]), ...b.map(t => ['+', t])];
  const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1)); for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0; while (i < a.length || j < b.length) if (i < a.length && j < b.length && a[i] === b[j]) { out.push([' ', a[i]]); i++; j++ } else if (j >= b.length || i < a.length && L[i + 1][j] >= L[i][j + 1]) out.push(['-', a[i++]]); else out.push(['+', b[j++]]); return out;
}
const edits = input => input.edits ?? [input], diffOf = (tool, input) => tool === 'Write' ? String(input.content ?? '').split('\n').map(t => ['+', t]) : edits(input).flatMap((e, i) => [...(i ? [[' ', '…']] : []), ...changes(String(e.old_string ?? ''), String(e.new_string ?? ''))]);
const wrap = (text, n = 100) => String(text).split('\n').flatMap(line => { const out = []; let now = ''; for (const w of line.split(' ')) { if (now && now.length + w.length + 1 > n) { out.push(now); now = w } else now = now ? now + ' ' + w : w; while (now.length > n) { out.push(now.slice(0, n)); now = now.slice(n) } } out.push(now); return out });

export class Link {
  constructor(crew) { this.crew = crew; this.game = crew.game; this.tools = new Map(); this.asked = new Map(); this.unsure = new Map(); this.pictures = 0; this.signedIn = false; this.sent = 0; this.titles = new Map(); this.reports = new Reports(this); this.modes = new Modes(this); this.put = new Set(); this.why = new Map() }
  get team() { return this.game.team }
  get costs() { return this.money ??= new Costs(this.team) }
  /** In the test pictures nobody is real. */
  get real() { const { host, team, testing, ask } = this.game; return !!host && (team.real && !testing || ask.has('agents')) }
  record(id) { return this.team.people.find(p => p.id === id) }
  projectOf(record) { return this.team.projects.find(p => p.id === record.project) }
  person(record) { return this.crew.personOf(record) }
  busy(record) { return !!record?.agent?.now || !!record?.agent?.outside }

  // ---------- before the first message ----------
  /** Every agent works in the folder of its own talk. The people of one team can have different folders. */
  folderOf(record) { return record.agent?.folder ?? this.projectOf(record)?.path ?? '' }
  /** Did you say yes to this folder? */
  trusts(project, folder) { return same(project.trusted, folder) || !!project.folders?.some(f => same(f, folder)) }
  trust(project, folder) { if (same(folder, project.path)) project.trusted = project.path; else if (!this.trusts(project, folder)) (project.folders ??= []).push(folder); this.team.save() }
  /** Claude Code is here, you are signed in, the project has a folder, and you said yes to every folder where these people start. */
  async ready(project, people = []) {
    const { game, crew: { maker } } = this;
    while (!this.signedIn) { const c = await game.question('claude'); if (c?.found && c.signedIn) { this.signedIn = true; break } if (!await this.asking(done => maker.notice(c?.found ? { title: T('Claude Code girişi yok'), text: [T('Bir terminal aç, claude yaz ve girişini orada yap. Bu uygulama şifre ya da anahtar sormaz.')] } : { title: T('Claude Code bulunamadı'), text: [T('Ajanlar, bilgisayarında kurulu Claude Code ile çalışır. code.claude.com adresinden kurup yeniden dene.')] }, { yes: T('Yeniden dene'), done }))) return false }
    if (!project) return true; if (!project.path) { const found = await game.question('folder', T('Projenin klasörünü seç')); if (!found?.path) return false; project.path = found.path; this.team.save() }
    const all = people.length ? people.map(r => this.folderOf(r)) : [project.path], fresh = all.filter((f, i) => !this.trusts(project, f) && all.findIndex(g => same(f, g)) === i); if (!fresh.length) return true; const files = (await Promise.all(fresh.map(async f => (await game.question('loads', '', { folder: f }) ?? []).map(n => fresh.length > 1 ? `${nameOf(f)}\\${n}` : n)))).flat();
    const yes = await this.asking(done => maker.notice({ title: T('{0} ajanları çalışsın mı?', project.name), text: [fresh.length > 1 ? T('Ajanlar bu klasörlerde çalışır:') : T('Ajanlar bu klasörde çalışır:')], code: fresh.join('\n'), more: [people.some(r => this.modes.of(r) === 'auto') ? T('Otomatik modda olanlar sıradan işleri sormadan yapar. Claude\'un durdurduğu adımlar için sana gelirler.') : T('Komut çalıştırmadan ya da dosya değiştirmeden önce sana sorarlar. Claude Code ayarlarında önceden izin verdiklerini sormazlar.'), ...(files.length ? [T('Projede şu ayarlar var ve Claude Code bunları da kullanır: {0}. İçlerinde kendiliğinden çalışan komutlar (hook) olabilir.', files.join(', '))] : []), T('Çalışma, Claude planından ya da API hesabından harcar. Yalnızca güvendiğin bir projede başlat.')] }, { yes: T('Evet, çalışsınlar'), done }));
    if (yes) { for (const f of fresh) this.trust(project, f); this.sure() } return yes;
  }
  /** The coordinator gives work to somebody who never worked in this folder. Nothing starts there before your yes. */
  async askFolder(record) {
    if (this.unsure.has(record)) return; const project = this.projectOf(record), folder = this.folderOf(record); this.unsure.set(record, null); const files = await this.game.question('loads', '', { folder }) ?? []; if (!this.unsure.has(record)) return; if (this.trusts(project, folder)) return this.sure();
    const news = { urgent: true, text: T('Patron, bana iş geldi ama bu klasörde ilk kez çalışacağım. Başlayayım mı?'), code: [folder, ...(files.length ? ['', T('Claude Code şu ayarları da kullanır: {0}. İçlerinde kendiliğinden çalışan komutlar (hook) olabilir.', files.join(', '))] : [])].map(honest).join('\n'), choices: [{ label: T('Evet, çalış'), kind: 'yes', then: () => { this.trust(project, folder); this.sure() } }, { label: T('Hayır'), kind: 'no', then: () => { this.unsure.delete(record); const { inbox = [] } = record.agent ?? {}; if (record.agent) record.agent.inbox = []; this.team.save(); if (inbox.some(m => m.from === 'manager')) this.report(record, 'The Boss does not allow work in this folder. The task is not done.') } }] };
    this.unsure.set(record, news); const p = this.person(record); if (p) this.crew.staff.send(p, news);
  }
  /** After a yes everybody who waited for this folder starts. */
  sure() { for (const [record, news] of [...this.unsure]) { if (!this.trusts(this.projectOf(record), this.folderOf(record))) continue; this.unsure.delete(record); const p = this.person(record); if (p && news) this.crew.staff.withdraw(p, news); this.next(record) } }
  asking(show) { const { maker } = this.crew; return new Promise(done => { show(yes => { maker.close(); done(yes) }); this.crew.desk() }).finally(() => this.crew.goBack()) }

  // ---------- the titles of the talks in Claude ----------
  /** The talks of a project that Claude Code has on this computer. The titles are only shown here. */
  async talks(project) { if (!this.real) return []; const list = await this.game.question('talks', '', { folder: project ? project.path ?? '' : '' }) ?? []; for (const t of list) this.titles.set(t.id, t.title); return list }
  /** The last messages of a talk, or null when nothing is new since `size`. */
  past(session, size = -1) { return this.game.question('past', '', { session, size }) }
  /** The program looks at these talks, because you can write to the same agent in Claude. */
  watch() { if (!this.real) return; const talks = this.team.people.filter(r => r.active && r.agent?.session).map(r => ({ id: r.id, session: r.agent.session })), key = JSON.stringify(talks); if (key === this.watched) return; this.watched = key; this.game.tell({ type: 'agent', act: 'watch', id: '', talks }) }
  /** Something happened in Claude itself, not here. */
  outside(record, { Open, said }) {
    const a = record.agent, was = a.outside; a.outside = !!Open; if (said && !said.you) { a.last = said.text; this.page(record, { name: T('Konuşma'), lines: [...(this.pageOf(record, T('Konuşma'))?.lines ?? []), ...wrap(honest(said.text)).map(t => [' ', t]), [' ', '']].slice(-400) }) } this.mark(record);
    if (was && !Open && said && !said.you && document.hasFocus()) this.news(record, said.text);
  }
  /** Reads the titles again, at most every ten seconds. */
  async readTitles() { if (!this.real || performance.now() - (this.readAt ?? -1e5) < 10000) return; this.readAt = performance.now(); const before = JSON.stringify([...this.titles]); if (this.team.chief?.agent?.session) await this.talks(null); for (const p of this.team.projects) if (p.path && this.team.people.some(r => r.project === p.id && r.agent?.session)) await this.talks(p); if (JSON.stringify([...this.titles]) !== before) this.game.gadgets?.refresh() }
  /** What this agent works on, in the words that you see in Claude. */
  titleOf(record) { const a = record.agent, own = record.answers?.name + ' · ', t = a?.session && this.titles.get(a.session) || a?.title || ''; return t.startsWith(own) ? t.slice(own.length) : t }

  // ---------- who the agent is ----------
  about(record) {
    const { job } = record.answers, name = this.team.called(record), duty = record.duty ? `\nThe Boss says this about your work here: ${record.duty}` : '', project = this.projectOf(record), workers = project ? this.team.workersOf(project) : [], place = w => same(this.folderOf(w), this.folderOf(record)) ? '' : `, folder ${this.folderOf(w)}`, apart = workers.some(place), manager = project && this.team.managerOf(project), list = rules => (rules ?? []).map(r => `- ${T(r)}`).join('\n');
    // This agent was yours in Claude before. It knows everything already, so we only tell it where it is now.
    if (record.agent?.kept) return `The user now also talks to you through a game that shows coding agents as people in an office. This is still the same talk: go on exactly as before, with the same work, the same rules and the same language. In the office your name is ${name}${job ? ` (${job})` : ''}, and you belong to the project "${project?.name ?? ''}".${duty}${record.role === 'manager' ? `\nYou are the coordinator here.${workers.length ? ` Your colleagues, each with an own talk: ${workers.map(w => `${this.team.called(w)} (${this.titleOf(w) || w.answers.job}${place(w)})`).join(', ')}. When a task belongs to one of them, you can give it with the give_task tool. They work in the same project, so two of them must never change the same files at the same time.` : ''} The rules are on a board in the office. When the user tells you to add or remove a rule, use the change_rules tool, never on your own idea.` : ''}\nThe last message of a turn is shown in a speech bubble, so begin it with one or two short sentences that say the result.\n\nRules on the boards of the office:\n${list(this.team.rules) || '(none yet)'}\n${list(project?.rules)}`;
    const role = record.role === 'chief' ? `You are ${name}, the head coordinator of the residence. You sit in the room of the Boss and know what all projects do. You do not work in the projects yourself. The coordinators bring you the reports of finished work, and you tell them to the Boss. Reports that are new for you stand at the end of a message.${duty}`
      : record.role === 'manager' ? `You are ${name}, the coordinator of the project "${project.name}". What it is about: ${project.about}\nYour team: ${workers.map(w => `${this.team.called(w)} (${w.answers.job}${place(w)})`).join(', ') || 'nobody yet'}.\n${!workers.length ? `You have no workers now, so you do the work of an order yourself. Then tell the Boss how it went. If the Boss only asks or talks, just answer.` : `When the Boss gives an order: look at the project if you need to, then split the work and give every part with the give_task tool. Small work needs only one worker. ${apart ? 'Workers with a folder after their name work there, the others work in your folder. Folders can lie inside each other, so' : 'All workers share this one folder, so'} two workers must never change the same files at the same time. Do not change files yourself. When the results come back, check them shortly, and give more tasks only if something is missing. Then tell the Boss how it went. If the Boss only asks or talks, just answer.`}${duty}`
      : `You are ${name} (${job}), a worker of the project "${project.name}". What it is about: ${project.about}\nYou get tasks from the coordinator ${manager ? this.team.called(manager) : ''}, and sometimes from the Boss. Do only the task. Colleagues work in the same folder at the same time, so do not touch files that are not part of your task.${duty}`;
    return `${role}\n\nYou are a character in a game that shows coding agents as people in an office. The user is the Boss. Your last message of every turn is spoken aloud there: at most four short, simple sentences, no headings, no lists, no markdown. Say honestly what is not done or not tested.\nWrite to the Boss in ${languages[lang] === 'English' ? 'English' : 'Turkish'}.\n\n${record.role === 'worker' ? '' : `The rules are on boards in the office. When the Boss tells you to add or remove a rule, use the change_rules tool. Never do that on your own idea.\n\n`}Rules of the residence:\n${list(this.team.rules) || '(none yet)'}${project ? `\n\nRules of this project:\n${list(project.rules) || '(none yet)'}` : ''}`;
  }

  // ---------- messages go out, one at a time for each agent ----------
  /** from: 'boss' or 'manager'. open: the question about blocked steps stays, and this message waits for your decision. */
  say(record, text, from = 'boss', title = text, open = false) { const a = record.agent ??= {}; if (title && !a.kept) a.title = short(title.replace(/\s+/g, ' ').trim(), 70); (a.inbox ??= []).push({ text, from }); if (a.blocked && from === 'boss' && !open) this.leave(record); this.next(record); this.team.save() }
  next(record) {
    const a = record.agent; if (!a || a.now || a.blocked || !a.inbox?.length || this.crew.slaps.resting(record)) return; /* a break after a slap: the message waits */ if (this.real && record.role !== 'chief' && !this.trusts(this.projectOf(record), this.folderOf(record))) return this.askFolder(record); a.now = a.inbox.shift(); if (record.role === 'chief' && !a.kept) Object.assign(a.now, { heard: null, notes: '' }, this.reports.notes()); a.gave = !!a.now.gave; this.sent++; const project = this.projectOf(record), about = this.about(record), fresh = !!a.about && a.about !== about; a.about = about; this.send(record, { fresh }); this.mark(record);
  }
  send(record, more) {
    const a = record.agent, project = this.projectOf(record); a.now.mode = a.now.ask ? 'manual' : this.modes.of(record); a.mode = null; this.game.tell({ type: 'agent', act: 'say', id: record.id, folder: a.folder ?? project?.path ?? '', text: a.now.text + (a.now.notes ?? ''), about: a.about, ...more, name: a.kept ? '' : `${record.answers.name} · ${a.title ?? project?.name ?? 'AgentResidence'}`, session: a.session ?? '', mode: a.now.mode, boards: this.boards(record), model: this.game.ask.get('model') ?? '', ...(record.role === 'manager' && { team: this.team.workersOf(project).map(w => this.team.called(w)) }) });
  }
  /** The boards that this person may change, after your yes. */
  boards(record) { return record.role === 'chief' ? [T('Rezidans'), ...this.team.projects.map(p => p.name)] : record.role === 'manager' ? [this.projectOf(record).name] : [] }
  boardOf(record, name) { return record.role === 'manager' ? this.projectOf(record) : this.team.projects.find(p => p.name === name) ?? null }
  mark(record) { const p = this.person(record), on = this.busy(record); if (p) { p.busy = on; if (p.state === 'seat') p.pose = on ? 'type' : 'sit' } this.team.save(); this.crew.overview() }
  order(text, project) { this.say(this.team.managerOf(project), text) }
  /** The chief gets a note about all projects, because the chief cannot look into them. */
  summary(record, open) {
    const state = q => { const m = this.team.managerOf(q); return `${q.name}: ${[m, ...this.team.workersOf(q)].filter(Boolean).map(r => `${r.answers.name} ${this.busy(r) ? `works now on "${short((r.agent.now?.text ?? 'something in another window'), 200)}"` : r.agent?.last ? `is free, last said "${short(r.agent.last, 300)}"` : 'has not worked yet'}`).join('; ') || 'nobody works here yet'}` };
    this.say(record, record.role === 'chief' ? `Give the Boss a short summary of all projects. This is what the office knows:\n${this.team.projects.map(state).join('\n')}` : 'Give the Boss a short summary: what is done, what is open, what comes next. Do not start new work.', 'boss', record.agent?.title ?? T('Özet'), open);
  }
  /** The Patron stops an agent. The talk stays, so the agent can go on another day. */
  stop(record) { const a = record.agent; if (!a) return; const now = a.now ?? a.blocked?.now ?? (this.unsure.has(record) ? a.inbox?.find(m => m.from === 'manager') : null); a.inbox = []; a.tasks = []; a.now = null; delete a.blocked; this.clear(record); this.game.tell({ type: 'agent', act: 'stop', id: record.id }); this.mark(record); if (now?.from === 'manager') this.report(record, 'The Boss stopped this task. It is not finished.') }
  forget(record) { this.reports.forget(record); this.stop(record); record.agent = null; this.watch() }
  clear(record) { const p = this.person(record), wait = this.unsure.get(record); this.unsure.delete(record); if (p && wait) this.crew.staff.withdraw(p, wait); for (const [id, q] of this.asked) if (q.record === record) { this.asked.delete(id); if (p) this.crew.staff.withdraw(p, q.news) } }

  // ---------- messages come in ----------
  hear(id, e) {
    const record = this.record(id); if (!record?.agent) return; const a = record.agent;
    if (e.ask) return this.request(record, e.ask); if (e.gone) { const q = this.asked.get(e.gone), p = this.person(record); this.asked.delete(e.gone); if (q && p) this.crew.staff.withdraw(p, q.news); return }
    if (e.task) return this.give(record, e.task); if (e.rules) return this.crew.changeRules(this.boardOf(record, e.rules.board), e.rules); if (e.failed) return this.failed(record, e.failed); if (e.outside) return this.outside(record, e.outside); if (e.spent >= 0) { a.counted = { session: a.session, usd: e.spent }; return } if (e.held) return this.held(record); if (e.open) return this.elsewhere(record, e.open); const m = e.line; if (!m) return;
    if (m.type === 'system' && m.subtype === 'init' && m.session_id && a.session !== m.session_id) { a.session = m.session_id; this.team.save(); this.watch() }
    if (m.type === 'system' && m.permissionMode) this.modes.heard(record, m.permissionMode, m.subtype === 'init');
    if (m.type === 'assistant') for (const c of m.message?.content ?? []) { if (c.type === 'text' && c.text.trim()) { this.text = c.text; this.page(record, { name: T('Konuşma'), lines: [...(this.pageOf(record, T('Konuşma'))?.lines ?? []), ...wrap(honest(c.text)).map(t => [' ', t]), [' ', '']].slice(-400) }) } if (c.type === 'tool_use') this.tools.set(c.id, { tool: c.name, input: c.input ?? {} }) }
    if (m.type === 'user' && Array.isArray(m.message?.content)) for (const c of m.message.content) if (c.type === 'tool_result') { if (c.is_error || /auto mode/i.test(JSON.stringify(c.content ?? ''))) this.why.set(c.tool_use_id, wordsOf(c)); this.worked(record, c) }
    if (m.type === 'rate_limit_event') { this.costs.limits(m.rate_limit_info); this.crew.showCosts() } if (m.type === 'result') { this.costs.add(record, m); this.finished(record, m); this.team.save(); this.crew.showCosts() }
  }
  /** The talk is open and busy in Claude. The message waits, so two programs never write to one talk. */
  held(record) {
    const { now } = record.agent; if (!now || now.held) return; now.held = true; const p = this.person(record); if (p) this.crew.staff.send(p, { text: T('Patron, bu konuşma şu an Claude\'da sürüyor. Orası bitince seninkine başlarım.'), choices: [{ label: T('Tamam, bekle'), kind: 'yes' }, { label: T('Orası kapalı, şimdi başla'), kind: 'plain', then: () => { if (record.agent?.now !== now) return; this.game.tell({ type: 'agent', act: 'stop', id: record.id, quiet: true }); this.send(record, { now: true }) } }] });
  }
  /** Another program has this talk open, also when it is quiet there. Nothing is written before you choose, or before it closes. */
  elsewhere(record, { sure, busy }) {
    const { now } = record.agent, id = `open ${record.id}`; if (!now) return; const news = { urgent: true, text: sure ? T(busy ? 'Patron, bu konuşma başka bir Claude penceresinde açık ve orada şu an iş var. İki yerden yazarsak konuşma karışabilir.' : 'Patron, bu konuşma başka bir Claude penceresinde de açık. İki yerden yazarsak konuşma karışabilir.') : T('Patron, bu konuşma Claude\'da da açık mı, bakamadım. Açıksa önce orayı kapat, yoksa konuşma karışabilir.'), choices: [{ label: T(sure ? 'Bekle, orası kapanınca yaz' : 'Bekle'), kind: 'yes', then: () => this.asked.delete(id) }, { label: T('Yine de yaz'), kind: 'plain', then: () => { this.asked.delete(id); if (record.agent?.now === now) this.send(record, { anyway: true }) } }] };
    if (!sure) news.choices[0] = { label: T('Yazma'), kind: 'yes', then: () => { this.asked.delete(id); if (record.agent?.now === now) this.stop(record) } };
    this.asked.set(id, { record, news }); const p = this.person(record); if (p) this.crew.staff.send(p, news);
  }
  finished(record, m) {
    const a = record.agent, { now } = a, text = String(m.result || (m.is_error ? m.errors?.join('\n') || m.subtype : '')).trim(); if (!now) return; const calls = this.refused(m); if (m.is_error && !(m.subtype === 'success' && calls.length)) return this.failed(record, text || 'error'); a.now = null; a.last = text; this.reports.heard(now.heard); this.mark(record);
    if (now.mode === 'auto' && calls.length) { a.blocked = { calls, text, now, gave: a.gave }; return this.stuck(record) } this.ended(record, now, text, a.gave);
  }
  /** Where the result of a turn goes. */
  ended(record, now, text, gave) { const a = record.agent; if (now.from === 'manager') this.report(record, text); else if (gave || now.from === 'team') this.settle(record); else this.news(record, text); this.next(record); if (a.tasks?.length) this.settle(record) }

  // ---------- automatic mode blocked something ----------
  /** The steps of this turn that Claude Code refused by itself. What you refused is in the same list, so we know which ones you saw. */
  refused(m) {
    const seen = new Set(), calls = []; for (const d of m.permission_denials ?? []) { const key = d.tool_name + JSON.stringify(d.tool_input), why = this.why.get(d.tool_use_id) ?? ''; if (!this.put.has(d.tool_use_id) && !seen.has(key)) { seen.add(key); calls.push({ tool: d.tool_name, input: d.tool_input ?? {}, why: /Reason: (.+?)(?:\. |\.?$)/s.exec(why)?.[1] ?? short(why, 300) }) } this.put.delete(d.tool_use_id); this.why.delete(d.tool_use_id) } return calls;
  }
  /** The agent runs to you with every step that was blocked. Nothing of it was done. The result waits until you decide. */
  stuck(record) {
    const id = `stuck ${record.id}`, { blocked } = record.agent, again = note => { this.asked.delete(id); if (record.agent?.blocked === blocked) this.again(record, note) }, code = blocked.calls.map((c, i) => [...(blocked.calls.length > 1 ? [`${i + 1}.`] : []), this.shown(record, c.tool, c.input), ...(FILES.includes(c.tool) ? diffOf(c.tool, c.input).map(([s, t]) => honest(`${s} ${t}`)) : []), ...(c.why ? ['', `${T('Claude\'un nedeni')}: ${honest(c.why)}`] : [])].join('\n')).join('\n\n');
    const news = { urgent: true, text: T(blocked.calls.length > 1 ? 'Patron, otomatik mod bu adımları durdurdu. Yapılmadılar, karar senin.' : 'Patron, otomatik mod bu adımı durdurdu. Yapılmadı, karar senin.'), code, note: true, choices: [{ label: T('Bana sorarak yap'), kind: 'yes', then: () => again() }, { label: T('Yapma'), kind: 'no', then: note => again(note ?? '') }] };
    this.asked.set(id, { record, news }); const p = this.person(record); if (p) this.crew.staff.send(p, news);
  }
  /** No note: the agent tries the steps again, and Claude Code asks you for each one. With a note: the answer is no. */
  again(record, no) {
    const a = record.agent, { calls, text, now, gave } = a.blocked, list = calls.map(c => `- ${c.tool}: ${JSON.stringify(c.input)}`).join('\n'); delete a.blocked; if (no === '') { this.team.save(); return this.ended(record, now, text, gave) }
    a.inbox = [no === undefined ? { ask: true, gave, from: now.from, text: `Automatic mode blocked these steps:\n${list}\n\nIt is off for this turn. If you still need the steps, start them again exactly like this now: the Boss sees each one and says yes or no. Then finish the work.` } : { gave, from: now.from, text: `The Boss says no to the steps that automatic mode blocked, and tells you: ${no}` }, ...(a.inbox ?? [])]; this.next(record); this.team.save();
  }
  /** You wrote to the agent yourself, so the question about the blocked steps is over. */
  leave(record) { const a = record.agent, { now, text } = a.blocked, id = `stuck ${record.id}`, q = this.asked.get(id), p = this.person(record); delete a.blocked; this.asked.delete(id); if (q && p) this.crew.staff.withdraw(p, q.news); if (now.from === 'manager') this.report(record, text) }
  /** The head coordinator answers you directly. The news of everybody else goes up through the head coordinator. */
  news(record, text) { if (text && record.role !== 'chief') return this.reports.add(record, text); const p = this.person(record); if (p && text) this.crew.staff.send(p, { text: honest(text), choices: [{ label: T('Eline sağlık'), kind: 'yes' }] }) }

  // ---------- the coordinator and the team ----------
  give(record, { to, text }) {
    const project = this.projectOf(record), worker = this.team.workersOf(project).find(w => this.team.called(w) === to); if (!worker) return; const a = record.agent; a.gave = true; (a.tasks ??= []).push({ to: worker.id, text, done: null }); this.say(worker, `${this.team.called(record)} (the coordinator) gives you this task:\n\n${text}`, 'manager', text);
    const p = this.person(record), q = this.person(worker); if (p && q) this.crew.staff.errand(p, [{ to: q, text: short(honest(text), 140) }]);
  }
  /** A worker is ready: walk over and tell the person who gave the task. That is the coordinator, or somebody who was the coordinator then. */
  report(worker, text) {
    const open = r => r?.agent?.tasks?.find(t => t.to === worker.id && t.done === null), manager = this.team.everybody(this.projectOf(worker) ?? {}).find(open), t = open(manager); if (!t) return this.news(worker, text); t.done = text || 'Done.'; this.team.save();
    const p = this.person(worker), q = this.person(manager); if (p && q) this.crew.staff.errand(p, [{ to: q, text: short(honest(t.done), 140) }]); this.settle(manager);
  }
  settle(manager) {
    const a = manager.agent; if (!a.tasks?.length) return this.news(manager, a.last ?? ''); if (a.now || a.inbox?.length) return; if (a.tasks.some(t => t.done === null)) return;
    const results = a.tasks.map(t => `${this.record(t.to) ? this.team.called(this.record(t.to)) : 'Worker'}: ${t.done}`).join('\n\n'); a.tasks = []; this.say(manager, `The results of your tasks:\n\n${results}\n\nCheck them if you need to, give more tasks only if something is missing, then tell the Boss how it went.`, 'team', a.title);
  }

  // ---------- permission and questions ----------
  /** Everything that a step wants to do, in words. A change in a file has its lines extra. */
  shown(record, tool, input) {
    const folder = record.agent?.folder ?? this.projectOf(record)?.path, shell = tool === 'Bash' || tool === 'PowerShell', file = FILES.includes(tool), rest = Object.fromEntries(Object.entries(input).filter(([k]) => !(shell && ['command', 'description'].includes(k)) && !(file && ['file_path', 'content', 'old_string', 'new_string', 'edits', 'replace_all'].includes(k))));
    return [shell ? input.command : file ? `${input.file_path}${input.replace_all ? '  ' + T('(dosyadaki hepsi)') : ''}` : tool, ...(shell && folder ? ['', `${T('Klasör')}: ${folder}`] : []), ...(shell && input.description ? [`${T('Ajanın açıklaması')}: ${input.description}`] : []), ...(Object.keys(rest).length ? ['', JSON.stringify(rest, null, 2)] : [])].map(honest).join('\n');
  }
  request(record, { request, tool, input = {}, use }) {
    if (use) this.put.add(use);
    const p = this.person(record), answer = more => { this.asked.delete(request); this.game.tell({ type: 'agent', act: 'answer', id: record.id, request, ...more }) }; if (tool === 'AskUserQuestion' && Array.isArray(input.questions)) { const news = { urgent: true, text: T('Patron, sana bir sorum var.'), questions: input.questions, choices: [{ label: T('Cevabı gönder'), kind: 'yes', then: answers => answer({ yes: true, answers }) }, { label: T('Cevap verme'), kind: 'no', then: () => answer({ yes: false, note: 'The Boss does not want to answer. Decide yourself, or stop.' }) }] }; this.asked.set(request, { record, news }); if (p) this.crew.staff.send(p, news); return }
    if (tool === 'mcp__residence__change_rules') { const now = this.crew.rulesOf(this.boardOf(record, input.board)), news = { urgent: true, text: T('Patron, {0} tahtasındaki kuralları böyle değiştireyim mi?', String(input.board ?? '')), code: T('Kurallar'), lines: changes(now.map(t => T(t)).join('\n'), this.crew.changed(now, input).map(t => T(t)).join('\n')).map(([s, t]) => [s, honest(t)]), note: true, choices: [{ label: T('Evet, değiştir'), kind: 'yes', then: () => answer({ yes: true }) }, { label: T('Hayır'), kind: 'no', then: note => answer({ yes: false, note }) }] }; this.asked.set(request, { record, news }); if (p) this.crew.staff.send(p, news); return }
    const shell = tool === 'Bash' || tool === 'PowerShell', file = FILES.includes(tool), code = this.shown(record, tool, input);
    const news = { urgent: true, text: shell ? T('Patron, bu komutu çalıştırmak istiyorum. İzin verir misin?') : tool === 'Write' ? T('Patron, bu dosyayı yazmak istiyorum. İzin verir misin?') : file ? T('Patron, bu dosyayı değiştirmek istiyorum. İzin verir misin?') : T('Patron, bunun için iznin gerekiyor.'), code, lines: file ? diffOf(tool, input).map(([s, t]) => [s, honest(t)]) : null, note: true, choices: [{ label: T('İzin ver'), kind: 'yes', then: () => answer({ yes: true }) }, { label: T('İzin verme'), kind: 'no', then: note => answer({ yes: false, note }) }] };
    this.asked.set(request, { record, news }); if (p) this.crew.staff.send(p, news);
  }
  /** Requests of a person who comes out of the break room later, or whose drawing changed. */
  arrive(record) { const p = this.person(record); if (!p) return; for (const q of this.asked.values()) if (q.record === record && !this.crew.staff.has(p, q.news)) this.crew.staff.send(p, q.news); const wait = this.unsure.get(record); if (wait && !this.crew.staff.has(p, wait)) this.crew.staff.send(p, wait); this.mark(record) }

  // ---------- the big screen ----------
  screen(record) { return this.crew.roomOf(record)?.works[this.crew.deskOf(record)] }
  pageOf(record, name) { return this.screen(record)?.pages.find(p => (p.file ?? p.name) === name) }
  page(record, page) { if (record.role !== 'chief') this.screen(record)?.put(page) }
  worked(record, c) {
    const did = this.tools.get(c.tool_use_id); this.tools.delete(c.tool_use_id); if (!did) return; const { tool, input } = did, parts = Array.isArray(c.content) ? c.content : [{ type: 'text', text: String(c.content ?? '') }];
    for (const part of parts) if (part.type === 'image' && part.source?.type === 'base64') this.picture(record, part.source, tool === 'Read' ? nameOf(input.file_path) : `${T('Ekran görüntüsü')} ${++this.pictures}`);
    if (['Write', 'Edit', 'MultiEdit'].includes(tool) && !c.is_error) { const file = nameOf(input.file_path), old = tool === 'Write' ? [] : this.pageOf(record, file)?.lines ?? []; this.page(record, { file, lines: [...old, ...(old.length ? [[' ', '…']] : []), ...diffOf(tool, input).map(([s, t]) => [s, honest(t).replaceAll('\t', '  ')])].slice(-3000) }) }
    if (tool === 'Bash' || tool === 'PowerShell') { const said = parts.filter(p => p.type === 'text').map(p => p.text).join('\n').split('\n').slice(-120); this.page(record, { file: 'Terminal', lines: [...(this.pageOf(record, 'Terminal')?.lines ?? []), ...`> ${input.command}`.split('\n').map(t => [c.is_error ? '-' : '+', honest(t)]), ...said.flatMap(t => wrap(honest(t), 110)).map(t => [' ', t]), [' ', '']].slice(-1000) }) }
  }
  async picture(record, { media_type, data }, name) { try { const picture = await createImageBitmap(await (await fetch(`data:${media_type};base64,${data}`)).blob()); this.page(record, { name, picture }) } catch { /* not a picture that we can show */ } }

  // ---------- trouble, and the next day ----------
  failed(record, why) {
    const a = record.agent, { now } = a; if (!now) return; if (now.mode === 'auto' && /permission-mode/i.test(why)) { this.modes.missing(record); return this.send(record, {}) } a.now = null; this.clear(record); this.mark(record); if (/No conversation found|session.*not found/i.test(why)) a.session = null;
    const text = why === 'missing' ? T('Claude Code bulunamadı.') : why === 'folder' ? T('Projenin klasörünü bulamadım.') : why === 'mode' ? T('Otomatik modu kapatamadım, o yüzden işi durdurdum. İşim yarım kaldı.') : T('İşim yarım kaldı: {0}', honest(short(why, 400))); if (why === 'missing') this.signedIn = false; if (record.role !== 'chief') return this.reports.add(record, text, { ...now, held: false });
    const p = this.person(record); if (p) this.crew.staff.send(p, { text, choices: [{ label: T('Yeniden dene'), kind: 'yes', then: () => { a.inbox = [now, ...(a.inbox ?? [])]; this.next(record) } }, { label: T('Bırak'), kind: 'plain', then: () => this.next(record) }] });
  }
  /** The game was closed while somebody worked. Nobody goes on without your word. */
  morning() {
    this.watch(); for (const record of this.team.people) { const a = record.agent; if (!record.active || !a) continue; a.outside = false; if (a.blocked) this.stuck(record); a.now ??= a.inbox?.shift() ?? null; if (!a.now) continue; const { now } = a; a.now = null; const p = this.person(record); this.mark(record);
      if (p) this.crew.staff.send(p, { text: T('Oyun kapanınca işim yarım kaldı: {0} Devam edeyim mi?', honest(short(now.text, 220))), choices: [{ label: T('Devam et'), kind: 'yes', then: async () => { if (!await this.ready(this.projectOf(record), [record])) return; a.inbox = [{ ...now, held: false, text: a.session ? `The app was closed while you worked. Look at what is done already, then finish this:\n\n${now.text}` : now.text }, ...(a.inbox ?? [])]; this.next(record) } }, { label: T('Bırak'), kind: 'plain', then: () => { if (now.from === 'manager') this.report(record, 'The app was closed, and the Boss does not want this task any more.') } }] }) }
  }
}

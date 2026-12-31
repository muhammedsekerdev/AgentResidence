// Finished work goes up: worker → coordinator → head coordinator → Patron. No agent runs for this, only people walk.
// Every report stays in the team file until you answered its card and the head coordinator heard about it.
import { honest, short } from './agents.js';
import { T } from './words.js';

const MANY = 20; // the head coordinator hears at most so many old reports with one message

export class Reports {
  constructor(link) { this.link = link; this.trips = new Map(); this.waited = 0 }
  get list() { return this.link.team.reports }
  /** retry: the message of a job that stopped with an error. Then you can start it again from the card. */
  add(record, text, retry = null) { this.list.push({ id: crypto.randomUUID(), who: record.id, name: record.answers.name, project: record.project, text, retry, at: record.id, told: false, heard: false }); this.link.team.save() }
  /** Does this person have something to tell? */
  has(record) { return this.list.some(r => !r.told && r.at === record.id) }

  // ---------- the way up ----------
  /** Is somebody still on the way with it? A trip ends early when a person leaves or gets a new drawing. Then the report starts again. */
  goes(report) { const t = this.trips.get(report.id), p = t && this.link.person(t.record); return !!p && (t.news ? this.link.crew.staff.has(p, t.news) : p.errands.includes(t.errand)) }
  /** Looks at every open report and gives it to somebody who can carry it. */
  move(dt) {
    const open = this.list.filter(r => !r.told); if (!open.length) return; const { link } = this, { team } = link, here = r => r?.active && link.person(r), chief = here(team.chief) && team.chief, ready = []; let coming = false;
    for (const report of open) {
      if (this.goes(report)) { coming ||= this.trips.get(report.id).to === chief; continue } this.trips.delete(report.id); const project = team.projects.find(p => p.id === report.project), manager = project && team.managerOf(project), at = [link.record(report.at), chief, manager, link.record(report.who)].find(here); if (!at) continue;
      const next = at.role === 'worker' && here(manager) ? manager : at.role !== 'chief' && chief; if (next) { this.walk(report, at, next); coming ||= next === chief } else ready.push([report, at]);
    }
    // More news is on the way to the head coordinator: a short wait, then all of it in one visit
    if (chief && coming && ready.length && !link.person(chief).news && (this.waited += dt) < 8) return; if (ready.length) this.waited = 0; for (const [report, at] of ready) this.tell(report, at);
  }
  walk(report, from, to) {
    const errand = { to: this.link.person(to), text: short(honest(report.who === from.id ? report.text : `${report.name}: ${report.text}`), 140), then: () => { report.at = to.id; this.trips.delete(report.id); this.link.team.save() } }; this.trips.set(report.id, { record: from, to, errand }); this.link.crew.staff.errand(this.link.person(from), [errand]);
  }
  tell(report, at) {
    const { link } = this, { staff } = link.crew, p = link.person(at), project = link.team.projects.find(q => q.id === report.project)?.name ?? '', text = honest(report.text), then = work => () => { this.told(report); work?.() };
    const news = { text: at.id === report.who ? text : T(p.news || p.mail.length ? 'Bir haber de {0} projesinden. {1} diyor ki: {2}' : 'Patron, {0} projesinden haber var. {1} diyor ki: {2}', project, report.name, text), choices: report.retry ? [{ label: T('Yeniden dene'), kind: 'yes', then: () => this.again(report) }, { label: T('Bırak'), kind: 'plain', then: then(() => this.leave(report)) }] : [{ label: T('Eline sağlık'), kind: 'yes', then: then() }, { label: T('Cevap yaz'), kind: 'plain', then: then(() => { const r = link.record(report.who); if (r) link.crew.openTalk(r) }) }] };
    this.trips.set(report.id, { record: at, news }); staff.send(p, news);
  }
  /** You answered the card, so it never comes again. The head coordinator still has to hear it. */
  told(report) { report.told = true; this.trips.delete(report.id); this.tidy() }
  tidy() { const { team } = this.link, late = this.list.filter(r => r.told && !r.heard).slice(-MANY); team.reports = this.list.filter(r => !r.told || late.includes(r)); team.save() }

  // ---------- a job that stopped with an error ----------
  async again(report) { const { link } = this, record = link.record(report.who), { retry } = report; this.told(report); if (!retry || !record?.active) return; if (!await link.ready(link.projectOf(record), [record])) return this.leave(report); report.retry = null; const a = record.agent ??= {}; a.inbox = [retry, ...(a.inbox ?? [])]; link.next(record); link.team.save() }
  /** Nobody does this job any more. A coordinator who waits for it hears that. */
  leave(report, over) { const { link } = this, { retry } = report, record = link.record(report.who); report.retry = null; if (!record) return; if (retry?.from === 'manager') link.report(record, `This task stopped with an error: ${short(report.text, 300)}`); if (over) return; link.next(record); if (record.agent?.tasks?.length) link.settle(record) }
  /** The talk of this person is over, so an old job cannot start again. */
  forget(record) { for (const r of this.list) if (r.who === record.id && r.retry) this.leave(r, true) }

  // ---------- what the head coordinator hears ----------
  /** The reports that are new for the head coordinator. They go out with the next message of the Patron. */
  notes() {
    const list = this.list.filter(r => !r.heard).slice(0, MANY); if (!list.length) return {}; const { team } = this.link, line = r => `- ${team.projects.find(p => p.id === r.project)?.name ?? ''}, ${r.name}${r.told ? '' : ' (the Boss has not heard this yet)'}: ${short(r.text.replace(/\s+/g, ' '), 300)}`;
    return { heard: list.map(r => r.id), notes: `\n\nReports of the projects that are new for you:\n${list.map(line).join('\n')}` };
  }
  heard(ids) { if (!ids) return; for (const r of this.list) if (ids.includes(r.id)) r.heard = true; this.tidy() }
}

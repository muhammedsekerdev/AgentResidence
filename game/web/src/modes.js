// Who decides about a step: you every time, or the automatic mode of Claude Code, which stops only the risky ones.
// Only a click in the team window comes here. No agent, order, rule or tool can change the mode.
import { T } from './words.js';

export class Modes {
  constructor(link) { this.link = link }
  get team() { return this.link.team }
  /** `team.auto`: { yes: you read the explanation, on: for the whole residence, told: you know that it does not work here }. */
  get known() { return !!this.team.auto?.yes }
  get on() { return this.known && !!this.team.auto.on }
  /** What you chose for this person. */
  wish(record) { return this.known && (record.mode ? record.mode === 'auto' : this.on) ? 'auto' : 'manual' }
  /** What the next message of this person uses. Without your yes, or without help from Claude, this is always "manual". */
  of(record) { return record.noAuto ? 'manual' : this.wish(record) }
  /** The mode that is true right now: while an agent works, Claude itself says it. */
  now(record) { const a = record.agent; return a?.now && a.mode ? a.mode : this.of(record) }
  /** A few words for the lists. */
  text(record) { return record.noAuto && this.wish(record) === 'auto' ? T('Otomatik açılamadı, sana sorar') : this.now(record) === 'auto' ? T('Otomatik izin') : T('Her izni sorar') }

  // ---------- your click ----------
  agree() { this.team.auto = { on: false, ...this.team.auto, yes: this.team.auto?.yes ?? Date.now() } }
  all(mode) { if (mode === 'auto' && !this.known) return; Object.assign(this.team.auto ??= {}, { on: mode === 'auto', told: false }); for (const r of this.team.people) delete r.noAuto; this.changed() }
  /** `mode`: 'auto', 'ask', or nothing: like the residence. */
  one(record, mode) { if (mode === 'auto' && !this.known) mode = 'ask'; if (record.mode === mode) return; if (mode) record.mode = mode; else delete record.mode; delete record.noAuto; if (this.team.auto) this.team.auto.told = false; this.changed([record]) }
  /** Everybody hears it at once, also in the middle of the work. */
  changed(list = this.team.people) { this.team.save(); for (const r of list) if (r.active && r.agent && !r.agent.now?.ask) this.link.game.tell({ type: 'agent', act: 'mode', id: r.id, mode: this.of(r) }); this.link.crew.overview() }

  // ---------- what Claude says ----------
  /** The first line of every turn has the real mode. `start`: a new turn, so it must be the mode that we asked for. */
  heard(record, mode, start) {
    const a = record.agent; a.mode = mode === 'auto' ? 'auto' : 'manual'; if (start && a.now?.mode === 'auto' && a.mode === 'manual' && this.of(record) === 'auto') this.missing(record);
  }
  /** Claude does not give the automatic mode to this agent. It goes on and asks, and you hear it once. */
  missing(record) {
    record.noAuto = true; if (record.agent?.now) record.agent.now.mode = 'manual'; const { auto } = this.team, p = this.link.person(record); this.team.save(); if (auto.told || !p) return; auto.told = true; this.team.save();
    this.link.crew.staff.send(p, { text: T('Patron, Claude bende otomatik modu açmadı. Hesap, model ya da sürüm buna uymuyor olabilir. Her izni sana sorarak çalışıyorum.'), choices: [{ label: T('Tamam'), kind: 'yes' }] });
  }
}
/** The honest words before the first time. */
export const explained = () => ({ title: T('Otomatik mod açılsın mı?'), text: [T('Ajanlar sıradan işleri sana sormadan yapar: dosya değiştirir, komut çalıştırır, internetten okur, projenin deposuna gönderir. Neyin sıradan olduğuna Claude karar verir ve yanılabilir.'), T('Claude\'un riskli bulduğu adım yapılmaz. Ajan işini bitirince yanına koşar, o adımın tamamını gösterir, kararı sen verirsin.')], more: [T('Bu, Claude Code\'un kendi otomatik modudur. Oyun senin yerine izin vermez. İstediğin an Ekip penceresinden kapatırsın, ama başlamış bir komut bitebilir.'), T('Yalnızca güvendiğin projelerde aç.')] });

// The board with the costs. Claude Code itself says after every turn what it cost, and how full your plan is.
import { T } from './words.js';

const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, back = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d }, sum = o => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
export const money = v => v === 0 ? '$0' : v < .01 ? '<$0.01' : `$${v.toFixed(2)}`;

export class Costs {
  constructor(team) { this.team = team }
  get data() { return this.team.costs ??= { days: {} } }
  /** `total_cost_usd` counts from the start of the whole talk, so we add only what is new. */
  add(record, result) {
    const total = result.total_cost_usd, a = record.agent; if (!(total >= 0)) return; const before = a.counted?.session === a.session ? a.counted.usd : 0, more = total >= before ? total - before : total; a.counted = { session: a.session, usd: total };
    const { days } = this.data, day = days[dayOf()] ??= {}; day[record.id] = (day[record.id] ?? 0) + more; for (const old of Object.keys(days).sort().slice(0, -60)) delete days[old];
  }
  /** The drawing of an office is nobody's work. */
  extra(usd) { if (!(usd > 0)) return; const day = this.data.days[dayOf()] ??= {}; day.design = (day.design ?? 0) + usd }
  /** Only for people with a Claude plan. It counts everything that you do with Claude, not only this game. */
  limits(info) { const w = info?.unifiedWindows; if (!w) return; const read = x => x && { full: x.utilization, until: x.resetsAt * 1000 }; this.data.plan = { five: read(w.five_hour), seven: read(w.seven_day) } }
  today(record) { return this.data.days[dayOf()]?.[record.id] ?? 0 }
  week() { return Array.from({ length: 7 }, (_, i) => { const d = back(6 - i); return { d, usd: sum(this.data.days[dayOf(d)]) } }) }

  picture(busy) {
    const c = document.createElement('canvas'); c.width = 1520; c.height = 760; const p = c.getContext('2d'), lang = document.documentElement.lang, text = (t, x, y, font, color = '#eef2ff', align = 'left', wide) => { p.font = `${font} "Segoe UI"`; p.fillStyle = color; p.textAlign = align; p.fillText(t, x, y, wide) }, bar = (x, y, w, h, k, color) => { p.fillStyle = '#26314e'; p.beginPath(); p.roundRect(x, y, w, h, h / 2); p.fill(); if (k > 0) { p.fillStyle = color; p.beginPath(); p.roundRect(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2); p.fill() } };
    p.fillStyle = '#121826'; p.fillRect(0, 0, 1520, 760); const { plan } = this.data, week = this.week();
    text(T('Bugün'), 40, 62, '30px', '#93a1c6'); text(money(week[6].usd), 40, 146, '600 84px'); text(T('Son 7 gün: {0}', money(week.reduce((a, d) => a + d.usd, 0))), 40, 192, '28px', '#93a1c6');
    const most = Math.max(...week.map(d => d.usd), .01); week.forEach((d, i) => { const h = 130 * d.usd / most, x = 40 + i * 74; p.fillStyle = '#26314e'; p.fillRect(x, 378, 52, 2); p.fillStyle = i === 6 ? '#ffb070' : '#4f6fb0'; if (d.usd) p.fillRect(x, 378 - Math.max(3, h), 52, Math.max(3, h)); text(d.d.toLocaleDateString(lang, { weekday: 'short' }), x + 26, 410, '22px', '#93a1c6', 'center') });
    const when = t => new Date(t).toLocaleString(lang, new Date(t).toDateString() === new Date().toDateString() ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' }), live = [[T('5 saatlik plan sınırın'), plan?.five], [T('Haftalık plan sınırın'), plan?.seven]].filter(([, w]) => w && w.until > Date.now());
    live.forEach(([name, w], i) => { const y = 478 + i * 92; text(name, 40, y, '26px'); text(T('%{0}', Math.round(w.full * 100)), 550, y, '600 26px', '#eef2ff', 'right'); bar(40, y + 14, 510, 16, w.full, w.full > .85 ? '#e4683c' : '#2f9f74'); text(T('{0} yenilenir', when(w.until)), 40, y + 54, '21px', '#93a1c6') }); if (!live.length) text(T('Plan bilgisi ilk işten sonra gelir.'), 40, 490, '24px', '#93a1c6');
    text(T('Dolar, Claude Code\'un liste fiyatıyla hesabıdır. Planla'), 40, 690, '20px', '#7f8db3'); text(T('çalışıyorsan fatura değil, yalnızca bir ölçüdür.'), 40, 718, '20px', '#7f8db3');
    const { team } = this, known = new Set(['design', ...team.people.map(r => r.id)]), today = this.data.days[dayOf()] ?? {}, gone = sum(Object.fromEntries(Object.entries(today).filter(([id]) => !known.has(id)))), rows = team.people.filter(r => r.role !== 'patron' && r.answers && (r.active || today[r.id])).map(r => ({ name: r.answers.name, of: team.projects.find(q => q.id === r.project)?.name ?? T('Rezidans'), usd: this.today(r), on: busy(r) })).sort((a, b) => b.usd - a.usd || b.on - a.on); if (today.design) rows.push({ name: T('Ofis tasarımı'), of: '', usd: today.design }); if (gone) rows.push({ name: T('Ayrılanlar'), of: '', usd: gone }); const top = Math.max(...rows.map(r => r.usd), .01);
    text(T('Kim ne kadar harcadı?'), 640, 62, '600 36px'); const many = rows.length > 10, room = many ? 14 : 10, high = many ? 43 : 62, big = many ? '600 25px' : '600 28px'; rows.slice(0, room).forEach((r, i) => { const y = 122 + i * high; if (r.on) { p.fillStyle = '#2f9f74'; p.beginPath(); p.arc(652, y - 9, 8, 0, 7); p.fill() } text(r.name, 674, y, big, '#eef2ff', 'left', 190); text(r.of, 874, y, '23px', '#93a1c6', 'left', 220); bar(1110, y - 20, 250, 20, r.usd / top, '#ffb070'); text(money(r.usd), 1480, y, big, '#eef2ff', 'right') }); if (rows.length > room) text(T('ve {0} kişi daha', rows.length - room), 674, 738, '22px', '#93a1c6'); return c;
  }
}

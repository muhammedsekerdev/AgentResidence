// Who goes where. Good news walks to the Patron (reports.js says who brings it). A permission request runs. An order goes from person to person.
import { findWay } from './walk.js';
const turnTo = (from, to, k) => { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return from + d * k };

const eyeOf = p => p.group.position.clone().setY(1.5 * (p.size ?? 1));

export class Staff {
  /** desk: where people stand in front of the Patron's desk: [first, second]. */
  constructor(card, speak, desk) { this.people = []; this.card = card; this.speak = speak; this.desk = desk; this.talking = null }
  add(person, { name, job, seat, busy = true }) { Object.assign(person, { name, job, seat, busy, state: 'seat', way: [], step: 0, turn: seat.turn, queue: 0, errands: [], mail: [], news: null }); this.sit(person); this.people.push(person); return person }
  sit(p) { p.group.position.set(p.seat.x, 0, p.seat.z); p.turn = p.seat.turn; p.group.rotation.y = p.turn; p.pose = p.busy ? 'type' : 'sit'; p.state = 'seat'; p.now = {}; this.free(p) }
  /** What comes next for a person: news first, then a talk with somebody else, then the own desk. */
  free(p) { if (p.mail.length) this.start(p, p.mail.shift()); else if (p.errands.length) this.begin(p); else if (p.state !== 'seat') this.goToDesk(p) }
  calm(p) { Object.assign(p.mood, { smile: .3, worry: 0, brow: 0, ...p.look.mood }) }
  /** Goes to the desk from the place where the person stands now. */
  goToDesk(p) { p.state = 'back'; p.again = 0; p.way = []; p.wait = 0 }
  remove(p) { this.people = this.people.filter(q => q !== p); if (this.talking === p) { this.talking = null; this.card(null) } for (const q of this.people) q.errands = q.errands.filter(e => e.to !== p) }
  /** news: { text, code, urgent, choices: [{ label, kind, then }] }. No news gets lost: it waits while the person is busy with something else. */
  send(p, news) { if (!p.news && (p.state === 'seat' || p.state === 'back')) this.start(p, news); else p.mail[news.urgent ? 'unshift' : 'push'](news); return true }
  start(p, news) { p.news = news; p.state = 'come'; p.way = []; p.again = 0; Object.assign(p.mood, news.urgent ? { smile: 0, worry: .9, brow: .5 } : { smile: .8, worry: 0, brow: .3 }) }
  has(p, news) { return p.news === news || p.mail.includes(news) }
  /** Nobody waits for this answer any more. */
  withdraw(p, news) { p.mail = p.mail.filter(n => n !== news); if (p.news !== news) return; if (this.talking === p) { this.talking = null; this.card(null) } p.news = null; p.talking = false; p.pose = 'stand'; this.calm(p); this.free(p) }
  answer(p, choice, more) { p.talking = false; p.pose = 'stand'; p.busy = choice.busy ?? p.busy; Object.assign(p.mood, choice.kind === 'no' ? { smile: 0, worry: .5, brow: 0 } : { smile: 1, worry: 0, brow: .3 }); this.talking = null; this.card(null); p.state = 'thanks'; p.wait = 1.1; p.news = null; choice.then?.(more) }
  /** Go to another person, say something, then go on. errand: { to, text, then } */
  errand(p, list) { p.errands.push(...list); if (p.state === 'seat') this.begin(p) }
  begin(p) { p.state = 'errand'; p.way = []; p.again = 0; p.wait = 0; p.telling = false; Object.assign(p.mood, { smile: .4, worry: 0, brow: .2 }) }
  walk(p, goal, speed, dt, last) {
    const at = p.group.position; p.again -= dt; if (p.again <= 0) { p.way = findWay(at, goal).slice(1); if (last) p.way.push(goal); p.again = last ? 99 : .6 } let next = p.way[0]; if (!next) return false;
    const nx = next.x - at.x, nz = next.z - at.z, d = Math.hypot(nx, nz), go = Math.min(d, speed * dt); if (d < .04) p.way.shift(); else { at.x += nx / d * go; at.z += nz / d * go; p.turn = turnTo(p.turn, Math.atan2(nx, nz), 1 - Math.exp(-dt * 9)) } p.pose = speed > 2 ? 'run' : 'walk'; p.step += dt * speed * Math.PI / (speed > 2 ? 1.2 : .7); return true;
  }
  /** boss: { x, z, eye, seated, away }. While the Patron is away (flying), people wait near the window. `seen(person)` says if the person is on the screen. */
  update(dt, boss, seen = () => true) {
    for (const p of [...this.people]) {
      const at = p.group.position, dx = boss.x - at.x, dz = boss.z - at.z, far = Math.hypot(dx, dz); let watch = null;
      if (p.state === 'come') {
        p.queue = this.talking && this.talking !== p ? 1 : 0; const goal = boss.seated ? this.desk[p.queue] : boss, left = Math.hypot(goal.x - at.x, goal.z - at.z), stop = boss.seated ? .22 : 1.3 + p.queue * .75;
        if ((left < stop || (!p.way.length && p.again > 0)) && far < 4.5) { p.pose = 'stand'; p.state = 'arrive'; p.wait = .25 } else this.walk(p, goal, p.news.urgent ? 3.5 : 1.35, dt); watch = boss.eye;
      } else if (p.state === 'back') { if (!this.walk(p, p.seat, 1.35, dt, true)) { this.sit(p); if (p.state === 'seat') this.calm(p) } }
      else if (p.state === 'errand') {
        const e = p.errands[0], q = e?.to; if (!e) this.free(p); else if (!p.telling) { const place = q.group.position, left = Math.hypot(place.x - at.x, place.z - at.z); if (left < 1.05 || !this.walk(p, place, 1.55, dt) && p.again > 0) { p.telling = true; p.pose = 'explain'; p.talking = true; p.wait = 1.4 + e.text.length * .045; this.speak(p, q, e.text, p.wait) } }
        else { const place = q.group.position; p.turn = turnTo(p.turn, Math.atan2(place.x - at.x, place.z - at.z), 1 - Math.exp(-dt * 6)); watch = eyeOf(q); q.listen = p; p.wait -= dt; if (p.wait <= 0) { p.telling = false; p.talking = false; p.pose = 'stand'; q.listen = null; p.errands.shift(); p.again = 0; p.way = []; e.then?.(); if (p.mail.length || !p.errands.length) this.free(p) } }
      } else if (p.state === 'arrive' || p.state === 'talk' || p.state === 'thanks') {
        watch = boss.eye; p.turn = turnTo(p.turn, Math.atan2(dx, dz), 1 - Math.exp(-dt * 6)); p.wait -= dt;
        if (p.state === 'arrive' && p.wait <= 0 && !this.talking && !boss.away) { this.talking = p; p.state = 'talk'; p.pose = p.news.urgent ? 'ask' : 'explain'; p.talking = true; p.speak = 1 + p.news.text.length * .045; this.card(p, p.news) }
        if (p.state === 'talk') { p.speak -= dt; if (p.speak < 0) p.talking = false; if (far > 3.2 && !boss.seated) { p.state = 'come'; p.again = 0; this.talking = null; p.talking = false; this.card(null) } }
        if (p.state === 'thanks' && p.wait <= 0) this.free(p)
      } else if (p.state !== 'slap' && p.state !== 'break') { if (p.listen) watch = eyeOf(p.listen); else if (far < 1.9 || p.near && far < 4.2) watch = boss.eye }
      p.group.rotation.y = p.turn; if (seen(p)) p.update(dt, watch); else p.time += dt;
    }
  }
}

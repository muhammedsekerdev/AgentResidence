// Who comes to the Patron, and how. Good news walks. A permission request runs.
import { findWay } from './walk.js';
const turnTo = (from, to, k) => { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return from + d * k };

export class Staff {
  constructor(card) { this.people = []; this.card = card; this.talking = null }
  add(person, { name, job, seat, turn, busy = true }) { Object.assign(person, { name, job, seat, seatTurn: turn, busy, state: 'seat', way: [], step: 0, turn }); this.sit(person); this.people.push(person); return person }
  sit(p) { p.group.position.set(p.seat.x, 0, p.seat.z); p.turn = p.seatTurn; p.group.rotation.y = p.turn; p.pose = p.busy ? 'type' : 'sit'; p.state = 'seat'; p.now = {}; if (p.next) { const news = p.next; p.next = null; this.send(p, news) } }
  calm(p) { Object.assign(p.mood, { smile: .3, worry: 0, brow: 0, ...p.look.mood }) }
  /** Goes to the desk from the place where the person stands now. */
  goToDesk(p) { p.state = 'back'; p.again = 0; p.way = []; p.wait = 0 }
  remove(p) { this.people = this.people.filter(q => q !== p); if (this.talking === p) { this.talking = null; this.card(null) } }
  /** news: { text, code, urgent, choices: [{ label, kind, answer }] } */
  send(p, news) { if (p.state !== 'seat') return false; p.news = news; p.state = 'come'; p.way = []; p.again = 0; Object.assign(p.mood, news.urgent ? { smile: 0, worry: .9, brow: .5 } : { smile: .8, worry: 0, brow: .3 }); return true }
  answer(p, choice) { p.talking = false; p.pose = 'stand'; p.busy = choice.busy ?? p.busy; Object.assign(p.mood, choice.kind === 'no' ? { smile: 0, worry: .5, brow: 0 } : { smile: 1, worry: 0, brow: .3 }); this.talking = null; this.card(null); p.state = 'thanks'; p.wait = 1.1; choice.then?.() }
  update(dt, boss) {
    for (const p of this.people) {
      const at = p.group.position, dx = boss.x - at.x, dz = boss.z - at.z, far = Math.hypot(dx, dz); let watch = null;
      if (p.state === 'come' || p.state === 'back') {
        const home = p.state === 'back', fast = !home && p.news.urgent, speed = fast ? 3.5 : 1.35, stop = boss.seated ? .12 : 1.3 + p.queue * .75; p.queue = this.talking && this.talking !== p ? 1 : 0; const goal = home ? p.seat : boss.seated ? { x: p.queue ? -1.05 : .1, z: 1.95 } : boss;
        p.again -= dt; if (p.again <= 0) { p.way = findWay(at, goal).slice(1); if (home) p.way.push(p.seat); p.again = home ? 99 : .5 }
        const left = Math.hypot(goal.x - at.x, goal.z - at.z), next = p.way[0];
        if (!home && (boss.seated ? left < .22 || !next : left < stop || !next) && far < 4) { p.pose = 'stand'; p.state = 'arrive'; p.wait = .25 }
        else if (home && !next) { this.sit(p); this.calm(p) }
        else if (next) { const nx = next.x - at.x, nz = next.z - at.z, d = Math.hypot(nx, nz), go = Math.min(d, speed * dt); if (d < .04) p.way.shift(); else { at.x += nx / d * go; at.z += nz / d * go; p.turn = turnTo(p.turn, Math.atan2(nx, nz), 1 - Math.exp(-dt * 9)) } p.pose = fast ? 'run' : 'walk'; p.step += dt * speed * Math.PI / (fast ? 1.2 : .7) }
        if (!home) watch = boss.eye;
      } else if (p.state === 'arrive' || p.state === 'talk' || p.state === 'thanks') {
        watch = boss.eye; p.turn = turnTo(p.turn, Math.atan2(dx, dz), 1 - Math.exp(-dt * 6)); p.wait -= dt;
        if (p.state === 'arrive' && p.wait <= 0 && !this.talking) { this.talking = p; p.state = 'talk'; p.pose = p.news.urgent ? 'ask' : 'explain'; p.talking = true; p.speak = 1 + p.news.text.length * .045; this.card(p, p.news) }
        if (p.state === 'talk') { p.speak -= dt; if (p.speak < 0) p.talking = false; if (far > 3.2 && !boss.seated) { p.state = 'come'; p.again = 0; this.talking = null; p.talking = false; this.card(null) } }
        if (p.state === 'thanks' && p.wait <= 0) { p.state = 'back'; p.again = 0; p.way = [] }
      } else if (far < 1.9) watch = boss.eye;
      p.group.rotation.y = p.turn; p.update(dt, watch);
    }
  }
  get moving() { return this.people.some(p => p.state !== 'seat') }
}

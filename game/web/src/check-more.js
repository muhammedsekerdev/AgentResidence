// Development only: the tests of the slap, of your own things, and of the online building.
import { heard } from './sounds.js';
import { BREAK } from './slap.js';

/** A picture of exactly this moment. */
const snapper = (game, run) => async name => { document.body.classList.add('busy'); game.dry = false; run(.001, null, .001); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); game.dry = true; const heard = new Promise(done => game.host.addEventListener('message', done, { once: true })); game.tell({ type: 'shot', name }); await Promise.race([heard, new Promise(r => setTimeout(r, 8000))]); document.body.classList.remove('busy') };

export async function slap({ game, say, run, nap, press }) { const shoot = snapper(game, run);
  const { crew, you, team, ask } = game, { staff, slaps } = crew, sit = p => p.state === 'seat', wait = (test, seconds = 60) => { run(seconds, () => !test(), 1 / 30); return test() }, office = team.projects[0], [one, two] = staff.people.filter(p => p.record.role === 'worker' && p.record.project === office.id);
  // you slap
  const pic = ask.has('pic'), stand = p => { const r = p.group.rotation.y, side = 1.0; you.put(p.group.position.x + Math.cos(r) * side, p.group.position.z - Math.sin(r) * side, 0); you.turn = Math.atan2(you.at.x - p.group.position.x, you.at.z - p.group.position.z); you.pitch = -.28; run(.3) };
  you.getUp(); stand(one); say(crew.facing() === one, 'you stand in front of a worker'); press('KeyQ'); let arm = 0; run(.2, () => { arm += you.person.group.visible ? 1 : 0 }); say(arm > 5, 'Q swings your own arm, and you see it');
  if (pic) for (const [i, t] of [.16, .12, .06, .1, .2, .6].entries()) { await shoot('yours' + i); run(t) } else run(1.2); say(slaps.count === 1 && !!one.act, 'the worker feels it'); say(heard.slap === 1, 'and you hear it'); run(13); say(!one.act && !you.arm && sit(one), 'after some seconds everything is normal again'); say(!slaps.resting(one.record), 'the one who was slapped has no break');
  // a worker with work slaps, and goes on
  one.busy = true; say(slaps.send(one, two), 'a worker goes to slap a colleague'); wait(() => slaps.count === 2); say(slaps.count === 2 && !!two.act, 'the slap lands'); wait(() => sit(one)); say(sit(one) && one.pose === 'type' && !slaps.resting(one.record), 'with work, the worker goes back and works on');
  // without work: one minute of break
  if (pic) { const { x, z } = two.group.position; you.put(x + .9, z + 1.5, 0); you.turn = Math.atan2(you.at.x - x, you.at.z - z); you.pitch = -.12 }
  one.busy = false; slaps.send(one, two); if (pic) { wait(() => one.act); for (let i = 0; i < 9; i++) { await shoot('agent' + i); run([.3, .1, .06, .06, .08, .12, .2, .5, .6][i], null, 1 / 60) } } wait(() => slaps.resting(one.record)); say(slaps.resting(one.record) && Math.abs(slaps.left(one.record) - BREAK) < 2, 'without work, a break of one minute starts');
  crew.openTalk(one.record); say(!crew.maker.open, 'nobody can call this worker now'); const { tell } = game, sent = []; game.tell = m => m.type === 'agent' ? sent.push(m) : tell(m); crew.link.say(one.record, 'work for the test'); say(!sent.length, 'and new work waits'); run(BREAK - 6, null, 1 / 30); say(!sent.length && slaps.resting(one.record), 'the whole minute'); run(8, null, 1 / 30); say(sent.length === 1 && !slaps.resting(one.record), 'then the work starts'); game.tell = tell; one.record.agent = null; one.busy = true;
  wait(() => sit(one)); say(sit(one), 'and the worker sits at the desk again'); crew.openTalk(one.record); say(crew.maker.open && document.querySelectorAll('#maker .slap button').length >= 3, 'the talk window has the list for a slap'); crew.maker.close();
  // somebody slaps you
  you.put(0, 4.4, 0); slaps.send(two, null); const before = slaps.count; wait(() => slaps.count > before); say(slaps.count === before + 1 && slaps.shakes > .5, 'a worker slaps you, and the picture shakes'); wait(() => sit(two)); say(sit(two), 'and goes back to the desk'); await nap(10);
}

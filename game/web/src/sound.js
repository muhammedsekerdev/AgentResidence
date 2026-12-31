// Sounds. Nothing is loaded: they are made from noise and simple waves. A recorded sound with the same name takes the place
// of the made one: `game.sound.add('scream', [buffer, …])`.
const DISTANCE = { refDistance: 1.4, rolloffFactor: 1.3, maxDistance: 40 };

export class Sound {
  constructor(game) { this.game = game; this.recorded = new Map(); this.loud = +(localStorage.loud ?? .7); this.played = [] }
  add(name, buffers) { this.recorded.set(name, buffers) }
  volume(v) { this.loud = localStorage.loud = v; if (this.out) this.out.gain.value = this.game.testing ? 0 : v }
  start() { if (this.ctx) return; this.ctx = new AudioContext({ latencyHint: 'interactive' }); this.out = this.ctx.createGain(); this.volume(this.loud); this.out.connect(this.ctx.destination) }
  /** `at` is a place in the building; without it the sound is right next to you. `high` is for people: 1 is a low voice, 1.7 a high one. */
  play(name, at, { high = 1, loud = 1 } = {}) {
    this.played.push(name); if (this.played.length > 50) this.played.shift(); this.start(); const { ctx, out } = this; if (ctx.state === 'suspended') ctx.resume(); let to = ctx.createGain(); to.gain.value = loud; if (at) { const p = new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'inverse', ...DISTANCE, positionX: at.x, positionY: at.y, positionZ: at.z }); to.connect(p).connect(out); this.listen() } else to.connect(out);
    const list = this.recorded.get(name); if (list?.length) { const s = new AudioBufferSourceNode(ctx, { buffer: list[Math.random() * list.length | 0], playbackRate: name === 'scream' ? .8 + high * .2 : 1 }); s.connect(to); s.start(); return s.buffer.duration } return SOUNDS[name](ctx, to, ctx.currentTime + .005, high);
  }
  /** Your ears are where the camera is. */
  listen() { const { ctx } = this, m = this.game.camera.matrixWorld.elements, l = ctx.listener; if (!l.positionX) return; [l.positionX.value, l.positionY.value, l.positionZ.value] = [m[12], m[13], m[14]]; [l.forwardX.value, l.forwardY.value, l.forwardZ.value] = [-m[8], -m[9], -m[10]]; [l.upX.value, l.upY.value, l.upZ.value] = [m[4], m[5], m[6]] }
}

const some = (a, b) => a + Math.random() * (b - a);
function noise(ctx, seconds) { const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return new AudioBufferSourceNode(ctx, { buffer: b }) }
/** Loudness over time: [[seconds, level], …], soft steps. */
function shape(ctx, t, points) { const g = ctx.createGain(); g.gain.setValueAtTime(1e-4, t); for (const [at, v] of points) g.gain.exponentialRampToValueAtTime(Math.max(1e-4, v), t + at); return g }
const filter = (ctx, type, frequency, Q = 1) => new BiquadFilterNode(ctx, { type, frequency, Q });

export const SOUNDS = {
  /** A thin glass breaks: one short crack, then small pieces that ring and fall. */
  crash(ctx, to, t) {
    const n = noise(ctx, .3), g = shape(ctx, t, [[.002, .8], [.05, .16], [.22, .001]]); n.connect(filter(ctx, 'highpass', 2600)).connect(g).connect(to); n.start(t); n.stop(t + .3);
    for (let i = 0; i < 26; i++) { const from = t + (i < 10 ? some(0, .03) : some(.05, .5)), long = some(.05, i < 10 ? .3 : .16), o = new OscillatorNode(ctx, { type: 'sine', frequency: some(2300, 8800) }), q = shape(ctx, from, [[.002, i < 10 ? .13 : some(.02, .07)], [long, .0005]]); o.connect(q).connect(to); o.start(from); o.stop(from + long + .02) } return .7;
  },
  /** A whole window: a heavy blow, the glass that goes to pieces, and a rain of pieces after it. */
  window(ctx, to, t) {
    const low = new OscillatorNode(ctx, { type: 'triangle', frequency: 150 }), thud = shape(ctx, t, [[.004, .5], [.16, .001]]); low.frequency.exponentialRampToValueAtTime(52, t + .16); low.connect(thud).connect(to); low.start(t); low.stop(t + .2);
    for (const [type, f, from, loud, long] of [['highpass', 1500, 0, .5, .5], ['bandpass', 4200, .03, .4, .95], ['highpass', 5200, .28, .14, 1.1]]) { const n = noise(ctx, long + .05), b = n.buffer.getChannelData(0); let k = 1; for (let i = 0; i < b.length; i++) { if (i % 260 === 0) k = Math.random() < .5 ? 1 : .3; b[i] *= k } n.connect(filter(ctx, type, f)).connect(shape(ctx, t + from, [[.003, loud], [long * .3, loud * .3], [long, .0008]])).connect(to); n.start(t + from) }
    for (let i = 0; i < 64; i++) { const from = t + (i < 22 ? some(0, .06) : some(.08, 1.3)), long = some(.05, i < 22 ? .42 : .2), o = new OscillatorNode(ctx, { type: 'sine', frequency: some(1500, 7600) }), g = shape(ctx, from, [[.002, i < 22 ? some(.03, .07) : some(.02, .06) * (1.5 - (from - t))], [long, .0004]]); o.connect(g).connect(to); o.start(from); o.stop(from + long + .02) } return 1.5;
  },
  pour(ctx, to, t) { const n = noise(ctx, 1), f = filter(ctx, 'bandpass', 700, 2.4), g = shape(ctx, t, [[.08, .32], [.8, .26], [.96, .001]]); f.frequency.linearRampToValueAtTime(1700, t + .9); n.connect(f).connect(g).connect(to); n.start(t); for (let i = 0; i < 9; i++) drop(ctx, to, t + some(.05, .85), .05); return 1 },
  drip(ctx, to, t) { drop(ctx, to, t, .16); drop(ctx, to, t + some(.05, .11), .09); return .2 },
  /** Hot tea on a shirt. */
  sizzle(ctx, to, t) { const n = noise(ctx, 1.2), b = n.buffer.getChannelData(0); let k = 1; for (let i = 0; i < b.length; i++) { if (i % 90 === 0) k = Math.random() < .3 ? 1 : .35; b[i] *= k } const g = shape(ctx, t, [[.03, .3], [.35, .2], [1.15, .001]]); n.connect(filter(ctx, 'highpass', 4200)).connect(g).connect(to); n.start(t); return 1.2 },
  /** "Aaah!": a voice made of a buzzing wave and the three tones that make an A. */
  scream(ctx, to, t, high = 1) {
    const f = 205 * high, o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f }), shake = new OscillatorNode(ctx, { frequency: 7.5 }), wide = new GainNode(ctx, { gain: f * .035 }), g = shape(ctx, t, [[.04, .5], [.45, .42], [.95, .001]]); o.frequency.setValueAtTime(f * .9, t); o.frequency.linearRampToValueAtTime(f * 1.75, t + .13); o.frequency.linearRampToValueAtTime(f * 1.5, t + .5); o.frequency.linearRampToValueAtTime(f, t + .95); shake.connect(wide).connect(o.frequency);
    for (const [tone, q, v] of [[830, 7, 1], [1280, 9, .7], [2750, 9, .35]]) o.connect(filter(ctx, 'bandpass', tone * (1 + (high - 1) * .22), q)).connect(new GainNode(ctx, { gain: v * 1.6 })).connect(g); const air = noise(ctx, 1); air.connect(filter(ctx, 'bandpass', 1900, .8)).connect(new GainNode(ctx, { gain: .06 })).connect(g); g.connect(to); for (const x of [o, shake, air]) { x.start(t); x.stop(t + 1) } return 1;
  },
};
function drop(ctx, to, t, loud) { const f = some(700, 1300), o = new OscillatorNode(ctx, { frequency: f }), g = shape(ctx, t, [[.004, loud], [.07, .0005]]); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + .06); o.connect(g).connect(to); o.start(t); o.stop(t + .09) }

// Push to talk: hold C. The sound goes in small packets to the program, from there to the server, and to the people near you.
// The microphone opens when you press C for the first time, and closes again when you stop talking for a while.
import { audio } from './sounds.js';
import { T } from './words.js';

export const HEAR = 14, SLOW = .09; // metres, seconds of sound that wait before they play
const RATE = 48000, FRAME = 20000, CLOSE = 20; // microseconds; seconds until the microphone closes
/** Loud beside you, silent at 14 metres. A wall takes more than half. */
export const loudness = (far, wall) => far >= HEAR ? 0 : (1 - far / HEAR) ** 1.6 * (wall ? .4 : 1);
const pack = bytes => bytes.toBase64?.() ?? btoa(String.fromCharCode(...bytes)), unpack = text => Uint8Array.fromBase64?.(text) ?? Uint8Array.from(atob(text), c => c.charCodeAt(0));

export class Voice {
  constructor(online) {
    Object.assign(this, { online, muted: new Set(), people: new Map(), talking: false, sent: 0, got: 0, idle: 0, box: document.getElementById('mic') });
    addEventListener('keydown', e => { if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.target.closest?.('input, textarea')) return; if (online.on && online.game.crew.maker.open !== true) this.talk() }); addEventListener('keyup', e => { if (e.code === 'KeyC') this.quiet() }); addEventListener('blur', () => this.quiet());
  }
  show(text) { this.box.hidden = !text; this.box.textContent = text }

  // ---------- your own voice ----------
  async talk() {
    if (this.talking) return; this.talking = true; if (this.stream) return this.show(T('Konuşuyorsun'));
    if (this.asking) return; this.asking = true; this.show(T('Mikrofon açılıyor…'));
    try { if ((await navigator.permissions.query({ name: 'microphone' })).state === 'prompt') this.online.game.you.release(); // you need the mouse to answer the question of Windows
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, sampleRate: RATE, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (!this.online.on) { for (const t of stream.getTracks()) t.stop(); return this.show('') } this.stream = stream; this.idle = 0; this.record(stream); this.show(this.talking ? T('Konuşuyorsun') : '') }
    catch (e) { this.talking = false; this.show(''); this.online.say(e.name === 'NotFoundError' ? T('Mikrofon bulunamadı.') : T('Mikrofona izin verilmedi. Windows ayarlarından açabilirsin.'), 6) } finally { this.asking = false }
  }
  quiet() { if (!this.talking) return; this.talking = false; this.idle = 0; if (!this.asking) this.show('') }
  async record(stream) {
    const track = stream.getAudioTracks()[0], reader = new MediaStreamTrackProcessor({ track }).readable.getReader(); let encoder = null, rate = 0;
    try {
      while (this.stream === stream) {
        const { done, value: sound } = await reader.read(); if (done) break; if (!this.talking) { sound.close(); continue }
        if (rate !== sound.sampleRate) { encoder?.close(); rate = sound.sampleRate; encoder = new AudioEncoder({ output: chunk => { const bytes = new Uint8Array(chunk.byteLength); chunk.copyTo(bytes); if (bytes.length <= 1000 && this.online.on) { this.sent++; this.online.tell('voice', { data: pack(bytes) }) } }, error: e => this.online.game.note('voice ' + e.message) }); encoder.configure({ codec: 'opus', sampleRate: rate, numberOfChannels: sound.numberOfChannels, bitrate: 28000, opus: { frameDuration: FRAME, application: 'voip' } }) }
        encoder.encode(sound); sound.close();
      }
    } catch (e) { this.online.game.note('voice ' + e.message) } finally { if (encoder && encoder.state !== 'closed') encoder.close(); if (this.stream === stream) this.shut() }
  }
  shut() { const { stream } = this; this.stream = null; for (const t of stream?.getTracks() ?? []) t.stop() }

  // ---------- the others ----------
  /** One packet of somebody. The place in the room decides how loud it is. */
  hear(id, data) {
    const guest = this.online.people.get(id); if (!guest || this.muted.has(id)) return; this.got++; guest.talk = .25; let p = this.people.get(id); if (!p) this.people.set(id, p = this.open(id)); if (p.decoder.state === 'closed') return this.forget(id);
    p.decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: p.time += FRAME, data: unpack(data) }));
  }
  open(id) {
    const ctx = audio(), gain = ctx.createGain(), wall = ctx.createBiquadFilter(), side = ctx.createStereoPanner(), meter = ctx.createAnalyser(), p = { gain, wall, side, meter, time: 0, next: 0 }; gain.gain.value = 0; wall.type = 'lowpass'; wall.frequency.value = 16000; meter.fftSize = 2048; wall.connect(gain).connect(side).connect(meter); if (!this.online.game.testing) meter.connect(ctx.destination);
    p.decoder = new AudioDecoder({ error: e => this.online.game.note('voice ' + e.message), output: sound => {
      const { numberOfFrames: n, sampleRate } = sound, b = ctx.createBuffer(1, n, sampleRate); sound.copyTo(b.getChannelData(0), { planeIndex: 0, format: 'f32-planar' }); sound.close(); const now = ctx.currentTime; if (p.next < now + .01) p.next = now + SLOW; if (p.next > now + .5) return; // too late: some sound gets lost, so that nobody hears the past
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(wall); s.start(p.next); p.next += b.duration;
    } }); p.decoder.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1 }); this.place(id, p); return p;
  }
  place(id, p, soft) {
    const guest = this.online.people.get(id); if (!guest) return; const { you, here } = this.online.game, at = guest.person.group.position, dx = at.x - you.eye.x, dz = at.z - you.eye.z, far = Math.hypot(dx, dz), wall = here.at(at.x, at.z) !== here.at(you.eye.x, you.eye.z), t = p.meter.context.currentTime, loud = this.muted.has(id) ? 0 : loudness(far, wall), side = far < .3 ? 0 : (Math.cos(you.turn) * dx - Math.sin(you.turn) * dz) / far * .7;
    for (const [param, value] of [[p.gain.gain, loud], [p.wall.frequency, wall ? 900 : 16000], [p.side.pan, side]]) if (soft) param.setTargetAtTime(value, t, .06); else param.value = value; p.loud = loud;
  }
  /** How loud somebody is right now, for the tests. */
  level(id) { const p = this.people.get(id); if (!p) return 0; const d = new Float32Array(2048); p.meter.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length) }
  forget(id) { const p = this.people.get(id); if (!p) return; this.people.delete(id); if (p.decoder.state !== 'closed') p.decoder.close(); p.meter.disconnect() }
  stop() { this.talking = false; this.show(''); this.shut(); for (const id of [...this.people.keys()]) this.forget(id) }
  update(dt) { if (this.stream && !this.talking && (this.idle += dt) > CLOSE) this.shut(); for (const [id, p] of this.people) this.online.people.has(id) ? this.place(id, p, true) : this.forget(id) }
}

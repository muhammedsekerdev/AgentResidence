// Short sounds, made by code while you play. Nothing is downloaded.
let ctx, out; export const heard = {}; // how often each sound was played, for the tests
const quiet = new URLSearchParams(globalThis.location?.search ?? '').has('shot') || new URLSearchParams(globalThis.location?.search ?? '').has('check');
export function audio() { if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }); out = ctx.createGain(); out.gain.value = quiet ? 0 : .8; out.connect(ctx.destination) } if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx }
const noise = seconds => { const c = audio(), b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s };
const fade = (loud, from, long) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(loud, from + .002); g.gain.exponentialRampToValueAtTime(.0008, from + long); g.connect(out); return g };
const tone = (hertz, to, loud, at, long, type = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(hertz, at); o.frequency.exponentialRampToValueAtTime(to, at + long); o.connect(fade(loud, at, long)); o.start(at); o.stop(at + long + .02) };
const rush = (hertz, width, loud, at, long) => { const s = noise(long + .05), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hertz; f.Q.value = width; s.connect(f).connect(fade(loud, at, long)); s.start(at) };
const sounds = {
  swing: t => rush(700, .8, .12, t, .2),
  slap: t => { rush(2400, .6, 1.1, t, .07); rush(900, .7, .8, t, .12); tone(190, 70, .5, t, .09) },
  knock: t => { for (const d of [0, .2, .4]) { tone(170, 95, .8, t + d, .09); rush(420, 1.5, .5, t + d, .05) } },
  ding: t => { tone(1318, 1310, .22, t, .9); tone(1047, 1040, .22, t + .28, 1.2) },
  ride: t => { tone(62, 74, .25, t, 1.6, 'triangle'); rush(180, .7, .12, t, 1.7) },
  yes: t => { tone(660, 660, .16, t, .16); tone(990, 990, .16, t + .12, .3) },
  no: t => { tone(330, 300, .2, t, .2); tone(247, 220, .2, t + .17, .35) },
  put: t => { tone(140, 80, .5, t, .1); rush(500, 1, .25, t, .06) },
};
export function play(name, loud = 1) { heard[name] = (heard[name] ?? 0) + 1; if (loud < .02) return; try { const c = audio(), old = out; if (loud < 1) { out = c.createGain(); out.gain.value = loud; out.connect(old) } sounds[name](c.currentTime + .01); out = old } catch { /* no loudspeaker */ } }

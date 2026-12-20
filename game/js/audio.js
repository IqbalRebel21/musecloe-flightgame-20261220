// audio.js — every sound synthesised with WebAudio: engine, wind, chimes, thuds. No files.
let ctx = null, master = null, engineOsc = null, engineGain = null, windGain = null;
export let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    engineOsc = ctx.createOscillator(); engineOsc.type = "sawtooth"; engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator(); sub.type = "square"; sub.frequency.value = 31;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lp); sub.connect(lp); lp.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    engineOsc._sub = sub;
    // Wind: looping filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(master); src.start();
  } catch (e) { ctx = null; }
}

export function engineSound(throttle, speed01, flying) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(52 + throttle * 88, t, 0.08);
  engineOsc._sub.frequency.setTargetAtTime(26 + throttle * 44, t, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.12);
  windGain.gain.setTargetAtTime(flying ? speed01 * 0.11 : 0, t, 0.15);
}

function tone(f0, f1, dur, type, vol, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  ring:   () => { tone(880, 880, .14, "sine", .16); tone(1318, 1318, .22, "sine", .14, .09); },
  drop:   () => tone(520, 180, .35, "triangle", .12),
  splash: () => tone(300, 90, .3, "triangle", .1),
  thud:   () => tone(110, 45, .28, "sine", .3),
  alarm:  () => { tone(1180, 1180, .12, "square", .05); tone(1180, 1180, .12, "square", .05, .18); },
  fanfare:() => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .3, "triangle", .15, i * .13)),
  click:  () => tone(660, 660, .06, "sine", .08),
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

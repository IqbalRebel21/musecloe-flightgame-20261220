/* SKYPOST audio: tiny WebAudio engine hum, wind, chimes and thuds. No assets. */
window.SKYPOST = window.SKYPOST || {};
(function (SP) {
  "use strict";
  var ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

  function ensureAudio() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    engine.frequency.value = 72;
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
    engine.start();
    var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass"; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
    wind.start();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensureAudio() || muted) return;
    var t = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || "sine"; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  SP.audio = {
    unlock: function () { ensureAudio(); },
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    setFlight: function (throttle, speed, flying) {
      if (!ctx || muted) { if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; return; }
      var t = ctx.currentTime;
      engine.frequency.setTargetAtTime(58 + throttle * 95, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.03 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.05, speed / 3600) : 0, t, 0.15);
    },
    ring: function (combo) { tone(660 + combo * 60, 0.22, "sine", 0.14); tone(990 + combo * 60, 0.3, "sine", 0.09); },
    drop: function () { tone(880, 0.45, "sine", 0.1, 220); },
    delivered: function () { tone(523, 0.16, "triangle", 0.14); setTimeout(function () { tone(784, 0.24, "triangle", 0.14); }, 110); },
    thud: function () { tone(90, 0.28, "sine", 0.22, 42); },
    warn: function () { tone(1180, 0.12, "square", 0.045); },
    fanfare: function () {
      [523, 659, 784, 1046].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.34, "triangle", 0.13); }, i * 130);
      });
    }
  };
})(window.SKYPOST);

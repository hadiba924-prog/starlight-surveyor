// audio.js — all sound for STARLIGHT SURVEYOR, synthesized live.
// WebAudio oscillators and filtered noise only: no audio files, nothing
// fetched. The context is created on the first user gesture (browser rule),
// and every effect is a short, named function the game calls.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    thrustNodes: null,
    padNodes: null,
  };

  audio.ensure = function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return audio.ctx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    audio.startPad();
    return audio.ctx;
  };

  audio.setMuted = function setMuted(muted) {
    audio.muted = muted;
    if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
  };

  // Quiet two-note ambient pad that hums under the whole mission.
  audio.startPad = function startPad() {
    if (!audio.ctx || audio.padNodes) return;
    const g = audio.ctx.createGain();
    g.gain.value = 0.035;
    g.connect(audio.master);
    const o1 = audio.ctx.createOscillator();
    o1.type = 'sine'; o1.frequency.value = 55;
    const o2 = audio.ctx.createOscillator();
    o2.type = 'sine'; o2.frequency.value = 82.4;
    o1.connect(g); o2.connect(g);
    o1.start(); o2.start();
    audio.padNodes = { o1, o2, g };
  };

  function blip(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audio.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // Rising ping when a scan pulse goes out.
  audio.scanPing = function scanPing() {
    blip(660, 0.5, 'sine', 0.22, 1320);
  };

  // Three-note chime when a wonder is surveyed.
  audio.discoveryChime = function discoveryChime() {
    if (!audio.ctx || audio.muted) return;
    [523, 659, 784].forEach((f, i) => {
      setTimeout(() => blip(f, 0.4, 'triangle', 0.22), i * 110);
    });
  };

  // Soft click for buttons and docking.
  audio.click = function click() {
    blip(880, 0.08, 'square', 0.08);
  };

  // Low warning thud when the hull takes a hit.
  audio.thud = function thud() {
    blip(90, 0.25, 'sawtooth', 0.3, 50);
  };

  // Alarm pair when fuel or hull runs low.
  audio.alarm = function alarm() {
    blip(440, 0.18, 'square', 0.12, 330);
    setTimeout(() => blip(440, 0.18, 'square', 0.12, 330), 220);
  };

  // Continuous thrust rumble while a thruster key is held.
  audio.setThrust = function setThrust(on) {
    if (!audio.ctx) return;
    if (on && !audio.thrustNodes) {
      const o = audio.ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = 48;
      const g = audio.ctx.createGain();
      g.gain.value = 0.0;
      g.gain.linearRampToValueAtTime(0.09, audio.ctx.currentTime + 0.1);
      const f = audio.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 320;
      o.connect(f); f.connect(g); g.connect(audio.master);
      o.start();
      audio.thrustNodes = { o, g };
    } else if (!on && audio.thrustNodes) {
      const { o, g } = audio.thrustNodes;
      g.gain.linearRampToValueAtTime(0.0, audio.ctx.currentTime + 0.12);
      setTimeout(() => { try { o.stop(); } catch (_) { /* already stopped */ } }, 200);
      audio.thrustNodes = null;
    }
  };

  return audio;
}

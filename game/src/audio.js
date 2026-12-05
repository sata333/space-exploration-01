// Sound for PERIHELION: all bleeps are synthesized with WebAudio —
// no audio files. A soft thruster hum, a scan tick, a discovery
// chime, a low corona alarm, and a victory arpeggio.

export function createAudio() {
  return {
    context: null,
    master: null,
    humNodes: null,
    enabled: true,
  };
}

function ensureContext(audio) {
  if (audio.context) return audio.context;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  audio.context = new Ctor();
  audio.master = audio.context.createGain();
  audio.master.gain.value = 0.16;
  audio.master.connect(audio.context.destination);
  return audio.context;
}

// Call from any user gesture so the browser unlocks audio.
export function unlockAudio(audio) {
  const ctx = ensureContext(audio);
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

function blip(audio, frequency, duration, type, volume, when = 0) {
  const ctx = ensureContext(audio);
  if (!ctx || !audio.enabled) return;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playScanTick(audio) {
  blip(audio, 1180, 0.05, 'square', 0.12);
}

export function playDiscovery(audio) {
  blip(audio, 523, 0.16, 'sine', 0.3);
  blip(audio, 659, 0.16, 'sine', 0.3, 0.09);
  blip(audio, 784, 0.3, 'sine', 0.32, 0.18);
}

export function playGateUnlock(audio) {
  [392, 523, 659, 784].forEach((f, i) => blip(audio, f, 0.2, 'triangle', 0.28, i * 0.1));
}

export function playAlarm(audio) {
  blip(audio, 220, 0.18, 'sawtooth', 0.2);
  blip(audio, 175, 0.18, 'sawtooth', 0.2, 0.2);
}

export function playVictory(audio) {
  [523, 659, 784, 1047, 1319].forEach((f, i) => blip(audio, f, 0.28, 'triangle', 0.3, i * 0.11));
}

export function playDefeat(audio) {
  [392, 330, 262, 196].forEach((f, i) => blip(audio, f, 0.3, 'sawtooth', 0.2, i * 0.14));
}

// A quiet filtered-noise hum while the main thruster burns.
export function setThrustHum(audio, on) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  if (on && !audio.humNodes) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    source.start();
    audio.humNodes = { source, gain };
  } else if (!on && audio.humNodes) {
    try { audio.humNodes.source.stop(); } catch { /* already stopped */ }
    audio.humNodes = null;
  }
}

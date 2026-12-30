// Synthesized rink sound: stone rumble, brush hiss, granite clack and a
// soft chime when an end is scored. No audio files, everything is made
// with WebAudio oscillators and filtered noise.

export class RinkAudio {
  constructor() {
    this.context = null;
    this.enabled = true;
    this.rumbleGain = null;
    this.brushGain = null;
  }

  ensure() {
    if (this.context || typeof window === "undefined") return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();

    const noise = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = noise;

    const makeLoop = (filterType, frequency, q) => {
      const source = this.context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = this.context.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = this.context.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.context.destination);
      source.start();
      return gain;
    };
    this.rumbleGain = makeLoop("lowpass", 180, 0.6);
    this.brushGain = makeLoop("bandpass", 2400, 0.8);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.setLevels(0, false);
  }

  setLevels(stoneSpeed, sweeping) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const rumble = this.enabled ? Math.min(0.16, stoneSpeed / 2600) : 0;
    const brush = this.enabled && sweeping ? 0.075 : 0;
    this.rumbleGain.gain.setTargetAtTime(rumble, now, 0.08);
    this.brushGain.gain.setTargetAtTime(brush, now, 0.05);
  }

  clack(strength) {
    if (!this.context || !this.enabled) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1180 + strength * 700, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
    gain.gain.setValueAtTime(0.05 + strength * 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain).connect(this.context.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  chime(good) {
    if (!this.context || !this.enabled) return;
    const now = this.context.currentTime;
    const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
    notes.forEach((frequency, index) => {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = "sine";
      osc.frequency.value = frequency;
      const start = now + index * 0.13;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain).connect(this.context.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  }
}

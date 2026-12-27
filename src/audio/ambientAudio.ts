/**
 * Procedural Web Audio ambient soundscape (OFF by default — zero autoplay).
 * Generates gentle coastal breeze, soft water ambience, and very occasional morning birds.
 */
export class ResortAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private birdTimer = 0;
  private playing = false;

  public isPlaying(): boolean {
    return this.playing;
  }

  public toggle(): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  private ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.001;
    this.masterGain.connect(this.ctx.destination);

    // 4-second looping pink-ish noise buffer
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }

    // 1. Gentle breeze through palms
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.36;

    const windLfo = this.ctx.createOscillator();
    windLfo.frequency.value = 0.11;
    const windLfoGain = this.ctx.createGain();
    windLfoGain.gain.value = 180;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.masterGain);
    windSrc.start();

    // 2. Soft water / infinity pool lapping ambience
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = noiseBuffer;
    waterSrc.loop = true;
    const waterFilter = this.ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 920;
    waterFilter.Q.value = 0.8;
    const waterGain = this.ctx.createGain();
    waterGain.gain.value = 0.18;

    const waterLfo = this.ctx.createOscillator();
    waterLfo.frequency.value = 0.19;
    const waterLfoGain = this.ctx.createGain();
    waterLfoGain.gain.value = 0.08;
    waterLfo.connect(waterLfoGain);
    waterLfoGain.connect(waterGain.gain);
    waterLfo.start();

    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(this.masterGain);
    waterSrc.start();
  }

  private scheduleBirdChirp() {
    if (!this.playing || !this.ctx || !this.masterGain) return;
    const delay = 4500 + Math.random() * 6500;
    this.birdTimer = window.setTimeout(() => {
      if (!this.playing || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const baseFreq = 2100 + Math.random() * 1200;
      const notes = Math.random() > 0.45 ? 2 : 3;

      for (let i = 0; i < notes; i++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const start = now + i * 0.19;
        osc.frequency.setValueAtTime(baseFreq, start);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.18 + Math.random() * 0.14), start + 0.08);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, start + 0.15);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.022, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.18);
      }

      this.scheduleBirdChirp();
    }, delay);
  }

  public start() {
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.55, now + 0.85);
    this.playing = true;
    this.scheduleBirdChirp();
  }

  public stop() {
    this.playing = false;
    window.clearTimeout(this.birdTimer);
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

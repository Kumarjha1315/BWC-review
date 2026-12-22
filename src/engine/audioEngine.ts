import { AudioEvent } from '../types/bwc';

class ForensicAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private volume = 0.65;
  private lastTriggered = new Set<string>();

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      // Create 2-second white noise buffer
      const bufferSize = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopAmbient();
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.volume * 0.045, this.ctx.currentTime, 0.05);
    }
  }

  public resetTriggers() {
    this.lastTriggered.clear();
  }

  public updateAmbient(isPlaying: boolean, inMuteGap: boolean, inStatic: boolean) {
    if (!isPlaying || this.muted) {
      this.stopAmbient();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    if (!this.ambientSource) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = inStatic ? 'bandpass' : 'lowpass';
      filter.frequency.value = inStatic ? 1800 : 480;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.ambientSource = src;
      this.ambientGain = gain;
    }

    if (this.ambientGain) {
      const target = inMuteGap
        ? this.volume * 0.008 // eerie near-silence flatline
        : inStatic
        ? this.volume * 0.14
        : this.volume * 0.032;
      this.ambientGain.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
    }
  }

  public stopAmbient() {
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
        this.ambientSource.disconnect();
      } catch {
        // ignore stopped source
      }
      this.ambientSource = null;
      this.ambientGain = null;
    }
  }

  public processEvents(camTime: number, cameraId: string, events: AudioEvent[], playbackRate: number) {
    if (this.muted) return;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const key = `${cameraId}:${i}:${ev.t}`;
      if (camTime >= ev.t && camTime <= ev.t + Math.max(0.35, 0.25 * playbackRate)) {
        if (!this.lastTriggered.has(key)) {
          this.lastTriggered.add(key);
          this.playEventSound(ev.type, ev.intensity);
        }
      }
    }
  }

  private playEventSound(type: AudioEvent['type'], intensity: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const v = this.volume * Math.max(0.15, intensity);

    switch (type) {
      case 'beep': {
        this.tone(ctx, 1850, now, 0.08, 0.12 * v, 'sine');
        this.tone(ctx, 2150, now + 0.11, 0.09, 0.12 * v, 'sine');
        break;
      }
      case 'radio': {
        this.burstNoise(ctx, now, 0.14, 0.18 * v, 1400);
        this.tone(ctx, 980, now + 0.12, 0.06, 0.09 * v, 'square');
        break;
      }
      case 'door_slam':
      case 'thud': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
        gain.gain.setValueAtTime(0.45 * v, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
        this.burstNoise(ctx, now, 0.08, 0.25 * v, 420);
        break;
      }
      case 'siren': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.linearRampToValueAtTime(1180, now + 0.45);
        osc.frequency.linearRampToValueAtTime(640, now + 0.95);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.16 * v, now + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.02);
        break;
      }
      case 'shouting': {
        this.tone(ctx, 320, now, 0.18, 0.06 * v, 'sawtooth');
        this.burstNoise(ctx, now, 0.16, 0.12 * v, 900);
        break;
      }
      case 'speech': {
        // Subtle muffled cadence blip
        this.burstNoise(ctx, now, 0.09, 0.06 * v, 720);
        break;
      }
      case 'static': {
        this.burstNoise(ctx, now, 0.35, 0.22 * v, 2100);
        break;
      }
      case 'mute_gap': {
        this.tone(ctx, 220, now, 0.06, 0.05 * v, 'sine');
        break;
      }
    }
  }

  public playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.tone(ctx, 1100, ctx.currentTime, 0.03, 0.05 * this.volume, 'triangle');
  }

  public playMarkerDrop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 740, now, 0.05, 0.08 * this.volume, 'sine');
    this.tone(ctx, 1080, now + 0.045, 0.06, 0.07 * this.volume, 'sine');
  }

  public playSyncChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 587, now, 0.09, 0.08 * this.volume, 'sine');
    this.tone(ctx, 880, now + 0.08, 0.16, 0.09 * this.volume, 'sine');
  }

  public playStampThud() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.15);
    gain.gain.setValueAtTime(0.32 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    this.burstNoise(ctx, now, 0.05, 0.15 * this.volume, 600);
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    start: number,
    dur: number,
    amp: number,
    type: OscillatorType
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(amp, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  private burstNoise(
    ctx: AudioContext,
    start: number,
    dur: number,
    amp: number,
    centerFreq: number
  ) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(amp, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
}

export const audioEngine = new ForensicAudioEngine();

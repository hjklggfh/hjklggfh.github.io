export class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  play(name: string): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (name) {
      case 'sword_light':
        this.sweep(ctx, now, 620, 210, 0.11, 'triangle', 0.08);
        this.noiseBurst(ctx, now, 0.08, 1600, 0.05);
        break;
      case 'sword_heavy':
        this.sweep(ctx, now, 840, 170, 0.18, 'sawtooth', 0.09);
        this.noiseBurst(ctx, now, 0.14, 1200, 0.07);
        break;
      case 'dash':
        this.noiseBurst(ctx, now, 0.16, 900, 0.09);
        this.sweep(ctx, now, 320, 520, 0.13, 'sine', 0.06);
        break;
      case 'fire':
        this.noiseBurst(ctx, now, 0.28, 420, 0.12);
        this.sweep(ctx, now, 220, 75, 0.28, 'sawtooth', 0.09);
        break;
      case 'thunder':
        this.noiseBurst(ctx, now, 0.36, 650, 0.15);
        this.sweep(ctx, now, 420, 58, 0.35, 'sawtooth', 0.11);
        break;
      case 'frost':
        this.tone(ctx, now, 1174, 0.16, 'sine', 0.07);
        this.tone(ctx, now + 0.05, 1568, 0.2, 'triangle', 0.06);
        break;
      case 'bell':
        this.tone(ctx, now, 330, 0.55, 'sine', 0.11);
        this.tone(ctx, now, 660, 0.4, 'triangle', 0.06);
        this.tone(ctx, now, 990, 0.25, 'sine', 0.04);
        break;
      case 'heal':
        this.tone(ctx, now, 523.25, 0.2, 'sine', 0.07);
        this.tone(ctx, now + 0.08, 659.25, 0.24, 'sine', 0.07);
        this.tone(ctx, now + 0.16, 783.99, 0.3, 'sine', 0.07);
        break;
      case 'hit_player':
        this.sweep(ctx, now, 180, 65, 0.16, 'square', 0.09);
        break;
      case 'chime': {
        // 五声音阶清鸣 (C D E G A)
        const notes = [523.25, 587.33, 659.25, 783.99, 880];
        const f = notes[Math.floor(Math.random() * notes.length)];
        this.tone(ctx, now, f, 0.26, 'sine', 0.07);
        this.tone(ctx, now + 0.04, f * 1.5, 0.2, 'triangle', 0.035);
        break;
      }
      case 'breakthrough':
        // 破境编钟五声和弦
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.tone(ctx, now + idx * 0.09, f, 0.75, 'sine', 0.085);
          this.tone(ctx, now + idx * 0.09, f * 2, 0.4, 'triangle', 0.03);
        });
        break;
      default:
        this.tone(ctx, now, 587.33, 0.14, 'sine', 0.05);
    }
  }

  private tone(
    ctx: AudioContext,
    start: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private sweep(
    ctx: AudioContext,
    start: number,
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private noiseBurst(ctx: AudioContext, start: number, dur: number, cutoff: number, vol: number): void {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, start);
    filter.Q.setValueAtTime(1.1, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
}

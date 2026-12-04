// Lightweight Web Audio API Sound Effects (SFX only — crisp cues without noisy BGM)

class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlockAudio(): void {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  eat(combo = 1): void {
    const base = 520 + Math.min(combo, 5) * 70;
    this.playTone(base, 0.09, 'triangle', 0.14);
    this.playTone(base * 1.25, 0.08, 'sine', 0.1, 0.04);
  }

  bonus(): void {
    this.playTone(660, 0.09, 'triangle', 0.15, 0);
    this.playTone(880, 0.1, 'triangle', 0.15, 0.06);
    this.playTone(1174, 0.18, 'sine', 0.16, 0.12);
  }

  crash(): void {
    this.playTone(180, 0.18, 'sawtooth', 0.15, 0);
    this.playTone(110, 0.24, 'sawtooth', 0.14, 0.08);
  }

  countdown(final = false): void {
    this.playTone(final ? 880 : 440, final ? 0.28 : 0.14, 'triangle', 0.16);
  }

  tick(): void {
    this.playTone(720, 0.05, 'sine', 0.08);
  }

  flap(): void {
    this.playTone(360, 0.06, 'triangle', 0.11, 0);
    this.playTone(540, 0.06, 'sine', 0.09, 0.03);
  }

  rotate(): void {
    this.playTone(460, 0.045, 'triangle', 0.09, 0);
  }

  drop(): void {
    this.playTone(210, 0.07, 'square', 0.08, 0);
    this.playTone(140, 0.06, 'triangle', 0.09, 0.03);
  }

  finish(): void {
    this.playTone(523, 0.14, 'triangle', 0.16, 0);
    this.playTone(659, 0.14, 'triangle', 0.16, 0.12);
    this.playTone(784, 0.14, 'triangle', 0.16, 0.24);
    this.playTone(1046, 0.35, 'triangle', 0.18, 0.36);
  }
}

export const soundFX = new SoundFX();

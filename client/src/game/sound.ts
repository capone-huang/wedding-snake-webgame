// Lightweight Web Audio API synthesizer + Multi-Track Procedural BGM Sequencer
// 100% self-contained, zero external MP3 dependencies, royalty-free for live events!

export type BgmTrack =
  | 'lobby'
  | 'snake'
  | 'redpacket'
  | 'quiz'
  | 'dodge'
  | 'galaxian'
  | 'vicecity'
  | 'finished';

interface TrackDef {
  bpm: number;
  leadType: OscillatorType;
  bassType: OscillatorType;
  leadVol: number;
  bassVol: number;
  /** MIDI note numbers (0 = rest), 16 steps per bar */
  lead: number[];
  bass: number[];
  hat?: boolean;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const TRACKS: Record<BgmTrack, TrackDef> = {
  // Upbeat festive party lobby groove (C major pentatonic)
  lobby: {
    bpm: 118,
    leadType: 'triangle',
    bassType: 'sine',
    leadVol: 0.08,
    bassVol: 0.11,
    lead: [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 74, 76, 79, 0, 84, 0],
    bass: [48, 0, 48, 0, 55, 0, 55, 0, 57, 0, 57, 0, 53, 0, 55, 0],
    hat: true,
  },
  // AI Data Center Snake: crisp cyber arpeggio
  snake: {
    bpm: 134,
    leadType: 'square',
    bassType: 'triangle',
    leadVol: 0.055,
    bassVol: 0.1,
    lead: [69, 72, 76, 81, 76, 72, 69, 76, 67, 71, 74, 79, 74, 71, 67, 74],
    bass: [45, 45, 0, 45, 52, 0, 45, 0, 43, 43, 0, 43, 50, 0, 43, 0],
    hat: true,
  },
  // Red Packet Rain: joyful festive Chinese New Year pentatonic bounce
  redpacket: {
    bpm: 146,
    leadType: 'triangle',
    bassType: 'triangle',
    leadVol: 0.095,
    bassVol: 0.1,
    lead: [76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 84, 81, 79, 76, 74, 0],
    bass: [48, 0, 55, 0, 48, 0, 55, 0, 53, 0, 55, 0, 48, 0, 55, 0],
    hat: true,
  },
  // Quiz: TV Game-Show tension pulse
  quiz: {
    bpm: 124,
    leadType: 'sine',
    bassType: 'triangle',
    leadVol: 0.075,
    bassVol: 0.11,
    lead: [64, 0, 67, 0, 71, 0, 67, 0, 65, 0, 69, 0, 72, 0, 71, 0],
    bass: [40, 0, 40, 47, 40, 0, 43, 0, 41, 0, 41, 48, 43, 0, 47, 0],
    hat: true,
  },
  // Dodge P0 Bug: fast cyberpunk electro adrenaline
  dodge: {
    bpm: 152,
    leadType: 'sawtooth',
    bassType: 'sawtooth',
    leadVol: 0.048,
    bassVol: 0.08,
    lead: [76, 0, 76, 79, 0, 76, 74, 72, 71, 0, 71, 74, 76, 0, 79, 0],
    bass: [40, 40, 52, 40, 40, 40, 52, 40, 43, 43, 55, 43, 45, 45, 57, 45],
    hat: true,
  },
  // Galaxian: 80s space-arcade chiptune
  galaxian: {
    bpm: 144,
    leadType: 'square',
    bassType: 'square',
    leadVol: 0.05,
    bassVol: 0.07,
    lead: [72, 76, 79, 84, 79, 76, 74, 77, 81, 86, 81, 77, 79, 83, 86, 84],
    bass: [48, 0, 48, 55, 48, 0, 50, 0, 53, 0, 53, 57, 55, 0, 55, 0],
    hat: true,
  },
  // Vice City (GTA 6): 80s Miami Synthwave / Outrun driving bass
  vicecity: {
    bpm: 130,
    leadType: 'sawtooth',
    bassType: 'sawtooth',
    leadVol: 0.055,
    bassVol: 0.085,
    lead: [76, 0, 79, 0, 83, 0, 79, 76, 74, 0, 78, 0, 81, 0, 78, 74],
    bass: [45, 45, 45, 45, 45, 45, 52, 52, 41, 41, 41, 41, 43, 43, 43, 43],
    hat: true,
  },
  // Victory podium celebration
  finished: {
    bpm: 128,
    leadType: 'triangle',
    bassType: 'sine',
    leadVol: 0.09,
    bassVol: 0.1,
    lead: [72, 76, 79, 84, 0, 84, 83, 84, 86, 0, 84, 0, 79, 84, 88, 0],
    bass: [48, 0, 55, 0, 53, 0, 55, 0, 50, 0, 55, 0, 48, 0, 48, 0],
    hat: false,
  },
};

class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;
  public bgmEnabled = true;

  private currentTrack: BgmTrack | null = null;
  private bgmTimer: number | null = null;
  private stepIndex = 0;
  private tempoScale = 1;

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

  private playHat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Short crisp synthesized hi-hat tick
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(6200 + Math.random() * 1400, ctx.currentTime);
    gain.gain.setValueAtTime(0.018, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.025);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.028);
  }

  // ---- BGM Controls (designed for Host Big Screen speakers) ----

  unlockAudio(): void {
    this.ensureContext();
  }

  setTempoScale(scale: number): void {
    this.tempoScale = Math.max(0.8, Math.min(1.4, scale));
  }

  startBGM(track: BgmTrack): void {
    if (this.currentTrack === track && this.bgmTimer !== null) return;
    this.stopBGM();
    this.currentTrack = track;
    this.stepIndex = 0;

    const tick = () => {
      if (!this.currentTrack) return;
      const def = TRACKS[this.currentTrack];
      const stepMs = (60000 / (def.bpm * this.tempoScale)) / 4; // 16th note

      if (!this.muted && this.bgmEnabled && this.ctx && this.ctx.state === 'running') {
        const idx = this.stepIndex % def.lead.length;
        const leadNote = def.lead[idx];
        const bassNote = def.bass[idx];

        if (leadNote > 0) {
          this.playTone(midiToFreq(leadNote), (stepMs / 1000) * 0.9, def.leadType, def.leadVol);
        }
        if (bassNote > 0) {
          this.playTone(midiToFreq(bassNote), (stepMs / 1000) * 1.15, def.bassType, def.bassVol);
        }
        if (def.hat && idx % 2 === 1) {
          this.playHat();
        }
      }

      this.stepIndex = (this.stepIndex + 1) % def.lead.length;
      this.bgmTimer = window.setTimeout(tick, stepMs);
    };

    tick();
  }

  stopBGM(): void {
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.currentTrack = null;
  }

  // ---- Sound Effects ----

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

  finish(): void {
    this.playTone(523, 0.14, 'triangle', 0.16, 0);
    this.playTone(659, 0.14, 'triangle', 0.16, 0.12);
    this.playTone(784, 0.14, 'triangle', 0.16, 0.24);
    this.playTone(1046, 0.35, 'triangle', 0.18, 0.36);
  }
}

export const soundFX = new SoundFX();

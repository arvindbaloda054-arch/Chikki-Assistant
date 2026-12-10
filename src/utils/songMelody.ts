/**
 * Soft looping chord/arpeggio melody used while Chikki sings a song.
 * Pure Web Audio API - no assets needed, fades out smoothly on stop.
 */
const CHORDS: number[][] = [
  [261.63, 329.63, 392.0], // C major
  [220.0, 261.63, 329.63], // A minor
  [174.61, 220.0, 261.63], // F major
  [196.0, 246.94, 293.66], // G major
];

const BAR_MS = 2000;

export class SongMelody {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private bar = 0;

  start(): void {
    if (this.ctx) return;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtor();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 1.2);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.bar = 0;
      this.playBar();
      this.timer = window.setInterval(() => this.playBar(), BAR_MS);
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  private playBar(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;

    const chord = CHORDS[this.bar % CHORDS.length];
    const start = ctx.currentTime + 0.05;

    // Warm pad chord
    chord.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = index === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.9);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + 2.0);
    });

    // Gentle arpeggio on top
    const arpeggio = [chord[0] * 2, chord[1] * 2, chord[2] * 2, chord[1] * 2];
    arpeggio.forEach((freq, index) => {
      const noteStart = start + index * 0.5;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(0.08, noteStart + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.45);
      osc.connect(gain).connect(master);
      osc.start(noteStart);
      osc.stop(noteStart + 0.5);
    });

    this.bar += 1;
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.ctx;
    const master = this.master;
    this.ctx = null;
    this.master = null;
    if (!ctx || !master) return;
    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 900);
    } catch {
      void ctx.close().catch(() => {});
    }
  }
}

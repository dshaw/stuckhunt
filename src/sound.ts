import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type SoundEffect = "shot" | "hit" | "fanfare" | "laugh" | "shield" | "quack" | "victory";

const SAMPLE_RATE = 22050;

function encodeWav(samples: Float32Array): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return new Uint8Array(buf);
}

function square(phase: number, duty = 0.5): number {
  return (phase % 1) < duty ? 1 : -1;
}

function triangle(phase: number): number {
  const p = phase % 1;
  return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
}

function midiFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function synthShot(): Float32Array {
  const dur = 0.16;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  let phase = 0;
  let noiseState = 0x1337;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.pow(1 - t / dur, 2.2);
    if (i % 3 === 0) {
      const bit = ((noiseState >> 0) ^ (noiseState >> 1)) & 1;
      noiseState = (noiseState >> 1) | (bit << 14);
    }
    const noise = (noiseState & 1) ? 0.8 : -0.8;
    const freq = 420 * Math.pow(0.15, t / dur) + 60;
    phase += freq / SAMPLE_RATE;
    const punch = square(phase, 0.25) * 0.5;
    out[i] = (noise * 0.65 + punch * 0.35) * env * 0.55;
  }
  return out;
}

function synthHit(): Float32Array {
  const dur = 0.42;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    if (t < 0.33) {
      const progress = t / 0.33;
      const baseFreq = 980 - progress * 640;
      const vibrato = Math.sin(t * 75) * 35;
      phase += (baseFreq + vibrato) / SAMPLE_RATE;
      const env = 0.35 * (1 - progress * 0.3);
      out[i] = square(phase, 0.5) * env;
    } else {
      const lt = (t - 0.33) / 0.09;
      phase += (120 * (1 - lt * 0.5)) / SAMPLE_RATE;
      const env = (1 - lt) * 0.55;
      out[i] = (square(phase, 0.5) * 0.6 + (Math.random() * 2 - 1) * 0.4) * env;
    }
  }
  return out;
}

function synthFanfare(): Float32Array {
  const notes: Array<[number, number]> = [
    [523.25, 0.08],
    [659.25, 0.08],
    [783.99, 0.08],
    [1046.5, 0.22],
  ];
  const totalDur = notes.reduce((s, [, d]) => s + d, 0);
  const n = Math.floor(SAMPLE_RATE * totalDur);
  const out = new Float32Array(n);
  let idx = 0;
  for (const [freq, dur] of notes) {
    const count = Math.floor(SAMPLE_RATE * dur);
    let phase = 0;
    for (let i = 0; i < count && idx < n; i++, idx++) {
      const lt = i / count;
      const env = lt < 0.08 ? lt / 0.08 : Math.pow(1 - lt, 0.6);
      phase += freq / SAMPLE_RATE;
      out[idx] = square(phase, 0.25) * env * 0.32;
    }
  }
  return out;
}

function synthLaugh(): Float32Array {
  const chirps = 5;
  const chirpDur = 0.085;
  const totalDur = chirps * chirpDur;
  const n = Math.floor(SAMPLE_RATE * totalDur);
  const out = new Float32Array(n);
  let idx = 0;
  for (let c = 0; c < chirps; c++) {
    const count = Math.floor(SAMPLE_RATE * chirpDur);
    let phase = 0;
    const base = c % 2 === 0 ? 440 : 370;
    for (let i = 0; i < count && idx < n; i++, idx++) {
      const lt = i / count;
      const env = lt < 0.72 ? Math.sin((lt / 0.72) * Math.PI) : 0;
      const freq = base + (1 - lt) * 140;
      phase += freq / SAMPLE_RATE;
      out[idx] = square(phase, 0.5) * env * 0.3;
    }
  }
  return out;
}

function synthShield(): Float32Array {
  const dur = 0.22;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  let p1 = 0;
  let p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.pow(1 - t / dur, 1.8);
    const f1 = 1150 + t * 1800;
    const f2 = 1720 + t * 900;
    p1 += f1 / SAMPLE_RATE;
    p2 += f2 / SAMPLE_RATE;
    out[i] = (square(p1, 0.5) * 0.5 + square(p2, 0.25) * 0.5) * env * 0.28;
  }
  return out;
}

function synthQuack(): Float32Array {
  const dur = 0.12;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const lt = t / dur;
    const env = Math.sin(lt * Math.PI);
    const freq = 520 - Math.abs(lt - 0.35) * 280;
    phase += freq / SAMPLE_RATE;
    out[i] = square(phase, 0.3) * env * 0.28;
  }
  return out;
}

/**
 * Upbeat 8-bar NES Victory Lap chiptune (~9.6s seamless loop):
 * 25% pulse lead + 50% pulse sparkling arpeggios + triangle walking bass + LFSR drums!
 */
function synthVictoryLap(): Float32Array {
  const stepSec = 0.125; // 120 BPM 16th-note / 8th feel (8 steps = 1 bar)
  const totalSteps = 64; // 8 bars = 8.0s loop
  const totalSamples = Math.floor(totalSteps * stepSec * SAMPLE_RATE);
  const out = new Float32Array(totalSamples);

  // MIDI notes (0 = rest) — triumphant C-major / F / G / Am arcade victory lap melody!
  const lead: number[] = [
    // Bar 1 (C): bright fanfare pickup
    72, 76, 79, 84, 0, 79, 84, 0,
    // Bar 2 (G): bouncy response
    83, 79, 74, 79, 83, 86, 83, 79,
    // Bar 3 (Am): energetic climb
    81, 0, 76, 81, 84, 81, 79, 76,
    // Bar 4 (F -> G): soaring crest
    77, 81, 84, 86, 83, 0, 79, 0,
    // Bar 5 (C): victorious double-time hook
    84, 84, 86, 84, 79, 76, 79, 84,
    // Bar 6 (F): joyful lift
    86, 88, 86, 84, 81, 77, 81, 84,
    // Bar 7 (Dm -> G): arcade turnaround
    86, 83, 79, 74, 79, 83, 86, 88,
    // Bar 8 (C): triumphant landing + fill
    84, 0, 79, 84, 88, 0, 79, 0,
  ];

  // Classic NES triangle bassline (8th notes)
  const bass: number[] = [
    48, 55, 48, 55, 48, 55, 52, 55, // C
    43, 50, 43, 50, 43, 50, 47, 50, // G
    45, 52, 45, 52, 45, 52, 48, 52, // Am
    41, 48, 41, 48, 43, 50, 47, 50, // F -> G
    48, 55, 52, 55, 48, 55, 52, 55, // C
    41, 48, 45, 48, 41, 48, 45, 48, // F
    50, 53, 50, 53, 43, 47, 50, 55, // Dm -> G
    48, 55, 48, 52, 48, 0, 43, 47,  // C turnaround
  ];

  // Sparkling chord arpeggio notes per bar (1 per 4 steps)
  const chords: number[][] = [
    [60, 64, 67], // C
    [59, 62, 67], // G
    [57, 60, 64], // Am
    [57, 60, 65], // F
    [60, 64, 67], // C
    [57, 60, 65], // F
    [59, 62, 67], // G
    [60, 64, 67], // C
  ];

  let leadPhase = 0;
  let arpPhase = 0;
  let bassPhase = 0;
  let lfsr = 0x4269;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const stepFloat = t / stepSec;
    const step = Math.min(totalSteps - 1, Math.floor(stepFloat));
    const frac = stepFloat - step;
    const bar = Math.floor(step / 8);

    // 1. Lead pulse (25% duty with gentle vibrato on held notes)
    const leadMidi = lead[step] ?? 0;
    let leadSig = 0;
    if (leadMidi > 0) {
      const f = midiFreq(leadMidi) * (1 + Math.sin(t * 36) * 0.004);
      leadPhase += f / SAMPLE_RATE;
      const env = frac < 0.06 ? frac / 0.06 : frac < 0.85 ? 1 - frac * 0.35 : (1 - frac) / 0.15 * 0.65;
      leadSig = square(leadPhase, 0.25) * env * 0.22;
    }

    // 2. Fast NES chiptune arpeggio (3-note cycle every 1/24 sec!)
    const chord = chords[bar] ?? [60, 64, 67];
    const arpNote = chord[Math.floor(t * 24) % chord.length]!;
    arpPhase += midiFreq(arpNote) / SAMPLE_RATE;
    const arpEnv = 0.09 * (1 - frac * 0.25);
    const arpSig = square(arpPhase, 0.5) * arpEnv;

    // 3. Triangle bass
    const bassMidi = bass[step] ?? 0;
    let bassSig = 0;
    if (bassMidi > 0) {
      bassPhase += midiFreq(bassMidi) / SAMPLE_RATE;
      const bEnv = frac < 0.88 ? 1 : (1 - frac) / 0.12;
      bassSig = triangle(bassPhase) * bEnv * 0.26;
    }

    // 4. Crisp 8-bit noise percussion (snare on 2 & 6, hat on odd steps)
    if (i % 4 === 0) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
      lfsr = (lfsr >> 1) | (bit << 14);
    }
    const noise = (lfsr & 1) ? 1 : -1;
    let drumSig = 0;
    const beatInBar = step % 8;
    if (beatInBar === 2 || beatInBar === 6) {
      // Snare burst
      drumSig = noise * Math.pow(1 - frac, 3.2) * 0.14;
    } else if (beatInBar % 2 === 1) {
      // Crisp hi-hat tick
      drumSig = noise * Math.pow(1 - frac, 7.0) * 0.06;
    }

    out[i] = Math.max(-0.95, Math.min(0.95, leadSig + arpSig + bassSig + drumSig));
  }

  return out;
}

export class SoundEngine {
  muted: boolean;
  private dir: string;
  private ready = false;
  private supported = process.platform === "darwin";
  private musicProc: ReturnType<typeof Bun.spawn> | null = null;
  private musicActive: SoundEffect | null = null;

  constructor(muted = false) {
    this.muted = muted;
    this.dir = join(tmpdir(), "stuckhunt-sfx-v2");
  }

  init(): void {
    if (!this.supported || this.ready) return;
    try {
      if (!existsSync(this.dir)) {
        mkdirSync(this.dir, { recursive: true });
      }
      const files: Record<SoundEffect, () => Float32Array> = {
        shot: synthShot,
        hit: synthHit,
        fanfare: synthFanfare,
        laugh: synthLaugh,
        shield: synthShield,
        quack: synthQuack,
        victory: synthVictoryLap,
      };
      for (const [name, gen] of Object.entries(files)) {
        const filePath = join(this.dir, `${name}.wav`);
        if (!existsSync(filePath)) {
          writeFileSync(filePath, encodeWav(gen()));
        }
      }
      this.ready = true;
    } catch {
      this.supported = false;
    }
  }

  play(sfx: SoundEffect): void {
    if (this.muted || !this.supported) return;
    if (!this.ready) this.init();
    if (!this.ready) return;
    const filePath = join(this.dir, `${sfx}.wav`);
    try {
      Bun.spawn(["afplay", filePath], {
        stdout: "ignore",
        stderr: "ignore",
      });
    } catch {
      // ignore audio errors
    }
  }

  startMusic(track: SoundEffect): void {
    this.stopMusic();
    this.musicActive = track;
    if (this.muted || !this.supported) return;
    if (!this.ready) this.init();
    if (!this.ready) return;
    this.spawnMusicLoop(track);
  }

  private spawnMusicLoop(track: SoundEffect): void {
    if (this.muted || this.musicActive !== track) return;
    const filePath = join(this.dir, `${track}.wav`);
    try {
      const proc = Bun.spawn(["afplay", filePath], {
        stdout: "ignore",
        stderr: "ignore",
      });
      this.musicProc = proc;
      void proc.exited.then(() => {
        if (this.musicProc === proc) {
          this.musicProc = null;
          if (this.musicActive === track && !this.muted) {
            this.spawnMusicLoop(track);
          }
        }
      });
    } catch {
      this.musicProc = null;
    }
  }

  stopMusic(): void {
    this.musicActive = null;
    if (this.musicProc) {
      try {
        this.musicProc.kill();
      } catch {
        // ignore
      }
      this.musicProc = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      if (this.musicProc) {
        try {
          this.musicProc.kill();
        } catch {
          // ignore
        }
        this.musicProc = null;
      }
    } else if (this.musicActive) {
      this.spawnMusicLoop(this.musicActive);
    }
  }
}

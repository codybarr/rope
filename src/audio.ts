import type { GameEvent } from "./game";

/** Tiny synthesized sound effects — no asset files needed. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) {
    const c = this.ctx;
    if (!c || !this.master) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, q = 1, delay = 0) {
    const c = this.ctx;
    if (!c || !this.master || !this.noiseBuf) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  play(e: GameEvent) {
    switch (e.type) {
      case "fire":
        this.tone(420, 0.12, "triangle", 0.35, 140);
        this.noise(0.08, 0.3, 2400, 2);
        break;
      case "stick":
        this.tone(e.crate ? 160 : 120, 0.16, "sine", 0.6, 70);
        this.noise(0.06, 0.4, 900, 1.5);
        // The winch ratchets as it hauls.
        if (e.kind === "winch")
          for (let i = 0; i < 7; i++) this.noise(0.025, 0.22, 2200 + i * 120, 4, 0.05 + i * 0.045);
        break;
      case "swap":
        this.tone(e.kind === "winch" ? 700 : 520, 0.06, "square", 0.08, e.kind === "winch" ? 900 : 400);
        this.noise(0.04, 0.2, 1800, 3, 0.03);
        break;
      case "clank":
        this.tone(1300, 0.09, "square", 0.12, 900);
        this.tone(1900, 0.06, "square", 0.08, 1500, 0.01);
        break;
      case "target":
        this.tone(e.on ? 660 : 520, 0.4, "sine", 0.3);
        this.tone(e.on ? 990 : 390, 0.5, "sine", 0.22, undefined, 0.08);
        break;
      case "plate":
        this.tone(e.on ? 220 : 180, 0.18, "triangle", 0.25, e.on ? 330 : 120);
        break;
      case "crumble":
        this.noise(0.45, 0.5, 300, 0.8);
        this.tone(90, 0.3, "sine", 0.3, 50);
        break;
      case "snap":
      case "range":
        this.tone(300, 0.15, "sawtooth", 0.1, 120);
        break;
      case "release":
        this.noise(0.05, 0.15, 3000, 3);
        break;
      case "jump":
        this.tone(260, 0.1, "sine", 0.15, 380);
        break;
      case "land":
        this.noise(0.08, Math.min(0.4, e.speed * 0.02), 500, 1);
        break;
      case "death":
        this.tone(330, 0.5, "triangle", 0.3, 80);
        this.noise(0.25, 0.3, 700, 1);
        break;
      case "win":
        [523, 659, 784, 1047].forEach((f, i) => {
          this.tone(f, 0.5, "sine", 0.22, undefined, i * 0.09);
        });
        break;
    }
  }
}

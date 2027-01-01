// Everything you hear is synthesised: a drone per type, a burst on every change, a strike on release.
const ROOT = [55, 73.4, 82.4, 98, 65.4, 49], SHAPE = ['sawtooth', 'sine', 'square', 'triangle', 'triangle', 'sawtooth'], FIFTH = [1.5, 1.335, 2, 1.5, 1.25, 1.414];
export class Sound {
  on = false; type = 0;
  toggle() {
    if (!this.a) {
      const a = this.a = new (window.AudioContext || window.webkitAudioContext)(); this.out = a.createGain(); this.out.gain.value = 0; const c = a.createDynamicsCompressor(); this.out.connect(c).connect(a.destination);
      // a stone hall: three seconds of decaying noise, darker as it fades
      const len = Math.round(a.sampleRate * 3), ir = a.createBuffer(2, len, a.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < len; i++) { const x = i / len; y += (Math.random() * 2 - 1 - y) * (0.7 - 0.62 * x); d[i] = y * Math.pow(1 - x, 3.2) * (i < 900 ? i / 900 : 1); } } const v = a.createConvolver(), wet = a.createGain(); v.buffer = ir; wet.gain.value = 0.55; this.out.connect(v).connect(wet).connect(c);
      const n = this.noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.f = a.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 260; this.g = a.createGain(); this.g.gain.value = 0.13; this.f.connect(this.g).connect(this.out);
      this.o = [0, 1, 2].map((i) => { const o = a.createOscillator(); o.detune.value = [0, 7, -5][i]; o.connect(this.f); o.start(); return o; });
      const air = a.createBufferSource(); air.buffer = n; air.loop = true; this.af = a.createBiquadFilter(); this.af.type = 'bandpass'; this.af.frequency.value = 500; this.af.Q.value = 0.7; this.ag = a.createGain(); this.ag.gain.value = 0.05; air.connect(this.af).connect(this.ag).connect(this.out); air.start(); this.drone(this.type);
    }
    this.a.resume(); this.on = !this.on; this.out.gain.setTargetAtTime(this.on ? 0.8 : 0, this.a.currentTime, 0.08); return this.on;
  }
  drone(k) { this.type = k; if (!this.a) return; const t = this.a.currentTime; this.o.forEach((o, i) => { o.type = SHAPE[k]; o.frequency.setTargetAtTime(ROOT[k] * [1, 1, FIFTH[k]][i], t, 0.12); }); }
  surge(v) { if (!this.on) return; const t = this.a.currentTime; this.f.frequency.setTargetAtTime(260 + v * 1300, t, 0.1); this.ag.gain.setTargetAtTime(0.05 + v * 0.16, t, 0.1); this.af.frequency.setTargetAtTime(500 + v * 900, t, 0.1); }
  sweep(from, to, len, vol, type = 'bandpass') { if (!this.on) return; const a = this.a, t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = 1.2; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len); }
  tone(from, to, len, vol, type = 'sine', at = 0) { if (!this.on) return; const a = this.a, t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len); }
  gather() { this.sweep(300, 2600, 0.26, 0.16); }
  burst() { this.tone(150, 34, 0.7, 0.9); this.sweep(5200, 180, 0.9, 0.5, 'lowpass'); }
  click(n) { this.tone(1700 + n * 90, 1500 + n * 90, 0.08, 0.22, 'triangle'); this.tone(220 + n * 12, 110, 0.07, 0.34, 'square', 0.015); }
  release(k) {
    [() => { this.tone(110, 28, 1.1, 1); this.sweep(900, 60, 1.2, 0.8, 'lowpass'); }, () => [660, 880, 740, 1180].forEach((f, i) => this.tone(f, f * 1.5, 0.35, 0.16, 'sine', i * 0.09)), () => { for (let i = 0; i < 8; i++) this.tone(900, 140, 0.2, 0.25, 'square', i * 0.16); },
      () => { this.tone(98, 65, 1.6, 0.5, 'triangle'); this.sweep(3200, 400, 1.1, 0.22); }, () => { for (let i = 0; i < 14; i++) this.sweep(1800 + 300 * (i % 4), 700, 0.5 + i * 0.05, 0.05); this.tone(392, 392, 1.2, 0.14, 'triangle'); this.tone(494, 494, 1.2, 0.12, 'triangle', 0.1); }, () => { this.tone(40, 62, 2.4, 0.9); this.tone(820, 205, 2.2, 0.12, 'sawtooth'); this.sweep(200, 5000, 1.1, 0.25); }][k]();
  }
}

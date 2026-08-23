// 轻量音效：用 WebAudio 合成，不依赖任何音频文件。
// 浏览器自动播放策略要求首次用户交互后才能出声——在「开始」按钮点击时调用 resume() 即可解锁。
export class Sfx {
  private ctx: AudioContext | null = null;
  private enabled = true;

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      const AC = (window.AudioContext || (window as any).webkitAudioContext) as
        | typeof AudioContext
        | undefined;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  // 在用户手势（点击开始）里调用，解锁音频上下文
  resume() {
    this.ensure();
  }

  setEnabled(v: boolean) {
    this.enabled = v;
  }

  private blip(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    gain = 0.16,
    delay = 0,
  ) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  kick() {
    this.blip(170, 0.09, 'square', 0.15);
  }

  goal() {
    this.blip(523, 0.12, 'triangle', 0.2, 0);
    this.blip(659, 0.12, 'triangle', 0.2, 0.1);
    this.blip(784, 0.22, 'triangle', 0.22, 0.2);
  }

  whistle() {
    this.blip(880, 0.16, 'square', 0.12);
  }

  count(n: number) {
    this.blip(440 + n * 120, 0.12, 'sine', 0.15);
  }

  ui() {
    this.blip(330, 0.06, 'sine', 0.1);
  }
}

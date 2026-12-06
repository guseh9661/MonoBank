export type Ease = (t: number) => number;
export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: (t: number) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  outBounce: (t: number) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

interface Item { start: number; dur: number; ease: Ease; update: (t: number) => void; resolve: () => void }

export class Tweens {
  private items: Item[] = [];
  private now = 0;
  tween(dur: number, update: (t: number) => void, e: Ease = ease.inOutCubic): Promise<void> {
    return new Promise((resolve) => {
      if (dur <= 0) { update(1); resolve(); return; }
      this.items.push({ start: this.now, dur, ease: e, update, resolve });
    });
  }
  tick(now: number) {
    this.now = now;
    const keep: Item[] = [];
    for (const it of this.items) {
      const raw = Math.min(1, (now - it.start) / it.dur);
      it.update(it.ease(raw));
      if (raw >= 1) it.resolve(); else keep.push(it);
    }
    this.items = keep;
  }
  clear() { for (const it of this.items) it.resolve(); this.items = []; }
}

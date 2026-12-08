import { h, plot } from './ui.js';

export const COLORS = ['#ff6b6b', '#51cf66', '#4dabf7', '#fcc419', '#cc5de8'];

/**
 * Scrolling multi-series line chart drawn on a canvas.
 * The y range starts at [min, max] and grows to fit whatever is in the window.
 */
export class LineChart {
  constructor(parent, {
    title,
    series,
    colors = COLORS,
    length = 300,
    min,
    max,
    symmetric = false,
    height = 60, // minimum height; the chart grows to fill spare space
    digits = 2,
  }) {
    Object.assign(this, { series, colors, length, min, max, symmetric, digits });

    const legend = h('div', { class: 'legend' });
    this.legendVals = series.map((name, i) => {
      const v = h('span', { class: 'lv' }, '—');
      legend.append(h('span', { class: 'li' },
        h('i', { style: `background:${colors[i % colors.length]}` }), name, v));
      return v;
    });

    this.canvas = h('canvas', { class: 'chart' });
    parent.append(h('div', { class: 'chart-wrap grow' },
      h('div', { class: 'chart-head' }, title ? h('div', { class: 'chart-title' }, title) : null, legend),
      plot(this.canvas, height)));

    this.ctx = this.canvas.getContext('2d');
    this.data = series.map(() => new Float32Array(length).fill(NaN));
    this.idx = 0;
    this.count = 0;
    this.last = null;
    this.dirty = true;
    new ResizeObserver(() => this.resize()).observe(this.canvas);
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    this.dirty = true;
  }

  push(values) {
    for (let s = 0; s < this.data.length; s++) {
      const v = values[s];
      this.data[s][this.idx] = typeof v === 'number' ? v : NaN;
    }
    this.idx = (this.idx + 1) % this.length;
    this.count = Math.min(this.count + 1, this.length);
    this.last = values;
    this.dirty = true;
  }

  draw(updateLegend) {
    if (updateLegend && this.last) {
      this.last.forEach((v, i) => {
        const t = typeof v === 'number' && !Number.isNaN(v) ? v.toFixed(this.digits) : '—';
        if (this.legendVals[i].textContent !== t) this.legendVals[i].textContent = t;
      });
    }
    if (!this.dirty) return;
    this.dirty = false;

    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    if (W < 2 || H < 2) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, W, H);

    let lo = this.min ?? Infinity;
    let hi = this.max ?? -Infinity;
    for (const arr of this.data) {
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        if (v === v) { // not NaN
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = -1; hi = 1; }
    if (this.symmetric) { const m = Math.max(Math.abs(lo), Math.abs(hi)); lo = -m; hi = m; }
    if (hi - lo < 1e-9) { hi += 0.5; lo -= 0.5; }

    const pad = 4 * dpr;
    const y = (v) => pad + ((hi - v) / (hi - lo)) * (H - 2 * pad);

    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    for (let k = 0; k <= 4; k++) {
      const yy = Math.round(pad + (k * (H - 2 * pad)) / 4) + 0.5;
      ctx.moveTo(0, yy);
      ctx.lineTo(W, yy);
    }
    ctx.stroke();

    if (lo < 0 && hi > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      const yy = Math.round(y(0)) + 0.5;
      ctx.moveTo(0, yy);
      ctx.lineTo(W, yy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = `${10 * dpr}px ui-monospace, Menlo, monospace`;
    ctx.textBaseline = 'top';
    ctx.fillText(axisLabel(hi), 4 * dpr, 2 * dpr);
    ctx.textBaseline = 'bottom';
    ctx.fillText(axisLabel(lo), 4 * dpr, H - 2 * dpr);

    const L = this.length;
    const n = this.count;
    const start = (this.idx - n + L) % L;
    const dx = W / (L - 1);
    ctx.lineWidth = 1.5 * dpr;
    ctx.lineJoin = 'round';
    this.data.forEach((arr, s) => {
      ctx.strokeStyle = this.colors[s % this.colors.length];
      ctx.beginPath();
      let pen = false;
      for (let k = 0; k < n; k++) {
        const v = arr[(start + k) % L];
        if (v !== v) { pen = false; continue; }
        const xx = (L - n + k) * dx;
        const yy = y(v);
        if (pen) ctx.lineTo(xx, yy);
        else { ctx.moveTo(xx, yy); pen = true; }
      }
      ctx.stroke();
    });
  }
}

function axisLabel(v) {
  const a = Math.abs(v);
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

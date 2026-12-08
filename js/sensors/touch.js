import { createCard, KV, h, fitCanvas, plot } from '../ui.js';
import { record } from '../recorder.js';
import { COLORS } from '../chart.js';

export function createTouch() {
  const card = createCard({
    id: 'touch',
    title: 'Touchscreen',
    subtitle: 'Touch events · contact position, radius, force, type',
    tab: 'Touch',
    grow: true,
  });
  card.setState('info');

  const pad = h('canvas', { class: 'touchpad' });
  card.body.append(plot(pad, 160, 'touch'));
  const kv = new KV(card.body);
  const pre = h('pre', { class: 'mono' }, 'Touch the pad above with one or more fingers.');
  card.body.append(pre, h('p', { class: 'note' }, 'The iPhone 13 mini has no 3D Touch, so force is normally 0. Radius is the estimated contact size in CSS pixels.'));

  let touches = [];
  let maxTouches = 0;
  let events = 0;
  let lastType = null;
  let dirty = true;
  const trails = new Map();

  kv.setAll([['Active contacts', 0], ['Max simultaneous', 0], ['Events', 0], ['Last event', null],
    ['Max touch points (reported)', navigator.maxTouchPoints]]);

  let fingerTouches = [];
  const pointers = new Map(); // mouse / pen contacts that don't arrive as touch events

  function fromTouches(e) {
    const rect = pad.getBoundingClientRect();
    fingerTouches = Array.from(e.touches).map((t) => ({
      id: t.identifier,
      x: t.clientX - rect.left,
      y: t.clientY - rect.top,
      radiusX: t.radiusX,
      radiusY: t.radiusY,
      rotationAngle: t.rotationAngle,
      force: t.force,
      touchType: t.touchType,
      altitudeAngle: t.altitudeAngle,
      azimuthAngle: t.azimuthAngle,
    }));
    update(e.type);
  }

  function update(type) {
    touches = [...fingerTouches, ...pointers.values()];
    events++;
    lastType = type;
    maxTouches = Math.max(maxTouches, touches.length);
    for (const t of touches) {
      const trail = trails.get(t.id) || [];
      trail.push([t.x, t.y]);
      if (trail.length > 40) trail.shift();
      trails.set(t.id, trail);
    }
    const live = new Set(touches.map((t) => t.id));
    for (const id of trails.keys()) if (!live.has(id)) trails.delete(id);
    dirty = true;
    record('touch', { event: type, touches });
  }

  const opts = { passive: false };
  // Fingers come through touch events (they carry radius/force/touchType).
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    pad.addEventListener(type, (e) => { e.preventDefault(); fromTouches(e); }, opts);
  }
  // Mouse, trackpad and pen come through pointer events; touch pointers are skipped to avoid doubles.
  const onPointer = (e) => {
    if (e.pointerType === 'touch') return;
    e.preventDefault();
    const rect = pad.getBoundingClientRect();
    if (e.type === 'pointerup' || e.type === 'pointercancel') pointers.delete(e.pointerId);
    else if (e.type === 'pointerdown' || pointers.has(e.pointerId)) {
      if (e.type === 'pointerdown') pad.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, {
        id: `p${e.pointerId}`, x: e.clientX - rect.left, y: e.clientY - rect.top,
        radiusX: e.width / 2, radiusY: e.height / 2, rotationAngle: 0,
        force: e.pressure, touchType: e.pointerType,
      });
    } else return;
    update(e.type);
  };
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) pad.addEventListener(type, onPointer, opts);

  function frame(textTick) {
    if (fitCanvas(pad)) dirty = true;
    if (dirty) {
      draw();
      dirty = false;
    }
    if (!textTick) return;
    kv.setAll([['Active contacts', touches.length], ['Max simultaneous', maxTouches], ['Events', events], ['Last event', lastType]]);
    const text = touches.length
      ? touches.map((t) => [
        `#${t.id}`.padEnd(6),
        `x ${t.x.toFixed(0).padStart(4)}  y ${t.y.toFixed(0).padStart(4)}`,
        `r ${num(t.radiusX, 1)}×${num(t.radiusY, 1)}`,
        `∠ ${num(t.rotationAngle, 0)}°`,
        `force ${num(t.force, 3)}`,
        t.touchType ?? '',
        t.touchType === 'stylus' ? `alt ${num(t.altitudeAngle, 2)} az ${num(t.azimuthAngle, 2)}` : '',
      ].join('  ').trimEnd()).join('\n')
      : 'No active touches.';
    if (pre.textContent !== text) pre.textContent = text;
  }

  function draw() {
    const ctx = pad.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, pad.width, pad.height);
    if (!touches.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.font = `${14 * dpr}px -apple-system, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Touch here (try several fingers)', pad.width / 2, pad.height / 2);
      return;
    }
    touches.forEach((t, i) => {
      const c = COLORS[i % COLORS.length];
      const trail = trails.get(t.id) || [];
      ctx.strokeStyle = c;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      trail.forEach(([x, y], k) => (k ? ctx.lineTo(x * dpr, y * dpr) : ctx.moveTo(x * dpr, y * dpr)));
      ctx.stroke();
      ctx.globalAlpha = 1;

      const rx = Math.max(t.radiusX || 0, 10) * dpr;
      const ry = Math.max(t.radiusY || 0, 10) * dpr;
      ctx.fillStyle = `${c}44`;
      ctx.beginPath();
      ctx.ellipse(t.x * dpr, t.y * dpr, rx, ry, ((t.rotationAngle || 0) * Math.PI) / 180, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `600 ${12 * dpr}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`#${t.id}`, t.x * dpr, t.y * dpr - ry - 4 * dpr);
    });
  }

  return { frame };
}

function num(v, d) {
  return typeof v === 'number' ? v.toFixed(d) : '—';
}

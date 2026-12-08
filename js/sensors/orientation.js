import { createCard, KV, h, figure, fitCanvas, cardinal } from '../ui.js';
import { LineChart } from '../chart.js';
import { record } from '../recorder.js';
import { requestOrientationPermission, MOTION_DENIED } from '../permissions.js';

const DEG = Math.PI / 180;

export function createOrientation() {
  const card = createCard({
    id: 'orientation',
    title: 'Orientation & compass',
    subtitle: 'DeviceOrientationEvent · gyro + accelerometer + magnetometer fusion',
    action: 'Enable',
    tab: 'Compass',
    grow: true,
  });

  const compass = h('canvas', { class: 'dial' });
  const level = h('canvas', { class: 'dial' });
  card.body.append(h('div', { class: 'vis-row' }, figure(compass, 'Compass (magnetic)'), figure(level, 'Bubble level')));

  const kv = new KV(card.body);
  const chart = new LineChart(card.body, {
    title: 'Tilt (°)', series: ['β front/back', 'γ left/right'], min: -90, max: 90, symmetric: true, digits: 1,
  });

  let enabled = false;
  let live = false;
  let last = null;
  let count = 0;
  const stamps = [];

  kv.setAll([['Compass heading', null], ['Compass accuracy', null], ['α alpha (z)', null],
    ['β beta (x)', null], ['γ gamma (y)', null], ['Tilt from flat', null], ['Absolute', null],
    ['Event rate', null]]);

  function onOrientation(e) {
    let heading = null;
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) heading = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) heading = (360 - e.alpha) % 360;
    last = {
      alpha: e.alpha, beta: e.beta, gamma: e.gamma, absolute: e.absolute,
      heading,
      headingAccuracy: typeof e.webkitCompassAccuracy === 'number' ? e.webkitCompassAccuracy : null,
    };
    count++;
    const now = performance.now();
    stamps.push(now);
    while (stamps.length && now - stamps[0] > 1000) stamps.shift();
    chart.push([e.beta, e.gamma]);
    record('orientation', last);
    if (!live && e.alpha != null) {
      live = true;
      card.setState('live');
      card.message('');
    }
  }

  async function enable() {
    if (enabled) return;
    if (!('DeviceOrientationEvent' in window)) {
      card.setState('unsupported');
      card.message('DeviceOrientationEvent is not available in this browser.');
      return;
    }
    card.setState('waiting');
    let perm;
    try {
      perm = await requestOrientationPermission(); // must run before any other await
    } catch (err) {
      card.setState('error');
      card.message(`Permission request failed (${err.message}). Tap Enable again.`, 'bad');
      return;
    }
    if (perm !== 'granted') {
      card.setState('denied');
      card.message(MOTION_DENIED, 'bad');
      return;
    }
    enabled = true;
    card.button.hidden = true;
    window.addEventListener('deviceorientation', onOrientation);
    setTimeout(() => {
      if (!live) card.message('No orientation data yet. This device may not have orientation sensors.');
    }, 3000);
  }

  card.button.addEventListener('click', enable);

  function frame(textTick) {
    chart.draw(textTick);
    if (card.visible) {
      drawCompass(compass, last?.heading ?? null, last?.alpha ?? null);
      drawLevel(level, last?.beta ?? null, last?.gamma ?? null);
    }
    if (!textTick || !last) return;
    const tilt = last.beta != null && last.gamma != null
      ? Math.acos(Math.max(-1, Math.min(1, Math.cos(last.beta * DEG) * Math.cos(last.gamma * DEG)))) / DEG
      : null;
    kv.setAll([
      ['Compass heading', last.heading, 1, last.heading != null ? `° ${cardinal(last.heading)}` : ''],
      ['Compass accuracy', last.headingAccuracy, 0, last.headingAccuracy != null ? '° (±)' : ''],
      ['α alpha (z)', last.alpha, 2, '°'],
      ['β beta (x)', last.beta, 2, '°'],
      ['γ gamma (y)', last.gamma, 2, '°'],
      ['Tilt from flat', tilt, 1, '°'],
      ['Absolute', last.absolute],
      ['Event rate', stamps.length, 0, 'Hz'],
    ]);
  }

  return { enable, frame };
}

function drawCompass(canvas, heading, alpha) {
  fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const r = W / 2;
  const dpr = window.devicePixelRatio || 1;
  ctx.clearRect(0, 0, W, W);
  ctx.save();
  ctx.translate(r, r);

  ctx.fillStyle = '#0f1317';
  ctx.beginPath();
  ctx.arc(0, 0, r - 2 * dpr, 0, Math.PI * 2);
  ctx.fill();

  // Rotate the rose so north points to magnetic north. Fall back to relative alpha.
  const rot = heading != null ? -heading : alpha != null ? alpha : 0;
  ctx.rotate(rot * DEG);
  for (let d = 0; d < 360; d += 10) {
    const major = d % 30 === 0;
    ctx.strokeStyle = major ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = (major ? 2 : 1) * dpr;
    ctx.beginPath();
    ctx.moveTo(0, -(r - 4 * dpr));
    ctx.lineTo(0, -(r - (major ? 14 : 9) * dpr));
    ctx.stroke();
    ctx.rotate(10 * DEG);
  }
  ctx.font = `bold ${14 * dpr}px -apple-system, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [['N', 0, '#ff6b6b'], ['E', 90, '#e8ecf1'], ['S', 180, '#e8ecf1'], ['W', 270, '#e8ecf1']].forEach(([t, d, c]) => {
    const a = d * DEG;
    ctx.fillStyle = c;
    ctx.fillText(t, Math.sin(a) * (r - 26 * dpr), -Math.cos(a) * (r - 26 * dpr));
  });
  ctx.restore();

  // Fixed pointer = direction the top of the phone faces.
  ctx.fillStyle = '#4dabf7';
  ctx.beginPath();
  ctx.moveTo(r, 4 * dpr);
  ctx.lineTo(r - 7 * dpr, 18 * dpr);
  ctx.lineTo(r + 7 * dpr, 18 * dpr);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e8ecf1';
  ctx.font = `600 ${18 * dpr}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(heading != null ? `${Math.round(heading)}°` : alpha != null ? 'rel.' : '—', r, r);
}

function drawLevel(canvas, beta, gamma) {
  fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const r = W / 2;
  const dpr = window.devicePixelRatio || 1;
  ctx.clearRect(0, 0, W, W);

  ctx.fillStyle = '#0f1317';
  ctx.beginPath();
  ctx.arc(r, r, r - 2 * dpr, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1 * dpr;
  for (const f of [0.33, 0.66]) {
    ctx.beginPath();
    ctx.arc(r, r, (r - 2 * dpr) * f, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(r, 6 * dpr); ctx.lineTo(r, W - 6 * dpr);
  ctx.moveTo(6 * dpr, r); ctx.lineTo(W - 6 * dpr, r);
  ctx.stroke();

  if (beta == null || gamma == null) return;
  // The bubble floats to the high side; full scale is ±45°.
  const range = r - 18 * dpr;
  let x = (-gamma / 45) * range;
  let y = (-beta / 45) * range;
  const d = Math.hypot(x, y);
  if (d > range) { x *= range / d; y *= range / d; }
  const flat = Math.abs(beta) < 1 && Math.abs(gamma) < 1;
  ctx.fillStyle = flat ? 'rgba(81,207,102,0.85)' : 'rgba(252,196,25,0.85)';
  ctx.beginPath();
  ctx.arc(r + x, r + y, 14 * dpr, 0, Math.PI * 2);
  ctx.fill();
}

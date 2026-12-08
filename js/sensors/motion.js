import { createCard, KV } from '../ui.js';
import { LineChart } from '../chart.js';
import { record } from '../recorder.js';
import { requestMotionPermission, MOTION_DENIED } from '../permissions.js';

const G = 9.80665;

export function createMotion() {
  const card = createCard({
    id: 'motion',
    title: 'Motion',
    subtitle: 'Accelerometer + gyroscope · DeviceMotionEvent',
    action: 'Enable',
  });

  const kv = new KV(card.body);
  const grav = new LineChart(card.body, {
    title: 'Acceleration including gravity (m/s²)',
    series: ['x', 'y', 'z'], min: -10, max: 10, symmetric: true,
  });
  const lin = new LineChart(card.body, {
    title: 'Linear acceleration, gravity removed (m/s²)',
    series: ['x', 'y', 'z'], min: -1, max: 1, symmetric: true,
  });
  const rot = new LineChart(card.body, {
    title: 'Rotation rate (°/s)',
    series: ['α (z)', 'β (x)', 'γ (y)'], min: -90, max: 90, symmetric: true, digits: 1,
  });

  let enabled = false;
  let live = false;
  let last = null;
  let count = 0;
  let peakG = 0;
  const stamps = [];

  kv.setAll([['Sample rate', null], ['Events', 0], ['Event interval', null],
    ['|a| incl. gravity', null], ['|a| linear', null], ['Peak |a|', null], ['|ω| rotation', null]]);

  function onMotion(e) {
    const g = e.accelerationIncludingGravity || {};
    const a = e.acceleration || {};
    const r = e.rotationRate || {};
    last = {
      gx: g.x, gy: g.y, gz: g.z,
      ax: a.x, ay: a.y, az: a.z,
      ra: r.alpha, rb: r.beta, rg: r.gamma,
      interval: e.interval,
    };
    count++;
    const now = performance.now();
    stamps.push(now);
    while (stamps.length && now - stamps[0] > 1000) stamps.shift();

    grav.push([g.x, g.y, g.z]);
    lin.push([a.x, a.y, a.z]);
    rot.push([r.alpha, r.beta, r.gamma]);
    const mg = Math.hypot(g.x ?? 0, g.y ?? 0, g.z ?? 0) / G;
    if (mg > peakG) peakG = mg;
    record('motion', last);

    if (!live && (g.x != null || r.alpha != null)) {
      live = true;
      card.setState('live');
      card.message('');
    }
  }

  async function enable() {
    if (enabled) return;
    if (!('DeviceMotionEvent' in window)) {
      card.setState('unsupported');
      card.message('DeviceMotionEvent is not available in this browser.');
      return;
    }
    card.setState('waiting');
    let perm;
    try {
      perm = await requestMotionPermission(); // must run before any other await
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
    window.addEventListener('devicemotion', onMotion);
    setTimeout(() => {
      if (!live) card.message('No motion data yet. This device may not have motion sensors (desktops usually don\'t).');
    }, 3000);
  }

  card.button.addEventListener('click', enable);

  function frame(textTick) {
    grav.draw(textTick);
    lin.draw(textTick);
    rot.draw(textTick);
    if (!textTick || !last) return;
    const gMag = Math.hypot(last.gx ?? NaN, last.gy ?? NaN, last.gz ?? NaN);
    const aMag = Math.hypot(last.ax ?? NaN, last.ay ?? NaN, last.az ?? NaN);
    kv.setAll([
      ['Sample rate', stamps.length, 0, 'Hz'],
      ['Events', count],
      ['Event interval', last.interval, 4],
      ['|a| incl. gravity', gMag, 3, `m/s² (${(gMag / G).toFixed(3)} g)`],
      ['|a| linear', aMag, 3, 'm/s²'],
      ['Peak |a|', peakG, 2, 'g'],
      ['|ω| rotation', Math.hypot(last.ra ?? NaN, last.rb ?? NaN, last.rg ?? NaN), 1, '°/s'],
    ]);
  }

  return { enable, frame };
}

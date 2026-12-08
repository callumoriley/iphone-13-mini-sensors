import { createCard, KV, h, fitCanvas, cardinal, plot } from '../ui.js';
import { record } from '../recorder.js';

export function createGeolocation() {
  const card = createCard({
    id: 'geo',
    title: 'Location',
    subtitle: 'Geolocation API · GPS / GNSS, Wi-Fi and cell positioning',
    action: 'Enable',
    tab: 'GPS',
    grow: true,
  });

  const kv = new KV(card.body);
  const mapLink = h('a', { class: 'btn small', target: '_blank', rel: 'noopener', hidden: true }, 'Open in Maps');
  const resetBtn = h('button', { class: 'btn small', hidden: true }, 'Reset track');
  card.body.append(h('div', { class: 'controls' }, mapLink, resetBtn));
  const track = h('canvas', { class: 'track' });
  card.body.append(h('div', { class: 'chart-wrap grow' }, h('div', { class: 'chart-title' }, 'Track (relative to first fix, north up)'), plot(track, 120)));

  let watchId = null;
  let last = null;
  let count = 0;
  let points = [];
  let dirty = true;

  kv.setAll([['Latitude', null], ['Longitude', null], ['Horizontal accuracy', null], ['Altitude', null],
    ['Altitude accuracy', null], ['Speed', null], ['Course', null], ['Fix time', null], ['Fix age', null],
    ['Updates', 0]]);

  resetBtn.addEventListener('click', () => { points = last ? [last] : []; dirty = true; });

  function onPosition(pos) {
    const c = pos.coords;
    last = {
      lat: c.latitude, lon: c.longitude, accuracy: c.accuracy,
      altitude: c.altitude, altitudeAccuracy: c.altitudeAccuracy,
      heading: c.heading, speed: c.speed, timestamp: pos.timestamp,
    };
    count++;
    points.push(last);
    if (points.length > 5000) points.shift();
    dirty = true;
    record('geolocation', last);
    card.setState('live');
    card.message('');
    mapLink.hidden = false;
    resetBtn.hidden = false;
    mapLink.href = `https://maps.apple.com/?ll=${c.latitude},${c.longitude}&q=Here`;
  }

  function onError(err) {
    if (err.code === 1) {
      card.setState('denied');
      card.message('Location access was denied. Turn it on in Settings → Privacy & Security → Location Services → Safari Websites (While Using, Precise on), then reload.', 'bad');
      stop();
    } else if (err.code === 3) {
      if (!last) card.message('Still waiting for a position fix… (move near a window or outside for GPS)');
    } else {
      card.setState('error');
      card.message(`Location unavailable: ${err.message}`, 'bad');
    }
  }

  function stop() {
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    card.button.hidden = false;
  }

  /** Starts watching. Resolves after the first result (or 15 s) so prompts can be chained. */
  function enable() {
    if (watchId != null) return Promise.resolve();
    if (!('geolocation' in navigator)) {
      card.setState('unsupported');
      card.message('The Geolocation API is not available.');
      return Promise.resolve();
    }
    card.setState('waiting');
    card.button.hidden = true;
    return new Promise((resolve) => {
      let settled = false;
      const done = () => { if (!settled) { settled = true; resolve(); } };
      watchId = navigator.geolocation.watchPosition(
        (p) => { onPosition(p); done(); },
        (e) => { onError(e); done(); },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
      );
      setTimeout(done, 15_000);
    });
  }

  card.button.addEventListener('click', () => enable());

  function frame(textTick) {
    if (fitCanvas(track)) dirty = true;
    if (dirty) { drawTrack(track, points); dirty = false; }
    if (!textTick || !last) return;
    kv.setAll([
      ['Latitude', last.lat, 7, '°'],
      ['Longitude', last.lon, 7, '°'],
      ['Horizontal accuracy', last.accuracy, 1, 'm (±)'],
      ['Altitude', last.altitude, 1, 'm (WGS84)'],
      ['Altitude accuracy', last.altitudeAccuracy, 1, 'm (±)'],
      ['Speed', last.speed, 2, last.speed != null ? `m/s (${(last.speed * 3.6).toFixed(1)} km/h)` : ''],
      ['Course', last.heading, 1, last.heading != null ? `° ${cardinal(last.heading)}` : ''],
      ['Fix time', new Date(last.timestamp).toLocaleTimeString()],
      ['Fix age', (Date.now() - last.timestamp) / 1000, 1, 's'],
      ['Updates', count],
    ]);
  }

  return { enable, frame };
}

function drawTrack(canvas, points) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const dpr = window.devicePixelRatio || 1;
  ctx.clearRect(0, 0, W, H);
  if (!points.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = `${12 * dpr}px -apple-system, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No fix yet', W / 2, H / 2);
    return;
  }

  const o = points[0];
  const kx = Math.cos((o.lat * Math.PI) / 180) * 111_320;
  const ky = 110_574;
  const xy = points.map((p) => [(p.lon - o.lon) * kx, (p.lat - o.lat) * ky]);
  const lastP = points[points.length - 1];
  const lastXY = xy[xy.length - 1];

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of xy) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const acc = lastP.accuracy || 10;
  minX = Math.min(minX, lastXY[0] - acc); maxX = Math.max(maxX, lastXY[0] + acc);
  minY = Math.min(minY, lastXY[1] - acc); maxY = Math.max(maxY, lastXY[1] + acc);
  const span = Math.max(maxX - minX, maxY - minY, 20) * 1.15;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = Math.min(W, H) / span; // px per metre
  const px = (x) => W / 2 + (x - cx) * scale;
  const py = (y) => H / 2 - (y - cy) * scale;

  // accuracy circle
  ctx.fillStyle = 'rgba(77,171,247,0.15)';
  ctx.strokeStyle = 'rgba(77,171,247,0.5)';
  ctx.lineWidth = 1 * dpr;
  ctx.beginPath();
  ctx.arc(px(lastXY[0]), py(lastXY[1]), acc * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // path
  ctx.strokeStyle = '#fcc419';
  ctx.lineWidth = 2 * dpr;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  xy.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
  ctx.stroke();

  // start + current
  ctx.fillStyle = '#51cf66';
  ctx.beginPath();
  ctx.arc(px(0), py(0), 4 * dpr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4dabf7';
  ctx.beginPath();
  ctx.arc(px(lastXY[0]), py(lastXY[1]), 6 * dpr, 0, Math.PI * 2);
  ctx.fill();

  // scale bar
  const target = span / 4;
  const pow = 10 ** Math.floor(Math.log10(target));
  const nice = [1, 2, 5, 10].map((m) => m * pow).filter((v) => v <= target).pop() || pow;
  const barPx = nice * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2 * dpr;
  ctx.beginPath();
  ctx.moveTo(10 * dpr, H - 12 * dpr);
  ctx.lineTo(10 * dpr + barPx, H - 12 * dpr);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `${11 * dpr}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, 10 * dpr, H - 16 * dpr);
}

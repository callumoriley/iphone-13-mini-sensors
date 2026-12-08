import { createCard, KV, h, plot } from '../ui.js';
import { LineChart } from '../chart.js';
import { record } from '../recorder.js';
import { describeMediaError } from '../permissions.js';

export function createCamera() {
  const card = createCard({
    id: 'camera',
    title: 'Camera & light',
    subtitle: 'getUserMedia video · scene brightness from the image sensor',
    action: 'Enable',
    tab: 'Camera',
    grow: true,
  });

  const select = h('select', { class: 'btn small', 'aria-label': 'Camera' });
  const torchBtn = h('button', { class: 'btn small', hidden: true }, 'Torch');
  const zoom = h('input', { type: 'range', hidden: true });
  const zoomLabel = h('label', { hidden: true }, 'Zoom', zoom);
  const stopBtn = h('button', { class: 'btn small' }, 'Stop');
  const controls = h('div', { class: 'controls', hidden: true }, select, torchBtn, zoomLabel, stopBtn);
  const video = h('video', { class: 'video', playsinline: true, muted: true, autoplay: true });
  video.muted = true;
  const videoBox = plot(video, 110, 'video-box');
  videoBox.hidden = true;
  card.body.append(controls, videoBox);

  const kv = new KV(card.body);
  const chart = new LineChart(card.body, {
    title: 'Mean brightness (0–255)', series: ['luma', 'R', 'G', 'B'],
    min: 0, max: 255, length: 150, digits: 0, colors: ['#e8ecf1', '#ff6b6b', '#51cf66', '#4dabf7'],
  });
  const settingsPre = h('pre', { class: 'mono' });
  const capsPre = h('pre', { class: 'mono' });
  card.body.append(
    h('details', {}, h('summary', {}, 'Track settings & capabilities'),
      h('div', { class: 'chart-title' }, 'Settings'), settingsPre,
      h('div', { class: 'chart-title' }, 'Capabilities'), capsPre,
      h('p', { class: 'note' }, 'iOS does not let web pages (or apps) read the ambient light sensor. Lux is estimated from the camera only if Safari reports exposure time and ISO; otherwise brightness is relative, because auto-exposure normalises it.')),
  );

  const sampler = document.createElement('canvas');
  sampler.width = 48;
  sampler.height = 36;
  const sctx = sampler.getContext('2d', { willReadFrequently: true });

  let stream = null;
  let track = null;
  let torchOn = false;
  let stats = null;
  let starting = false;

  kv.setAll([['Lux (estimate)', null], ['Brightness', null], ['Mean colour', null], ['Video', null],
    ['Camera', null]]);

  async function start(deviceId) {
    stopTracks();
    const video_ = deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      : { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } };
    stream = await navigator.mediaDevices.getUserMedia({ video: video_, audio: false });
    track = stream.getVideoTracks()[0];
    video.srcObject = stream;
    videoBox.hidden = false;
    await video.play().catch(() => {});
    torchOn = false;
    setupCapabilities();
    await listDevices();
  }

  function setupCapabilities() {
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    const settings = track.getSettings ? track.getSettings() : {};
    capsPre.textContent = JSON.stringify(caps, null, 2);
    settingsPre.textContent = JSON.stringify(settings, null, 2);

    torchBtn.hidden = !caps.torch;
    torchBtn.textContent = 'Torch';
    torchBtn.classList.remove('on');

    if (caps.zoom && caps.zoom.max > caps.zoom.min) {
      zoom.min = caps.zoom.min;
      zoom.max = caps.zoom.max;
      zoom.step = caps.zoom.step || 0.1;
      zoom.value = settings.zoom ?? caps.zoom.min;
      zoom.hidden = false;
      zoomLabel.hidden = false;
    } else {
      zoom.hidden = true;
      zoomLabel.hidden = true;
    }
  }

  async function listDevices() {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const current = track?.getSettings?.().deviceId;
    select.replaceChildren(...devices.map((d, i) =>
      h('option', { value: d.deviceId, selected: d.deviceId === current }, d.label || `Camera ${i + 1}`)));
    select.hidden = devices.length < 2;
  }

  async function enable() {
    if (stream || starting) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      card.setState('unsupported');
      card.message('Camera capture is not available (it needs HTTPS).');
      return;
    }
    starting = true;
    card.setState('waiting');
    try {
      await start();
    } catch (err) {
      const { state, text } = describeMediaError(err, 'Camera');
      card.setState(state);
      card.message(text, 'bad');
      stopTracks();
      return;
    } finally {
      starting = false;
    }
    card.setState('live');
    card.message('');
    card.button.hidden = true;
    controls.hidden = false;
  }

  function stopTracks() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    track = null;
    video.srcObject = null;
  }

  function stop() {
    stopTracks();
    videoBox.hidden = true;
    controls.hidden = true;
    card.button.hidden = false;
    stats = null;
    card.setState('off');
  }

  card.button.addEventListener('click', enable);
  stopBtn.addEventListener('click', stop);
  select.addEventListener('change', async () => {
    try {
      await start(select.value);
    } catch (err) {
      card.message(describeMediaError(err, 'Camera').text, 'bad');
    }
  });
  torchBtn.addEventListener('click', async () => {
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
      torchOn = !torchOn;
      torchBtn.classList.toggle('on', torchOn);
      torchBtn.textContent = torchOn ? 'Torch on' : 'Torch';
    } catch (err) {
      card.message(`Torch failed: ${err.message}`, 'bad');
    }
  });
  zoom.addEventListener('input', () => {
    track?.applyConstraints({ advanced: [{ zoom: Number(zoom.value) }] }).catch(() => {});
  });

  function frame(textTick) {
    // Safari may pause a video that was hidden on another tab; restart it when seen again.
    if (track && video.paused && card.visible) video.play().catch(() => {});
    if (textTick && track && video.readyState >= 2) {
      sctx.drawImage(video, 0, 0, sampler.width, sampler.height);
      const px = sctx.getImageData(0, 0, sampler.width, sampler.height).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
      const n = px.length / 4;
      r /= n; g /= n; b /= n;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const s = track.getSettings ? track.getSettings() : {};
      const lux = estimateLux(s, luma, track.label);
      stats = { luma, r, g, b, lux, width: s.width ?? video.videoWidth, height: s.height ?? video.videoHeight,
        frameRate: s.frameRate, facingMode: s.facingMode, label: track.label };
      chart.push([luma, r, g, b]);
      record('camera', { luma, r, g, b, lux, exposureTime: s.exposureTime, iso: s.iso });
    }
    chart.draw(textTick);
    if (textTick && stats) {
      kv.setAll([
        stats.lux != null
          ? ['Lux (estimate)', stats.lux, stats.lux < 10 ? 1 : 0, 'lx']
          : ['Lux (estimate)', 'unavailable: no exposure time / ISO'],
        ['Brightness', (stats.luma / 255) * 100, 1, '%'],
        ['Mean colour', `rgb(${Math.round(stats.r)}, ${Math.round(stats.g)}, ${Math.round(stats.b)})`],
        ['Video', `${stats.width} × ${stats.height}${stats.frameRate ? ` @ ${Math.round(stats.frameRate)} fps` : ''}`],
        ['Camera', stats.facingMode ? `${stats.label} (${stats.facingMode})` : stats.label],
      ]);
      const dd = kv.row('Mean colour');
      let sw = dd.querySelector('.swatch');
      if (!sw) { sw = h('span', { class: 'swatch' }); dd.prepend(sw); }
      sw.style.background = `rgb(${stats.r},${stats.g},${stats.b})`;
    }
  }

  return { enable, frame };
}

// iPhone 13 mini apertures; other cameras fall back to a typical phone value.
function apertureFor(label = '') {
  const l = label.toLowerCase();
  if (l.includes('ultra')) return 2.4;
  if (l.includes('front')) return 2.2;
  if (l.includes('back')) return 1.6;
  return 1.8;
}

/**
 * Reflected-light exposure maths: EV100 from shutter, ISO and aperture, corrected by
 * how far the frame's mean is from 18 % grey, then converted to illuminance with
 * the incident-meter constant (E ≈ 2.5 · 2^EV100 lx). Only possible when the browser
 * reports exposureTime (units of 100 µs per the Image Capture spec) and iso.
 */
function estimateLux(settings, luma, label) {
  const t = settings.exposureTime;
  const iso = settings.iso;
  if (!(t > 0) || !(iso > 0)) return null;
  const seconds = t * 1e-4;
  const N = apertureFor(label);
  const v = luma / 255;
  const linear = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const ev100 = Math.log2((N * N) / seconds) - Math.log2(iso / 100) + Math.log2(Math.max(linear, 1e-4) / 0.18);
  return 2.5 * 2 ** ev100;
}

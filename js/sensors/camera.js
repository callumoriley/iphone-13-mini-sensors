import { createCard, KV, h } from '../ui.js';
import { LineChart } from '../chart.js';
import { record } from '../recorder.js';
import { describeMediaError } from '../permissions.js';

export function createCamera() {
  const card = createCard({
    id: 'camera',
    title: 'Camera',
    subtitle: 'getUserMedia video · scene brightness from the image sensor',
    action: 'Enable',
  });

  const select = h('select', { class: 'btn small', 'aria-label': 'Camera' });
  const torchBtn = h('button', { class: 'btn small', hidden: true }, 'Torch');
  const zoom = h('input', { type: 'range', hidden: true });
  const zoomLabel = h('label', { hidden: true }, 'Zoom', zoom);
  const stopBtn = h('button', { class: 'btn small' }, 'Stop');
  const controls = h('div', { class: 'controls', hidden: true }, select, torchBtn, zoomLabel, stopBtn);
  const video = h('video', { class: 'video', playsinline: true, muted: true, autoplay: true, hidden: true });
  video.muted = true;
  card.body.append(controls, video);

  const kv = new KV(card.body);
  const chart = new LineChart(card.body, {
    title: 'Mean brightness (0–255, after auto-exposure)', series: ['luma', 'R', 'G', 'B'],
    min: 0, max: 255, length: 150, digits: 0, colors: ['#e8ecf1', '#ff6b6b', '#51cf66', '#4dabf7'],
  });
  const settingsPre = h('pre', { class: 'mono' });
  const capsPre = h('pre', { class: 'mono' });
  card.body.append(
    h('details', {}, h('summary', {}, 'Track settings'), settingsPre),
    h('details', {}, h('summary', {}, 'Track capabilities'), capsPre),
    h('p', { class: 'note' }, 'Safari does not expose an ambient light sensor; brightness here comes from camera frames, so auto-exposure compresses it. Cover the lens or point at a lamp to see it move.'),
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

  kv.setAll([['Brightness', null], ['Mean colour', null], ['Resolution', null], ['Frame rate', null],
    ['Facing', null], ['Camera', null]]);

  async function start(deviceId) {
    stopTracks();
    const video_ = deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      : { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } };
    stream = await navigator.mediaDevices.getUserMedia({ video: video_, audio: false });
    track = stream.getVideoTracks()[0];
    video.srcObject = stream;
    video.hidden = false;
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
    video.hidden = true;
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
    if (textTick && track && video.readyState >= 2) {
      sctx.drawImage(video, 0, 0, sampler.width, sampler.height);
      const px = sctx.getImageData(0, 0, sampler.width, sampler.height).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
      const n = px.length / 4;
      r /= n; g /= n; b /= n;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const s = track.getSettings ? track.getSettings() : {};
      stats = { luma, r, g, b, width: s.width ?? video.videoWidth, height: s.height ?? video.videoHeight,
        frameRate: s.frameRate, facingMode: s.facingMode, label: track.label };
      chart.push([luma, r, g, b]);
      record('camera', { luma, r, g, b });
    }
    chart.draw(textTick);
    if (textTick && stats) {
      kv.setAll([
        ['Brightness', (stats.luma / 255) * 100, 1, '%'],
        ['Mean colour', `rgb(${Math.round(stats.r)}, ${Math.round(stats.g)}, ${Math.round(stats.b)})`],
        ['Resolution', `${stats.width} × ${stats.height}`],
        ['Frame rate', stats.frameRate, 0, 'fps'],
        ['Facing', stats.facingMode ?? null],
        ['Camera', stats.label],
      ]);
      const dd = kv.row('Mean colour');
      let sw = dd.querySelector('.swatch');
      if (!sw) { sw = h('span', { class: 'swatch' }); dd.prepend(sw); }
      sw.style.background = `rgb(${stats.r},${stats.g},${stats.b})`;
    }
  }

  return { enable, frame };
}

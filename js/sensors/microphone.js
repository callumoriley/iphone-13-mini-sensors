import { createCard, KV, h, fitCanvas, plot } from '../ui.js';
import { LineChart } from '../chart.js';
import { record } from '../recorder.js';
import { describeMediaError } from '../permissions.js';

export function createMicrophone() {
  const card = createCard({
    id: 'mic',
    title: 'Microphone',
    subtitle: 'getUserMedia audio · Web Audio analyser',
    action: 'Enable',
    tab: 'Mic',
    grow: true,
  });

  const stopBtn = h('button', { class: 'btn small', hidden: true }, 'Stop');
  card.section.querySelector('.card-head').append(stopBtn);

  const kv = new KV(card.body);
  const level = new LineChart(card.body, {
    title: 'Level (dBFS)', series: ['RMS', 'peak'], min: -80, max: 0, digits: 1, colors: ['#51cf66', '#ff6b6b'],
  });
  const spectrum = h('canvas', { class: 'spectrum' });
  card.body.append(h('div', { class: 'chart-wrap grow' }, h('div', { class: 'chart-title' }, 'Spectrum (log frequency, dBFS)'), plot(spectrum, 70)));
  card.body.append(h('p', { class: 'note' }, 'Levels are relative to digital full scale (dBFS), not calibrated sound pressure. Echo cancellation, noise suppression and auto-gain are requested off.'));

  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let stream = null;
  let analyser = null;
  let timeBuf = null;
  let freqBuf = null;
  let running = false;
  let starting = false;
  let stats = null;

  kv.setAll([['RMS level', null], ['Peak level', null], ['Dominant frequency', null], ['Sample rate', null],
    ['Channels', null], ['Input', null], ['Processing', null]]);

  /** Creates/resumes the AudioContext. Call synchronously inside a tap so iOS lets audio run. */
  function prime() {
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  async function enable() {
    if (running || starting) return;
    if (!navigator.mediaDevices?.getUserMedia || !AC) {
      card.setState('unsupported');
      card.message('Microphone capture or Web Audio is not available (it needs HTTPS).');
      return;
    }
    prime();
    starting = true;
    card.setState('waiting');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
    } catch (err) {
      starting = false;
      const { state, text } = describeMediaError(err, 'Microphone');
      card.setState(state);
      card.message(text, 'bad');
      return;
    }
    starting = false;
    if (ctx.state !== 'running') await ctx.resume().catch(() => {});

    const src = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.5;
    const mute = ctx.createGain();
    mute.gain.value = 0;
    // Route through a silent gain to the destination so the graph is always pulled.
    src.connect(analyser);
    analyser.connect(mute);
    mute.connect(ctx.destination);
    timeBuf = new Float32Array(analyser.fftSize);
    freqBuf = new Float32Array(analyser.frequencyBinCount);

    const track = stream.getAudioTracks()[0];
    const s = track.getSettings ? track.getSettings() : {};
    kv.set('Sample rate', ctx.sampleRate, 0, 'Hz');
    kv.set('Channels', s.channelCount ?? null);
    kv.set('Input', track.label || 'microphone');
    kv.set('Processing', `echo ${fmtOnOff(s.echoCancellation)}, noise ${fmtOnOff(s.noiseSuppression)}, AGC ${fmtOnOff(s.autoGainControl)}`);
    track.addEventListener('ended', stop);

    running = true;
    card.setState('live');
    card.message('');
    card.button.hidden = true;
    stopBtn.hidden = false;
  }

  function stop() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    running = false;
    stats = null;
    card.setState('off');
    card.button.hidden = false;
    stopBtn.hidden = true;
  }

  card.button.addEventListener('click', enable);
  stopBtn.addEventListener('click', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx && running && ctx.state !== 'running') ctx.resume().catch(() => {});
  });

  function frame(textTick) {
    if (running) {
      analyser.getFloatTimeDomainData(timeBuf);
      let sum = 0;
      let peak = 0;
      for (let i = 0; i < timeBuf.length; i++) {
        const v = timeBuf[i];
        sum += v * v;
        const a = Math.abs(v);
        if (a > peak) peak = a;
      }
      const rmsDb = toDb(Math.sqrt(sum / timeBuf.length));
      const peakDb = toDb(peak);

      analyser.getFloatFrequencyData(freqBuf);
      const binHz = ctx.sampleRate / analyser.fftSize;
      let maxI = -1;
      let maxV = -Infinity;
      for (let i = Math.ceil(40 / binHz); i < freqBuf.length; i++) {
        if (freqBuf[i] > maxV) { maxV = freqBuf[i]; maxI = i; }
      }
      let dominant = null;
      if (maxV > -90) {
        // Parabolic interpolation between neighbouring bins for sub-bin accuracy.
        let offset = 0;
        if (maxI > 0 && maxI < freqBuf.length - 1) {
          const a = freqBuf[maxI - 1], b = freqBuf[maxI], c = freqBuf[maxI + 1];
          const den = a - 2 * b + c;
          if (den < 0) offset = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den));
        }
        dominant = (maxI + offset) * binHz;
      }
      stats = { rmsDb, peakDb, dominant };
      level.push([rmsDb, peakDb]);
      drawSpectrum(spectrum, freqBuf, ctx.sampleRate);
      if (textTick) record('microphone', stats);
    }
    level.draw(textTick);
    if (textTick && stats) {
      kv.setAll([
        ['RMS level', stats.rmsDb, 1, 'dBFS'],
        ['Peak level', stats.peakDb, 1, 'dBFS'],
        ['Dominant frequency', stats.dominant, 0, stats.dominant != null ? `Hz ${noteName(stats.dominant)}` : ''],
      ]);
    }
  }

  return { enable, prime, frame };
}

function toDb(x) {
  return Math.max(-120, 20 * Math.log10(x || 1e-12));
}

function fmtOnOff(v) {
  return v === undefined ? '?' : v ? 'on' : 'off';
}

function noteName(f) {
  if (!f || f < 20) return '';
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const n = Math.round(12 * Math.log2(f / 440)) + 69;
  return `(${names[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1})`;
}

function drawSpectrum(canvas, data, sampleRate) {
  fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const dpr = window.devicePixelRatio || 1;
  ctx.clearRect(0, 0, W, H);

  const fMin = 20;
  const fMax = sampleRate / 2;
  const lMin = Math.log10(fMin);
  const lSpan = Math.log10(fMax) - lMin;
  const dbMin = -110;
  const dbMax = -10;
  const binHz = sampleRate / (data.length * 2);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1;
  ctx.font = `${10 * dpr}px ui-monospace, Menlo, monospace`;
  ctx.textBaseline = 'bottom';
  for (const f of [100, 1000, 10000]) {
    const x = Math.round(((Math.log10(f) - lMin) / lSpan) * W) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
    ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x + 3 * dpr, H - 2 * dpr);
  }

  // One column per pixel, taking the max of the bins it covers.
  const grad = ctx.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, 'rgba(77,171,247,0.25)');
  grad.addColorStop(1, 'rgba(77,171,247,0.9)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H);
  const step = Math.max(1, Math.round(dpr));
  for (let x = 0; x <= W; x += step) {
    const f0 = 10 ** (lMin + (x / W) * lSpan);
    const f1 = 10 ** (lMin + ((x + step) / W) * lSpan);
    const i0 = Math.max(1, Math.floor(f0 / binHz));
    const i1 = Math.min(data.length - 1, Math.max(i0, Math.floor(f1 / binHz)));
    let v = -Infinity;
    for (let i = i0; i <= i1; i++) if (data[i] > v) v = data[i];
    const t = Math.max(0, Math.min(1, (v - dbMin) / (dbMax - dbMin)));
    ctx.lineTo(x, H - t * H);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

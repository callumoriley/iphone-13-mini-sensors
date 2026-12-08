// Collects timestamped samples from every live sensor while recording is on.

const MAX_SAMPLES = 1_000_000;

let active = false;
let t0 = 0;
let startedAt = null;
let samples = [];

export function isRecording() {
  return active;
}

export function sampleCount() {
  return samples.length;
}

export function record(type, data) {
  if (!active || samples.length >= MAX_SAMPLES) return;
  samples.push({ t: Math.round((performance.now() - t0) * 10) / 10, type, ...data });
}

export function start() {
  samples = [];
  t0 = performance.now();
  startedAt = new Date().toISOString();
  active = true;
}

export function stop() {
  active = false;
}

/** Shares the recording through the iOS share sheet if possible, otherwise downloads it. */
export async function save() {
  const payload = {
    startedAt,
    durationMs: samples.length ? samples[samples.length - 1].t : 0,
    userAgent: navigator.userAgent,
    screen: {
      width: screen.width,
      height: screen.height,
      devicePixelRatio: window.devicePixelRatio,
    },
    note: 't is milliseconds since the recording started.',
    sampleCount: samples.length,
    samples,
  };
  const name = `sensors-${(startedAt || new Date().toISOString()).replace(/[:.]/g, '-')}.json`;
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // user closed the share sheet
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

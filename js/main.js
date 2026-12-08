import { createMotion } from './sensors/motion.js';
import { createOrientation } from './sensors/orientation.js';
import { createGeolocation } from './sensors/geolocation.js';
import { createMicrophone } from './sensors/microphone.js';
import { createCamera } from './sensors/camera.js';
import { createTouch } from './sensors/touch.js';
import { createScreen } from './sensors/screen.js';
import { createDevice } from './sensors/device.js';
import { createGamepad } from './sensors/gamepad.js';
import { createSupport } from './sensors/support.js';
import * as recorder from './recorder.js';
import { showTab } from './ui.js';

const motion = createMotion();
const orientation = createOrientation();
const geo = createGeolocation();
const mic = createMicrophone();
const camera = createCamera();
const modules = [
  motion, orientation, geo, mic, camera,
  createTouch(), createScreen(), createDevice(), createGamepad(), createSupport(),
];
showTab(location.hash.slice(1));

// The intro line only matters until the first sensor is enabled; then give the room to the panels.
const status = document.getElementById('status');
document.addEventListener('click', (e) => {
  if (e.target.closest('#enable-all, .card-head .btn.primary') && !status.classList.contains('warn')) status.hidden = true;
});

if (!window.isSecureContext) {
  status.textContent = 'This page is not served over HTTPS, so Safari will block motion, location, camera and microphone. Open it from GitHub Pages (https://…).';
  status.classList.add('warn');
}

// ---------- Enable all ----------
// Motion/orientation prompts and the AudioContext must be started synchronously
// inside the tap. The rest are chained so iOS shows one prompt at a time.
const enableAllBtn = document.getElementById('enable-all');
enableAllBtn.addEventListener('click', () => {
  const pMotion = motion.enable();
  const pOrient = orientation.enable();
  mic.prime();
  enableAllBtn.disabled = true;
  (async () => {
    await Promise.allSettled([pMotion, pOrient]);
    await geo.enable();
    await mic.enable();
    await camera.enable();
    enableAllBtn.disabled = false;
  })();
});

// ---------- Recording ----------
const recBtn = document.getElementById('record');
const saveBtn = document.getElementById('save');
recBtn.addEventListener('click', () => {
  if (recorder.isRecording()) {
    recorder.stop();
    recBtn.classList.remove('on');
    recBtn.textContent = '● Record';
    saveBtn.hidden = recorder.sampleCount() === 0;
    saveBtn.textContent = `Save (${recorder.sampleCount().toLocaleString()})`;
  } else {
    recorder.start();
    recBtn.classList.add('on');
    saveBtn.hidden = true;
  }
});
saveBtn.addEventListener('click', () => recorder.save());

// ---------- Screen wake lock ----------
const wakeBtn = document.getElementById('wake');
let wakeLock = null;
let wantWake = false;
if ('wakeLock' in navigator) {
  wakeBtn.hidden = false;
  const acquire = async () => {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; renderWake(); });
    } catch {
      wantWake = false;
    }
    renderWake();
  };
  const renderWake = () => {
    const on = !!wakeLock;
    wakeBtn.textContent = `Awake: ${on ? 'on' : 'off'}`;
    wakeBtn.classList.toggle('on', on);
  };
  wakeBtn.addEventListener('click', async () => {
    wantWake = !wakeLock;
    if (wantWake) await acquire();
    else { await wakeLock?.release(); wakeLock = null; renderWake(); }
  });
  // The lock is dropped whenever the page is hidden; take it back on return.
  document.addEventListener('visibilitychange', () => {
    if (wantWake && !wakeLock && document.visibilityState === 'visible') acquire();
  });
}

// ---------- Render loop ----------
// Charts redraw every frame; text values refresh 10× a second.
let lastText = 0;
function loop(now) {
  const textTick = now - lastText >= 100;
  if (textTick) lastText = now;
  for (const m of modules) {
    try {
      m.frame?.(textTick, now);
    } catch (err) {
      console.error(err);
    }
  }
  if (textTick && recorder.isRecording()) {
    recBtn.textContent = `■ ${recorder.sampleCount().toLocaleString()}`;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

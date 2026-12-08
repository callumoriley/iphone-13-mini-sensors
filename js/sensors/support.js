import { createCard, h } from '../ui.js';

// [label, test]. Tests only check that the API exists in this browser.
const CHECKS = [
  ['Device motion', () => 'DeviceMotionEvent' in window],
  ['Device orientation', () => 'DeviceOrientationEvent' in window],
  ['Motion permission prompt', () => typeof window.DeviceMotionEvent?.requestPermission === 'function'],
  ['Geolocation', () => 'geolocation' in navigator],
  ['Camera / microphone', () => !!navigator.mediaDevices?.getUserMedia],
  ['Web Audio', () => !!(window.AudioContext || window.webkitAudioContext)],
  ['Touch events', () => 'ontouchstart' in window],
  ['Pointer events', () => 'PointerEvent' in window],
  ['Screen Orientation', () => !!screen.orientation],
  ['Visual Viewport', () => 'visualViewport' in window],
  ['Gamepad', () => 'getGamepads' in navigator],
  ['Screen Wake Lock', () => 'wakeLock' in navigator],
  ['Web Share (files)', () => 'canShare' in navigator],
  ['Storage estimate', () => !!navigator.storage?.estimate],
  ['Speech recognition', () => !!(window.SpeechRecognition || window.webkitSpeechRecognition)],
  ['Media Session', () => 'mediaSession' in navigator],
  ['Vibration', () => 'vibrate' in navigator],
  ['Battery status', () => 'getBattery' in navigator],
  ['Network information', () => 'connection' in navigator],
  ['Accelerometer (Generic Sensor)', () => 'Accelerometer' in window],
  ['Gyroscope (Generic Sensor)', () => 'Gyroscope' in window],
  ['Magnetometer (Generic Sensor)', () => 'Magnetometer' in window],
  ['Ambient light sensor', () => 'AmbientLightSensor' in window],
  ['Gravity sensor', () => 'GravitySensor' in window],
  ['Absolute orientation sensor', () => 'AbsoluteOrientationSensor' in window],
  ['Proximity events', () => 'ondeviceproximity' in window],
  ['Light-level events', () => 'ondevicelight' in window],
  ['WebXR (AR/VR)', () => 'xr' in navigator],
  ['Web Bluetooth', () => 'bluetooth' in navigator],
  ['Web NFC', () => 'NDEFReader' in window],
  ['WebUSB', () => 'usb' in navigator],
  ['Web Serial', () => 'serial' in navigator],
  ['WebHID', () => 'hid' in navigator],
  ['Compute Pressure', () => 'PressureObserver' in window],
  ['Idle Detection', () => 'IdleDetector' in window],
  ['Barcode Detection', () => 'BarcodeDetector' in window],
  ['Face Detection', () => 'FaceDetector' in window],
];

export function createSupport() {
  const card = createCard({
    id: 'support',
    tab: 'Info',
    title: 'API availability',
    subtitle: 'What this browser exposes. A ✗ means there is nothing for a web page to read, whatever hardware the phone has.',
  });
  card.setState('info');

  const grid = h('div', { class: 'support' });
  let yes = 0;
  for (const [label, test] of CHECKS) {
    let ok = false;
    try { ok = !!test(); } catch { ok = false; }
    if (ok) yes++;
    grid.append(h('div', { class: ok ? 'y' : 'n' }, h('span', {}, ok ? '✓' : '✗'), h('span', {}, label)));
  }
  card.body.append(h('p', { class: 'note' }, `${yes} of ${CHECKS.length} available.`), grid,
    h('p', { class: 'note' }, 'Everything runs in your browser. Nothing is uploaded; recordings are saved only to your device.'));
  return {};
}

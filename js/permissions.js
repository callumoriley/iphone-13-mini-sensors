// iOS 13+ gates motion and orientation behind a prompt that must be requested
// synchronously inside a tap handler. Call these before any `await`.

export function requestMotionPermission() {
  const D = window.DeviceMotionEvent;
  if (D && typeof D.requestPermission === 'function') return D.requestPermission();
  return Promise.resolve('granted');
}

export function requestOrientationPermission() {
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function') return D.requestPermission();
  return Promise.resolve('granted');
}

export const MOTION_DENIED =
  'Motion & Orientation access was denied. iOS remembers this until Safari restarts: ' +
  'swipe Safari away in the app switcher, reopen this page and tap Enable again.';

export function describeMediaError(err, what) {
  switch (err?.name) {
    case 'NotAllowedError':
      return {
        state: 'denied',
        text: `${what} access was denied. Allow it from the "aA" menu → Website Settings, ` +
          `or Settings → Apps → Safari → ${what}, then reload.`,
      };
    case 'NotFoundError':
    case 'OverconstrainedError':
      return { state: 'unsupported', text: `No ${what.toLowerCase()} matching the request was found.` };
    case 'NotReadableError':
      return { state: 'error', text: `The ${what.toLowerCase()} is in use by another app or tab.` };
    default:
      return { state: 'error', text: `${what} failed: ${err?.message || err}` };
  }
}

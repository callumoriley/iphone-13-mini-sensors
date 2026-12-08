import { createCard, KV } from '../ui.js';

export function createDevice() {
  const card = createCard({
    id: 'device',
    tab: 'Info',
    title: 'Device & browser',
    subtitle: 'Navigator, Intl, WebGL, Web Audio, Storage',
  });
  card.setState('live');
  const kv = new KV(card.body);

  const tz = Intl.DateTimeFormat().resolvedOptions();
  kv.setAll([
    ['Local time', null],
    ['Time zone', tz.timeZone],
    ['UTC offset', -new Date().getTimezoneOffset() / 60, undefined, 'h'],
    ['Locale', tz.locale],
    ['Languages', (navigator.languages || [navigator.language]).join(', ')],
    ['Online', navigator.onLine],
    ['Page visibility', document.visibilityState],
    ['Has focus', document.hasFocus()],
    ['Secure context', window.isSecureContext],
    ['Home-screen app', navigator.standalone ?? window.matchMedia('(display-mode: standalone)').matches],
    ['CPU threads (reported)', navigator.hardwareConcurrency ?? null],
    ['Device memory', navigator.deviceMemory ?? 'not exposed'],
    ['Platform', navigator.platform],
    ['Vendor', navigator.vendor],
    ['Cookies enabled', navigator.cookieEnabled],
    ['PDF viewer', navigator.pdfViewerEnabled ?? null],
    ['User agent', navigator.userAgent],
  ]);

  // WebGL
  try {
    const c = document.createElement('canvas');
    const gl2 = c.getContext('webgl2');
    const gl = gl2 || c.getContext('webgl');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      kv.setAll([
        ['WebGL version', gl.getParameter(gl.VERSION)],
        ['GPU vendor', dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)],
        ['GPU renderer', dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)],
        ['Max texture size', gl.getParameter(gl.MAX_TEXTURE_SIZE), undefined, 'px'],
      ]);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } else {
      kv.set('WebGL', 'unavailable');
    }
  } catch {
    kv.set('WebGL', 'unavailable');
  }

  // Web Audio output
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    try {
      const ctx = new AC();
      kv.setAll([
        ['Audio output rate', ctx.sampleRate, 0, 'Hz'],
        ['Audio base latency', ctx.baseLatency != null ? ctx.baseLatency * 1000 : null, 1, 'ms'],
        ['Audio channels (max)', ctx.destination.maxChannelCount],
      ]);
      ctx.close();
    } catch { /* ignore */ }
  }

  // Storage
  navigator.storage?.estimate?.().then((e) => {
    kv.set('Storage quota', e.quota != null ? e.quota / 1e9 : null, 2, 'GB');
    kv.set('Storage used', e.usage != null ? e.usage / 1e3 : null, 1, 'kB');
  }).catch(() => {});

  const refresh = () => kv.setAll([
    ['Online', navigator.onLine],
    ['Page visibility', document.visibilityState],
    ['Has focus', document.hasFocus()],
  ]);
  window.addEventListener('online', refresh);
  window.addEventListener('offline', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('blur', refresh);
  document.addEventListener('visibilitychange', refresh);

  function frame(textTick) {
    if (textTick) kv.set('Local time', new Date().toLocaleTimeString([], { hour12: false }));
  }

  return { frame };
}

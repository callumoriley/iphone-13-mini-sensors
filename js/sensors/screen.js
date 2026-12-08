import { createCard, KV, h } from '../ui.js';
import { record } from '../recorder.js';

const MEDIA = [
  ['Colour gamut', 'color-gamut', ['rec2020', 'p3', 'srgb']],
  ['Dynamic range', 'dynamic-range', ['high', 'standard']],
  ['Colour scheme', 'prefers-color-scheme', ['dark', 'light']],
  ['Reduced motion', 'prefers-reduced-motion', ['reduce', 'no-preference']],
  ['Contrast', 'prefers-contrast', ['more', 'less', 'custom', 'no-preference']],
  ['Reduced transparency', 'prefers-reduced-transparency', ['reduce', 'no-preference']],
  ['Inverted colours', 'inverted-colors', ['inverted', 'none']],
  ['Display mode', 'display-mode', ['standalone', 'fullscreen', 'minimal-ui', 'browser']],
  ['Primary pointer', 'pointer', ['coarse', 'fine', 'none']],
  ['Hover', 'hover', ['hover', 'none']],
];

function mq(feature, values) {
  for (const v of values) if (matchMedia(`(${feature}: ${v})`).matches) return v;
  return 'unknown';
}

export function createScreen() {
  const card = createCard({
    id: 'screen',
    tab: 'Info',
    title: 'Display & viewport',
    subtitle: 'Screen, Screen Orientation, Visual Viewport, media queries',
  });
  card.setState('live');

  const kv = new KV(card.body);
  const probe = h('div', { class: 'safe-probe' });
  document.body.append(probe);

  const deltas = [];
  let lastNow = 0;
  let pending = true;

  function update() {
    const dpr = window.devicePixelRatio || 1;
    const so = screen.orientation;
    const vv = window.visualViewport;
    const cs = getComputedStyle(probe);
    const safe = ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(cs[`padding${s}`]) || 0);
    const data = {
      screen: `${screen.width} × ${screen.height}`,
      physical: `${Math.round(screen.width * dpr)} × ${Math.round(screen.height * dpr)}`,
      dpr,
      avail: `${screen.availWidth} × ${screen.availHeight}`,
      window: `${window.innerWidth} × ${window.innerHeight}`,
      visual: vv ? `${vv.width.toFixed(0)} × ${vv.height.toFixed(0)} @ ${vv.scale.toFixed(2)}×` : null,
      orientation: so ? `${so.type} (${so.angle}°)` : window.orientation != null ? `${window.orientation}°` : null,
      colorDepth: screen.colorDepth,
      safe: safe.map((v) => v.toFixed(0)).join(' / '),
    };
    kv.setAll([
      ['Screen (CSS px)', data.screen],
      ['Screen (device px)', data.physical],
      ['Device pixel ratio', dpr],
      ['Available', data.avail],
      ['Window inner', data.window],
      ['Visual viewport', data.visual],
      ['Orientation', data.orientation],
      ['Colour depth', screen.colorDepth, 0, 'bit'],
      ['Safe area t/r/b/l', data.safe, undefined, 'px'],
      ...MEDIA.map(([label, feature, values]) => [label, mq(feature, values)]),
    ]);
    record('screen', data);
  }

  const schedule = () => { pending = true; };
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  screen.orientation?.addEventListener('change', schedule);
  for (const [, feature, values] of MEDIA) {
    for (const v of values) matchMedia(`(${feature}: ${v})`).addEventListener?.('change', schedule);
  }

  function frame(textTick, now) {
    if (lastNow) {
      deltas.push(now - lastNow);
      if (deltas.length > 120) deltas.shift();
    }
    lastNow = now;
    if (pending && textTick) {
      pending = false;
      update();
    }
    if (textTick && deltas.length > 30) {
      const sorted = [...deltas].sort((a, b) => a - b);
      kv.set('Refresh rate (rAF)', 1000 / sorted[sorted.length >> 1], 1, 'Hz');
    }
  }

  return { frame };
}

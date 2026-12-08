import { createCard, h } from '../ui.js';
import { record } from '../recorder.js';

export function createGamepad() {
  const card = createCard({
    id: 'gamepad',
    title: 'Game controller',
    subtitle: 'Gamepad API · Bluetooth controllers paired with the phone',
    tab: 'Info',
  });
  const pre = h('pre', { class: 'mono' }, 'Pair a controller in Settings → Bluetooth, then press any button.');
  card.body.append(pre);

  if (!('getGamepads' in navigator)) {
    card.setState('unsupported');
    pre.textContent = 'The Gamepad API is not available.';
    return {};
  }
  card.setState('waiting');

  function frame(textTick) {
    if (!textTick) return;
    const pads = Array.from(navigator.getGamepads?.() || []).filter(Boolean);
    if (!pads.length) {
      if (card.state !== 'waiting') card.setState('waiting');
      return;
    }
    if (card.state !== 'live') card.setState('live');
    const text = pads.map((p) => {
      const axes = p.axes.map((a, i) => `a${i} ${a.toFixed(2).padStart(5)}`).join('  ');
      const buttons = p.buttons.map((b, i) => (b.pressed || b.value > 0.05 ? `b${i}:${b.value.toFixed(2)}` : null)).filter(Boolean).join(' ') || 'none';
      return `${p.index}: ${p.id}\nmapping ${p.mapping || 'none'}\n${axes}\npressed: ${buttons}`;
    }).join('\n\n');
    if (pre.textContent !== text) pre.textContent = text;
    record('gamepad', { pads: pads.map((p) => ({ index: p.index, axes: [...p.axes], buttons: p.buttons.map((b) => b.value) })) });
  }

  return { frame };
}

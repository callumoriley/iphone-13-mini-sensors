// Small DOM helpers shared by every sensor card.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

const BADGE_TEXT = {
  off: 'off',
  waiting: 'waiting',
  live: 'live',
  denied: 'denied',
  unsupported: 'n/a',
  error: 'error',
  info: 'info',
};

// ---------- tabs ----------
// Each tab is a screen-sized panel. The page itself never scrolls, because iOS
// pauses motion/orientation events while a scroll is in progress.

const tabs = new Map();

function getTab(label) {
  const id = label.toLowerCase();
  let t = tabs.get(id);
  if (t) return t;
  const dot = h('span', { class: 'dot' });
  const button = h('button', {
    class: 'tab', role: 'tab', id: `tab-${id}`, 'aria-controls': `panel-${id}`, 'aria-selected': 'false',
  }, dot, label);
  const panel = h('div', { class: 'panel', id: `panel-${id}`, role: 'tabpanel', 'aria-labelledby': `tab-${id}`, hidden: true });
  t = { id, button, panel, dot, cards: [] };
  button.addEventListener('click', () => showTab(id));
  document.getElementById('tabs').append(button);
  document.getElementById('cards').append(panel);
  tabs.set(id, t);
  return t;
}

export function showTab(id) {
  if (!tabs.has(id)) id = tabs.keys().next().value;
  for (const t of tabs.values()) {
    const on = t.id === id;
    t.panel.hidden = !on;
    t.button.classList.toggle('active', on);
    t.button.setAttribute('aria-selected', String(on));
  }
  history.replaceState(null, '', `#${id}`);
}

function refreshDot(t) {
  const states = t.cards.filter((c) => c.hasDot).map((c) => c.state);
  const s = states.includes('live') ? 'live'
    : states.some((x) => x === 'denied' || x === 'error') ? 'bad'
      : states.includes('waiting') ? 'waiting' : '';
  t.dot.className = `dot ${s}`;
}

/**
 * Creates a card inside the panel for `tab` and returns handles to its parts.
 * `grow` cards stretch to fill the panel so their charts use the spare height.
 */
export function createCard({ id, title, subtitle, action, tab, grow = false }) {
  const badge = h('span', { class: 'badge' }, BADGE_TEXT.off);
  const button = action ? h('button', { class: 'btn small primary' }, action) : null;
  const head = h('div', { class: 'card-head' }, h('h2', {}, title), badge, button);
  const sub = subtitle ? h('p', { class: 'card-sub' }, subtitle) : null;
  const msg = h('p', { class: 'card-msg', hidden: true });
  const body = h('div', { class: 'card-body' });
  const section = h('section', { class: `card${grow ? ' grow' : ''}`, id: `card-${id}` }, head, sub, msg, body);
  const t = getTab(tab || title);
  t.panel.append(section);

  const card = {
    section,
    body,
    button,
    state: 'off',
    hasDot: !!action || id === 'gamepad',
    get visible() {
      return !t.panel.hidden;
    },
    setState(state) {
      this.state = state;
      badge.className = `badge ${state}`;
      badge.textContent = BADGE_TEXT[state] ?? state;
      refreshDot(t);
    },
    message(text, kind = '') {
      msg.hidden = !text;
      msg.textContent = text || '';
      msg.className = `card-msg ${kind}`;
    },
  };
  t.cards.push(card);
  return card;
}

/**
 * Wraps a canvas or video in a box that flexes to the free height. The child is
 * absolutely positioned so its intrinsic size never feeds back into the layout.
 */
export function plot(child, minHeight = 80, cls = '') {
  return h('div', { class: `plot ${cls}`, style: `min-height:${minHeight}px` }, child);
}

/** Formats a value for display. Numbers use a fixed number of digits so columns don't jitter. */
export function fmt(value, digits) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return '—';
    if (!Number.isFinite(value)) return String(value);
    return digits === undefined ? String(value) : value.toFixed(digits);
  }
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value);
}

/** A two-column key/value list whose values can be updated cheaply many times a second. */
export class KV {
  constructor(parent) {
    this.dl = h('dl', { class: 'kv' });
    parent.append(this.dl);
    this.rows = new Map();
  }

  row(key) {
    let dd = this.rows.get(key);
    if (!dd) {
      dd = h('dd');
      this.dl.append(h('dt', {}, key), dd);
      this.rows.set(key, dd);
    }
    return dd;
  }

  set(key, value, digits, unit) {
    const dd = this.row(key);
    let text = fmt(value, digits);
    if (unit && text !== '—') text += ` ${unit}`;
    if (dd.textContent !== text) dd.textContent = text;
  }

  /** Sets several rows at once: [[key, value, digits?, unit?], ...] */
  setAll(rows) {
    for (const r of rows) this.set(...r);
  }
}

/** Keeps a canvas' backing store matched to its CSS size × devicePixelRatio. Returns true if resized. */
export function fitCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const hgt = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== hgt) {
    canvas.width = w;
    canvas.height = hgt;
    return true;
  }
  return false;
}

export function figure(canvas, caption) {
  return h('figure', {}, canvas, h('figcaption', {}, caption));
}

export function cardinal(deg) {
  if (deg == null || Number.isNaN(deg)) return null;
  const names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return names[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

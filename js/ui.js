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

/** Creates a card in <main id="cards"> and returns handles to its parts. */
export function createCard({ id, title, subtitle, action }) {
  const badge = h('span', { class: 'badge' }, BADGE_TEXT.off);
  const button = action ? h('button', { class: 'btn small primary' }, action) : null;
  const head = h('div', { class: 'card-head' }, h('h2', {}, title), badge, button);
  const sub = subtitle ? h('p', { class: 'card-sub' }, subtitle) : null;
  const msg = h('p', { class: 'card-msg', hidden: true });
  const body = h('div', { class: 'card-body' });
  const section = h('section', { class: 'card', id: `card-${id}` }, head, sub, msg, body);
  document.getElementById('cards').append(section);

  return {
    section,
    body,
    button,
    state: 'off',
    setState(state) {
      this.state = state;
      badge.className = `badge ${state}`;
      badge.textContent = BADGE_TEXT[state] ?? state;
    },
    message(text, kind = '') {
      msg.hidden = !text;
      msg.textContent = text || '';
      msg.className = `card-msg ${kind}`;
    },
  };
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

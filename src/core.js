'use strict';
/* Core helpers: i18n, formatting, escaping, ids, dates. */

const DAY = 86400000;
const HOUR = 3600000;
let state = null; // persisted demo data
// Transient UI state (not persisted).
const ui = {
  modal: null,
  toasts: [],
  notifOpen: false,
  f: {}, // modal form values
  orders: { status: 'all', q: '' },
  partners: { tab: 'active', q: '' },
  products: { q: '', cat: 'all' },
  pd: null, // product draft
  pdErrors: {},
  pricingTab: 'list',
  calc: null,
  rep: null,
  themeDraft: null,
  settingsTab: 'company',
  qo: { q: '', cat: 'all', raw: {}, sel: {}, adding: {} },
  pOrders: { open: {}, hl: null },
  site: { q: '', cat: 'all', sel: {}, qty: {} },
};

// The languages module (Р46): off for this client, so every text is Bulgarian only and English inputs are hidden.
const langOn = () => !!(state && state.modules && state.modules.languages);
const tr = (bg, en) => (state && state.lang === 'en' ? en : bg);
const loc = (o) => {
  if (o == null) return '';
  if (typeof o !== 'object') return String(o);
  return (state.lang === 'en' ? o.en : o.bg) || o.bg || o.en || '';
};
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const L = (o) => esc(loc(o));
const bi = (bg, en) => ({ bg, en });

let _uid = 0;
const uid = (p = 'x') => `${p}-${Date.now().toString(36)}${(_uid++).toString(36)}`;
const clone = (o) => JSON.parse(JSON.stringify(o));
const byId = (arr, id) => arr.find((x) => x.id === id);
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/* ---------- Number & money ---------- */
const _fmt = {};
function fmtCache(key, make) {
  const k = `${state.lang}:${key}`;
  return _fmt[k] || (_fmt[k] = make(state.lang === 'en' ? 'en-GB' : 'bg-BG'));
}
function money(cents) {
  return fmtCache('money', () =>
    new Intl.NumberFormat(state.lang === 'en' ? 'en-IE' : 'bg-BG', { style: 'currency', currency: 'EUR' }),
  ).format((cents || 0) / 100);
}
function moneyShort(cents) {
  const v = (cents || 0) / 100;
  if (v >= 10000) {
    return fmtCache('moneyK', (l) => new Intl.NumberFormat(l, { maximumFractionDigits: 1 })).format(v / 1000) + (state.lang === 'en' ? 'k €' : ' хил. €');
  }
  return fmtCache('money0', () =>
    new Intl.NumberFormat(state.lang === 'en' ? 'en-IE' : 'bg-BG', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }),
  ).format(v);
}
function num(n, d = 3) {
  return fmtCache(`num${d}`, (l) => new Intl.NumberFormat(l, { maximumFractionDigits: d })).format(n || 0);
}
const pct = (n) => `${num(n, 2)}%`;
function unitOf(id) {
  return byId(state.units, id);
}
function unitAbbr(id) {
  const u = unitOf(id);
  return u ? loc(u.abbr) : '';
}
const qtyU = (q, unitId) => `${num(q)} ${unitAbbr(unitId)}`;
function parseQty(s) {
  if (typeof s === 'number') return s;
  const n = parseFloat(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
const roundQty = (n) => Math.round(n * 1000) / 1000;
function parseMoney(s) {
  return Math.round(parseQty(s) * 100);
}
const moneyInput = (cents) => ((cents || 0) / 100).toFixed(2).replace('.', state.lang === 'en' ? '.' : ',');

/* ---------- Dates ---------- */
const pad = (n) => String(n).padStart(2, '0');
function fmtDate(ts) {
  const d = new Date(ts);
  if (state.lang === 'en') return fmtCache('date', () => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })).format(d);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
function fmtDateShort(ts) {
  const d = new Date(ts);
  if (state.lang === 'en') return fmtCache('dateS', () => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })).format(d);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}
const fmtTime = (ts) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fmtDateTime = (ts) => `${fmtDate(ts)}, ${fmtTime(ts)}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function weekdayName(ts) {
  return fmtCache('wd', (l) => new Intl.DateTimeFormat(l, { weekday: 'long' })).format(new Date(ts));
}
const fmtDateLong = (ts) => `${cap(weekdayName(ts))}, ${fmtDate(ts)}`;
// 1 = Monday … 7 = Sunday (1 Jan 2024 was a Monday).
const dayOfWeekName = (n) => cap(weekdayName(new Date(2024, 0, n).getTime()));
// The delivery day is optional (Р53): without it the delivery date is the next working day.
const deliveryDayLabel = (p) => (p && p.deliveryDay ? dayOfWeekName(p.deliveryDay) : tr('Без фиксиран ден', 'No fixed day'));
function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function addDays(ts, n) {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}
function startOfWeek(ts) {
  const d = new Date(startOfDay(ts));
  const wd = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(d.getTime(), -wd);
}
function startOfMonth(ts) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
const isoDay = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
function parseIsoDay(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getTime();
}
function timeAgo(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return tr('току-що', 'just now');
  if (m < 60) return tr(`преди ${m} мин`, `${m} min ago`);
  const h = Math.round(m / 60);
  if (h < 24) return tr(`преди ${h} ч`, `${h} h ago`);
  const d = Math.round(h / 24);
  if (d === 1) return tr('вчера', 'yesterday');
  return tr(`преди ${d} дни`, `${d} days ago`);
}
function greeting() {
  const h = new Date().getHours();
  if (h < 12) return tr('Добро утро', 'Good morning');
  if (h < 18) return tr('Добър ден', 'Good afternoon');
  return tr('Добър вечер', 'Good evening');
}
const initials = (name) =>
  String(name || '')
    .replace(/[„“"]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

/* ---------- Deterministic random (seed data) ---------- */
function rng(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Colour helpers (theme) ---------- */
function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) || 0);
}
const rgbToHex = (rgb) => '#' + rgb.map((n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')).join('');
function mix(a, b, t) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
}

/* Persistence (localStorage), toasts, notifications, audit log. */

const STORAGE_KEY = 'orders-platform-demo';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.v < SCHEMA) {
        // The data model changed (price list, pack content, stock): reseed, but keep the user's personalisation.
        const fresh = seedState();
        Object.assign(fresh.company, s.company || {});
        fresh.company.receiptNext = Math.max(fresh.company.receiptNext, (s.company && s.company.receiptNext) || 0);
        if (s.theme) fresh.theme = s.theme;
        fresh.lang = fresh.modules.languages ? s.lang || 'bg' : 'bg';
        state = fresh;
        saveState();
        return;
      }
      if (s && s.v === SCHEMA) {
        state = s;
        if (!langOn()) state.lang = 'bg';
        refreshDates();
        return;
      }
    }
  } catch {
    /* corrupted storage → reseed */
  }
  state = seedState();
  saveState();
}

let _saveTimer = null;
function saveState() {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      toast(tr('Паметта на браузъра е пълна. Изтрийте някоя качена снимка.', 'Browser storage is full. Remove an uploaded image.'), 'warn');
    }
  }, 120);
}

function resetDemo() {
  const lang = state.lang;
  const view = state.view;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
  state = seedState();
  state.lang = lang;
  state.view = view;
  saveState();
  Object.assign(ui, { modal: null, pd: null, themeDraft: null, calc: null, rep: null, notifOpen: false });
  ui.qo.raw = {};
  location.hash = view === 'partner' ? '#/partner/home' : '#/admin';
  render();
  toast(tr('Демото е върнато в началното състояние.', 'The demo has been reset.'), 'success');
}

/** Keeps the demo fresh: when opened on a later day, every date moves forward by the same number of days. */
function refreshDates() {
  const today = startOfDay(Date.now());
  const days = Math.round((today - state.seedDay) / DAY);
  if (days <= 0) return;
  const shift = (ts) => (ts == null ? ts : addDays(ts, days));
  for (const o of state.orders) {
    o.createdAt = shift(o.createdAt);
    o.approvedAt = shift(o.approvedAt);
    o.history.forEach((h) => (h.at = shift(h.at)));
    if (o.deliveryDate) o.deliveryDate = calcDelivery(byId(state.partners, o.partnerId), o.createdAt);
    if (o.status === 'approved' && o.deliveryDate < today) o.status = 'delivered';
  }
  state.partners.forEach((p) => (p.createdAt = shift(p.createdAt)));
  state.promotions.forEach((p) => {
    p.from = shift(p.from);
    p.to = shift(p.to);
  });
  state.notifications.forEach((n) => (n.at = shift(n.at)));
  state.partnerInbox.forEach((n) => (n.at = shift(n.at)));
  state.itemNotes.forEach((n) => (n.at = shift(n.at)));
  state.audit.forEach((a) => (a.at = shift(a.at)));
  state.staff.forEach((s) => (s.lastLogin = shift(s.lastLogin)));
  Object.values(state.drafts).forEach((d) => d && (d.savedAt = shift(d.savedAt)));
  state.seedDay = today;
  saveState();
}

function commit() {
  saveState();
  render();
}

const currentAdmin = () => byId(state.staff, state.session.adminId) || state.staff[0];
const currentPartner = () => byId(state.partners, state.session.partnerId) || state.partners.find((p) => p.status === 'active');

function audit(text) {
  state.audit.unshift({ at: Date.now(), who: currentAdmin().name, text });
}

function notifyAdmin(kind, text, link) {
  state.notifications.unshift({ id: uid('n'), at: Date.now(), kind, read: false, link, text });
}

/* ---------- Toasts (rendered outside #app so re-renders do not flicker them) ---------- */
function toast(text, kind = 'success', title = null) {
  const id = uid('t');
  ui.toasts.push({ id, text, kind, title });
  if (ui.toasts.length > 4) ui.toasts.shift();
  renderToasts();
  const ttl = kind === 'email' || kind === 'whatsapp' ? 7000 : 4500;
  setTimeout(() => dismissToast(id), ttl);
}
function dismissToast(id) {
  ui.toasts = ui.toasts.filter((t) => t.id !== id);
  renderToasts();
}
function renderToasts() {
  const icons = { success: 'checkCircle', email: 'mail', whatsapp: 'message', warn: 'alert', info: 'info' };
  const titles = {
    email: tr('Изпратен имейл', 'Email sent'),
    whatsapp: tr('Изпратено WhatsApp съобщение', 'WhatsApp message sent'),
  };
  document.getElementById('toasts').innerHTML = ui.toasts
    .map(
      (t) => `<div class="toast ${t.kind}" data-action="dismissToast" data-id="${t.id}">
        <div class="ti">${ic(icons[t.kind] || 'info', 16)}</div>
        <div class="grow">${t.title || titles[t.kind] ? `<div class="tt">${esc(t.title || titles[t.kind])}</div>` : ''}<div class="tx">${esc(t.text)}</div></div>
      </div>`,
    )
    .join('');
}

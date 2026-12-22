/* App shell: routing, admin layout, demo bar, event delegation, start-up. */

const NAV = [
  { id: 'dashboard', icon: 'dashboard', label: () => tr('Табло', 'Dashboard'), href: '#/admin' },
  { id: 'orders', icon: 'orders', label: () => tr('Поръчки', 'Orders'), href: '#/admin/orders', count: () => state.orders.filter((o) => o.status === 'pending').length },
  { id: 'partners', icon: 'users', label: () => tr('Партньори', 'Partners'), href: '#/admin/partners', count: () => state.partners.filter((p) => p.status === 'pending').length },
  { id: 'products', icon: 'package', label: () => tr('Продукти', 'Products'), href: '#/admin/products' },
  { id: 'pricing', icon: 'percent', label: () => tr('Цени', 'Prices'), href: '#/admin/pricing' },
  { id: 'reports', icon: 'chart', label: () => tr('Справки', 'Reports'), href: '#/admin/reports' },
  { id: 'settings', icon: 'settings', label: () => tr('Настройки', 'Settings'), href: '#/admin/settings' },
];

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(query || '') };
}

/* ---------- Admin layout ---------- */
function sidebar(sec) {
  const item = (n) => {
    const c = n.count ? n.count() : 0;
    return `<a href="${n.href}" class="${sec === n.id ? 'on' : ''}">${ic(n.icon, 18)}<span>${esc(n.label())}</span>${c ? `<span class="count">${c}</span>` : ''}</a>`;
  };
  const admin = currentAdmin();
  return `<aside class="sidebar">
    <div class="brand"><div class="brand-logo">${logoMark(state.theme, 20)}</div><div><div class="brand-name">${esc(state.theme.shopName)}</div><div class="brand-sub">${tr('Админ панел', 'Admin panel')}</div></div></div>
    <nav class="nav">${NAV.map(item).join('')}</nav>
    <div class="sidebar-foot"><div class="user-chip"><div class="avatar">${esc(initials(admin.name))}</div><div class="who grow"><div class="strong">${esc(admin.name)}</div><div class="role">${L(byId(state.roles, admin.roleId)?.name)}</div></div>${btn('', { action: 'logoutDemo', icon: 'logout', variant: 'ghost', size: 'sm', title: tr('Изход', 'Sign out') })}</div></div>
  </aside>`;
}

function notifDropdown() {
  const list = state.notifications.slice(0, 8);
  const unread = state.notifications.filter((n) => !n.read).length;
  return `<div class="dropdown">
    <div class="dropdown-head"><h3>${tr('Известия', 'Notifications')}</h3>${unread ? `<button type="button" class="link-btn small" data-action="notifReadAll">${tr('Маркирай като прочетени', 'Mark all as read')}</button>` : ''}</div>
    ${
      list.length
        ? list
            .map(
              (n) => `<div class="notif ${n.read ? '' : 'unread'}" data-action="openNotif" data-id="${n.id}"><div class="ni">${ic(n.kind === 'registration' ? 'userPlus' : 'cart', 15)}</div><div class="grow"><div class="${n.read ? '' : 'strong'}" style="font-size:13px">${L(n.text)}</div><div class="cell-sub">${esc(timeAgo(n.at))}</div></div></div>`,
            )
            .join('')
        : emptyState('bell', tr('Няма известия', 'No notifications'))
    }
  </div>`;
}

function topbar(sec, parts) {
  const n = NAV.find((x) => x.id === sec) || NAV[0];
  const unread = state.notifications.filter((x) => !x.read).length;
  let crumb = `<span class="cur">${esc(n.label())}</span>`;
  if (sec === 'orders' && parts[2]) crumb = `<a href="#/admin/orders">${esc(n.label())}</a>${ic('chevronRight', 14)}<span class="cur">№${esc(byId(state.orders, parts[2])?.number ?? '')}</span>`;
  if (sec === 'products' && parts[2]) crumb = `<a href="#/admin/products">${esc(n.label())}</a>${ic('chevronRight', 14)}<span class="cur">${parts[2] === 'new' ? tr('Нов продукт', 'New product') : L(byId(state.products, parts[2])?.name)}</span>`;
  return `<header class="topbar">
    <div class="crumbs">${crumb}</div>
    <div class="grow"></div>
    ${btn(tr('Потребители', 'Users'), { action: 'switchView', data: { view: 'partner' }, icon: 'eye', variant: 'ghost', size: 'sm' })}
    ${langOn() ? miniSeg([{ id: 'bg', label: 'BG' }, { id: 'en', label: 'EN' }], state.lang, 'setLang') : ''}
    <div class="notif-wrap">
      <button type="button" class="btn btn-ghost btn-icon notif-btn" data-action="toggleNotif" aria-label="${esc(tr('Известия', 'Notifications'))}">${ic('bell', 19)}${unread ? `<span class="dot">${unread}</span>` : ''}</button>
      ${ui.notifOpen ? notifDropdown() : ''}
    </div>
  </header>`;
}

function adminLayout(parts) {
  const sec = parts[1] || 'dashboard';
  const pages = {
    dashboard: () => pageDashboard(),
    orders: () => (parts[2] ? pageOrderDetail(parts[2]) : pageOrders()),
    partners: () => pagePartners(parts[2]),
    products: () => (parts[2] ? pageProductEdit(parts[2]) : pageProducts()),
    pricing: () => pagePricing(),
    reports: () => pageReports(),
    settings: () => pageSettings(),
  };
  const page = (pages[sec] || pages.dashboard)();
  return `<div class="shell">${sidebar(pages[sec] ? sec : 'dashboard')}<div class="main">${topbar(sec, parts)}<div class="content">${page}</div></div></div>`;
}

/* ---------- Demo bar ---------- */
function demoBar(view) {
  const partners = state.partners.filter((p) => p.status === 'active');
  return `<div class="demo-bar no-print">
    <span class="tag">${ic('leaf', 14)} ${tr('ДЕМО', 'DEMO')}</span>
    <span class="note">${tr('Прототип с примерни данни — промените се пазят в този браузър', 'Prototype with sample data — changes are kept in this browser')}</span>
    <div class="spacer"></div>
    <div class="seg">
      <button type="button" class="${view === 'admin' ? 'on' : ''}" data-action="switchView" data-view="admin">${ic('monitor', 15)} ${tr('Админ панел', 'Admin panel')}</button>
      <button type="button" class="${view === 'partner' ? 'on' : ''}" data-action="switchView" data-view="partner">${ic('users', 15)} ${tr('Потребители', 'Users')}</button>
    </div>
    ${view === 'partner' ? `<select data-onchange="switchPartner" aria-label="${esc(tr('Кой разглежда сайта', 'Who is browsing'))}"><option value="__guest" ${isLoggedIn() ? '' : 'selected'}>${esc(tr('Не е влязъл — екран за вход', 'Not signed in — sign-in screen'))}</option>${options(partners, isLoggedIn() ? currentPartner().id : '', (p) => `${tr('Влязъл като', 'Signed in as')}: ${p.name}`)}</select>` : ''}
    <div class="spacer"></div>
    <button type="button" class="btn-demo" data-action="askReset">${ic('reset', 14)} ${tr('Нулирай демото', 'Reset demo')}</button>
  </div>`;
}

/* ---------- Render ---------- */
let _lastPath = null;
function render() {
  if (ui.holdRender) {
    ui.pendingRender = true;
    return;
  }
  const { parts, params } = parseRoute();
  if (!parts.length) {
    location.replace(state.view === 'partner' ? '#/partner/home' : '#/admin');
    return;
  }
  if (parts[0] === 'admin' && parts[1] === 'orders' && params.get('status')) {
    ui.orders.status = params.get('status');
    history.replaceState(null, '', '#/admin/orders');
  }
  const view = parts[0] === 'partner' ? 'partner' : 'admin';
  if (state.view !== view) {
    state.view = view;
    saveState();
  }
  document.documentElement.lang = state.lang;
  document.title = `${state.theme.shopName} — ${view === 'partner' ? tr('Потребители', 'Users') : tr('Админ панел', 'Admin panel')} (${tr('демо', 'demo')})`;

  // Keep focus and caret in inputs that re-render while typing.
  const ae = document.activeElement;
  const fk = ae && ae.dataset ? ae.dataset.fk : null;
  let selS = null;
  let selE = null;
  try {
    selS = ae.selectionStart;
    selE = ae.selectionEnd;
  } catch {
    /* not a text input */
  }

  let page;
  if (parts[0] === 's') {
    page = pageShared(parts[1]);
    document.getElementById('app').innerHTML = demoBar('partner') + page;
    renderModal();
    return;
  }
  if (view === 'partner') {
    let sub = parts[1] || 'home';
    if (!isLoggedIn() && sub !== 'home') {
      // Ordering pages need a signed-in partner.
      history.replaceState(null, '', '#/partner/home');
      sub = 'home';
    }
    page = sub === 'orders' ? pageMyOrders() : sub === 'order' ? pageQuickOrder() : pageSiteHome();
  } else page = adminLayout(parts);
  document.getElementById('app').innerHTML = demoBar(view) + page;
  renderModal();

  if (fk) {
    const el = document.querySelector(`[data-fk="${CSS.escape(fk)}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      try {
        if (selS != null) el.setSelectionRange(selS, selE);
      } catch {
        /* ignore */
      }
    }
  }
  const path = parts.join('/');
  if (_lastPath !== null && _lastPath !== path) window.scrollTo(0, 0);
  _lastPath = path;
}

function flushHold() {
  if (!ui.holdRender) return;
  ui.holdRender = false;
  if (ui.pendingRender) {
    ui.pendingRender = false;
    render();
  }
}

/* ---------- Global actions ---------- */
ACTIONS.go = (d) => {
  location.hash = d.href;
};
ACTIONS.switchView = (d) => {
  if (d.view === 'partner') {
    ui.lastAdminHash = location.hash.startsWith('#/admin') ? location.hash : ui.lastAdminHash;
    location.hash = (isLoggedIn() && ui.lastPartnerHash) || '#/partner/home';
  } else {
    ui.lastPartnerHash = location.hash.startsWith('#/partner') ? location.hash : ui.lastPartnerHash;
    location.hash = ui.lastAdminHash || '#/admin';
  }
};
ACTIONS.switchPartner = (d, el) => {
  if (el.value === '__guest') return logout();
  loginAs(byId(state.partners, el.value));
};
ACTIONS.setLang = (d) => {
  state.lang = d.id;
  ui.pd = null;
  commit();
  renderToasts();
};
ACTIONS.toggleNotif = () => {
  ui.notifOpen = !ui.notifOpen;
  render();
};
ACTIONS.openNotif = (d) => {
  const n = state.notifications.find((x) => x.id === d.id);
  n.read = true;
  ui.notifOpen = false;
  saveState();
  if (location.hash === n.link) render();
  else location.hash = n.link;
};
ACTIONS.notifReadAll = () => {
  state.notifications.forEach((n) => (n.read = true));
  commit();
};
ACTIONS.logoutDemo = () => toast(tr('В демото изходът е изключен.', 'Sign-out is disabled in the demo.'), 'info');
ACTIONS.askReset = () => openModal('reset');
MODALS.reset = () => ({
  title: tr('Нулиране на демото', 'Reset the demo'),
  body: `<p>${tr('Всички промени — поръчки, партньори, продукти, снимки, цени, визия и настройки — ще бъдат изтрити и демото ще се върне в началното си състояние.', 'All changes — orders, partners, products, images, prices, appearance and settings — will be deleted and the demo will return to its initial state.')}</p>`,
  foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Нулирай', 'Reset'), { action: 'resetConfirm', icon: 'reset', variant: 'danger' })}`,
});
ACTIONS.resetConfirm = () => {
  ui.modal = null;
  resetDemo();
};

/* ---------- Event delegation ---------- */
function setBound(el) {
  const path = el.dataset.bind.split('.');
  const root = path.shift() === 'state' ? state : ui;
  let o = root;
  for (let i = 0; i < path.length - 1; i++) {
    if (o[path[i]] == null || typeof o[path[i]] !== 'object') o[path[i]] = {};
    o = o[path[i]];
  }
  o[path[path.length - 1]] = el.type === 'checkbox' ? el.checked : el.value;
}
const TEXT_TYPES = new Set(['text', 'search', 'email', 'tel', 'url', 'number', 'password', '']);
const isTextLike = (el) => el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TEXT_TYPES.has(el.getAttribute('type') || ''));

document.addEventListener(
  'mousedown',
  () => {
    ui.pointerDown = true;
  },
  true,
);
document.addEventListener(
  'mouseup',
  () => {
    ui.pointerDown = false;
    setTimeout(flushHold, 0);
  },
  true,
);

document.addEventListener('click', (e) => {
  if (ui.notifOpen && !e.target.closest('.notif-wrap')) {
    ui.notifOpen = false;
    render();
  }
  let el = e.target.closest('[data-action]');
  if (!el) return;
  if (el.tagName === 'TR' && e.target.closest('.no-row-click')) return;
  const fn = ACTIONS[el.dataset.action];
  if (!fn) return;
  if (el.tagName === 'A') e.preventDefault();
  fn(el.dataset, el, e);
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset) return;
  if (el.dataset.bind) setBound(el);
  if (el.dataset.oninput && ACTIONS[el.dataset.oninput]) ACTIONS[el.dataset.oninput](el.dataset, el, e);
  else if (el.dataset.bind && 'rerender' in el.dataset && isTextLike(el)) render();
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (!el.dataset) return;
  // A blur-triggered change while the mouse is pressed would replace the button under the cursor and swallow the click.
  if (isTextLike(el) && ui.pointerDown) {
    ui.holdRender = true;
    setTimeout(flushHold, 600);
  }
  if (el.dataset.bind) setBound(el);
  if (el.dataset.onchange && ACTIONS[el.dataset.onchange]) ACTIONS[el.dataset.onchange](el.dataset, el, e);
  else if ('rerender' in el.dataset && !isTextLike(el)) render();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (ui.modal) closeModal();
    else if (ui.notifOpen) {
      ui.notifOpen = false;
      render();
    }
  }
  if (e.key === 'Enter' && e.target.matches && e.target.matches('.stepper input')) e.target.blur();
  if (e.key === 'Enter' && e.target.closest && e.target.closest('.signin-card') && e.target.tagName === 'INPUT') ACTIONS.siteLoginSubmit();
});

window.addEventListener('hashchange', () => {
  ui.notifOpen = false;
  if (location.hash.startsWith('#/admin')) ui.lastAdminHash = location.hash;
  if (location.hash.startsWith('#/partner')) ui.lastPartnerHash = location.hash;
  render();
});
window.addEventListener('afterprint', () => document.body.classList.remove('printing-receipt'));

/* ---------- Start ---------- */
loadState();
if (!location.hash || location.hash === '#' || location.hash === '#/') {
  history.replaceState(null, '', state.view === 'partner' ? '#/partner/home' : '#/admin');
}
render();

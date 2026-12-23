/* Reusable UI pieces. Pages are plain functions returning HTML strings. */

const ACTIONS = {}; // data-action="name" → ACTIONS[name](dataset, element, event)
const MODALS = {}; // ui.modal.type → () => ({ title, sub, body, foot, size })

function dataAttrs(data = {}) {
  return Object.entries(data)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `data-${k}="${esc(v)}"`)
    .join(' ');
}

function btn(label, { action, data, variant = 'outline', icon, size, disabled, title, cls = '', href } = {}) {
  const c = ['btn', `btn-${variant}`, size ? `btn-${size}` : '', label ? '' : 'btn-icon', cls].filter(Boolean).join(' ');
  const inner = `${icon ? ic(icon, size === 'sm' ? 15 : 16) : ''}${label ? `<span>${esc(label)}</span>` : ''}`;
  const t = title ? `title="${esc(title)}" aria-label="${esc(title)}"` : '';
  if (href) return `<a class="${c}" href="${href}" ${t}>${inner}</a>`;
  return `<button type="button" class="${c}" ${action ? `data-action="${action}"` : ''} ${dataAttrs(data)} ${disabled ? 'disabled' : ''} ${t}>${inner}</button>`;
}

const badge = (text, tone = 'gray', dot = false) => `<span class="badge b-${tone}">${dot ? '<span class="dot"></span>' : ''}${esc(text)}</span>`;

const STATUS = {
  draft: { tone: 'gray', label: () => tr('Въвежда се', 'Being entered') },
  pending: { tone: 'amber', label: () => tr('Нова поръчка', 'New order') },
  approved: { tone: 'green', label: () => tr('Потвърдена', 'Confirmed') },
  delivered: { tone: 'slate', label: () => tr('Изпълнена', 'Fulfilled') },
  rejected: { tone: 'red', label: () => tr('Отказана', 'Rejected') },
};
const statusBadge = (s) => badge(STATUS[s].label(), STATUS[s].tone, true);

/** The product's labels; with an active promotion for the partner's group the label „Промо“ comes first. */
function labelBadges(product, promo = null) {
  const map = { new: ['green', tr('Ново', 'New')], top: ['slate', tr('Топ', 'Top')], promo: ['amber', tr('Промо', 'Promo')] };
  const own = (product.labels || []).filter((l) => map[l] && !(promo && l === 'promo')).map((l) => badge(map[l][1], map[l][0]));
  return [...(promo ? [promoBadge(promo)] : []), ...own].join(' ');
}
const promoBadge = (promo) => `<span class="badge b-promo">${esc(tr('Промо', 'Promo'))} −${esc(num(promo.percent, 2))}%</span>`;

function pageHead(title, sub, actions = '') {
  return `<div class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<div class="subtitle">${sub}</div>` : ''}</div><div class="row wrap no-print">${actions}</div></div>`;
}

function card(title, body, { sub, actions = '', cls = '', flush = false, foot = '' } = {}) {
  const head = title
    ? `<div class="card-head"><div><h2>${esc(title)}</h2>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="row">${actions}</div></div>`
    : '';
  return `<div class="card ${cls}">${head}<div class="card-body ${flush ? 'flush' : ''}">${body}</div>${foot ? `<div class="card-foot">${foot}</div>` : ''}</div>`;
}

function tabs(items, active, action) {
  return `<div class="tabs no-print">${items
    .map(
      (t) =>
        `<button type="button" class="${t.id === active ? 'on' : ''}" data-action="${action}" data-id="${t.id}">${t.icon ? ic(t.icon, 16) : ''}${esc(t.label)}${
          t.count != null ? `<span class="cnt ${t.countTone || ''}">${t.count}</span>` : ''
        }</button>`,
    )
    .join('')}</div>`;
}

function miniSeg(items, active, action, extra = {}) {
  return `<div class="mini-seg">${items
    .map((t) => `<button type="button" class="${t.id === active ? 'on' : ''}" data-action="${action}" data-id="${t.id}" ${dataAttrs(extra)}>${esc(t.label)}</button>`)
    .join('')}</div>`;
}

function emptyState(icon, title, text = '', action = '') {
  return `<div class="empty"><div class="ico">${ic(icon, 22)}</div><h3>${esc(title)}</h3>${text ? `<p class="small">${esc(text)}</p>` : ''}${action ? `<div class="mt-3">${action}</div>` : ''}</div>`;
}

const field = (label, input, hint = '') => `<div class="field"><label>${esc(label)}</label>${input}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
// A required field: a star on the label; after a failed save, the error from ui.fErr[key] replaces the hint.
const reqField = (label, input, key, hint = '') => {
  const err = (ui.fErr || {})[key];
  return `<div class="field${err ? ' has-err' : ''}"><label>${esc(label)} <span class="req" title="${tr('Задължително', 'Required')}">*</span></label>${input}${
    err ? `<div class="err">${esc(err)}</div>` : hint ? `<div class="hint">${hint}</div>` : ''
  }</div>`;
};
// Typing into a field with an error clears it in place (no re-render, so the focus stays).
ACTIONS.clearFieldErr = (d, el) => {
  const f = el.closest('.field');
  if (!f || !f.classList.contains('has-err')) return;
  if (ui.fErr) delete ui.fErr[d.key];
  f.classList.remove('has-err');
  f.querySelector('.err')?.remove();
};

function switchEl(checked, attrs, label = '') {
  return `<label class="switch"><input type="checkbox" ${checked ? 'checked' : ''} ${attrs}><span class="track"></span>${label ? `<span>${esc(label)}</span>` : ''}</label>`;
}

const productImage = (p) => (p && p.images && p.images[0] ? p.images[0].src : productArt('cheese'));
const thumb = (p, size = '') => `<img class="thumb ${size}" src="${productImage(p)}" alt="">`;
// The product page of the partner portal (opens in a new tab from the quick order).
const productHref = (p) => `#/partner/product/${p.id}`;
/** A thumbnail that opens a bigger image of the product on the spot. */
const zoomThumb = (p, size = '') =>
  `<button type="button" class="thumb-btn" data-action="zoomImage" data-id="${p.id}" title="${esc(tr('По-голяма снимка', 'Bigger image'))}" aria-label="${esc(tr('По-голяма снимка', 'Bigger image'))}">${thumb(p, size)}<span class="zoom-ic">${ic('zoom', 12)}</span></button>`;
ACTIONS.zoomImage = (d) => openModal('imageZoom', { productId: d.id });
MODALS.imageZoom = () => {
  const pr = byId(state.products, ui.modal.productId);
  const onPage = parseRoute().parts[1] === 'product';
  return {
    title: loc(pr.name),
    sub: esc(loc(byId(state.categories, pr.categoryId)?.name)),
    size: 'lg',
    body: `<img class="zoom-img" src="${productImage(pr)}" alt="${esc(loc(pr.name))}">`,
    foot: `${btn(tr('Затвори', 'Close'), { action: 'closeModal' })}${
      state.view === 'partner' && !onPage
        ? `<a class="btn btn-primary" href="${productHref(pr)}" target="_blank" rel="noopener">${ic('external', 16)}<span>${esc(tr('Детайли за продукта', 'Product details'))}</span></a>`
        : ''
    }`,
  };
};

function logoMark(theme = state.theme, size = 18) {
  return theme.logo ? `<img src="${theme.logo}" alt="">` : ic('leaf', size);
}

/* ---------- Select options ---------- */
function options(items, selected, getLabel = (x) => loc(x.name), getId = (x) => x.id) {
  return items.map((x) => `<option value="${esc(getId(x))}" ${getId(x) === selected ? 'selected' : ''}>${esc(getLabel(x))}</option>`).join('');
}
function dayOptions(selected) {
  return [1, 2, 3, 4, 5, 6].map((d) => `<option value="${d}" ${Number(selected) === d ? 'selected' : ''}>${esc(dayOfWeekName(d))}</option>`).join('');
}
function variantOptions(selected, { placeholder } = {}) {
  const groups = state.categories
    .map((c) => {
      const items = state.products
        .filter((p) => p.categoryId === c.id)
        .flatMap((p) => p.variants.map((v) => `<option value="${v.id}" ${v.id === selected ? 'selected' : ''}>${esc(loc(p.name))} — ${esc(loc(v.name))}</option>`));
      return items.length ? `<optgroup label="${esc(loc(c.name))}">${items.join('')}</optgroup>` : '';
    })
    .join('');
  return (placeholder ? `<option value="">${esc(placeholder)}</option>` : '') + groups;
}

/* ---------- Charts ---------- */
function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function barChart(data, { height = 230, fmt = moneyShort, fmtTip = money, highlightLast = true, showValues = true } = {}) {
  const W = 680;
  const H = height;
  const padL = 58;
  const padR = 8;
  const padT = 20;
  const padB = 30;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const bw = plotW / Math.max(1, data.length);
  const barW = Math.min(44, bw * 0.62);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const y = padT + plotH - (plotH * i) / 4;
    g += `<line class="gl" x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}"/><text class="ax" x="${padL - 8}" y="${y + 4}" text-anchor="end">${esc(fmt((max * i) / 4))}</text>`;
  }
  const every = Math.ceil(data.length / 14);
  data.forEach((d, i) => {
    const h = max ? (plotH * d.value) / max : 0;
    const x = padL + bw * i + (bw - barW) / 2;
    const y = padT + plotH - h;
    const last = highlightLast && i === data.length - 1;
    g += `<rect class="bar ${last ? 'last' : ''}" x="${x}" y="${y}" width="${barW}" height="${Math.max(0, h)}" rx="4"><title>${esc(d.label)}: ${esc(fmtTip(d.value))}</title></rect>`;
    if (i % every === 0) g += `<text class="ax" x="${x + barW / 2}" y="${H - 10}" text-anchor="middle">${esc(d.label)}</text>`;
    if (showValues && data.length <= 12 && d.value > 0) g += `<text class="vl" x="${x + barW / 2}" y="${y - 6}" text-anchor="middle">${esc(fmt(d.value))}</text>`;
  });
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img">${g}</svg></div>`;
}
function hBars(rows) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return rows
    .map(
      (r) => `<div class="bar-row"><div class="ellipsis"><span class="strong">${esc(r.label)}</span>${r.sub ? ` <span class="muted small">${esc(r.sub)}</span>` : ''}</div><div class="num strong">${esc(r.display)}</div><div class="bar-track"><div class="bar-fill" style="width:${((100 * r.value) / max).toFixed(1)}%"></div></div></div>`,
    )
    .join('');
}

/* ---------- Delivery note (стокова разписка) ---------- */
function receiptDoc(o) {
  const p = byId(state.partners, o.partnerId);
  const c = state.company;
  const showPrices = c.receiptShowPrices;
  const t = orderTotals(o);
  const rows = o.lines
    .map((l, i) => {
      const { product, variant } = variantInfo(l.variantId);
      return `<tr><td>${i + 1}</td><td>${esc(variant.sku)}</td><td>${L(product.name)} — ${L(variant.name)}</td><td>${esc(unitAbbr(variant.unitId))}</td><td class="right num">${num(l.qty)}${variant.content ? `<div style="color:#555;font-size:11px">${esc(fmtContent(contentTotal(variant, l.qty).qty, variant.content.unitId, variant.content.approx))}</div>` : ''}</td>${
        showPrices ? `<td class="right num">${money(l.unit)}</td><td class="right num">${money(lineTotal(l))}</td>` : ''
      }</tr>`;
    })
    .join('');
  return `<div class="receipt">
    <div class="rhead">
      <div class="rlogo"><div class="lg">${logoMark(state.theme, 22)}</div><div><div style="font-weight:700;font-size:15px">${esc(c.name)}</div><div>${tr('ЕИК', 'UIC')} ${esc(c.eik)} · ${tr('ДДС №', 'VAT No.')} ${esc(c.vat)}</div></div></div>
      <div class="right" style="line-height:1.55">${esc(c.address)}<br>${esc(c.phone)}<br>${esc(c.email)}</div>
    </div>
    <h2>${tr('СТОКОВА РАЗПИСКА', 'DELIVERY NOTE')}</h2>
    <div class="rno">№ ${receiptNo(o.receiptNumber)} ${tr('от', 'of')} ${fmtDate(o.approvedAt || Date.now())} · ${tr('към поръчка', 'for order')} №${o.number} · ${tr('дата на доставка', 'delivery date')}: <b>${fmtDate(o.deliveryDate)}</b></div>
    <div class="parties">
      <div class="party"><div class="pl">${tr('Доставчик', 'Supplier')}</div><b>${esc(c.name)}</b><br>${tr('ЕИК', 'UIC')} ${esc(c.eik)}<br>${esc(c.address)}<br>${tr('МОЛ', 'Manager')}: ${esc(c.mol)}</div>
      <div class="party"><div class="pl">${tr('Получател', 'Recipient')}</div><b>${esc(p.name)}</b><br>${tr('ЕИК', 'UIC')} ${esc(p.eik)}<br>${esc(p.address)}<br>${tr('Лице за контакт', 'Contact')}: ${esc(p.contact)}</div>
    </div>
    <table><thead><tr><th>№</th><th>${tr('Код', 'Code')}</th><th>${tr('Продукт', 'Product')}</th><th>${tr('М. ед.', 'Unit')}</th><th class="right">${tr('Количество', 'Quantity')}</th>${
      showPrices ? `<th class="right">${tr('Ед. цена без ДДС', 'Unit price excl. VAT')}</th><th class="right">${tr('Стойност', 'Amount')}</th>` : ''
    }</tr></thead><tbody>${rows}</tbody></table>
    ${
      showPrices
        ? `<div class="rtot"><div><span>${tr('Сума без ДДС', 'Subtotal excl. VAT')}</span><span class="num">${money(t.net)}</span></div><div><span>${tr('ДДС', 'VAT')} ${state.vatRate}%</span><span class="num">${money(t.vat)}</span></div><div class="g"><span>${tr('Общо', 'Total')}</span><span class="num">${money(t.gross)}</span></div></div>`
        : ''
    }
    ${contentSummaryText(o.lines) ? `<div style="margin-top:10px"><b>${tr('Общо количество', 'Total quantity')}:</b> ${esc(contentSummaryText(o.lines))}</div>` : ''}
    ${o.note ? `<div style="margin-top:8px"><b>${tr('Бележка', 'Note')}:</b> ${esc(o.note)}</div>` : ''}
    <div class="sign"><div>${tr('Предал', 'Delivered by')}: ${esc(c.mol)}</div><div>${tr('Приел', 'Received by')}: ${esc(p.contact)}</div></div>
  </div>`;
}

MODALS.receipt = () => {
  const o = byId(state.orders, ui.modal.orderId) || ui.modal.order;
  return {
    title: `${tr('Стокова разписка', 'Delivery note')} №${receiptNo(o.receiptNumber)}`,
    sub: tr('Стандартен образец. Данните на фирмата и логото се настройват от „Настройки“.', 'Standard template. Company details and logo are set in “Settings”.'),
    size: 'lg',
    body: receiptDoc(o),
    foot: `${btn(tr('Затвори', 'Close'), { action: 'closeModal' })}${state.view === 'admin' ? btn(tr('Сподели', 'Share'), { action: 'openShareFile', data: { kind: 'order-any', id: o.id }, icon: 'message' }) : ''}${btn(tr('Изтегли PDF', 'Download PDF'), { action: 'printReceipt', icon: 'download', variant: 'primary' })}`,
  };
};

function openModal(type, props = {}, form = {}) {
  ui.modal = { type, ...props };
  ui.f = form;
  ui.fErr = {};
  ui.notifOpen = false;
  render();
  setTimeout(() => {
    const first = document.querySelector('#modal [autofocus]');
    if (first) first.focus();
  }, 30);
}
function closeModal() {
  ui.modal = null;
  ui.f = {};
  renderModal();
}
// The dialog on screen: drawing it again (a choice, an error, typing) must not replay its opening animation.
let _modalShown = null;
function renderModal() {
  const root = document.getElementById('modal');
  if (!ui.modal || !MODALS[ui.modal.type]) {
    root.innerHTML = '';
    _modalShown = null;
    return;
  }
  const again = _modalShown === ui.modal;
  const scrollTop = again ? root.querySelector('.modal-backdrop')?.scrollTop || 0 : 0;
  root.classList.toggle('still', again);
  _modalShown = ui.modal;
  const d = MODALS[ui.modal.type]();
  // In the partner portal, dialogs use the shop's theme colours.
  const scope = state.view === 'partner' ? `class="portal" style="${portalVars(state.theme)};min-height:0;background:none"` : '';
  root.innerHTML = `<div ${scope}><div class="modal-backdrop" data-action="modalBackdrop"><div class="modal ${d.size || ''}" role="dialog" aria-modal="true">
    <div class="modal-head"><div><h2>${esc(d.title)}</h2>${d.sub ? `<div class="sub">${d.sub}</div>` : ''}</div>${btn('', { action: 'closeModal', icon: 'x', variant: 'ghost', size: 'sm', title: tr('Затвори', 'Close') })}</div>
    <div class="modal-body">${d.body}</div>
    ${d.foot ? `<div class="modal-foot">${d.foot}</div>` : ''}
  </div></div></div>`;
  if (scrollTop) root.querySelector('.modal-backdrop').scrollTop = scrollTop;
}

ACTIONS.closeModal = () => closeModal();
ACTIONS.modalBackdrop = (d, el, e) => {
  if (e.target === el) closeModal();
};
ACTIONS.dismissToast = (d) => dismissToast(d.id);
ACTIONS.printReceipt = () => {
  document.body.classList.add('printing-receipt');
  window.print();
  setTimeout(() => document.body.classList.remove('printing-receipt'), 500);
};
ACTIONS.printPage = () => window.print();
ACTIONS.showReceipt = (d) => openModal('receipt', { orderId: d.id });

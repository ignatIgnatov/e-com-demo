/* Product notes carried to the next orders (Р37) and the partner's in-app notifications (Р36).
   A note belongs to a partner and a product. It is internal (Р43): only the admin writes and sees it, on the
   partner's next orders while it is active — until the admin closes it or its end date passes.
   Notifications go by email and inside the app — no chat. */

/* ---------- Product notes ---------- */
function noteActive(n, now = Date.now()) {
  return n.status === 'active' && (!n.validUntil || n.validUntil >= isoDay(now));
}
const activeNotes = (partnerId, productId) => state.itemNotes.filter((n) => n.partnerId === partnerId && n.productId === productId && noteActive(n));

function noteItem(n, { admin = false, showProduct = false } = {}) {
  const who = esc(n.author || tr('администратор', 'admin'));
  const product = showProduct ? `<b>${L(byId(state.products, n.productId)?.name)}</b> · ` : '';
  const until = n.validUntil ? ` · ${tr('валидна до', 'valid until')} ${esc(fmtDate(new Date(`${n.validUntil}T12:00:00`).getTime()))}` : '';
  const state_ = noteActive(n) ? '' : ` · ${tr('приключена', 'closed')}`;
  return `<div class="item-note ${noteActive(n) ? '' : 'closed'}">${ic('file', 13)}<div class="grow"><div>${product}${esc(n.text)}</div><div class="tiny muted">${esc(fmtDate(n.at))} · ${who}${until}${state_}</div></div>${
    admin ? `<button type="button" class="link-btn small" data-action="openItemNoteEdit" data-id="${n.id}">${tr('Статус и срок', 'Status and end date')}</button>` : ''
  }</div>`;
}

/** The notes card in the partner modal: all notes of the partner, active first. */
function partnerNotesSection(p) {
  const list = state.itemNotes.filter((n) => n.partnerId === p.id).sort((a, b) => Number(noteActive(b)) - Number(noteActive(a)) || b.at - a.at);
  return `<div class="mt-4"><div class="strong mb-2">${tr('Бележки към продукти', 'Product notes')}</div>${
    list.length
      ? `<div class="stack" style="gap:6px">${list.map((n) => noteItem(n, { admin: true, showProduct: true })).join('')}</div>`
      : `<div class="muted small">${tr('Няма бележки. Добавят се към продукт в поръчката.', 'No notes. They are added to a product in an order.')}</div>`
  }</div>`;
}

ACTIONS.openItemNoteNew = (d) =>
  openModal('itemNote', { partnerId: d.partner, productId: d.product, orderId: d.order, noteId: null }, { text: '', validUntil: '', status: 'active' });
ACTIONS.openItemNoteEdit = (d) => {
  const n = state.itemNotes.find((x) => x.id === d.id);
  const back = ui.modal && ui.modal.type === 'partnerEdit' ? { type: 'partnerEdit', partnerId: ui.modal.partnerId, f: ui.f } : null;
  openModal('itemNote', { partnerId: n.partnerId, productId: n.productId, noteId: n.id, back }, { text: n.text, validUntil: n.validUntil || '', status: n.status });
};
MODALS.itemNote = () => {
  const m = ui.modal;
  const product = byId(state.products, m.productId);
  const partner = byId(state.partners, m.partnerId);
  return {
    title: m.noteId ? tr('Бележка към продукт', 'Product note') : tr('Нова бележка към продукт', 'New product note'),
    sub: `${L(product.name)} · ${partner.name}`,
    body: `<div class="stack">
      ${field(tr('Бележка', 'Note'), `<textarea class="textarea" style="min-height:70px" data-bind="ui.f.text" placeholder="${esc(tr('напр. 2 бр. без етикет — при следващата доставка +2 бр.', 'e.g. 2 pcs without a label — +2 pcs with the next delivery'))}">${esc(ui.f.text)}</textarea>`, tr('Вътрешна бележка: показва се в административния панел при следващите поръчки на партньора, докато е активна. Партньорът не я вижда.', "Internal note: shown in the admin panel on the partner's next orders while it is active. The partner does not see it."))}
      <div class="grid g-2">
        ${field(tr('Статус', 'Status'), `<select class="select" data-bind="ui.f.status"><option value="active" ${ui.f.status === 'active' ? 'selected' : ''}>${tr('Активна', 'Active')}</option><option value="closed" ${ui.f.status === 'closed' ? 'selected' : ''}>${tr('Приключена', 'Closed')}</option></select>`)}
        ${field(tr('Валидна до (по избор)', 'Valid until (optional)'), `<input type="date" class="input" value="${esc(ui.f.validUntil)}" data-bind="ui.f.validUntil">`)}
      </div>
    </div>`,
    foot: `${btn(tr('Отказ', 'Cancel'), { action: 'itemNoteBack' })}${btn(tr('Запази', 'Save'), { action: 'itemNoteSave', icon: 'save', variant: 'primary' })}`,
  };
};
ACTIONS.itemNoteBack = () => {
  const back = ui.modal.back;
  if (back) openModal(back.type, { partnerId: back.partnerId }, back.f);
  else closeModal();
};
ACTIONS.itemNoteSave = () => {
  const m = ui.modal;
  const text = String(ui.f.text || '').trim();
  if (!text) return toast(tr('Напишете бележката.', 'Write the note.'), 'warn');
  const product = byId(state.products, m.productId);
  const partner = byId(state.partners, m.partnerId);
  if (m.noteId) {
    const n = state.itemNotes.find((x) => x.id === m.noteId);
    Object.assign(n, { text, validUntil: ui.f.validUntil || null, status: ui.f.status });
    audit(bi(`Промени бележка към „${product.name.bg}“ за ${partner.name}`, `Changed a note on “${product.name.en}” for ${partner.name}`));
  } else {
    const o = byId(state.orders, m.orderId);
    state.itemNotes.unshift({ id: uid('in'), partnerId: partner.id, productId: product.id, orderId: m.orderId, text, status: ui.f.status, validUntil: ui.f.validUntil || null, createdBy: 'admin', author: currentAdmin().name, at: Date.now() });
    // A note is not a correction: no revision, no re-issued delivery note, no correction notification.
    if (o) logEdit(o, 'note', bi(`Бележка към „${product.name.bg}“: ${text}`, `Note on “${product.name.en}”: ${text}`));
    audit(bi(`Добави бележка към „${product.name.bg}“ за ${partner.name}`, `Added a note on “${product.name.en}” for ${partner.name}`));
  }
  const back = m.back;
  saveState();
  if (back) openModal(back.type, { partnerId: back.partnerId }, back.f);
  else closeModal();
  render();
  toast(tr('Бележката е запазена.', 'Note saved.'));
};

/* ---------- The partner's in-app notifications (Р36) ---------- */
function notifyPartner(partnerId, text, orderId) {
  state.partnerInbox.unshift({ id: uid('pn'), partnerId, at: Date.now(), read: false, orderId, text });
}
function partnerBell(p) {
  const mine = state.partnerInbox.filter((n) => n.partnerId === p.id);
  const unread = mine.filter((n) => !n.read).length;
  const list = mine.slice(0, 8);
  const dropdown = `<div class="dropdown">
    <div class="dropdown-head"><h3>${tr('Известия', 'Notifications')}</h3>${unread ? `<button type="button" class="link-btn small" data-action="pNotifReadAll">${tr('Маркирай като прочетени', 'Mark all as read')}</button>` : ''}</div>
    ${
      list.length
        ? list.map((n) => `<div class="notif ${n.read ? '' : 'unread'}" data-action="openPNotif" data-id="${n.id}"><div class="ni">${ic('cart', 15)}</div><div class="grow"><div class="${n.read ? '' : 'strong'}" style="font-size:13px">${L(n.text)}</div><div class="cell-sub">${esc(timeAgo(n.at))}</div></div></div>`).join('')
        : emptyState('bell', tr('Няма известия', 'No notifications'))
    }
  </div>`;
  return `<div class="notif-wrap">
    <button type="button" class="btn btn-ghost btn-icon notif-btn" data-action="togglePNotif" aria-label="${esc(tr('Известия', 'Notifications'))}">${ic('bell', 19)}${unread ? `<span class="dot">${unread}</span>` : ''}</button>
    ${ui.pNotifOpen ? dropdown : ''}
  </div>`;
}
ACTIONS.togglePNotif = () => {
  ui.pNotifOpen = !ui.pNotifOpen;
  render();
};
ACTIONS.openPNotif = (d) => {
  const n = state.partnerInbox.find((x) => x.id === d.id);
  n.read = true;
  ui.pNotifOpen = false;
  if (n.orderId) {
    ui.pOrders.open = { [n.orderId]: true };
    ui.pOrders.hl = n.orderId;
  }
  saveState();
  if (location.hash === '#/partner/orders') render();
  else location.hash = '#/partner/orders';
};
ACTIONS.pNotifReadAll = () => {
  const p = currentPartner();
  state.partnerInbox.forEach((n) => n.partnerId === p.id && (n.read = true));
  commit();
};

/* ---------- Order notes (module orderNotes) ----------
   Staff add a free-text note to a confirmed or fulfilled order, e.g. the customer refused a product damaged in
   transport. Status „Нова“ / „Изпълнена“. Staff only: the partner never sees them (not in the portal, not in the order
   history shown to the partner, not in a shared link). Notes in status „Нова“ are on the dashboard and, in red, at the
   top of the partner's next orders until a staff member marks them done. Separate from the product notes above. */
const orderNotesOn = () => !!state.modules.orderNotes;
const ORDER_NOTE_STATUSES = ['approved', 'delivered']; // a note is written on a confirmed or fulfilled order
const OPEN_ORDER_STATUSES = ['draft', 'pending', 'approved']; // the next orders, until fulfilled
const openOrderNotes = (partnerId) =>
  orderNotesOn() ? state.orderNotes.filter((n) => n.status === 'new' && (!partnerId || n.partnerId === partnerId)).sort((a, b) => b.at - a.at) : [];
/** Open notes to show in red at the top of an order: the partner's notes from other orders while this one is not fulfilled. */
const openNotesForOrder = (o) => (OPEN_ORDER_STATUSES.includes(o.status) ? openOrderNotes(o.partnerId).filter((n) => n.orderId !== o.id) : []);

function orderNoteItem(n, { showOrder = false, showPartner = false } = {}) {
  const o = byId(state.orders, n.orderId);
  const p = byId(state.partners, n.partnerId);
  const product = n.productId ? byId(state.products, n.productId) : null;
  const isNew = n.status === 'new';
  const meta = [
    fmtDateTime(n.at),
    n.author,
    showOrder && o ? `${tr('от поръчка', 'from order')} №${o.number}` : '',
    !isNew && n.doneAt ? `${tr('изпълнена', 'done')} ${fmtDate(n.doneAt)}${n.doneBy ? ` · ${n.doneBy}` : ''}` : '',
  ].filter(Boolean);
  return `<div class="order-note ${isNew ? 'new' : 'done'}">
    <div class="on-ico">${ic(isNew ? 'alert' : 'checkCircle', 16)}</div>
    <div class="grow">
      <div class="row wrap" style="gap:6px">${badge(isNew ? tr('Нова', 'New') : tr('Изпълнена', 'Done'), isNew ? 'red' : 'green', true)}${showPartner && p ? `<span class="strong small">${esc(p.name)}</span>` : ''}${
        product ? `<span class="small muted">· ${esc(loc(product.name))}</span>` : ''
      }</div>
      <div class="on-text">${esc(n.text)}</div>
      <div class="tiny muted">${meta.map(esc).join(' · ')}</div>
    </div>
    <div class="on-actions">
      ${showOrder && o ? btn(tr('Поръчка', 'Order'), { href: `#/admin/orders/${o.id}`, icon: 'arrowRight', variant: 'ghost', size: 'sm', title: tr(`Към поръчка №${o.number}`, `To order #${o.number}`) }) : ''}
      ${btn(isNew ? tr('Изпълнена', 'Done') : tr('Върни като нова', 'Reopen'), { action: 'orderNoteToggle', data: { id: n.id }, icon: isNew ? 'check' : 'reset', size: 'sm', variant: isNew ? 'outline' : 'ghost' })}
      ${btn('', { action: 'openOrderNoteEdit', data: { id: n.id }, icon: 'pencil', variant: 'ghost', size: 'sm', title: tr('Редактирай', 'Edit') })}
    </div>
  </div>`;
}

/** Orders list: a red flag on an order with an open note of its own or, until fulfilled, of its partner. */
function orderNotesFlag(o) {
  const own = openOrderNotes(o.partnerId).filter((n) => n.orderId === o.id).length;
  const other = openNotesForOrder(o).length;
  if (!own && !other) return '';
  const title = own ? tr('Има нова бележка от доставката', 'Has a new delivery note') : tr('Клиентът има отворени бележки от предишни доставки', 'The customer has open notes from earlier deliveries');
  return ` <span class="note-flag" title="${esc(title)}">${ic('alert', 12)}${tr('бележка', 'note')}</span>`;
}

/** Red block at the top of an order: the partner's open notes from earlier orders. */
function orderNotesAlert(o) {
  const list = openNotesForOrder(o);
  if (!list.length) return '';
  return `<div class="notes-alert mb-4">
    <div class="na-head">${ic('alert', 17)}<div class="grow"><div class="strong">${tr(`Отворени бележки за този клиент (${list.length})`, `Open notes for this customer (${list.length})`)}</div><div class="small">${tr(
      'От предишни доставки. Вижте ги, докато подготвяте тази поръчка, и ги маркирайте като изпълнени, когато са уредени.',
      'From earlier deliveries. Check them while preparing this order and mark them done once settled.',
    )}</div></div></div>
    <div class="stack" style="gap:8px">${list.map((n) => orderNoteItem(n, { showOrder: true })).join('')}</div>
  </div>`;
}

/** The notes card on a confirmed or fulfilled order. */
function orderNotesCard(o) {
  if (!orderNotesOn()) return '';
  const list = state.orderNotes.filter((n) => n.orderId === o.id).sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || b.at - a.at);
  const canAdd = ORDER_NOTE_STATUSES.includes(o.status);
  if (!canAdd && !list.length) return '';
  return card(
    tr('Бележки от доставката', 'Delivery notes'),
    list.length
      ? `<div class="stack" style="gap:8px">${list.map((n) => orderNoteItem(n)).join('')}</div>`
      : `<div class="muted small">${tr('Няма бележки. Добавете, ако има проблем при доставката — например клиентът е отказал продукт, повреден при транспорта.', 'No notes. Add one if something went wrong at delivery — e.g. the customer refused a product damaged in transport.')}</div>`,
    {
      sub: `${ic('lock', 13)} ${tr('Само за служителите — партньорът не ги вижда.', 'Staff only — the partner does not see them.')}`,
      actions: canAdd ? btn(tr('Добави бележка', 'Add note'), { action: 'openOrderNoteNew', data: { order: o.id }, icon: 'plus', size: 'sm' }) : '',
    },
  );
}

/** Dashboard, right under the KPIs: all notes in status „Нова“ in red; a slim line when there are none. */
function dashboardOrderNotesCard() {
  if (!orderNotesOn()) return '';
  const list = openOrderNotes();
  if (!list.length)
    return `<div class="card pad dash-notes mb-4"><div class="row">${ic('checkCircle', 16)}<span class="strong">${tr('Бележки от доставки', 'Delivery notes')}</span><span class="muted small">· ${tr('няма отворени бележки', 'no open notes')}</span></div></div>`;
  return `<div class="card dash-notes has-new mb-4">
    <div class="card-head"><div><h2>${ic('alert', 16)} ${tr('Бележки от доставки', 'Delivery notes')} <span class="badge b-red">${list.length} ${tr(list.length === 1 ? 'нова' : 'нови', 'new')}</span></h2>
      <div class="sub">${tr('Отворените бележки се показват и в червено най-горе в следващата поръчка на клиента, докато не ги маркирате като изпълнени.', "Open notes also show in red at the top of the customer's next order until you mark them done.")}</div></div></div>
    <div class="card-body"><div class="stack" style="gap:8px">${list.map((n) => orderNoteItem(n, { showOrder: true, showPartner: true })).join('')}</div></div>
  </div>`;
}

/** The partner modal: the partner's delivery notes, open first. */
function partnerOrderNotesSection(p) {
  if (!orderNotesOn()) return '';
  const list = state.orderNotes.filter((n) => n.partnerId === p.id).sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || b.at - a.at);
  return `<div class="mt-4"><div class="strong mb-2">${tr('Бележки от доставки', 'Delivery notes')}</div>${
    list.length
      ? `<div class="stack" style="gap:6px">${list.map((n) => orderNoteItem(n, { showOrder: true })).join('')}</div>`
      : `<div class="muted small">${tr('Няма бележки. Добавят се към потвърдена или изпълнена поръчка.', 'No notes. They are added to a confirmed or fulfilled order.')}</div>`
  }</div>`;
}

ACTIONS.openOrderNoteNew = (d) => openModal('orderNote', { orderId: d.order }, { text: '', productId: '', status: 'new' });
ACTIONS.openOrderNoteEdit = (d) => {
  const n = state.orderNotes.find((x) => x.id === d.id);
  if (n) openModal('orderNote', { orderId: n.orderId, noteId: n.id }, { text: n.text, productId: n.productId || '', status: n.status });
};
MODALS.orderNote = () => {
  const m = ui.modal;
  const o = byId(state.orders, m.orderId);
  const p = byId(state.partners, o.partnerId);
  const products = [...new Map(o.lines.map((l) => variantInfo(l.variantId).product).map((x) => [x.id, x])).values()];
  return {
    title: m.noteId ? tr('Бележка от доставката', 'Delivery note') : tr('Нова бележка от доставката', 'New delivery note'),
    sub: `${tr('Поръчка', 'Order')} №${o.number} · ${esc(p.name)}`,
    size: 'md',
    body: `<div class="stack">
      <div class="callout">${ic('lock', 16)}<div>${tr('Бележката е само за служителите — партньорът не я вижда. Докато е „Нова“, стои на таблото и в червено най-горе в следващата поръчка на клиента.', "The note is for staff only — the partner does not see it. While it is „New“, it is on the dashboard and in red at the top of the customer's next order.")}</div></div>
      ${reqField(tr('Бележка', 'Note'), `<textarea class="textarea" autofocus style="min-height:96px" data-bind="ui.f.text" data-oninput="clearFieldErr" data-key="text" placeholder="${esc(tr('напр. Клиентът отказа 2 бр. кисело мляко — спукани кофички при транспорта.', 'e.g. The customer refused 2 yogurts — cups broken in transport.'))}">${esc(ui.f.text)}</textarea>`, 'text')}
      <div class="grid g-2">
        ${field(tr('Продукт (по желание)', 'Product (optional)'), `<select class="select" data-bind="ui.f.productId"><option value="">${tr('— Цялата поръчка —', '— The whole order —')}</option>${options(products, ui.f.productId)}</select>`)}
        ${field(tr('Статус', 'Status'), `<select class="select" data-bind="ui.f.status"><option value="new" ${ui.f.status === 'new' ? 'selected' : ''}>${tr('Нова', 'New')}</option><option value="done" ${ui.f.status === 'done' ? 'selected' : ''}>${tr('Изпълнена', 'Done')}</option></select>`)}
      </div>
    </div>`,
    foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Запази', 'Save'), { action: 'orderNoteSave', icon: 'save', variant: 'primary' })}`,
  };
};
ACTIONS.orderNoteSave = () => {
  const m = ui.modal;
  const text = String(ui.f.text || '').trim();
  if (!text) {
    ui.fErr = { text: tr('Опишете какво се е случило.', 'Describe what happened.') };
    renderModal();
    return document.querySelector('#modal .field.has-err .textarea')?.focus();
  }
  const o = byId(state.orders, m.orderId);
  const p = byId(state.partners, o.partnerId);
  const who = currentAdmin().name;
  const productId = ui.f.productId || null;
  const status = ui.f.status === 'done' ? 'done' : 'new';
  if (m.noteId) {
    const n = state.orderNotes.find((x) => x.id === m.noteId);
    const statusChanged = n.status !== status;
    Object.assign(n, { text, productId, status });
    if (statusChanged) Object.assign(n, status === 'done' ? { doneAt: Date.now(), doneBy: who } : { doneAt: null, doneBy: null });
    logEdit(o, 'orderNote', bi(`Редактира бележка от доставката: ${text}`, `Edited a delivery note: ${text}`));
    audit(bi(`Редактира бележка към поръчка №${o.number} (${p.name})`, `Edited a note on order #${o.number} (${p.name})`));
  } else {
    state.orderNotes.unshift({ id: uid('on'), orderId: o.id, partnerId: p.id, productId, text, status, at: Date.now(), author: who, ...(status === 'done' ? { doneAt: Date.now(), doneBy: who } : {}) });
    logEdit(o, 'orderNote', bi(`Бележка от доставката: ${text}`, `Delivery note: ${text}`));
    audit(bi(`Добави бележка към поръчка №${o.number} (${p.name})`, `Added a note on order #${o.number} (${p.name})`));
  }
  closeModal();
  commit();
  toast(m.noteId ? tr('Бележката е запазена.', 'Note saved.') : tr('Бележката е добавена. Ще се вижда на таблото и в следващата поръчка на клиента.', "Note added. It shows on the dashboard and on the customer's next order."));
};
ACTIONS.orderNoteToggle = (d) => {
  const n = state.orderNotes.find((x) => x.id === d.id);
  if (!n) return;
  const o = byId(state.orders, n.orderId);
  const who = currentAdmin().name;
  const done = n.status === 'new';
  Object.assign(n, done ? { status: 'done', doneAt: Date.now(), doneBy: who } : { status: 'new', doneAt: null, doneBy: null });
  if (o) {
    const short = n.text.length > 60 ? `${n.text.slice(0, 60)}…` : n.text;
    o.history.push({ at: Date.now(), who, kind: 'orderNote', text: done ? bi(`Бележката „${short}“ е изпълнена`, `Note “${short}” done`) : bi(`Бележката „${short}“ е върната като нова`, `Note “${short}” reopened`) });
    audit(done ? bi(`Маркира като изпълнена бележка към поръчка №${o.number}`, `Marked a note on order #${o.number} as done`) : bi(`Върна като нова бележка към поръчка №${o.number}`, `Reopened a note on order #${o.number}`));
  }
  commit();
  toast(done ? tr('Бележката е маркирана като изпълнена.', 'Note marked as done.') : tr('Бележката отново е „Нова“.', 'The note is „New“ again.'), done ? 'success' : 'info');
};

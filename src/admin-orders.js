/* Admin: orders list and detail. Three statuses for this client (Р34): new order → confirmed → fulfilled; the partner
   gets an email on every change and does not confirm orders. The admin enters orders on behalf of partners (Р29) and
   may correct an order until it is fulfilled (Р28). */

const EDITABLE = new Set(['draft', 'pending', 'approved']); // Р28: the admin may correct orders any time

function pageOrders() {
  const f = ui.orders;
  const count = (s) => state.orders.filter((o) => s === 'all' || o.status === s).length;
  let list = state.orders.filter((o) => f.status === 'all' || o.status === f.status);
  const q = f.q.trim().toLowerCase();
  if (q) list = list.filter((o) => String(o.number).includes(q) || byId(state.partners, o.partnerId).name.toLowerCase().includes(q));
  const rank = { pending: 0, draft: 1 };
  list = [...list].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || b.createdAt - a.createdAt);

  const rows = list
    .map((o) => {
      const p = byId(state.partners, o.partnerId);
      return `<tr class="click ${o.status === 'pending' ? 'hl' : ''}" data-action="go" data-href="#/admin/orders/${o.id}">
        <td class="strong num">№${o.number}</td>
        <td><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${esc(groupName(p.priceCategoryId))}${o.createdBy ? ` · ${tr('въведена от', 'entered by')} ${esc(o.createdBy)}` : ''}</div></td>
        <td><div>${esc(fmtDate(o.createdAt))}</div><div class="cell-sub">${esc(fmtTime(o.createdAt))}</div></td>
        <td>${o.deliveryDate ? `<div>${esc(fmtDate(o.deliveryDate))}</div><div class="cell-sub">${esc(cap(weekdayName(o.deliveryDate)))}</div>` : '<span class="muted">—</span>'}</td>
        <td class="right"><div class="num">${o.lines.length}</div><div class="cell-sub">${esc(contentSummaryText(o.lines))}</div></td>
        <td class="right num strong">${money(orderTotals(o).gross)}</td>
        <td>${statusBadge(o.status)}${orderNotesFlag(o)}</td>
      </tr>`;
    })
    .join('');

  return `
    ${pageHead(tr('Поръчки', 'Orders'), tr('Новите поръчки чакат да ги потвърдите. Партньорът получава имейл при всяка смяна на статуса. Можете да коригирате поръчка до изпълнението ѝ и да въвеждате поръчки от името на партньор.', 'New orders wait for your confirmation. The partner gets an email on every status change. You can correct an order until it is fulfilled and enter orders on behalf of a partner.'), btn(tr('Нова поръчка', 'New order'), { action: 'openNewOrder', icon: 'plus', variant: 'primary' }))}
    ${tabs(
      [
        { id: 'all', label: tr('Всички', 'All'), count: count('all') },
        { id: 'pending', label: tr('Нови', 'New'), count: count('pending'), countTone: 'amber' },
        ...(count('draft') ? [{ id: 'draft', label: tr('Въвеждат се', 'Being entered'), count: count('draft') }] : []),
        { id: 'approved', label: tr('Потвърдени', 'Confirmed'), count: count('approved') },
        { id: 'delivered', label: tr('Изпълнени', 'Fulfilled'), count: count('delivered') },
        ...(count('rejected') ? [{ id: 'rejected', label: tr('Отказани', 'Rejected'), count: count('rejected') }] : []),
      ],
      f.status,
      'ordersTab',
    )}
    <div class="row mb-3">
      <div class="input-group" style="width:340px">${ic('search', 16)}<input class="input" placeholder="${esc(tr('Търсене по номер или партньор…', 'Search by number or partner…'))}" value="${esc(f.q)}" data-bind="ui.orders.q" data-rerender data-fk="orders-q"></div>
      <div class="grow"></div>
      <span class="muted small">${list.length} ${tr('поръчки', 'orders')}</span>
      ${btn(tr('Експорт в Excel', 'Export to Excel'), { action: 'ordersXlsx', icon: 'download', size: 'sm' })}
    </div>
    <div class="card">${
      list.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>№</th><th>${tr('Партньор', 'Partner')}</th><th>${tr('Създадена', 'Created')}</th><th>${tr('Доставка', 'Delivery')}</th><th class="right">${tr('Продукти', 'Items')}</th><th class="right">${tr('Сума с ДДС', 'Total incl. VAT')}</th><th>${tr('Статус', 'Status')}</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : emptyState('search', tr('Няма намерени поръчки', 'No orders found'))
    }</div>`;
}
ACTIONS.ordersTab = (d) => {
  ui.orders.status = d.id;
  render();
};

const HISTORY_ICON = {
  created: ['cart', ''],
  edit: ['pencil', 'amber'],
  approved: ['check', ''],
  confirmed: ['userCheck', ''],
  email: ['mail', 'slate'],
  whatsapp: ['message', ''],
  viber: ['message', 'slate'],
  delivered: ['truck', 'slate'],
  rejected: ['x', 'red'],
  delivery: ['calendar', 'amber'],
  note: ['file', 'slate'],
  orderNote: ['alert', 'red'],
};
function historyTimeline(items, { partnerView = false } = {}) {
  return `<div class="timeline">${[...items]
    .sort((a, b) => a.at - b.at)
    // Internal entries (product notes Р43, delivery notes) and messages are not shown to the partner.
    .filter((h) => !partnerView || !['email', 'whatsapp', 'viber', 'note', 'orderNote'].includes(h.kind))
    .map((h) => {
      const [icon, tone] = HISTORY_ICON[h.kind] || ['info', ''];
      const who = h.who === 'system' ? tr('Системата', 'System') : h.who;
      return `<div class="tl-item"><div class="tl-dot ${tone}">${ic(icon, 13)}</div><div><div class="tl-text">${esc(loc(h.text))}</div><div class="tl-meta">${esc(fmtDateTime(h.at))}${partnerView ? '' : ` · ${esc(who)}`}</div></div></div>`;
    })
    .join('')}</div>`;
}

function priceChips(pr, l) {
  if (l.override) return badge(tr('Ръчна цена', 'Manual price'), 'amber');
  const promo = pr.promo && pr.listUnit !== l.unit ? promoBadge(pr.promo) : '';
  return `${promo}${pr.tier ? badge(`${tr('Количество', 'Quantity')} −${num(pr.tier.percent, 2)}%`, 'green') : ''}`;
}

function pageOrderDetail(id) {
  const o = byId(state.orders, id);
  if (!o) return emptyState('orders', tr('Поръчката не е намерена', 'Order not found'), '', btn(tr('Към поръчките', 'To orders'), { href: '#/admin/orders' }));
  const p = byId(state.partners, o.partnerId);
  const editable = EDITABLE.has(o.status);
  const t = orderTotals(o);
  const weight = contentSummaryText(o.lines);
  // An order entered by staff is saved or confirmed only once it reaches the minimum order of the price group.
  const gap = o.status === 'draft' ? minOrderGap(p, t.gross) : 0;
  const draftLocked = !o.lines.length || gap > 0;

  const lines = o.lines
    .map((l) => {
      const { product, variant } = variantInfo(l.variantId);
      const pr = computePrice(l.variantId, p.priceCategoryId, productBasis(o.lines, product.id), o.createdAt);
      const u = unitAbbr(variant.unitId);
      const ct = contentTotal(variant, l.qty);
      const short = ['draft', 'pending'].includes(o.status) && !inStock(variant);
      const qtyCell = editable
        ? `<div class="input-suffix" style="width:118px;margin-left:auto"><input class="input sm num-in ${short ? 'invalid' : ''}" value="${esc(num(l.qty))}" data-onchange="orderQty" data-order="${o.id}" data-line="${l.id}" data-fk="q-${l.id}"><span>${esc(u)}</span></div>`
        : `<span class="num">${esc(qtyU(l.qty, variant.unitId))}</span>`;
      const priceCell = editable
        ? `<div class="input-suffix" style="width:112px;margin-left:auto"><input class="input sm num-in" value="${esc(moneyInput(l.unit))}" data-onchange="orderPrice" data-order="${o.id}" data-line="${l.id}" data-fk="p-${l.id}"><span>€</span></div>`
        : `<span class="num">${money(l.unit)}</span>`;
      return `<tr>
        <td><div class="row">${thumb(product, 'sm')}<div class="grow"><div class="cell-main">${L(product.name)}</div><div class="cell-sub">${product.variants.length > 1 ? `${tr('Разфасовка', 'Pack size')}: ` : ''}${L(variant.name)} · ${esc(variant.sku)}</div>
          <div class="row wrap mt-1">${priceChips(pr, l)}${short ? badge(tr('Неналичен в момента', 'Not available at the moment'), 'red') : ''}</div>${lineNotes(o, p, product)}</div></div></td>
        <td class="right">${qtyCell}${ct ? `<div class="cell-sub mt-1">${esc(fmtContent(ct.qty, ct.unitId, ct.approx))}</div>` : ''}</td>
        <td class="right">${priceCell}${!l.override && basisNote(pr) ? `<div class="cell-sub">${esc(basisNote(pr))}</div>` : ''}${!l.override && pr.listUnit !== l.unit ? `<div class="cell-sub strike num">${money(pr.listUnit)}</div>` : ''}</td>
        <td class="right num strong">${money(lineTotal(l))}</td>
        ${editable ? `<td class="right">${btn('', { action: 'orderRemoveLine', data: { order: o.id, line: l.id }, icon: 'trash', variant: 'ghost', size: 'sm', title: tr('Премахни', 'Remove') })}</td>` : ''}
      </tr>`;
    })
    .join('');

  // Р44: no delivery note for this client (module „Документи“ off) — Microinvest issues the sales documents.
  const receiptBtn = state.modules.documents && o.receiptNumber ? btn(tr('Стокова разписка', 'Delivery note'), { action: 'showReceipt', data: { id: o.id }, icon: 'file' }) : btn(tr('Печат', 'Print'), { action: 'printPage', icon: 'printer' });
  const fileBtns = `${btn(tr('Excel', 'Excel'), { action: 'orderXlsx', data: { id: o.id }, icon: 'download', title: tr('Изтегли поръчката в Excel', 'Download the order as Excel') })}${btn(tr('Сподели', 'Share'), { action: 'openShareFile', data: { kind: 'order-any', id: o.id }, icon: 'message', title: tr('Сподели стоковата разписка (PDF) или поръчката (Excel) с линк', 'Share the delivery note (PDF) or the order (Excel) with a link') })}`;
  // Repeat as a new order entered by staff (Р69): the same items with today's prices.
  const repeatBtn = o.status !== 'draft' && p.status === 'active' ? btn(tr('Повтори като нова поръчка', 'Repeat as a new order'), { action: 'staffRepeat', data: { id: o.id }, icon: 'repeat' }) : '';
  const actions = {
    draft: `${btn(tr('Запази като нова поръчка', 'Save as a new order'), { action: 'saveAsNew', data: { id: o.id }, icon: 'save', disabled: draftLocked })}${btn(tr('Потвърди поръчката', 'Confirm order'), { action: 'openApprove', data: { id: o.id }, icon: 'check', variant: 'primary', disabled: draftLocked })}`,
    pending: `${repeatBtn}${btn(tr('Потвърди поръчката', 'Confirm order'), { action: 'openApprove', data: { id: o.id }, icon: 'check', variant: 'primary' })}`,
    approved: `${repeatBtn}${fileBtns}${receiptBtn}${btn(tr('Маркирай като изпълнена', 'Mark as fulfilled'), { action: 'markDelivered', data: { id: o.id }, icon: 'truck', variant: 'primary' })}`,
    delivered: `${repeatBtn}${fileBtns}${receiptBtn}`,
    rejected: repeatBtn,
  }[o.status];

  const callout = {
    draft: tr('Поръчка, въведена от администратора. Добавете продуктите, после я запазете като нова поръчка или я потвърдете директно. Партньорът получава имейл при всяка смяна на статуса.', 'An order entered by the admin. Add the items, then save it as a new order or confirm it directly. The partner gets an email on every status change.'),
    pending: tr('Нова поръчка. Можете да промените количества и цени, да добавите или премахнете продукт. Всяка промяна се записва в историята. При потвърждаване партньорът получава имейл.', 'A new order. You can change quantities and prices, add or remove items. Every change is logged. On confirmation the partner gets an email.'),
    approved: state.modules.documents
      ? tr('Поръчката е потвърдена, но може да се коригира до изпълнението ѝ. Промяната се записва в историята, стоковата разписка се обновява и партньорът получава имейл.', 'The order is confirmed but can be corrected until it is fulfilled. The change is logged, the delivery note is updated and the partner gets an email.')
      : tr('Поръчката е потвърдена, но може да се коригира до изпълнението ѝ. Промяната се записва в историята, поръчката запазва номера си, а партньорът получава имейл и известие. Документите за продажба се издават от Микроинвест.', 'The order is confirmed but can be corrected until it is fulfilled. The change is logged, the order keeps its number and the partner gets an email and a notification. Microinvest issues the sales documents.'),
  }[o.status];

  const deliveryBody =
    o.status === 'rejected'
      ? `<div class="muted">${tr('Поръчката е отказана', 'The order was rejected')}${o.rejectReason ? `: ${L(o.rejectReason)}` : ''}.</div>`
      : `<div class="row mb-2"><div class="tl-dot slate">${ic('truck', 14)}</div><div class="strong" style="font-size:15px">${esc(fmtDateLong(o.deliveryDate))}</div></div>
       ${editable ? `<div class="field mt-3"><label>${tr('Промени датата', 'Change date')}</label><input type="date" class="input" value="${isoDay(o.deliveryDate)}" data-onchange="orderDelivery" data-order="${o.id}"></div>` : ''}
       <div class="hint mt-2">${
         p.deliveryDay
           ? `${tr('Изчислена автоматично от деня за доставка на партньора', "Calculated from the partner's delivery day")} (${esc(dayOfWeekName(p.deliveryDay))}) ${tr('и крайния час за поръчки', 'and the order cut-off time')} ${esc(state.notify.cutoff)}.`
           : `${tr('Партньорът няма фиксиран ден за доставка: следващият работен ден след крайния час за поръчки', 'The partner has no fixed delivery day: the next working day after the order cut-off time')} ${esc(state.notify.cutoff)}.`
       } ${tr('При празници я променете ръчно.', 'Around holidays, change it manually.')}</div>`;

  return `
    ${pageHead(`${tr('Поръчка', 'Order')} №${o.number}`, `${statusBadge(o.status)} <span class="muted">· ${tr('създадена', 'created')} ${esc(fmtDateTime(o.createdAt))} (${esc(timeAgo(o.createdAt))})${o.createdBy ? ` · ${tr('въведена от', 'entered by')} ${esc(o.createdBy)}` : ''}</span>`, actions)}
    ${orderNotesAlert(o)}
    ${o.status === 'draft' ? repeatNoticeHtml(o.repeat, 'staffRepeatNoticeClose', o.id) : ''}
    ${callout ? `<div class="callout mb-4">${ic('info', 16)}<div>${callout}</div></div>` : ''}
    ${gap > 0 ? `<div class="callout amber mb-4">${ic('alert', 16)}<div>${tr(`Минималната поръчка за ценовата група „${esc(groupName(p.priceCategoryId))}“ е ${money(minOrderOf(p))} с ДДС. Добавете още <b>${money(gap)}</b> — дотогава поръчката не може да се запази или потвърди.`, `The minimum order of the price group “${esc(groupName(p.priceCategoryId))}” is ${money(minOrderOf(p))} incl. VAT. Add <b>${money(gap)}</b> more — until then the order cannot be saved or confirmed.`)}</div></div>` : ''}
    <div class="grid g-main-wide">
      <div class="stack">
        <div class="card">
          <div class="card-head"><h2>${tr('Продукти', 'Items')}</h2><span class="muted small">${o.lines.length} ${tr('реда', 'lines')}</span></div>
          <div class="card-body flush"><div class="table-wrap">${
            o.lines.length
              ? `<table class="table">
            <thead><tr><th>${tr('Продукт', 'Product')}</th><th class="right">${tr('Количество', 'Quantity')}</th><th class="right">${tr('Ед. цена без ДДС', 'Unit price excl. VAT')}</th><th class="right">${tr('Сума', 'Amount')}</th>${editable ? '<th></th>' : ''}</tr></thead>
            <tbody>${lines}</tbody></table>`
              : emptyState('cart', tr('Добавете продукти', 'Add items'))
          }</div>
            ${editable ? addLineRow(o) : ''}
          </div>
          <div class="card-foot"><div class="totals" style="max-width:340px;margin-left:auto">
            ${weight ? `<div class="line"><span class="muted">${tr('Общо количество', 'Total quantity')}</span><span class="num">${esc(weight)}</span></div>` : ''}
            <div class="line"><span class="muted">${tr('Сума без ДДС', 'Subtotal excl. VAT')}</span><span class="num">${money(t.net)}</span></div>
            <div class="line"><span class="muted">${tr('ДДС', 'VAT')} ${state.vatRate}%</span><span class="num">${money(t.vat)}</span></div>
            <div class="line grand"><span>${tr('Общо с ДДС', 'Total incl. VAT')}</span><span class="num">${money(t.gross)}</span></div>
          </div></div>
        </div>
        ${o.note ? card(tr('Бележка от партньора', "Partner's note"), `<div class="row-top">${ic('message', 16)}<div>${esc(o.note)}</div></div>`) : ''}
        ${orderNotesCard(o)}
      </div>
      <div class="stack">
        ${card(tr('Партньор', 'Partner'), `
          <div class="row mb-3"><div class="avatar">${esc(initials(p.name))}</div><div class="grow"><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${tr('ЕИК', 'UIC')} ${esc(p.eik)}</div></div></div>
          <dl class="dl"><dt>${tr('Ценова група', 'Price group')}</dt><dd>${esc(groupName(p.priceCategoryId))}</dd>
          <dt>${tr('Ден за доставка', 'Delivery day')}</dt><dd>${esc(deliveryDayLabel(p))}</dd>
          <dt>${tr('Контакт', 'Contact')}</dt><dd>${esc(p.contact)}</dd><dt>${tr('Телефон', 'Phone')}</dt><dd>${esc(p.phone)}</dd><dt>${tr('Адрес', 'Address')}</dt><dd>${esc(p.address)}</dd></dl>`,
          { actions: btn('', { action: 'openPartner', data: { id: p.id }, icon: 'pencil', variant: 'ghost', size: 'sm', title: tr('Редактирай партньора', 'Edit partner') }) })}
        ${card(tr('Доставка', 'Delivery'), deliveryBody)}
        ${partnerActiveNotesCard(p, o)}
        ${card(tr('История', 'History'), historyTimeline(o.history))}
      </div>
    </div>`;
}

/** All active notes of the partner, also for products that are not in this order (Р37). */
function partnerActiveNotesCard(p, o) {
  const inOrder = new Set(o.lines.map((l) => variantInfo(l.variantId).product.id));
  const other = state.itemNotes.filter((n) => n.partnerId === p.id && noteActive(n) && !inOrder.has(n.productId));
  if (!other.length) return '';
  return card(tr('Активни бележки за други продукти', 'Active notes on other products'), `<div class="hint mb-2">${tr('Бележки на партньора за продукти, които не са в тази поръчка.', "The partner's notes on products that are not in this order.")}</div>${other.map((n) => noteItem(n, { admin: true, showProduct: true })).join('')}`);
}

/** Product notes on an order line: the partner's active notes and the ones written in this order (Р37). */
function lineNotes(o, p, product) {
  const list = state.itemNotes.filter((n) => n.partnerId === p.id && n.productId === product.id && (noteActive(n) || n.orderId === o.id));
  const add = o.status === 'rejected' ? '' : `<button type="button" class="link-btn small mt-1" data-action="openItemNoteNew" data-partner="${p.id}" data-product="${product.id}" data-order="${o.id}">${ic('pencil', 13)} ${tr('бележка към продукта', 'note on the product')}</button>`;
  return `${list.map((n) => noteItem(n, { admin: true })).join('')}${add}`;
}

function findLine(d) {
  const o = byId(state.orders, d.order);
  return { o, l: o && o.lines.find((x) => x.id === d.line), p: o && byId(state.partners, o.partnerId) };
}
function logEdit(o, kind, text) {
  o.history.push({ at: Date.now(), who: currentAdmin().name, kind, text });
}
/** After a correction of an approved order the delivery note is re-issued and the partner is notified (Р28). */
function afterApprovedEdit(o) {
  if (o.status !== 'approved') return;
  const p = byId(state.partners, o.partnerId);
  notifyPartner(p.id, bi(`Поръчка №${o.number} е коригирана`, `Order #${o.number} was corrected`), o.id);
  const withNote = Boolean(o.receiptNumber);
  o.history.push({ at: Date.now() + 1000, who: 'system', kind: 'email', text: withNote ? bi('Имейл до партньора: поръчката е коригирана, приложена е обновената стокова разписка', 'Email to the partner: the order was corrected, the updated delivery note is attached') : bi('Имейл до партньора: поръчката е коригирана', 'Email to the partner: the order was corrected') });
  setTimeout(() => toast(tr(`До ${p.email}: „Поръчка №${o.number} е коригирана.“${withNote ? ' Приложена е обновената стокова разписка.' : ''}`, `To ${p.email}: “Order #${o.number} was corrected.”${withNote ? ' The updated delivery note is attached.' : ''}`), 'email'), 600);
}

ACTIONS.orderQty = (d, el) => {
  const { o, l } = findLine(d);
  const { variant } = variantInfo(l.variantId);
  let q = roundQty(parseQty(el.value));
  if (!unitOf(variant.unitId).fractional) q = Math.round(q);
  if (q <= 0) {
    toast(tr('За да премахнете продукт, използвайте бутона с кошчето.', 'Use the bin button to remove an item.'), 'info');
    return render();
  }
  if (q === l.qty) return render();
  logEdit(o, 'edit', correctionText(l.variantId, l.qty, q));
  l.qty = q;
  repriceOrder(o);
  afterApprovedEdit(o);
  commit();
  toast(tr('Количеството е променено и записано в историята.', 'Quantity changed and logged in the history.'));
};
ACTIONS.orderPrice = (d, el) => {
  const { o, l } = findLine(d);
  const c = parseMoney(el.value);
  if (c <= 0 || c === l.unit) return render();
  logEdit(
    o,
    'edit',
    bi(
      `Ръчна цена за „${variantName(l.variantId, 'bg')}“: ${(l.unit / 100).toFixed(2).replace('.', ',')} € → ${(c / 100).toFixed(2).replace('.', ',')} €`,
      `Manual price for “${variantName(l.variantId, 'en')}”: €${(l.unit / 100).toFixed(2)} → €${(c / 100).toFixed(2)}`,
    ),
  );
  l.unit = c;
  l.override = true;
  afterApprovedEdit(o);
  commit();
  toast(tr('Цената е променена ръчно за тази поръчка.', 'Price changed manually for this order.'));
};
ACTIONS.orderRemoveLine = (d) => {
  const { o, l } = findLine(d);
  if (o.lines.length === 1 && o.status !== 'draft') return toast(tr('Поръчката трябва да има поне един продукт. Ако не е нужна, откажете я.', 'An order needs at least one item. Reject it if it is not needed.'), 'warn');
  logEdit(o, 'edit', bi(`Премахнат продукт „${variantName(l.variantId, 'bg')}“`, `Removed “${variantName(l.variantId, 'en')}”`));
  o.lines = o.lines.filter((x) => x !== l);
  repriceOrder(o);
  afterApprovedEdit(o);
  commit();
};
/** Add an item the same way a partner orders: product → pack size → quantity (Р20). */
function addLineRow(o) {
  const a = (ui.addLine ||= {});
  if (a.orderId !== o.id) Object.assign(a, { orderId: o.id, productId: '', variantId: '', qty: '' });
  const product = byId(state.products, a.productId);
  const variant = product && (byId(product.variants, a.variantId) || product.variants.find((v) => inStock(v)) || product.variants[0]);
  const qtyText = a.qty !== '' ? a.qty : variant ? num(variant.min) : '';
  return `<div class="row wrap" style="padding:10px 14px;border-top:1px solid var(--border);gap:8px;align-items:flex-end">
    <div class="field" style="min-width:220px"><label>${tr('Продукт', 'Product')}</label><select class="select sm" data-bind="ui.addLine.productId" data-onchange="addLineProduct"><option value="">${esc(tr('Изберете продукт…', 'Choose a product…'))}</option>${state.categories
      .map((c) => `<optgroup label="${esc(loc(c.name))}">${state.products.filter((p) => p.categoryId === c.id).map((p) => `<option value="${p.id}" ${p.id === a.productId ? 'selected' : ''}>${esc(loc(p.name))}</option>`).join('')}</optgroup>`)
      .join('')}</select></div>
    ${product ? `<div class="field" style="min-width:150px"><label>${tr('Разфасовка', 'Pack size')}</label>${product.variants.length > 1 ? `<select class="select sm" data-bind="ui.addLine.variantId" data-rerender>${product.variants.map((v) => `<option value="${v.id}" ${v.id === variant.id ? 'selected' : ''}>${esc(loc(v.name))}${!inStock(v) ? ` (${esc(tr('неналичен', 'not available'))})` : ''}</option>`).join('')}</select>` : `<div class="small strong" style="height:30px;display:flex;align-items:center">${L(variant.name)}</div>`}</div>
    <div class="field"><label>${tr('Брой', 'Quantity')}</label><div class="input-suffix" style="width:96px"><input class="input sm num-in" value="${esc(qtyText)}" data-bind="ui.addLine.qty" data-fk="al-qty"><span>${esc(unitAbbr(variant.unitId))}</span></div></div>
    ${btn(tr('Добави', 'Add'), { action: 'addLineConfirm', data: { order: o.id, variant: variant.id }, icon: 'plus', variant: 'primary', size: 'sm' })}` : `<span class="hint" style="padding-bottom:6px">${tr('Изберете продукт, после разфасовка и брой.', 'Choose a product, then the pack size and quantity.')}</span>`}
  </div>`;
}
ACTIONS.addLineProduct = () => {
  ui.addLine.variantId = '';
  ui.addLine.qty = '';
  render();
};
ACTIONS.addLineConfirm = (d) => {
  const o = byId(state.orders, d.order);
  const { variant } = variantInfo(d.variant);
  const want = ui.addLine.qty !== '' ? parseQty(ui.addLine.qty) : variant.min;
  if (want <= 0) return toast(tr('Въведете брой.', 'Enter a quantity.'), 'warn');
  if (!inStock(variant)) toast(tr('Внимание: разфасовката е неналична в момента.', 'Note: this pack size is not available at the moment.'), 'warn');
  let q = roundQty(Math.max(variant.min, unitOf(variant.unitId).fractional ? want : Math.round(want)));
  const existing = o.lines.find((l) => l.variantId === variant.id);
  if (existing) {
    const before = existing.qty;
    existing.qty = roundQty(existing.qty + q);
    if (o.status !== 'draft') logEdit(o, 'edit', correctionText(variant.id, before, existing.qty));
  } else {
    o.lines.push({ id: uid('l'), variantId: variant.id, qty: q, unit: 0, override: false });
    if (o.status !== 'draft') logEdit(o, 'edit', bi(`Добавен продукт „${variantName(variant.id, 'bg')}“ (${String(q).replace('.', ',')})`, `Added “${variantName(variant.id, 'en')}” (${q})`));
  }
  repriceOrder(o);
  afterApprovedEdit(o);
  Object.assign(ui.addLine, { productId: '', variantId: '', qty: '' });
  commit();
  toast(tr(`Добавено: ${variantName(variant.id)} — ${qtyWithContent(variant.id, q)}.`, `Added: ${variantName(variant.id)} — ${qtyWithContent(variant.id, q)}.`));
};
ACTIONS.orderAddLine = (d, el) => {
  const o = byId(state.orders, d.order);
  const vid = el.value;
  if (!vid) return;
  if (o.lines.some((l) => l.variantId === vid)) {
    toast(tr('Продуктът вече е в поръчката — променете количеството.', 'This item is already in the order — change its quantity.'), 'info');
    return render();
  }
  const { variant } = variantInfo(vid);
  if (!inStock(variant)) toast(tr('Внимание: продуктът е неналичен в момента.', 'Note: this item is not available at the moment.'), 'warn');
  const qty = variant.min;
  o.lines.push({ id: uid('l'), variantId: vid, qty, unit: 0, override: false });
  repriceOrder(o);
  if (o.status !== 'draft') logEdit(o, 'edit', bi(`Добавен продукт „${variantName(vid, 'bg')}“ (${String(qty).replace('.', ',')})`, `Added “${variantName(vid, 'en')}” (${qty})`));
  afterApprovedEdit(o);
  commit();
};
ACTIONS.orderDelivery = (d, el) => {
  const o = byId(state.orders, d.order);
  if (!el.value) return render();
  const nd = parseIsoDay(el.value);
  if (nd === o.deliveryDate) return;
  logEdit(o, 'delivery', bi(`Дата на доставка: ${fmtDateBg(o.deliveryDate)} → ${fmtDateBg(nd)}`, `Delivery date: ${fmtDateEn(o.deliveryDate)} → ${fmtDateEn(nd)}`));
  o.deliveryDate = nd;
  afterApprovedEdit(o);
  commit();
};
const fmtDateBg = (ts) => {
  const d = new Date(ts);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};
const fmtDateEn = (ts) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/* ---------- New order entered by the admin (Р29) ---------- */
ACTIONS.openNewOrder = (d = {}) => {
  closeModal();
  openModal('newOrder', {}, { partnerId: d.partner || '', partnerQ: '', note: '' });
};
/** Partners that may order, filtered by name, EIK, email or contact person (empty search: all of them). */
function partnerMatches(q) {
  const t = q.trim().toLowerCase();
  const digits = t.replace(/\s+/g, '');
  return state.partners
    .filter((p) => p.status === 'active')
    .filter((p) => !t || `${p.name} ${p.contact} ${p.email}`.toLowerCase().includes(t) || (digits && p.eik.includes(digits)))
    .sort((a, b) => a.name.localeCompare(b.name, 'bg'));
}
MODALS.newOrder = () => ({
  title: tr('Нова поръчка от името на партньор', 'New order on behalf of a partner'),
  sub: tr('Например поръчка, приета по телефона. След това я записвате като нова поръчка или я потвърждавате директно. Партньорът получава имейл и известие.', 'For example an order taken by phone. Then you save it as a new order or confirm it directly. The partner gets an email and a notification.'),
  body: `<div class="stack">
    ${newOrderPartnerField()}
    ${field(tr('Бележка (по желание)', 'Note (optional)'), `<input class="input" value="${esc(ui.f.note)}" data-bind="ui.f.note" placeholder="${esc(tr('напр. по телефона, 9:40', 'e.g. by phone, 9:40'))}">`)}
  </div>`,
  foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Създай и добави продукти', 'Create and add items'), { action: 'newOrderCreate', icon: 'arrowRight', variant: 'primary' })}`,
});
function newOrderPartnerField() {
  const chosen = byId(state.partners, ui.f.partnerId);
  if (chosen) {
    return field(tr('Партньор', 'Partner'), `<div class="picked"><div class="grow"><div class="cell-main">${esc(chosen.name)}</div><div class="cell-sub">${tr('ЕИК', 'EIK')} ${esc(chosen.eik)} · ${esc(chosen.contact)} · ${esc(chosen.address)}</div></div>${btn(tr('Смени', 'Change'), { action: 'newOrderUnpick', size: 'sm', variant: 'ghost' })}</div>`);
  }
  return field(
    tr('Партньор', 'Partner'),
    `<div class="input-group">${ic('search', 16)}<input class="input" autofocus placeholder="${esc(tr('Търсене по име, ЕИК или имейл…', 'Search by name, EIK or email…'))}" value="${esc(ui.f.partnerQ || '')}" data-bind="ui.f.partnerQ" data-oninput="newOrderSearch" data-fk="no-partner-q"></div>
      <div class="pick-list" id="pick-list">${partnerPickRows()}</div>`,
  );
}
/** The matching partners (at most 8) and a hint when there are more. */
function partnerPickRows() {
  const list = partnerMatches(ui.f.partnerQ || '');
  const rows = list
    .slice(0, 8)
    .map((p) => `<button type="button" class="pick-row" data-action="newOrderPick" data-id="${p.id}"><span class="grow"><span class="cell-main">${esc(p.name)}</span><span class="cell-sub">${tr('ЕИК', 'EIK')} ${esc(p.eik)} · ${esc(p.contact)} · ${esc(p.address)}</span></span>${ic('chevronRight', 14)}</button>`)
    .join('');
  const more = list.length > 8 ? `<div class="muted small" style="padding:8px 12px">${tr(`Показани са 8 от ${list.length} — уточнете търсенето.`, `8 of ${list.length} shown — refine the search.`)}</div>` : '';
  return rows ? rows + more : `<div class="muted small" style="padding:10px">${tr('Няма намерен партньор', 'No partner found')}</div>`;
}
// Typing updates only the list: re-rendering the whole dialog would replay its opening animation on every key.
ACTIONS.newOrderSearch = () => {
  const box = document.getElementById('pick-list');
  if (box) box.innerHTML = partnerPickRows();
};
ACTIONS.newOrderPick = (d) => {
  ui.f.partnerId = d.id;
  renderModal();
};
ACTIONS.newOrderUnpick = () => {
  ui.f.partnerId = '';
  renderModal();
};
/* ---------- Repeat as a new order, entered by staff (Р69) ---------- */
ACTIONS.staffRepeat = (d) => {
  const old = byId(state.orders, d.id);
  const p = byId(state.partners, old.partnerId);
  const admin = currentAdmin();
  const now = Date.now();
  const lines = [];
  const skipped = [];
  for (const l of old.lines) {
    const { product, variant } = variantInfo(l.variantId);
    if (!product || !product.active || !inStock(variant)) {
      if (product) skipped.push(`${loc(product.name)} ${loc(variant.name)}`);
      continue;
    }
    const same = lines.find((x) => x.variantId === l.variantId);
    if (same) same.qty = roundQty(same.qty + l.qty);
    else lines.push({ variantId: l.variantId, qty: l.qty });
  }
  const o = makeOrder(state, p, now, lines, 'draft', {
    createdBy: admin.name,
    shareToken: Math.random().toString(36).slice(2, 8),
    history: [{ at: now, who: admin.name, kind: 'created', text: bi(`Въведена от администратора като повторение на №${old.number}`, `Entered by the admin as a repeat of #${old.number}`) }],
  });
  o.repeat = { number: old.number, items: repeatPriceChanges(old, p, new Set(lines.map((l) => l.variantId))), skipped };
  audit(bi(`Повтори поръчка №${old.number} като нова №${o.number} за ${p.name}`, `Repeated order #${old.number} as new #${o.number} for ${p.name}`));
  saveState();
  location.hash = `#/admin/orders/${o.id}`;
  toast(tr(`Поръчка №${o.number} е създадена от №${old.number} с актуалните цени. Проверете я и я запазете или потвърдете.`, `Order #${o.number} was created from #${old.number} with today's prices. Check it, then save or confirm it.`));
};
ACTIONS.staffRepeatNoticeClose = (d, el) => {
  const id = parseRoute().parts[2];
  const o = byId(state.orders, id);
  if (o) o.repeat = null;
  commit();
};

ACTIONS.newOrderCreate = () => {
  const p = byId(state.partners, ui.f.partnerId);
  if (!p) return toast(tr('Изберете партньор.', 'Choose a partner.'), 'warn');
  const now = Date.now();
  const admin = currentAdmin();
  const o = {
    id: `o${state.nextOrderNumber}`,
    number: state.nextOrderNumber++,
    partnerId: p.id,
    createdAt: now,
    status: 'draft',
    lines: [],
    deliveryDate: calcDelivery(p, now),
    note: String(ui.f.note || '').trim(),
    createdBy: admin.name,
    shareToken: Math.random().toString(36).slice(2, 8),
    history: [{ at: now, who: admin.name, kind: 'created', text: bi('Въведена от администратора', 'Entered by the admin') }],
  };
  state.orders.push(o);
  audit(bi(`Създаде поръчка №${o.number} за ${p.name}`, `Created order #${o.number} for ${p.name}`));
  closeModal();
  saveState();
  location.hash = `#/admin/orders/${o.id}`;
};

/* An order entered by the admin becomes a "new order" (the partner gets an email) or is confirmed directly. */
/** The minimum order of the price group also applies to an order entered by staff. */
function belowMinOrder(o) {
  const p = byId(state.partners, o.partnerId);
  const gap = o.status === 'draft' ? minOrderGap(p, orderTotals(o).gross) : 0;
  if (gap > 0) toast(tr(`Минималната поръчка е ${money(minOrderOf(p))} с ДДС. Добавете още ${money(gap)}.`, `The minimum order is ${money(minOrderOf(p))} incl. VAT. Add ${money(gap)} more.`), 'warn');
  return gap > 0;
}
ACTIONS.saveAsNew = (d) => {
  const o = byId(state.orders, d.id);
  if (belowMinOrder(o)) return;
  const p = byId(state.partners, o.partnerId);
  o.status = 'pending';
  logEdit(o, 'created', bi('Записана като нова поръчка', 'Saved as a new order'));
  notifyPartner(p.id, bi(`Нова поръчка №${o.number}, въведена от ${state.company.name}`, `New order #${o.number} entered by ${state.company.name}`), o.id);
  if (state.notify.partnerOnSubmit) o.history.push({ at: Date.now() + 1000, who: 'system', kind: 'email', text: bi('Имейл до партньора: нова поръчка', 'Email to the partner: new order') });
  audit(bi(`Записа поръчка №${o.number} като нова`, `Saved order #${o.number} as new`));
  commit();
  toast(tr(`Поръчка №${o.number} е записана като нова поръчка.`, `Order #${o.number} saved as a new order.`));
  if (state.notify.partnerOnSubmit) setTimeout(() => toast(tr(`До ${p.email}: „Нова поръчка №${o.number} на стойност ${money(orderTotals(o).gross)} с ДДС.“`, `To ${p.email}: “New order #${o.number} worth ${money(orderTotals(o).gross)} incl. VAT.”`), 'email'), 600);
};

/* ---------- Confirm (status „Потвърдена“) / fulfil (status „Изпълнена“) ---------- */
ACTIONS.openApprove = (d) => {
  const o = byId(state.orders, d.id);
  if (belowMinOrder(o)) return;
  openModal('approve', { orderId: o.id }, { date: isoDay(o.deliveryDate), email: state.notify.partnerOnApprove });
};
function stockProblems(o) {
  return o.lines.filter((l) => {
    const { variant } = variantInfo(l.variantId);
    return !inStock(variant);
  });
}
MODALS.approve = () => {
  const o = byId(state.orders, ui.modal.orderId);
  const p = byId(state.partners, o.partnerId);
  const t = orderTotals(o);
  const edited = o.history.some((h) => h.kind === 'edit' || h.kind === 'delivery');
  const short = stockProblems(o);
  return {
    title: `${tr('Потвърждаване на поръчка', 'Confirm order')} №${o.number}`,
    sub: esc(p.name),
    body: `<div class="stack">
      <div class="grid g-3">
        <div class="card pad"><div class="muted small">${tr('Продукти', 'Items')}</div><div class="strong" style="font-size:18px">${o.lines.length}</div></div>
        <div class="card pad"><div class="muted small">${tr('Общо с ДДС', 'Total incl. VAT')}</div><div class="strong num" style="font-size:18px">${money(t.gross)}</div></div>
        ${state.modules.documents ? `<div class="card pad"><div class="muted small">${tr('Стокова разписка', 'Delivery note')}</div><div class="strong num" style="font-size:18px">№${receiptNo(state.company.receiptNext)}</div></div>` : `<div class="card pad"><div class="muted small">${tr('Документи', 'Documents')}</div><div class="strong" style="font-size:14px">${tr('от Микроинвест', 'from Microinvest')}</div></div>`}
      </div>
      ${field(tr('Дата на доставка', 'Delivery date'), `<input type="date" class="input" value="${esc(ui.f.date)}" data-bind="ui.f.date">`, p.deliveryDay
          ? tr(`Изчислена от деня за доставка на партньора (${dayOfWeekName(p.deliveryDay)}). При празници я променете.`, `Calculated from the partner's delivery day (${dayOfWeekName(p.deliveryDay)}). Change it around holidays.`)
          : tr('Партньорът няма фиксиран ден за доставка: предложен е следващият работен ден. Променете я при нужда.', 'The partner has no fixed delivery day: the next working day is suggested. Change it if needed.'))}
      <label class="check"><input type="checkbox" ${ui.f.email ? 'checked' : ''} data-bind="ui.f.email"> ${state.modules.documents ? tr('Изпрати имейл до партньора: поръчката е потвърдена, със стоковата разписка и датата на доставка', 'Email the partner the delivery note and delivery date') : tr('Изпрати имейл до партньора: поръчката е потвърдена, с датата на доставка', 'Email the partner the confirmation and delivery date')} <span class="muted">(${esc(p.email)})</span></label>
      ${short.length ? `<div class="callout amber">${ic('alert', 16)}<div>${tr('Неналични в момента', 'Not available at the moment')}: ${short.map((l) => esc(variantName(l.variantId))).join(', ')}. ${tr('Коригирайте поръчката или одобрете въпреки това.', 'Correct the order or approve anyway.')}</div></div>` : ''}
      ${edited ? `<div class="callout amber">${ic('pencil', 16)}<div>${tr('Поръчката е коригирана. Партньорът ще види промените в имейла и в историята на поръчката.', 'The order was corrected. The partner will see the changes in the email and the order history.')}</div></div>` : ''}
    </div>`,
    foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Потвърди', 'Confirm'), { action: 'approveConfirm', icon: 'check', variant: 'primary' })}`,
  };
};
function approveOrder(o, who, { sendEmail = true, viaPartner = false } = {}) {
  const now = Date.now();
  o.status = 'approved';
  o.approvedAt = now;
  o.approvedBy = who;
  if (state.modules.documents) o.receiptNumber = state.company.receiptNext++;
  if (state.modules.inventory) {
    for (const l of o.lines) {
      const { variant } = variantInfo(l.variantId);
      if (tracksStock(variant)) variant.stock = Math.max(0, roundQty(variant.stock - l.qty));
    }
  }
  o.history.push({ at: now, who, kind: 'approved', text: o.receiptNumber ? bi(`Потвърдена · стокова разписка №${receiptNo(o.receiptNumber)}`, `Confirmed · delivery note #${receiptNo(o.receiptNumber)}`) : bi('Потвърдена', 'Confirmed') });
  if (sendEmail) o.history.push({ at: now + 1000, who: 'system', kind: 'email', text: bi('Имейл до партньора: поръчката е потвърдена (с датата на доставка)', 'Email to the partner: order confirmed (with the delivery date)') });
  state.notifications.forEach((n) => n.link === `#/admin/orders/${o.id}` && (n.read = true));
  notifyPartner(o.partnerId, bi(`Поръчка №${o.number} е потвърдена · доставка ${fmtDate(o.deliveryDate)}`, `Order #${o.number} is confirmed · delivery ${fmtDate(o.deliveryDate)}`), o.id);
}
ACTIONS.approveConfirm = () => {
  const o = byId(state.orders, ui.modal.orderId);
  const p = byId(state.partners, o.partnerId);
  const admin = currentAdmin();
  const edited = o.history.some((h) => h.kind === 'edit');
  if (ui.f.date) {
    const nd = parseIsoDay(ui.f.date);
    if (nd !== o.deliveryDate) logEdit(o, 'delivery', bi(`Дата на доставка: ${fmtDateBg(o.deliveryDate)} → ${fmtDateBg(nd)}`, `Delivery date: ${fmtDateEn(o.deliveryDate)} → ${fmtDateEn(nd)}`));
    o.deliveryDate = nd;
  }
  const sendEmail = ui.f.email;
  approveOrder(o, admin.name, { sendEmail });
  audit(bi(`Потвърди поръчка №${o.number}`, `Confirmed order #${o.number}`));
  closeModal();
  commit();
  toast(tr(`Поръчка №${o.number} е потвърдена. Доставка: ${fmtDateLong(o.deliveryDate)}.`, `Order #${o.number} confirmed. Delivery: ${fmtDateLong(o.deliveryDate)}.`));
  if (sendEmail) {
    setTimeout(
      () =>
        toast(
          tr(
            `До ${p.email}: „Поръчка №${o.number} е потвърдена${edited ? ' (с корекции)' : ''}. Доставка: ${fmtDateLong(o.deliveryDate)}.“${o.receiptNumber ? ` Приложена е стокова разписка №${receiptNo(o.receiptNumber)} (PDF).` : ''}`,
            `To ${p.email}: “Order #${o.number} confirmed${edited ? ' (with corrections)' : ''}. Delivery: ${fmtDateLong(o.deliveryDate)}.”${o.receiptNumber ? ` Delivery note #${receiptNo(o.receiptNumber)} (PDF) attached.` : ''}`,
          ),
          'email',
        ),
      700,
    );
  }
};

ACTIONS.openReject = (d) => openModal('reject', { orderId: d.id }, { reason: '', email: true });
MODALS.reject = () => {
  const o = byId(state.orders, ui.modal.orderId);
  return {
    title: `${tr('Отказ на поръчка', 'Reject order')} №${o.number}`,
    sub: esc(byId(state.partners, o.partnerId).name),
    body: `<div class="stack">
      ${field(tr('Причина (вижда се от партньора)', 'Reason (visible to the partner)'), `<textarea class="textarea" autofocus data-bind="ui.f.reason" placeholder="${esc(tr('напр. Продуктът временно не е наличен', 'e.g. The product is temporarily unavailable'))}">${esc(ui.f.reason)}</textarea>`)}
      <label class="check"><input type="checkbox" ${ui.f.email ? 'checked' : ''} data-bind="ui.f.email"> ${tr('Уведоми партньора по имейл', 'Notify the partner by email')}</label>
    </div>`,
    foot: `${btn(tr('Назад', 'Back'), { action: 'closeModal' })}${btn(tr('Откажи поръчката', 'Reject order'), { action: 'rejectConfirm', icon: 'x', variant: 'danger' })}`,
  };
};
ACTIONS.rejectConfirm = () => {
  const o = byId(state.orders, ui.modal.orderId);
  const p = byId(state.partners, o.partnerId);
  const reason = String(ui.f.reason || '').trim();
  if (!reason) return toast(tr('Моля, напишете причина за отказа.', 'Please enter a reason.'), 'warn');
  o.status = 'rejected';
  o.rejectReason = bi(reason, reason);
  o.history.push({ at: Date.now(), who: currentAdmin().name, kind: 'rejected', text: bi(`Отказана: ${reason}`, `Rejected: ${reason}`) });
  state.notifications.forEach((n) => n.link === `#/admin/orders/${o.id}` && (n.read = true));
  audit(bi(`Отказа поръчка №${o.number}`, `Rejected order #${o.number}`));
  const email = ui.f.email;
  closeModal();
  commit();
  toast(tr(`Поръчка №${o.number} е отказана.`, `Order #${o.number} rejected.`), 'info');
  if (email) setTimeout(() => toast(tr(`До ${p.email}: „Поръчка №${o.number} не може да бъде изпълнена. Причина: ${reason}“`, `To ${p.email}: “Order #${o.number} cannot be fulfilled. Reason: ${reason}”`), 'email'), 600);
};
ACTIONS.markDelivered = (d) => {
  const o = byId(state.orders, d.id);
  const p = byId(state.partners, o.partnerId);
  o.status = 'delivered';
  o.history.push({ at: Date.now(), who: currentAdmin().name, kind: 'delivered', text: bi('Изпълнена', 'Fulfilled') });
  notifyPartner(p.id, bi(`Поръчка №${o.number} е изпълнена`, `Order #${o.number} is fulfilled`), o.id);
  if (state.notify.partnerOnDelivered) o.history.push({ at: Date.now() + 1000, who: 'system', kind: 'email', text: bi('Имейл до партньора: поръчката е изпълнена', 'Email to the partner: order fulfilled') });
  audit(bi(`Маркира поръчка №${o.number} като изпълнена`, `Marked order #${o.number} as fulfilled`));
  commit();
  toast(tr(`Поръчка №${o.number} е изпълнена.`, `Order #${o.number} fulfilled.`));
  if (state.notify.partnerOnDelivered) setTimeout(() => toast(tr(`До ${p.email}: „Поръчка №${o.number} е изпълнена.“`, `To ${p.email}: “Order #${o.number} has been fulfilled.”`), 'email'), 600);
};

ACTIONS.orderXlsx = (d) => {
  downloadOrderXlsx(byId(state.orders, d.id));
  toast(tr('Поръчката е изтеглена като Excel файл.', 'The order was downloaded as an Excel file.'));
};
ACTIONS.ordersXlsx = () => {
  const f = ui.orders;
  const q = f.q.trim().toLowerCase();
  const list = state.orders
    .filter((o) => (f.status === 'all' || o.status === f.status) && (!q || String(o.number).includes(q) || byId(state.partners, o.partnerId).name.toLowerCase().includes(q)))
    .sort((a, b) => b.createdAt - a.createdAt);
  downloadOrdersList(list);
  toast(tr(`Изтеглени ${list.length} поръчки в Excel.`, `${list.length} orders downloaded as Excel.`));
};

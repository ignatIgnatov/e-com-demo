/* Generated files (PDF and Excel) shared with a link: whoever receives the link (Viber, other chats, email) can
   download the file without signing in. A link gives access to one file only and can be stopped (A25). */

const shareUrl = (token) => `https://poruchki.mandra-demo.bg/s/${token}`;
const shares = () => (state.shares ||= []);

/* ---------- Excel builders ---------- */
function orderXlsxRows(o) {
  const p = byId(state.partners, o.partnerId);
  const t = orderTotals(o);
  const H = (s) => ({ v: s, s: 1 });
  const rows = [
    [{ v: `${state.company.name} — ${tr('Поръчка', 'Order')} №${o.number}`, s: 5 }],
    [`${p.name} · ${tr('създадена', 'created')} ${fmtDateTime(o.createdAt)} · ${tr('доставка', 'delivery')} ${o.deliveryDate ? fmtDate(o.deliveryDate) : '—'}`],
    [],
    [H(tr('Код', 'Code')), H(tr('Продукт', 'Product')), H(tr('Разфасовка', 'Pack size')), H(tr('Брой', 'Qty')), H(tr('Мярка', 'Unit')), H(tr('Тегло (прибл.)', 'Weight (approx.)')), H(tr('Ед. цена без ДДС', 'Unit price excl. VAT')), H(tr('Сума без ДДС', 'Amount excl. VAT'))],
  ];
  for (const l of o.lines) {
    const { product, variant } = variantInfo(l.variantId);
    const ct = contentTotal(variant, l.qty);
    rows.push([variant.sku, loc(product.name), loc(variant.name), l.qty, unitAbbr(variant.unitId), ct ? fmtContent(ct.qty, ct.unitId, ct.approx) : '', { v: l.unit / 100, s: 2 }, { v: lineTotal(l) / 100, s: 2 }]);
  }
  rows.push([], ['', '', '', '', '', '', { v: tr('Без ДДС', 'Excl. VAT'), s: 6 }, { v: t.net / 100, s: 4 }]);
  rows.push(['', '', '', '', '', '', { v: `${tr('ДДС', 'VAT')} ${state.vatRate}%`, s: 6 }, { v: t.vat / 100, s: 4 }]);
  rows.push(['', '', '', '', '', '', { v: tr('Общо с ДДС', 'Total incl. VAT'), s: 6 }, { v: t.gross / 100, s: 4 }]);
  return rows;
}
function downloadOrderXlsx(o) {
  XLSX.download(`${tr('poruchka', 'order')}-${o.number}.xlsx`, `${tr('Поръчка', 'Order')} ${o.number}`, orderXlsxRows(o), [12, 26, 18, 8, 8, 16, 18, 16]);
}
/** Price list for one group (a partner must never see the other groups' prices) or for all groups (internal). */
function downloadPriceList(groupId) {
  const groups = groupId ? [byId(state.priceCategories, groupId)] : state.priceCategories;
  const H = (s) => ({ v: s, s: 1 });
  // The list of one group goes to partners: it does not name the group (partners do not know groups exist).
  const title = tr('Ценова листа', 'Price list');
  const head = [H(tr('Код', 'Code')), H(tr('Продукт', 'Product')), H(tr('Разфасовка', 'Pack size'))];
  for (const g of groups) head.push(H(groupId ? tr('Цена без ДДС', 'Price excl. VAT') : loc(g.name)), ...(groupId ? [H(tr('Цена с ДДС', 'Price incl. VAT')), H(tr('Цена за', 'Price per'))] : []));
  const rows = [[{ v: `${state.company.name} — ${title}`, s: 5 }], [fmtDate(Date.now())], [], head];
  for (const p of state.products.filter((x) => x.active)) {
    for (const v of p.variants) {
      const per = perContent(v) ? unitAbbr(v.content.unitId) : unitAbbr(v.unitId);
      const row = [v.sku, loc(p.name), loc(v.name)];
      for (const g of groups) {
        const price = listPrice(v.id, g.id);
        row.push({ v: price / 100, s: 2 });
        if (groupId) row.push({ v: withVat(price) / 100, s: 2 }, per);
      }
      rows.push(row);
    }
  }
  XLSX.download(`${tr('cenova-lista', 'price-list')}-${isoDay(Date.now())}.xlsx`, tr('Ценова листа', 'Price list'), rows, [12, 26, 18, ...groups.flatMap(() => (groupId ? [16, 16, 10] : [18]))]);
}
function downloadOrdersList(list) {
  const H = (s) => ({ v: s, s: 1 });
  const rows = [[{ v: `${state.company.name} — ${tr('Поръчки', 'Orders')}`, s: 5 }], [fmtDate(Date.now())], [], [H('№'), H(tr('Партньор', 'Partner')), H(tr('Създадена', 'Created')), H(tr('Доставка', 'Delivery')), H(tr('Статус', 'Status')), H(tr('Без ДДС', 'Excl. VAT')), H(tr('ДДС', 'VAT')), H(tr('С ДДС', 'Incl. VAT'))]];
  for (const o of list) {
    const t = orderTotals(o);
    rows.push([o.number, byId(state.partners, o.partnerId).name, fmtDateTime(o.createdAt), o.deliveryDate ? fmtDate(o.deliveryDate) : '', STATUS[o.status].label(), { v: t.net / 100, s: 2 }, { v: t.vat / 100, s: 2 }, { v: t.gross / 100, s: 2 }]);
  }
  XLSX.download(`${tr('poruchki', 'orders')}-${isoDay(Date.now())}.xlsx`, tr('Поръчки', 'Orders'), rows, [8, 40, 18, 12, 24, 14, 12, 14]);
}

/* ---------- What can be shared ---------- */
const SHARE_KINDS = {
  receipt: {
    type: 'PDF',
    title: (s) => `${tr('Стокова разписка', 'Delivery note')} №${receiptNo(byId(state.orders, s.refId).receiptNumber)}`,
    sub: (s) => `${tr('към поръчка', 'for order')} №${byId(state.orders, s.refId).number} · ${byId(state.partners, byId(state.orders, s.refId).partnerId).name}`,
    preview: (s) => receiptDoc(byId(state.orders, s.refId)),
    download: () => {
      document.body.classList.add('printing-share');
      window.print();
      setTimeout(() => document.body.classList.remove('printing-share'), 500);
    },
  },
  order: {
    type: 'Excel',
    title: (s) => `${tr('Поръчка', 'Order')} №${byId(state.orders, s.refId).number}`,
    sub: (s) => byId(state.partners, byId(state.orders, s.refId).partnerId).name,
    download: (s) => downloadOrderXlsx(byId(state.orders, s.refId)),
  },
  priceList: {
    type: 'Excel',
    title: () => tr('Ценова листа', 'Price list'), // the partner opens it: no group name
    sub: () => tr('Цени без ДДС и с ДДС', 'Prices excl. and incl. VAT'),
    download: (s) => downloadPriceList(s.refId),
  },
  report: {
    type: 'Excel',
    title: (s) => ({ partner: tr('Справка по партньори', 'Report by partner'), product: tr('Справка по продукти', 'Report by product'), date: tr('Справка по дати', 'Report by date'), qty: tr('Количества по клиенти и продукти', 'Quantities by customer and product') })[s.params.group],
    sub: (s) => `${fmtDate(parseIsoDay(s.params.from))} – ${fmtDate(parseIsoDay(s.params.to))}`,
    download: (s) => {
      const saved = ui.rep;
      ui.rep = { ...s.params };
      try {
        ACTIONS.exportReport();
      } finally {
        ui.rep = saved;
      }
    },
  },
};

function createShare(kind, refId, params = null) {
  const existing = shares().find((s) => s.kind === kind && s.refId === refId && !s.revoked && JSON.stringify(s.params) === JSON.stringify(params));
  if (existing) return existing;
  const s = { token: Math.random().toString(36).slice(2, 10), kind, refId, params, createdAt: Date.now(), by: currentAdmin().name, revoked: false, downloads: 0 };
  shares().push(s);
  audit(bi(`Сподели „${SHARE_KINDS[kind].title(s)}“ с линк`, `Shared “${SHARE_KINDS[kind].title(s)}” with a link`));
  saveState();
  return s;
}
function shareText(s) {
  const k = SHARE_KINDS[s.kind];
  return tr(`${state.company.name}: ${k.title(s)} (${k.type}). Изтеглете файла от линка: ${shareUrl(s.token)}`, `${state.company.name}: ${k.title(s)} (${k.type}). Download the file from the link: ${shareUrl(s.token)}`);
}

/** Opens the share dialog. For an order the admin chooses the delivery note (PDF) or the order (Excel). */
ACTIONS.openShareFile = (d) => {
  if (d.kind === 'order-any') return openModal('shareFile', { orderId: d.id }, { pick: byId(state.orders, d.id).receiptNumber ? 'receipt' : 'order' });
  openModal('shareFile', {}, { token: createShare(d.kind, d.ref, d.kind === 'report' ? { ...repState() } : null).token });
};
MODALS.shareFile = () => {
  let s;
  let picker = '';
  if (ui.modal.orderId) {
    const o = byId(state.orders, ui.modal.orderId);
    const items = [...(o.receiptNumber ? [{ id: 'receipt', label: tr('Стокова разписка (PDF)', 'Delivery note (PDF)') }] : []), { id: 'order', label: tr('Поръчка (Excel)', 'Order (Excel)') }];
    s = createShare(ui.f.pick, o.id);
    picker = `<div class="field mb-3"><label>${tr('Какво споделяте', 'What to share')}</label>${miniSeg(items, ui.f.pick, 'sharePick')}</div>`;
  } else s = shares().find((x) => x.token === ui.f.token);
  const k = SHARE_KINDS[s.kind];
  const text = shareText(s);
  return {
    title: tr('Споделяне на файл', 'Share a file'),
    sub: tr('Който получи линка, може да изтегли файла без вход. Линкът дава достъп само до този файл.', 'Whoever gets the link can download the file without signing in. The link gives access to this file only.'),
    size: 'md',
    body: `${picker}<div class="stack">
      <div class="card pad row" style="gap:12px"><div class="tl-dot ${k.type === 'PDF' ? 'red' : ''}" style="width:40px;height:40px;border-radius:10px">${ic(k.type === 'PDF' ? 'file' : 'chart', 18)}</div><div class="grow"><div class="strong">${esc(k.title(s))}</div><div class="small muted">${esc(k.sub(s))} · ${k.type}</div></div>${btn(tr('Изтегли', 'Download'), { action: 'shareDownload', data: { token: s.token }, icon: 'download', size: 'sm' })}</div>
      ${field(tr('Линк за изтегляне', 'Download link'), `<div class="row"><input class="input" readonly value="${esc(shareUrl(s.token))}">${btn('', { action: 'shareCopyLink', data: { token: s.token }, icon: 'file', title: tr('Копирай линка', 'Copy link') })}</div>`, tr(`Създаден ${fmtDateTime(s.createdAt)} · изтегляния: ${s.downloads}`, `Created ${fmtDateTime(s.createdAt)} · downloads: ${s.downloads}`))}
      <div class="callout amber">${ic('eye', 16)}<div>${tr('За демото: „Отвори линка“ показва страницата, която вижда получателят.', 'For the demo: “Open the link” shows the page the recipient sees.')}</div></div>
    </div>`,
    foot: `${btn(tr('Спри линка', 'Stop the link'), { action: 'shareRevoke', data: { token: s.token }, icon: 'x', variant: 'danger' })}<span class="grow"></span>${btn(tr('Отвори линка', 'Open the link'), { action: 'shareOpenLink', data: { token: s.token }, icon: 'eye' })}<a class="btn btn-primary" href="viber://forward?text=${encodeURIComponent(text)}" data-action="shareViberFile">${ic('message', 16)}<span>${tr('Изпрати по Viber', 'Send via Viber')}</span></a>`,
  };
};
ACTIONS.sharePick = (d) => {
  ui.f.pick = d.id;
  renderModal();
};
ACTIONS.shareCopyLink = async (d) => {
  try {
    await navigator.clipboard.writeText(shareUrl(d.token));
    toast(tr('Линкът е копиран. Поставете го в чата с клиента.', 'Link copied. Paste it into the chat with the client.'));
  } catch {
    toast(tr('Браузърът не позволи копиране.', 'The browser blocked copying.'), 'warn');
  }
};
ACTIONS.shareViberFile = (d, el) => {
  window.location.href = el.getAttribute('href');
  toast(tr('Отваря се Viber с готовото съобщение и линка.', 'Opening Viber with the message and the link.'), 'info');
};
ACTIONS.shareRevoke = (d) => {
  const s = shares().find((x) => x.token === d.token);
  s.revoked = true;
  audit(bi(`Спря линка за „${SHARE_KINDS[s.kind].title(s)}“`, `Stopped the link for “${SHARE_KINDS[s.kind].title(s)}”`));
  closeModal();
  commit();
  toast(tr('Линкът е спрян. Файлът вече не може да се изтегли от него.', 'The link is stopped. The file can no longer be downloaded from it.'), 'info');
};
ACTIONS.shareOpenLink = (d) => {
  closeModal();
  ui.shareBack = location.hash;
  location.hash = `#/s/${d.token}`;
};
ACTIONS.shareDownload = (d) => {
  const s = shares().find((x) => x.token === d.token);
  s.downloads++;
  saveState();
  SHARE_KINDS[s.kind].download(s);
};

/* ---------- Public page that the recipient opens ---------- */
function pageShared(token) {
  const s = shares().find((x) => x.token === token);
  const t = state.theme;
  const back = ui.shareBack ? `<div class="no-print mb-3">${btn(tr('← Обратно в демото', '← Back to the demo'), { href: ui.shareBack, size: 'sm', variant: 'ghost' })}</div>` : '';
  let body;
  if (!s || s.revoked) {
    body = `<div class="card">${emptyState('lock', tr('Линкът не е валиден', 'The link is not valid'), tr('Линкът е спрян или е изтекъл. Свържете се с доставчика.', 'The link was stopped or has expired. Please contact the supplier.'))}</div>`;
  } else {
    const k = SHARE_KINDS[s.kind];
    body = `<div class="card pad row no-print mb-4" style="gap:12px"><div class="tl-dot ${k.type === 'PDF' ? 'red' : ''}" style="width:44px;height:44px;border-radius:12px">${ic(k.type === 'PDF' ? 'file' : 'chart', 20)}</div><div class="grow"><div class="strong" style="font-size:16px">${esc(k.title(s))}</div><div class="small muted">${esc(k.sub(s))} · ${k.type} · ${tr('споделено от', 'shared by')} ${esc(state.company.name)}</div></div>${btn(k.type === 'PDF' ? tr('Изтегли PDF', 'Download PDF') : tr('Изтегли Excel', 'Download Excel'), { action: 'shareDownload', data: { token: s.token }, icon: 'download', variant: 'primary' })}</div>
      ${k.preview ? `<div class="share-preview">${k.preview(s)}</div>` : `<div class="card">${emptyState(k.type === 'PDF' ? 'file' : 'chart', tr('Файлът е готов за изтегляне', 'The file is ready to download'), tr('Натиснете „Изтегли“ горе вдясно.', 'Press “Download” at the top right.'))}</div>`}`;
  }
  return `<div class="portal" style="${portalVars(t)}"><header class="p-header"><div class="p-header-in"><div class="p-logo"><div class="lg">${logoMark(t, 20)}</div><span>${esc(t.shopName)}</span></div><div class="grow"></div><span class="small muted">${tr('Споделен файл', 'Shared file')}</span></div></header>
    <main class="p-content" style="max-width:900px">${back}${body}</main></div>`;
}

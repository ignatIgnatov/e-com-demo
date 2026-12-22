/* Admin: reports by partner / product / date and ordered quantities for a period (Р39), Excel export, print. */

function repState() {
  if (!ui.rep) {
    const now = Date.now();
    ui.rep = { preset: '30', from: isoDay(addDays(now, -29)), to: isoDay(now), status: 'done', group: 'qty', basis: 'delivery', rowsBy: 'partners' };
  }
  return ui.rep;
}
function applyPreset(r, preset) {
  const now = Date.now();
  r.preset = preset;
  if (preset === '30') [r.from, r.to] = [isoDay(addDays(now, -29)), isoDay(now)];
  if (preset === '90') [r.from, r.to] = [isoDay(addDays(now, -89)), isoDay(now)];
  if (preset === 'month') [r.from, r.to] = [isoDay(startOfMonth(now)), isoDay(now)];
  if (preset === 'prev') {
    const ms = startOfMonth(now);
    [r.from, r.to] = [isoDay(startOfMonth(addDays(ms, -1))), isoDay(addDays(ms, -1))];
  }
}

const REP_STATUS = {
  done: { label: () => tr('Потвърдени и изпълнени', 'Confirmed and fulfilled'), ok: (o) => o.status === 'approved' || o.status === 'delivered' },
  delivered: { label: () => tr('Само изпълнени', 'Fulfilled only'), ok: (o) => o.status === 'delivered' },
  all: { label: () => tr('Всички (вкл. нови поръчки)', 'All (incl. new orders)'), ok: (o) => !['rejected', 'draft'].includes(o.status) },
};

/** Ordered quantities (Р39): customers (or orders) × pack sizes, with a summary row in pieces. */
function qtyReportData() {
  const r = repState();
  r.basis ||= 'delivery';
  r.rowsBy ||= 'partners';
  const from = parseIsoDay(r.from);
  const to = addDays(parseIsoDay(r.to), 1);
  const dateOf = (o) => (r.basis === 'created' ? o.createdAt : o.deliveryDate);
  const orders = state.orders.filter((o) => dateOf(o) >= from && dateOf(o) < to && REP_STATUS[r.status].ok(o));
  const used = new Set();
  orders.forEach((o) => o.lines.forEach((l) => used.add(l.variantId)));
  const cols = [];
  state.products.forEach((pr) => pr.variants.forEach((v) => used.has(v.id) && cols.push(v.id)));
  const pname = (id) => byId(state.partners, id).name;
  const add = (q, l) => (q[l.variantId] = roundQty((q[l.variantId] || 0) + l.qty));
  let rows;
  if (r.rowsBy === 'partners') {
    const m = {};
    orders.forEach((o) => {
      const x = (m[o.partnerId] ||= { partnerId: o.partnerId, orders: 0, q: {} });
      x.orders++;
      o.lines.forEach((l) => add(x.q, l));
    });
    rows = Object.values(m).sort((a, b) => pname(a.partnerId).localeCompare(pname(b.partnerId), 'bg'));
  } else {
    rows = orders
      .slice()
      .sort((a, b) => pname(a.partnerId).localeCompare(pname(b.partnerId), 'bg') || dateOf(a) - dateOf(b))
      .map((o) => {
        const q = {};
        o.lines.forEach((l) => add(q, l));
        return { order: o, partnerId: o.partnerId, q };
      });
  }
  const totals = Object.fromEntries(cols.map((c) => [c, roundQty(sum(rows, (x) => x.q[c] || 0))]));
  return { r, orders, rows, cols, totals, dateOf };
}
const colHead = (c) => {
  const { product, variant } = variantInfo(c);
  return { product: L(product.name), pack: product.variants.length > 1 ? L(variant.name) : unitAbbr(variant.unitId) };
};

function qtyReportView() {
  const { r, orders, rows, cols, totals, dateOf } = qtyReportData();
  const byOrders = r.rowsBy !== 'partners';
  const lead = byOrders ? 3 : 2;
  const head = `<thead><tr><th>${tr('Клиент', 'Customer')}</th>${byOrders ? `<th>${tr('Поръчка', 'Order')}</th><th>${r.basis === 'created' ? tr('Дата на поръчка', 'Order date') : tr('Дата на доставка', 'Delivery date')}</th>` : `<th class="right">${tr('Поръчки', 'Orders')}</th>`}${cols
    .map((c) => {
      const h = colHead(c);
      return `<th class="right" style="min-width:86px"><div>${h.product}</div><div class="cell-sub" style="font-weight:400">${h.pack}</div></th>`;
    })
    .join('')}</tr></thead>`;
  const body = rows
    .map((x) => {
      const p = byId(state.partners, x.partnerId);
      const lead_ = byOrders
        ? `<td class="cell-main nowrap">${esc(p.name)}</td><td><a href="#/admin/orders/${x.order.id}">№${x.order.number}</a></td><td class="nowrap">${esc(fmtDate(dateOf(x.order)))}</td>`
        : `<td class="cell-main nowrap">${esc(p.name)}</td><td class="right num">${x.orders}</td>`;
      return `<tr>${lead_}${cols.map((c) => `<td class="right num">${x.q[c] ? esc(num(x.q[c])) : '<span class="muted">·</span>'}</td>`).join('')}</tr>`;
    })
    .join('');
  const foot = `<tfoot><tr><td colspan="${lead}">${tr('Обобщение', 'Summary')} (${tr('брой', 'pieces')})</td>${cols.map((c) => `<td class="right num">${esc(num(totals[c]))}</td>`).join('')}</tr></tfoot>`;
  const kpis = `<div class="grid g-3 mb-4">
      ${kpi('orders', tr('Поръчки', 'Orders'), orders.length)}
      ${kpi('users', tr('Клиенти', 'Customers'), new Set(orders.map((o) => o.partnerId)).size)}
      ${kpi('package', tr('Разфасовки', 'Pack sizes'), cols.length)}
    </div>`;
  const title = tr('Количества по клиенти и продукти', 'Quantities by customer and product');
  const sub = `${esc(fmtDate(parseIsoDay(r.from)))} – ${esc(fmtDate(parseIsoDay(r.to)))} · ${r.basis === 'created' ? tr('по дата на поръчка', 'by order date') : tr('по дата на доставка', 'by delivery date')} · ${esc(REP_STATUS[r.status].label())}`;
  const table = rows.length
    ? card(title, `<div class="table-wrap"><table class="table tight">${head}<tbody>${body}</tbody>${foot}</table></div>`, { sub, flush: true })
    : card(title, emptyState('chart', tr('Няма поръчки за периода', 'No orders for this period')), { sub });
  return `${kpis}${table}`;
}

function reportData() {
  const r = repState();
  const from = parseIsoDay(r.from);
  const to = addDays(parseIsoDay(r.to), 1);
  const orders = state.orders.filter((o) => o.createdAt >= from && o.createdAt < to && REP_STATUS[r.status].ok(o));
  const totalNet = sum(orders, (o) => orderTotals(o).net);
  const kg = sum(orders, (o) => contentSummary(o.lines).kg?.qty || 0);
  let rows = [];
  let mode = r.group;
  if (r.group === 'partner') {
    const m = {};
    orders.forEach((o) => {
      const t = orderTotals(o);
      const x = (m[o.partnerId] ||= { key: o.partnerId, orders: 0, net: 0, vat: 0, gross: 0 });
      x.orders++;
      x.net += t.net;
      x.vat += t.vat;
      x.gross += t.gross;
    });
    rows = Object.values(m).sort((a, b) => b.net - a.net);
  } else if (r.group === 'product') {
    const m = {};
    orders.forEach((o) =>
      o.lines.forEach((l) => {
        const x = (m[l.variantId] ||= { key: l.variantId, orders: 0, qty: 0, net: 0 });
        x.orders++;
        x.qty = roundQty(x.qty + l.qty);
        x.net += lineTotal(l);
      }),
    );
    rows = Object.values(m).sort((a, b) => b.net - a.net);
  } else {
    const byWeek = to - from > 35 * DAY;
    mode = byWeek ? 'week' : 'day';
    const m = {};
    for (let d = byWeek ? startOfWeek(from) : from; d < to; d = addDays(d, byWeek ? 7 : 1)) m[d] = { key: d, orders: 0, net: 0, gross: 0 };
    orders.forEach((o) => {
      const k = byWeek ? startOfWeek(o.createdAt) : startOfDay(o.createdAt);
      const t = orderTotals(o);
      const x = (m[k] ||= { key: k, orders: 0, net: 0, gross: 0 });
      x.orders++;
      x.net += t.net;
      x.gross += t.gross;
    });
    rows = Object.values(m).sort((a, b) => a.key - b.key);
  }
  return { r, orders, rows, mode, totalNet, kg };
}

function pageReports() {
  const { r, orders, rows, mode, totalNet, kg } = r_isQty() ? { r: repState(), orders: [], rows: [], mode: 'qty', totalNet: 0, kg: 0 } : reportData();
  const share = (v) => (totalNet ? `${num((100 * v) / totalNet, 1)}%` : '—');
  let chart;
  let table;
  if (r.group === 'partner') {
    chart = hBars(rows.slice(0, 8).map((x) => ({ label: byId(state.partners, x.key).name, value: x.net, display: money(x.net) })));
    table = `<thead><tr><th>${tr('Партньор', 'Partner')}</th><th>${tr('Ценова група', 'Price group')}</th><th class="right">${tr('Поръчки', 'Orders')}</th><th class="right">${tr('Без ДДС', 'Excl. VAT')}</th><th class="right">${tr('ДДС', 'VAT')}</th><th class="right">${tr('С ДДС', 'Incl. VAT')}</th><th class="right">${tr('Дял', 'Share')}</th></tr></thead><tbody>${rows
      .map((x) => {
        const p = byId(state.partners, x.key);
        return `<tr><td class="cell-main">${esc(p.name)}</td><td>${L(byId(state.priceCategories, p.priceCategoryId)?.name)}</td><td class="right num">${x.orders}</td><td class="right num strong">${money(x.net)}</td><td class="right num">${money(x.vat)}</td><td class="right num">${money(x.gross)}</td><td class="right num">${share(x.net)}</td></tr>`;
      })
      .join('')}</tbody><tfoot><tr><td>${tr('Общо', 'Total')}</td><td></td><td class="right num">${orders.length}</td><td class="right num">${money(totalNet)}</td><td class="right num">${money(sum(rows, (x) => x.vat))}</td><td class="right num">${money(sum(rows, (x) => x.gross))}</td><td class="right">100%</td></tr></tfoot>`;
  } else if (r.group === 'product') {
    chart = hBars(rows.slice(0, 8).map((x) => ({ label: variantName(x.key), value: x.net, display: money(x.net) })));
    table = `<thead><tr><th>${tr('Продукт', 'Product')}</th><th>${tr('Код', 'Code')}</th><th class="right">${tr('Количество', 'Quantity')}</th><th class="right">${tr('Поръчки', 'Orders')}</th><th class="right">${tr('Без ДДС', 'Excl. VAT')}</th><th class="right">${tr('Дял', 'Share')}</th></tr></thead><tbody>${rows
      .map((x) => {
        const { product, variant } = variantInfo(x.key);
        return `<tr><td><div class="row">${thumb(product, 'sm')}<div><div class="cell-main">${L(product.name)}</div><div class="cell-sub">${L(variant.name)}</div></div></div></td><td>${esc(variant.sku)}</td><td class="right num">${esc(qtyU(x.qty, variant.unitId))}</td><td class="right num">${x.orders}</td><td class="right num strong">${money(x.net)}</td><td class="right num">${share(x.net)}</td></tr>`;
      })
      .join('')}</tbody><tfoot><tr><td>${tr('Общо', 'Total')}</td><td></td><td></td><td></td><td class="right num">${money(totalNet)}</td><td class="right">100%</td></tr></tfoot>`;
  } else if (r.group === 'date') {
    chart = barChart(rows.map((x) => ({ label: fmtDateShort(x.key), value: x.net })), { highlightLast: false, height: 240 });
    table = `<thead><tr><th>${mode === 'week' ? tr('Седмица от', 'Week of') : tr('Дата', 'Date')}</th><th class="right">${tr('Поръчки', 'Orders')}</th><th class="right">${tr('Без ДДС', 'Excl. VAT')}</th><th class="right">${tr('С ДДС', 'Incl. VAT')}</th></tr></thead><tbody>${rows
      .filter((x) => x.orders)
      .map((x) => `<tr><td>${esc(mode === 'week' ? fmtDate(x.key) : fmtDateLong(x.key))}</td><td class="right num">${x.orders}</td><td class="right num strong">${money(x.net)}</td><td class="right num">${money(x.gross)}</td></tr>`)
      .join('')}</tbody><tfoot><tr><td>${tr('Общо', 'Total')}</td><td class="right num">${orders.length}</td><td class="right num">${money(totalNet)}</td><td class="right num">${money(sum(rows, (x) => x.gross))}</td></tr></tfoot>`;
  }

  const presets = [
    { id: '30', label: tr('30 дни', '30 days') },
    { id: 'month', label: tr('Този месец', 'This month') },
    { id: 'prev', label: tr('Миналия месец', 'Last month') },
    { id: '90', label: tr('90 дни', '90 days') },
  ];
  return `
    ${pageHead(tr('Справки', 'Reports'), tr('Количества по клиенти и продукти за избран период, продажби по партньори, продукти и дати. Печат, Excel и споделяне.', 'Quantities by customer and product for a chosen period; sales by partner, product and date. Print, Excel and sharing.'), `${btn(tr('Печат', 'Print'), { action: 'printPage', icon: 'printer' })}${btn(tr('Сподели', 'Share'), { action: 'openShareFile', data: { kind: 'report', ref: 'report' }, icon: 'message' })}${btn(tr('Експорт в Excel', 'Export to Excel'), { action: 'exportReport', icon: 'download', variant: 'primary' })}`)}
    <div class="card pad mb-4 no-print"><div class="row wrap" style="gap:14px">
      ${field(tr('Справка', 'Report'), miniSeg([{ id: 'qty', label: tr('Количества по клиенти и продукти', 'Quantities by customer and product') }, { id: 'partner', label: tr('Продажби по партньори', 'Sales by partner') }, { id: 'product', label: tr('Продажби по продукти', 'Sales by product') }, { id: 'date', label: tr('Продажби по дати', 'Sales by date') }], r.group, 'repGroup'))}
      ${field(tr('Период', 'Period'), miniSeg(presets, r.preset, 'repPreset'))}
      ${field(tr('От', 'From'), `<input type="date" class="input" style="width:150px" value="${r.from}" data-bind="ui.rep.from" data-onchange="repCustom">`)}
      ${field(tr('До', 'To'), `<input type="date" class="input" style="width:150px" value="${r.to}" data-bind="ui.rep.to" data-onchange="repCustom">`)}
      ${field(tr('Статус на поръчките', 'Order status'), `<select class="select" style="width:260px" data-bind="ui.rep.status" data-rerender>${Object.entries(REP_STATUS).map(([k, v]) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${esc(v.label())}</option>`).join('')}</select>`)}
      ${r_isQty() ? `${field(tr('Период по', 'Period by'), `<select class="select" style="width:190px" data-bind="ui.rep.basis" data-rerender><option value="delivery" ${r.basis !== 'created' ? 'selected' : ''}>${tr('дата на доставка', 'delivery date')}</option><option value="created" ${r.basis === 'created' ? 'selected' : ''}>${tr('дата на поръчка', 'order date')}</option></select>`)}${field(tr('Редове', 'Rows'), miniSeg([{ id: 'partners', label: tr('По клиенти', 'By customer') }, { id: 'orders', label: tr('По поръчки', 'By order') }], r.rowsBy || 'partners', 'repRows'))}` : ''}
    </div></div>
    ${r_isQty() ? qtyReportView() : `<div class="grid g-4 mb-4">
      ${kpi('euro', tr('Оборот без ДДС', 'Revenue excl. VAT'), money(totalNet))}
      ${kpi('orders', tr('Поръчки', 'Orders'), orders.length)}
      ${kpi('trendUp', tr('Средна поръчка', 'Average order'), money(orders.length ? Math.round(totalNet / orders.length) : 0))}
      ${kpi('scale', tr('Продадени килограми', 'Kilograms sold'), esc(fmtContent(roundQty(kg), 'kg', true)))}
    </div>
    <div class="stack">
      ${card(r.group === 'date' ? (mode === 'week' ? tr('Оборот по седмици', 'Revenue by week') : tr('Оборот по дни', 'Revenue by day')) : r.group === 'partner' ? tr('Топ партньори', 'Top partners') : tr('Топ продукти', 'Top products'), rows.length ? chart : emptyState('chart', tr('Няма данни за периода', 'No data for this period')), { sub: `${esc(fmtDate(parseIsoDay(r.from)))} – ${esc(fmtDate(parseIsoDay(r.to)))} · ${esc(REP_STATUS[r.status].label())}` })}
      <div class="card"><div class="table-wrap"><table class="table">${table}</table></div></div>
    </div>`}`;
}
function r_isQty() {
  return repState().group === 'qty';
}
ACTIONS.repRows = (d) => {
  repState().rowsBy = d.id;
  render();
};
ACTIONS.repGroup = (d) => {
  repState().group = d.id;
  render();
};
ACTIONS.repPreset = (d) => {
  applyPreset(repState(), d.id);
  render();
};
ACTIONS.repCustom = () => {
  repState().preset = 'custom';
  render();
};

ACTIONS.exportReport = () => {
  if (r_isQty()) return exportQtyReport();
  const { r, orders, rows, mode, totalNet } = reportData();
  const title = {
    partner: tr('Продажби по партньори', 'Sales by partner'),
    product: tr('Продажби по продукти', 'Sales by product'),
    date: tr('Продажби по дати', 'Sales by date'),
  }[r.group];
  const meta = `${tr('Период', 'Period')}: ${fmtDate(parseIsoDay(r.from))} – ${fmtDate(parseIsoDay(r.to))} · ${tr('Статус', 'Status')}: ${REP_STATUS[r.status].label()}`;
  const H = (s) => ({ v: s, s: 1 });
  const M = (c) => ({ v: c / 100, s: 2 });
  const P = (v) => ({ v: totalNet ? v / totalNet : 0, s: 7 });
  let head;
  let body;
  let foot;
  let widths;
  if (r.group === 'partner') {
    head = [tr('Партньор', 'Partner'), tr('ЕИК', 'UIC'), tr('Ценова група', 'Price group'), tr('Поръчки', 'Orders'), tr('Без ДДС', 'Excl. VAT'), tr('ДДС', 'VAT'), tr('С ДДС', 'Incl. VAT'), tr('Дял', 'Share')].map(H);
    body = rows.map((x) => {
      const p = byId(state.partners, x.key);
      return [p.name, p.eik, loc(byId(state.priceCategories, p.priceCategoryId)?.name), x.orders, M(x.net), M(x.vat), M(x.gross), P(x.net)];
    });
    foot = [{ v: tr('Общо', 'Total'), s: 6 }, '', '', { v: orders.length, s: 6 }, { v: totalNet / 100, s: 4 }, { v: sum(rows, (x) => x.vat) / 100, s: 4 }, { v: sum(rows, (x) => x.gross) / 100, s: 4 }];
    widths = [42, 13, 22, 10, 14, 12, 14, 9];
  } else if (r.group === 'product') {
    head = [tr('Продукт', 'Product'), tr('Разфасовка', 'Pack size'), tr('Код', 'Code'), tr('Количество', 'Quantity'), tr('Мярка', 'Unit'), tr('Поръчки', 'Orders'), tr('Без ДДС', 'Excl. VAT'), tr('Дял', 'Share')].map(H);
    body = rows.map((x) => {
      const { product, variant } = variantInfo(x.key);
      return [loc(product.name), loc(variant.name), variant.sku, x.qty, unitAbbr(variant.unitId), x.orders, M(x.net), P(x.net)];
    });
    foot = [{ v: tr('Общо', 'Total'), s: 6 }, '', '', '', '', '', { v: totalNet / 100, s: 4 }];
    widths = [30, 26, 12, 12, 8, 10, 14, 9];
  } else {
    head = [mode === 'week' ? tr('Седмица от', 'Week of') : tr('Дата', 'Date'), tr('Поръчки', 'Orders'), tr('Без ДДС', 'Excl. VAT'), tr('С ДДС', 'Incl. VAT')].map(H);
    body = rows.filter((x) => x.orders).map((x) => [fmtDate(x.key), x.orders, M(x.net), M(x.gross)]);
    foot = [{ v: tr('Общо', 'Total'), s: 6 }, { v: orders.length, s: 6 }, { v: totalNet / 100, s: 4 }, { v: sum(rows, (x) => x.gross) / 100, s: 4 }];
    widths = [18, 10, 14, 14];
  }
  const sheetRows = [[{ v: `${state.company.name} — ${title}`, s: 5 }], [meta], [], head, ...body, foot];
  const slug = { partner: tr('po-partnyori', 'by-partner'), product: tr('po-produkti', 'by-product'), date: tr('po-dati', 'by-date') }[r.group];
  XLSX.download(`${tr('spravka', 'report')}-${slug}-${r.from}_${r.to}.xlsx`, title, sheetRows, widths);
  toast(tr('Справката е изтеглена като Excel файл.', 'The report was downloaded as an Excel file.'));
};

/** Excel for the ordered-quantities report (Р39). */
function exportQtyReport() {
  const { r, rows, cols, totals, dateOf } = qtyReportData();
  const byOrders = r.rowsBy !== 'partners';
  const H = (s) => ({ v: s, s: 1 });
  const title = tr('Количества по клиенти и продукти', 'Quantities by customer and product');
  const meta = `${tr('Период', 'Period')} (${r.basis === 'created' ? tr('дата на поръчка', 'order date') : tr('дата на доставка', 'delivery date')}): ${fmtDate(parseIsoDay(r.from))} – ${fmtDate(parseIsoDay(r.to))} · ${tr('Статус', 'Status')}: ${REP_STATUS[r.status].label()}`;
  const lead = byOrders ? [tr('Клиент', 'Customer'), tr('Поръчка', 'Order'), tr('Дата', 'Date')] : [tr('Клиент', 'Customer'), tr('Поръчки', 'Orders')];
  const head = [...lead, ...cols.map((c) => { const h = colHead(c); return `${stripTags(h.product)} — ${stripTags(h.pack)}`; })].map(H);
  const body = rows.map((x) => {
    const p = byId(state.partners, x.partnerId);
    const l = byOrders ? [p.name, x.order.number, fmtDate(dateOf(x.order))] : [p.name, x.orders];
    return [...l, ...cols.map((c) => x.q[c] || '')];
  });
  const pad = byOrders ? ['', ''] : [''];
  const foot = [{ v: `${tr('Обобщение', 'Summary')} (${tr('брой', 'pieces')})`, s: 6 }, ...pad, ...cols.map((c) => ({ v: totals[c], s: 6 }))];
  const widths = [...(byOrders ? [36, 10, 12] : [36, 10]), ...cols.map(() => 16)];
  XLSX.download(`${tr('poracheni-kolichestva', 'ordered-quantities')}-${r.from}_${r.to}.xlsx`, title, [[{ v: `${state.company.name} — ${title}`, s: 5 }], [meta], [], head, ...body, foot], widths);
  toast(tr('Справката е изтеглена като Excel файл.', 'The report was downloaded as an Excel file.'));
}
const stripTags = (h) => String(h).replace(/<[^>]*>/g, '');

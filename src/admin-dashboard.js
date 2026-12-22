/* Admin: dashboard (табло). */

const revenueOrders = () => state.orders.filter((o) => o.status === 'approved' || o.status === 'delivered');

function kpi(icon, label, value, sub = '', { tone = '', href, deltaCls = '' } = {}) {
  const inner = `<div class="card kpi"><div class="ico ${tone}">${ic(icon, 20)}</div><div class="grow"><div class="lbl">${esc(label)}</div><div class="val num">${value}</div>${
    sub ? `<div class="delta ${deltaCls}">${sub}</div>` : ''
  }</div></div>`;
  return href ? `<a class="kpi-link" href="${href}">${inner}</a>` : inner;
}

function deltaText(cur, prev, label) {
  if (!prev) return { text: '', cls: '' };
  const d = Math.round(((cur - prev) / prev) * 100);
  const sign = d > 0 ? '+' : d < 0 ? '−' : '±';
  return { text: `${sign}${Math.abs(d)}% ${label}`, cls: d > 0 ? 'up' : d < 0 ? 'down' : '' };
}

function pageDashboard() {
  const now = Date.now();
  const today = startOfDay(now);
  const admin = currentAdmin();
  const pending = state.orders.filter((o) => o.status === 'pending').sort((a, b) => b.createdAt - a.createdAt);
  const regs = state.partners.filter((p) => p.status === 'pending');
  const rev = revenueOrders();

  const wk = startOfWeek(now);
  const ordersThisWeek = state.orders.filter((o) => o.createdAt >= wk && o.status !== 'rejected').length;
  const ordersLastWeekSamePeriod = state.orders.filter((o) => o.createdAt >= addDays(wk, -7) && o.createdAt < now - 7 * DAY && o.status !== 'rejected').length;
  const ms = startOfMonth(now);
  const prevMs = startOfMonth(addDays(ms, -1));
  const elapsed = now - ms;
  const revMonth = sum(rev.filter((o) => o.createdAt >= ms), (o) => orderTotals(o).net);
  const revPrev = sum(rev.filter((o) => o.createdAt >= prevMs && o.createdAt < prevMs + elapsed), (o) => orderTotals(o).net);
  const dRev = deltaText(revMonth, revPrev, tr('спрямо същия период миналия месец', 'vs the same period last month'));
  const dOrd = { text: tr(`миналата седмица по това време: ${ordersLastWeekSamePeriod}`, `same time last week: ${ordersLastWeekSamePeriod}`), cls: '' };
  const activePartners = state.partners.filter((p) => p.status === 'active').length;

  // Revenue per week, last 10 weeks.
  const weeks = [];
  for (let i = 9; i >= 0; i--) {
    const from = addDays(wk, -7 * i);
    const to = addDays(from, 7);
    weeks.push({ label: fmtDateShort(from), value: sum(rev.filter((o) => o.createdAt >= from && o.createdAt < to), (o) => orderTotals(o).net) });
  }

  // Upcoming deliveries.
  const upcoming = state.orders.filter((o) => o.status === 'approved' && o.deliveryDate >= today).sort((a, b) => a.deliveryDate - b.deliveryDate);
  const byDay = {};
  upcoming.forEach((o) => (byDay[o.deliveryDate] ||= []).push(o));
  const dayKeys = Object.keys(byDay).map(Number).slice(0, 5);

  // Top products this month.
  const prod = {};
  rev.filter((o) => o.createdAt >= ms).forEach((o) =>
    o.lines.forEach((l) => {
      const { product } = variantInfo(l.variantId);
      prod[product.id] = (prod[product.id] || 0) + lineTotal(l);
    }),
  );
  const top = Object.entries(prod)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, v]) => ({ label: loc(byId(state.products, id).name), value: v, display: money(v) }));

  const pendingList = pending.length
    ? pending
        .map((o) => {
          const p = byId(state.partners, o.partnerId);
          return `<div class="list-item click" data-action="go" data-href="#/admin/orders/${o.id}">
            <div class="avatar">${esc(initials(p.name))}</div>
            <div class="grow"><div class="cell-main ellipsis">№${o.number} · ${esc(p.name)}</div><div class="cell-sub">${esc(timeAgo(o.createdAt))} · ${o.lines.length} ${tr('продукта', 'items')} · ${tr('доставка', 'delivery')} ${esc(fmtDateShort(o.deliveryDate))}</div></div>
            <div class="num strong">${money(orderTotals(o).gross)}</div>
            ${btn(tr('Преглед', 'Review'), { size: 'sm', variant: 'soft', href: `#/admin/orders/${o.id}` })}
          </div>`;
        })
        .join('')
    : emptyState('checkCircle', tr('Няма нови поръчки', 'No new orders'), tr('Всички поръчки са обработени.', 'All orders are processed.'));

  const deliveries = dayKeys.length
    ? dayKeys
        .map(
          (d) => `<div class="list-item">
            <div class="tl-dot slate">${ic('truck', 14)}</div>
            <div class="grow"><div class="cell-main">${esc(fmtDateLong(d))}</div><div class="cell-sub ellipsis">${esc(byDay[d].map((o) => byId(state.partners, o.partnerId).name).join(', '))}</div></div>
            <span class="badge b-slate">${byDay[d].length}</span>
          </div>`,
        )
        .join('')
    : emptyState('truck', tr('Няма предстоящи доставки', 'No upcoming deliveries'));

  const regCard = regs.length
    ? card(
        tr('Нови регистрации', 'New registrations'),
        regs
          .map(
            (p) => `<div class="row between mb-2"><div class="grow"><div class="cell-main ellipsis">${esc(p.name)}</div><div class="cell-sub">${esc(p.contact)} · ${esc(timeAgo(p.createdAt))}</div></div>${badge(tr('Чака одобрение', 'Pending'), 'amber')}</div>`,
          )
          .join(''),
        { actions: btn(tr('Прегледай', 'Review'), { size: 'sm', variant: 'soft', href: '#/admin/partners/pending' }) },
      )
    : '';

  return `
    ${pageHead(`${greeting()}, ${admin.name.split(' ')[0]}`, esc(fmtDateLong(now)) + ' · ' + tr('ето какво се случва днес', "here is what's happening today"), btn(tr('Нова поръчка', 'New order'), { action: 'openNewOrder', icon: 'plus', variant: 'primary' }))}
    <div class="grid g-4 mb-4">
      ${kpi('clock', tr('Нови поръчки', 'New orders'), pending.length, pending.length ? tr('Натиснете, за да ги прегледате', 'Click to review') : tr('Всичко е обработено', 'All done'), { tone: pending.length ? 'amber' : '', href: '#/admin/orders?status=pending' })}
      ${kpi('orders', tr('Поръчки тази седмица', 'Orders this week'), ordersThisWeek, dOrd.text, { deltaCls: dOrd.cls })}
      ${kpi('euro', tr('Оборот този месец (без ДДС)', 'Revenue this month (excl. VAT)'), money(revMonth), dRev.text, { deltaCls: dRev.cls })}
      ${kpi('users', tr('Активни партньори', 'Active partners'), activePartners, regs.length ? tr(`+${regs.length} чакат одобрение`, `+${regs.length} awaiting approval`) : '', { href: '#/admin/partners' })}
    </div>
    ${dashboardOrderNotesCard()}
    <div class="grid g-main-wide">
      <div class="stack">
        ${card(tr('Оборот по седмици', 'Revenue by week'), barChart(weeks), { sub: tr('Потвърдени и изпълнени поръчки, без ДДС', 'Confirmed and fulfilled orders, excl. VAT'), actions: btn(tr('Справки', 'Reports'), { size: 'sm', variant: 'ghost', icon: 'chart', href: '#/admin/reports' }) })}
        ${card(tr('Нови поръчки', 'New orders'), pendingList, { flush: true, sub: tr('Новите поръчки чакат да ги потвърдите. Партньорът получава имейл при всяка смяна на статуса.', 'New orders wait for your confirmation. The partner gets an email on every status change.'), actions: btn(tr('Всички поръчки', 'All orders'), { size: 'sm', variant: 'ghost', href: '#/admin/orders' }) })}
      </div>
      <div class="stack">
        ${regCard}
        ${card(tr('Предстоящи доставки', 'Upcoming deliveries'), deliveries, { flush: true })}
        ${card(tr('Топ продукти този месец', 'Top products this month'), top.length ? hBars(top) : emptyState('package', tr('Още няма продажби този месец', 'No sales this month yet')))}
      </div>
    </div>`;
}

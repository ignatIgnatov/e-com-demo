/* Partner portal: quick order (all products in one table, prices with VAT, live totals, autosaved draft, stock,
   pack content, promotions, a minimum order; the product name opens its page in a new tab, the thumbnail a bigger
   image) and order history. Product notes are internal (Р43): the partner does not see them. The partner cannot change or cancel a submitted order (Р28)
   and gets notifications by email and in the app (Р36). */

const draftOf = (p) => (state.drafts[p.id] ||= { lines: {}, note: '', savedAt: null, itemNotes: {} });

function partnerStatusBadge(s) {
  return statusBadge(s);
}

function portalShell(content, route) {
  const t = state.theme;
  const logged = isLoggedIn();
  // Р21/Р46: Bulgarian only unless the languages module is enabled.
  const lang = langOn() ? miniSeg([{ id: 'bg', label: 'BG' }, { id: 'en', label: 'EN' }], state.lang, 'setLang') : '';
  let nav;
  let right;
  if (logged) {
    const p = currentPartner();
    const draftCount = Object.values(draftOf(p).lines).filter((q) => q > 0).length;
    nav = `<a href="#/partner/home" class="${route === 'home' ? 'on' : ''}">${ic('package', 16)}${tr('Каталог', 'Catalogue')}</a>
        <a href="#/partner/order" class="${route === 'order' ? 'on' : ''}">${ic('cart', 16)}${tr('Бърза поръчка', 'Quick order')}${draftCount ? ` <span class="badge b-green">${draftCount}</span>` : ''}</a>
        <a href="#/partner/orders" class="${route === 'orders' ? 'on' : ''}">${ic('history', 16)}${tr('Моите поръчки', 'My orders')}</a>`;
    right = `${lang}${partnerBell(p)}<div class="user-chip"><div class="avatar" style="background:var(--brand-soft);color:var(--brand-ink)">${esc(initials(p.name))}</div><div class="who"><div class="strong ellipsis" style="max-width:220px">${esc(p.name)}</div><div class="role">${esc(p.contact)}</div></div></div>${btn('', { action: 'siteLogout', icon: 'logout', variant: 'ghost', size: 'sm', title: tr('Изход', 'Sign out') })}`;
  } else {
    // Without an account there is only the sign-in screen.
    nav = '';
    right = lang;
  }
  return `<div class="portal" style="${portalVars(t)}">
    <header class="p-header"><div class="p-header-in">
      <a class="p-logo" href="#/partner/home" style="text-decoration:none"><div class="lg">${logoMark(t, 20)}</div><span>${esc(t.shopName)}</span></a>
      <nav class="p-nav">${nav}</nav>
      <div class="grow"></div>
      ${right}
    </div></header>
    <main class="p-content">${content}</main>
  </div>`;
}

/** Quantity-discount hint by the product's total content in the order ("2 kg more for −3%"). */
function qoHint(pr, basis) {
  if (!pr.rule) return '';
  const u = pr.ruleUnit;
  const parts = [];
  if (pr.tier) parts.push(`<div class="qd-hint got">${ic('checkCircle', 13)} ${tr(`Получавате −${num(pr.tier.percent, 2)}% (над ${qtyU(pr.tier.qty, u)} от продукта)`, `You get −${num(pr.tier.percent, 2)}% (over ${qtyU(pr.tier.qty, u)} of the product)`)}</div>`);
  if (pr.next) {
    if (basis > 0) {
      const left = roundQty(pr.next.qty - basis);
      const prev = pr.tier ? pr.tier.qty : 0;
      const progress = clamp(((basis - prev) / (pr.next.qty - prev)) * 100, 3, 100);
      parts.push(`<div class="qd-hint">${ic('scale', 13)} ${tr(`Още <b>${esc(qtyU(left, u))}</b> от продукта до −${num(pr.next.percent, 2)}%`, `<b>${esc(qtyU(left, u))}</b> more of the product for −${num(pr.next.percent, 2)}%`)}</div><div class="qd-progress"><div style="width:${progress.toFixed(0)}%"></div></div>`);
    } else {
      parts.push(`<div class="qd-hint">${ic('scale', 13)} ${tr(`От ${esc(qtyU(pr.next.qty, u))} от продукта — допълнително −${num(pr.next.percent, 2)}%`, `From ${esc(qtyU(pr.next.qty, u))} of the product — extra −${num(pr.next.percent, 2)}%`)}</div>`);
    }
  }
  return parts.join('');
}

function draftLinesRaw(p) {
  return Object.entries(draftOf(p).lines)
    .filter(([vid, q]) => q > 0 && variantInfo(vid).variant)
    .map(([variantId, qty]) => ({ variantId, qty }));
}
function quickOrderLines(p) {
  const raw = draftLinesRaw(p);
  return raw.map((l) => ({ ...l, unit: computePrice(l.variantId, p.priceCategoryId, productBasis(raw, variantInfo(l.variantId).product.id)).unit }));
}

function pageQuickOrder() {
  const p = currentPartner();
  const d = draftOf(p);
  const now = Date.now();
  const f = ui.qo;
  const q = f.q.trim().toLowerCase();
  const nextDelivery = calcDelivery(p, now);
  const freq = {};
  state.orders.filter((o) => o.partnerId === p.id).forEach((o) => o.lines.forEach((l) => (freq[l.variantId] = (freq[l.variantId] || 0) + 1)));
  const lastOrder = state.orders.filter((o) => o.partnerId === p.id && ['pending', 'approved', 'delivered'].includes(o.status)).sort((a, b) => b.createdAt - a.createdAt)[0];
  const raw = draftLinesRaw(p);

  const matchProduct = (pr) => !q || `${pr.name.bg} ${pr.name.en} ${pr.variants.map((v) => `${v.name.bg} ${v.name.en} ${v.sku}`).join(' ')}`.toLowerCase().includes(q);
  const packOptions = (pr, current, taken) =>
    pr.variants
      .map((x) => {
        const disabled = (taken.has(x.id) && x.id !== current) || !inStock(x);
        return `<option value="${x.id}" ${x.id === current ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(loc(x.name))}${!inStock(x) ? ` (${esc(tr('неналичен', 'not available'))})` : ''}</option>`;
      })
      .join('');

  /** One row per product with a "Pack size" field (Р20); another pack of the same product adds a row. */
  const productRows = (pr) => {
    const used = pr.variants.filter((v) => (d.lines[v.id] || 0) > 0 || f.raw[v.id] !== undefined);
    const taken = new Set(used.map((v) => v.id));
    const rows = used.map((v) => ({ v, used: true }));
    const free = pr.variants.filter((v) => !taken.has(v.id));
    if (free.length && (!used.length || f.adding[pr.id])) {
      let sel = byId(free, f.sel[pr.id]);
      if (!sel || !inStock(sel)) sel = free.find((v) => inStock(v)) || free[0];
      rows.push({ v: sel, used: false });
    }
    const basis = productBasis(raw, pr.id);
    const canAdd = used.length && !f.adding[pr.id] && free.some((v) => inStock(v));
    return rows
      .map(({ v, used: isUsed }, idx) => {
        const qty = d.lines[v.id] || 0;
        const rawText = f.raw[v.id];
        const price = computePrice(v.id, p.priceCategoryId, basis);
        const u = unitAbbr(v.unitId);
        const invalid = qty > 0 && qty < v.min;
        const out = !inStock(v);
        const over = tracksStock(v) && qty > v.stock;
        const ct = contentTotal(v, qty);
        const first = idx === 0;
        const productCell = first
          ? `<td rowspan="${rows.length}"><div class="row">${zoomThumb(pr)}<div class="grow"><a class="cell-main plink" href="${productHref(pr)}" target="_blank" rel="noopener" title="${esc(tr('Детайли за продукта в нов раздел', 'Product details in a new tab'))}">${L(pr.name)}${ic('external', 12)}</a>${price.promo ? `<div class="mt-1">${promoBadge(price.promo)}</div>` : ''}${
              canAdd ? `<button type="button" class="link-btn small mt-2" data-action="qoAddPack" data-id="${pr.id}">${ic('plus', 13)} ${tr('друга разфасовка', 'another pack size')}</button>` : ''
            }</div></div></td>`
          : '';
        const packCell =
          pr.variants.length > 1
            ? `<select class="select sm" style="width:150px" data-onchange="qoPack" data-product="${pr.id}" data-from="${v.id}" data-used="${isUsed ? 1 : 0}" aria-label="${esc(tr('Разфасовка', 'Pack size'))}">${packOptions(pr, v.id, taken)}</select>`
            : `<span>${L(v.name)}</span>`;
        return `<tr class="${qty > 0 ? 'has-qty' : ''}">
          ${productCell}
          <td>${packCell}<div class="tiny muted mt-1">${esc(v.sku)}${state.modules.minQuantity ? ` · ${tr('мин.', 'min')} ${esc(qtyU(v.min, v.unitId))}${v.step !== v.min ? `, ${tr('стъпка', 'step')} ${esc(num(v.step))}` : ''}` : ''}</div>${stockBadge(v) ? `<div class="mt-1">${stockBadge(v)}</div>` : ''}</td>
          <td class="right nowrap"><div class="strong num">${money(withVat(price.unit))} <span class="muted small" style="font-weight:400">/ ${esc(u)}</span></div>${basisNote(price, true) ? `<div class="tiny muted">${esc(basisNote(price, true))}</div>` : ''}${price.tier || price.promo ? `<div class="strike small num">${money(withVat(price.listUnit))}</div>` : ''}</td>
          <td>${
            out
              ? `<span class="muted small">${tr('Неналичен в момента', 'Not available at the moment')}</span>`
              : `<div class="row"><div class="stepper ${invalid || over ? 'invalid' : ''}">
              <button type="button" data-action="qoStep" data-id="${v.id}" data-dir="-1" aria-label="−">${ic('minus', 14)}</button>
              <input value="${esc(rawText ?? (qty ? num(qty) : ''))}" placeholder="0" inputmode="decimal" data-oninput="qoInput" data-onchange="qoCommit" data-id="${v.id}" data-fk="qo-${v.id}" aria-label="${esc(tr('Количество', 'Quantity'))}">
              <button type="button" data-action="qoStep" data-id="${v.id}" data-dir="1" aria-label="+">${ic('plus', 14)}</button>
            </div><span class="muted small">${esc(u)}${ct && qty ? ` ${esc(fmtContent(ct.qty, ct.unitId, ct.approx))}` : ''}</span></div>
            ${invalid ? `<div class="err mt-1">${tr('Минимум', 'Minimum')} ${esc(qtyU(v.min, v.unitId))}</div>` : over ? `<div class="err mt-1">${tr('Налични', 'In stock')}: ${esc(qtyU(v.stock, v.unitId))}</div>` : first ? qoHint(price, basis) : ''}`
          }</td>
          <td class="right num strong">${qty && !out ? money(withVat(Math.round(price.unit * qty))) : '<span class="muted">—</span>'}</td>
        </tr>`;
      })
      .join('');
  };

  let body = '';
  const products = state.products.filter((pr) => pr.active && matchProduct(pr));
  if (f.cat === 'mine') {
    const score = (pr) => sum(pr.variants, (v) => freq[v.id] || 0);
    const mine = products.filter((pr) => score(pr) > 0).sort((a, b) => score(b) - score(a));
    body = mine.length ? `<tr class="cat-row"><td colspan="5">${tr('Най-често поръчвани от вас', 'Your most ordered')}</td></tr>${mine.map(productRows).join('')}` : '';
  } else {
    for (const c of state.categories) {
      if (f.cat !== 'all' && f.cat !== c.id) continue;
      const rows = products.filter((pr) => pr.categoryId === c.id).map(productRows);
      if (rows.length) body += `<tr class="cat-row"><td colspan="5">${L(c.name)}</td></tr>${rows.join('')}`;
    }
  }

  const lines = quickOrderLines(p);
  const t = totals(lines);
  const weight = contentSummaryText(lines);
  const minOrder = minOrderOf(p);
  const gap = minOrderGap(p, t.gross);
  const hasInvalid = lines.some((l) => {
    const { variant } = variantInfo(l.variantId);
    return l.qty < variant.min || !inStock(variant) || (tracksStock(variant) && l.qty > variant.stock);
  });

  const chips = [{ id: 'all', name: bi('Всички', 'All') }, ...(Object.keys(freq).length ? [{ id: 'mine', name: bi('Моите продукти', 'My products') }] : []), ...state.categories]
    .map((c) => `<button type="button" class="chip ${f.cat === c.id ? 'on' : ''}" data-action="qoCat" data-id="${c.id}">${c.id === 'mine' ? ic('star', 13) : ''}${L(c.name)}</button>`)
    .join('');

  const summary = `<div class="card sticky-side">
    <div class="card-head"><h2>${tr('Вашата поръчка', 'Your order')}</h2><span class="muted small">${lines.length} ${tr('продукта', 'items')}</span></div>
    <div class="card-body stack">
      ${
        lines.length
          ? `<div class="summary-lines">${lines
              .map((l) => {
                const { product, variant } = variantInfo(l.variantId);
                return `<div class="sl"><span class="ellipsis">${L(product.name)}${product.variants.length > 1 ? ` ${L(variant.name)}` : ''} <span class="muted">· ${esc(qtyWithContent(l.variantId, l.qty))}</span></span><span class="num">${money(withVat(lineTotal(l)))}</span></div>`;
              })
              .join('')}</div>`
          : `<div class="muted small">${tr('Попълнете количества в таблицата. Сумата се изчислява веднага.', 'Enter quantities in the table. The total updates instantly.')}</div>`
      }
      <div class="totals" style="border-top:1px solid var(--border);padding-top:10px">
        ${weight ? `<div class="line"><span class="muted">${tr('Общо количество', 'Total quantity')}</span><span class="num">${esc(weight)}</span></div>` : ''}
        <div class="line grand"><span>${tr('Общо с ДДС', 'Total incl. VAT')}</span><span class="num">${money(t.gross)}</span></div>
        <div class="line small"><span class="muted">${tr('в т.ч. ДДС', 'incl. VAT')} ${state.vatRate}%</span><span class="num muted">${money(t.vat)}</span></div>
      </div>
      ${minOrderBox(minOrder, gap, t.gross)}
      <div class="delivery-strip">${ic('truck', 16)}<div><div class="small muted">${tr('Очаквана доставка', 'Expected delivery')}</div><div class="strong">${esc(fmtDateLong(nextDelivery))}</div></div></div>
      <textarea class="textarea" style="min-height:60px" placeholder="${esc(tr('Бележка към доставчика (по желание)', 'Note to the supplier (optional)'))}" data-oninput="qoNote">${esc(d.note)}</textarea>
      <button type="button" class="btn btn-primary btn-lg btn-block" data-action="qoReview" ${!lines.length || hasInvalid || gap > 0 ? 'disabled' : ''}>${ic('arrowRight', 18)}<span>${tr('Изпрати поръчката', 'Send order')}</span></button>
      <div class="row between">
        <div class="save-ind">${d.savedAt && lines.length ? `${ic('checkCircle', 13)} ${tr('Черновата е запазена автоматично', 'Draft saved automatically')} · ${esc(fmtTime(d.savedAt))}` : `${ic('save', 13)} ${tr('Черновата се запазва автоматично', 'The draft is saved automatically')}`}</div>
        ${lines.length ? `<button type="button" class="link-btn muted small" data-action="qoClear">${tr('Изчисти', 'Clear')}</button>` : ''}
      </div>
      <div class="hint">${tr('След изпращане поръчката не може да се променя. При нужда се свържете с нас.', 'Once sent, the order cannot be changed. Contact us if needed.')}</div>
    </div></div>`;

  const content = `
    <div class="p-hero"><div><h1>${tr('Бърза поръчка', 'Quick order')}</h1><div class="subtitle">${tr('Всички продукти на една страница — попълнете количествата и изпратете. Цените са с ДДС.', 'All products on one page — enter quantities and send. Prices include VAT.')}</div></div>
      ${lastOrder ? btn(tr('Повтори поръчка…', 'Repeat an order…'), { action: 'openRepeat', icon: 'repeat' }) : ''}</div>
    <div class="row wrap mb-3" style="gap:10px">
      <div class="delivery-strip">${ic('truck', 16)}<span>${tr('Следваща доставка', 'Next delivery')}: <b>${esc(fmtDateLong(nextDelivery))}</b> · ${tr(`поръчки до ${state.notify.cutoff} ч. предния ден`, `order by ${state.notify.cutoff} the day before`)}</span></div>
      ${minOrder ? `<div class="delivery-strip">${ic('cart', 16)}<span>${tr('Минимална поръчка', 'Minimum order')}: <b>${money(minOrder)}</b> ${tr('с ДДС', 'incl. VAT')}</span></div>` : ''}
    </div>
    ${repeatNoticeBox()}
    ${state.modules.promoCarouselQuickOrder !== false ? promoCarousel(p, { compact: true }) : ''}
    <div class="grid g-main-wide">
      <div class="stack">
        <div class="row wrap" style="gap:10px">
          <div class="input-group" style="width:280px">${ic('search', 16)}<input class="input" placeholder="${esc(tr('Търсене на продукт или код…', 'Search product or code…'))}" value="${esc(f.q)}" data-bind="ui.qo.q" data-rerender data-fk="qo-q"></div>
          <div class="row wrap">${chips}</div>
        </div>
        <div class="card"><div class="table-wrap"><table class="table qo-table">
          <thead><tr><th>${tr('Продукт', 'Product')}</th><th>${tr('Разфасовка', 'Pack size')}</th><th class="right">${tr('Цена с ДДС', 'Price incl. VAT')}</th><th>${tr('Количество', 'Quantity')}</th><th class="right">${tr('Сума', 'Amount')}</th></tr></thead>
          <tbody>${body || `<tr><td colspan="5">${emptyState('search', tr('Няма намерени продукти', 'No products found'))}</td></tr>`}</tbody>
        </table></div></div>
      </div>
      ${summary}
    </div>`;
  return portalShell(content, 'order');
}

/**
 * The minimum order: how much is missing, with a progress bar (the send button waits for it). It comes from the
 * partner's price group, but the partner never sees that groups exist — only the amount.
 */
function minOrderBox(minOrder, gap, gross) {
  if (!minOrder) return '';
  if (!gap) return `<div class="min-order ok">${ic('checkCircle', 15)}<span>${tr(`Минималната поръчка от ${money(minOrder)} е достигната.`, `The minimum order of ${money(minOrder)} is reached.`)}</span></div>`;
  const pct = clamp((gross / minOrder) * 100, 2, 100);
  return `<div class="min-order"><div class="row" style="gap:8px">${ic('alert', 15)}<span>${tr(`Минимална поръчка ${money(minOrder)} с ДДС — добавете още <b>${money(gap)}</b>.`, `Minimum order ${money(minOrder)} incl. VAT — add <b>${money(gap)}</b> more.`)}</span></div><div class="qd-progress"><div style="width:${pct.toFixed(0)}%"></div></div></div>`;
}

function setDraftQty(p, vid, q) {
  const d = draftOf(p);
  if (q > 0) {
    d.lines[vid] = roundQty(q);
    const { product } = variantInfo(vid);
    if (product) ui.qo.adding[product.id] = false;
  } else delete d.lines[vid];
  d.savedAt = Date.now();
}
/** Adjusts a quantity to a pack's minimum, step and stock. */
function fitQty(variant, q) {
  if (q <= 0) return 0;
  let x = q < variant.min ? variant.min : roundQty(variant.min + Math.ceil(roundQty((q - variant.min) / variant.step) - 1e-9) * variant.step);
  if (tracksStock(variant) && x > variant.stock) x = variant.stock >= variant.min ? roundQty(variant.min + Math.floor(roundQty((variant.stock - variant.min) / variant.step)) * variant.step) : 0;
  return x;
}
ACTIONS.qoPack = (dd, el) => {
  const p = currentPartner();
  const d = draftOf(p);
  const to = el.value;
  ui.qo.sel[dd.product] = to;
  if (dd.used === '1') {
    const q = d.lines[dd.from] || parseQty(ui.qo.raw[dd.from]);
    delete d.lines[dd.from];
    delete ui.qo.raw[dd.from];
    const moved = fitQty(variantInfo(to).variant, q);
    if (moved > 0) setDraftQty(p, to, moved);
    d.savedAt = Date.now();
  }
  commit();
};
ACTIONS.qoAddPack = (dd) => {
  ui.qo.adding[dd.id] = true;
  ui.qo.sel[dd.id] = null;
  render();
};
ACTIONS.qoInput = (dd, el) => {
  const p = currentPartner();
  ui.qo.raw[dd.id] = el.value;
  setDraftQty(p, dd.id, parseQty(el.value));
  saveState();
  render();
};
ACTIONS.qoCommit = (dd, el) => {
  const p = currentPartner();
  const { variant } = variantInfo(dd.id);
  const typed = parseQty(el.value);
  delete ui.qo.raw[dd.id];
  if (typed <= 0) {
    setDraftQty(p, dd.id, 0);
    return commit();
  }
  let q = typed;
  if (!unitOf(variant.unitId).fractional) q = Math.round(q);
  if (q < variant.min) q = variant.min;
  else q = roundQty(variant.min + Math.ceil(roundQty((q - variant.min) / variant.step) - 1e-9) * variant.step);
  setDraftQty(p, dd.id, q);
  if (q !== typed) toast(state.modules.minQuantity ? tr(`Количеството е закръглено до ${qtyU(q, variant.unitId)} (мин. ${qtyU(variant.min, variant.unitId)}, стъпка ${num(variant.step)}).`, `Quantity adjusted to ${qtyU(q, variant.unitId)} (min ${qtyU(variant.min, variant.unitId)}, step ${num(variant.step)}).`) : tr(`Количеството е закръглено до ${qtyU(q, variant.unitId)}.`, `Quantity rounded to ${qtyU(q, variant.unitId)}.`), 'info');
  commit();
};
ACTIONS.qoStep = (dd) => {
  const p = currentPartner();
  const { variant } = variantInfo(dd.id);
  const cur = draftOf(p).lines[dd.id] || 0;
  let q = Number(dd.dir) > 0 ? (cur < variant.min ? variant.min : cur + variant.step) : cur - variant.step < variant.min ? 0 : cur - variant.step;
  if (Number(dd.dir) > 0 && tracksStock(variant) && q > variant.stock) {
    toast(tr(`Налични са само ${qtyU(variant.stock, variant.unitId)}.`, `Only ${qtyU(variant.stock, variant.unitId)} in stock.`), 'warn');
    q = cur;
  }
  delete ui.qo.raw[dd.id];
  setDraftQty(p, dd.id, roundQty(q));
  commit();
};
ACTIONS.qoNote = (dd, el) => {
  const d = draftOf(currentPartner());
  d.note = el.value;
  d.savedAt = Date.now();
  saveState();
};
ACTIONS.qoCat = (dd) => {
  ui.qo.cat = dd.id;
  render();
};
ACTIONS.qoClear = () => {
  const d = draftOf(currentPartner());
  d.lines = {};
  d.note = '';
  ui.qo.raw = {};
  commit();
};
ACTIONS.repeatOrder = (dd) => {
  const o = byId(state.orders, dd.id);
  const p = currentPartner();
  const d = draftOf(p);
  const add = dd.mode === 'add';
  if (!add) d.lines = {};
  const skipped = [];
  o.lines.forEach((l) => {
    const { product, variant } = variantInfo(l.variantId);
    if (!product || !product.active) return;
    if (!inStock(variant)) return skipped.push(`${loc(product.name)} ${loc(variant.name)}`);
    d.lines[l.variantId] = roundQty((add ? d.lines[l.variantId] || 0 : 0) + l.qty);
  });
  // The new order always has today's prices; the partner sees what changed since the old order (a promotion that
  // ended, one that started, another price).
  ui.repeatNotice = { number: o.number, items: repeatPriceChanges(o, p, new Set(Object.keys(d.lines).filter((v) => d.lines[v] > 0))) };
  if (ui.modal) closeModal();
  d.savedAt = Date.now();
  ui.qo.raw = {};
  ui.qo.cat = 'all';
  saveState();
  if (location.hash !== '#/partner/order') location.hash = '#/partner/order';
  else render();
  toast(add ? tr(`Продуктите от поръчка №${o.number} са добавени към черновата. Проверете количествата.`, `Items from order #${o.number} were added to the draft. Check the quantities.`) : tr(`Продуктите от поръчка №${o.number} са заредени. Проверете количествата и изпратете.`, `Items from order #${o.number} loaded. Check the quantities and send.`));
  if (skipped.length) setTimeout(() => toast(tr(`Неналични в момента и пропуснати: ${skipped.join(', ')}.`, `Not available and skipped: ${skipped.join(', ')}.`), 'warn'), 400);
};

/** Lines of an old order whose price today differs from the price in that order, with the reason. */
/** Lines of an old order whose price today differs from the price in that order (only the loaded variants). */
function repeatPriceChanges(o, p, loaded) {
  const seen = new Set();
  return o.lines
    .filter((l) => loaded.has(l.variantId) && !seen.has(l.variantId) && seen.add(l.variantId))
    .map((l) => {
      const { product, variant } = variantInfo(l.variantId);
      const then = computePrice(l.variantId, p.priceCategoryId, 0, o.createdAt);
      const now = computePrice(l.variantId, p.priceCategoryId, 0);
      const was = withVat(l.unit);
      const is = withVat(now.unit);
      if (was === is) return null;
      // A manual price from a correction is always "another price" (Р67).
      const kind = l.override ? 'changed' : then.promo && !now.promo ? 'ended' : now.promo && !then.promo ? 'started' : 'changed';
      return { name: `${loc(product.name)}${product.variants.length > 1 ? ` ${loc(variant.name)}` : ''}`, unit: unitAbbr(variant.unitId), was, is, kind, promo: now.promo || then.promo };
    })
    .filter(Boolean);
}
function repeatNoticeBox() {
  return repeatNoticeHtml(ui.repeatNotice, 'repeatNoticeClose');
}
/** The notice above a repeated order: prices that changed, and (for staff) the lines that were not loaded. */
function repeatNoticeHtml(n, closeAction) {
  if (!n || (!n.items.length && !(n.skipped || []).length)) return '';
  const line = (x) => {
    const pr = `<b>${money(x.is)}</b> / ${esc(x.unit)} ${tr('с ДДС', 'incl. VAT')} (${tr('беше', 'was')} ${money(x.was)})`;
    if (x.kind === 'ended') return tr(`Промоцията за „${esc(x.name)}“ е изтекла — в новата поръчка е с актуалната цена ${pr}.`, `The promotion for “${esc(x.name)}” has ended — the new order has today's price ${pr}.`);
    if (x.kind === 'started') return tr(`„${esc(x.name)}“ сега е на промоция −${num(x.promo.percent, 2)}% — ${pr}.`, `“${esc(x.name)}” is now on promotion −${num(x.promo.percent, 2)}% — ${pr}.`);
    return tr(`Цената на „${esc(x.name)}“ е променена — ${pr}.`, `The price of “${esc(x.name)}” has changed — ${pr}.`);
  };
  const skipped = (n.skipped || []).map((x) => `<li>${tr(`„${esc(x)}“ не е заредена: в момента не се предлага или не е налична.`, `“${esc(x)}” was not loaded: not offered or not available at the moment.`)}</li>`);
  return `<div class="callout amber mb-3">${ic('info', 16)}<div class="grow"><div class="strong">${tr(`Повторение на поръчка №${n.number} — цените са актуалните:`, `Repeat of order #${n.number} — prices are today's:`)}</div><ul class="notice-list">${[...n.items.map((x) => `<li>${line(x)}</li>`), ...skipped].join('')}</ul></div>${btn(tr('Разбрах', 'Got it'), { action: closeAction, size: 'sm', variant: 'ghost' })}</div>`;
}
ACTIONS.repeatNoticeClose = () => {
  ui.repeatNotice = null;
  render();
};

/** Choose which past order to repeat (the partner's last orders with their contents). */
ACTIONS.openRepeat = () => openModal('repeatPick');
MODALS.repeatPick = () => {
  const p = currentPartner();
  const draftCount = Object.values(draftOf(p).lines).filter((q) => q > 0).length;
  const orders = state.orders
    .filter((o) => o.partnerId === p.id && ['pending', 'approved', 'delivered'].includes(o.status))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 12);
  const items = orders
    .map((o) => {
      const names = o.lines.map((l) => {
        const { product, variant } = variantInfo(l.variantId);
        return `${loc(product.name)}${product.variants.length > 1 ? ` ${loc(variant.name)}` : ''} × ${num(l.qty)}`;
      });
      return `<div class="list-item" style="align-items:flex-start">
        <div class="grow"><div class="row"><span class="strong num">№${o.number}</span><span class="muted small">· ${esc(fmtDate(o.createdAt))} · ${o.lines.length} ${tr('продукта', 'items')}</span>${partnerStatusBadge(o.status)}</div>
          <div class="small muted mt-1">${esc(names.slice(0, 4).join(', '))}${names.length > 4 ? ` ${tr('и още', 'and')} ${names.length - 4}` : ''}</div></div>
        <div class="right"><div class="strong num">${money(orderTotals(o).gross)}</div>
          <div class="row mt-1" style="justify-content:flex-end">${draftCount ? btn(tr('Добави', 'Add'), { action: 'repeatOrder', data: { id: o.id, mode: 'add' }, size: 'sm', title: tr('Добави към текущата чернова', 'Add to the current draft') }) : ''}${btn(tr('Зареди', 'Load'), { action: 'repeatOrder', data: { id: o.id }, icon: 'repeat', variant: 'primary', size: 'sm' })}</div></div>
      </div>`;
    })
    .join('');
  return {
    title: tr('Коя поръчка да повторим?', 'Which order to repeat?'),
    sub: draftCount ? tr(`„Зареди“ заменя текущата чернова (${draftCount} продукта), а „Добави“ прибавя към нея.`, `“Load” replaces the current draft (${draftCount} items); “Add” adds to it.`) : tr('Продуктите и количествата се зареждат в бързата поръчка. Можете да ги промените преди изпращане.', 'Items and quantities are loaded into the quick order. You can change them before sending.'),
    size: 'md',
    body: `<div class="card" style="max-height:420px;overflow:auto">${items || emptyState('history', tr('Още нямате поръчки', 'No orders yet'))}</div>`,
    foot: btn(tr('Затвори', 'Close'), { action: 'closeModal' }),
  };
};

ACTIONS.qoReview = () => {
  const p = currentPartner();
  const gap = minOrderGap(p, totals(quickOrderLines(p)).gross);
  if (gap > 0) return toast(tr(`Минималната поръчка е ${money(minOrderOf(p))} с ДДС. Добавете още ${money(gap)}.`, `The minimum order is ${money(minOrderOf(p))} incl. VAT. Add ${money(gap)} more.`), 'warn');
  openModal('qoConfirm');
};
MODALS.qoConfirm = () => {
  const p = currentPartner();
  const lines = quickOrderLines(p);
  const t = totals(lines);
  const d = draftOf(p);
  const weight = contentSummaryText(lines);
  return {
    title: tr('Изпращане на поръчката', 'Send the order'),
    sub: tr('Поръчката става „Нова поръчка“. Ще получите имейл, когато доставчикът я потвърди и когато е изпълнена. След изпращане тя не може да се променя.', 'The order becomes a “New order”. You will get an email when the supplier confirms it and when it is fulfilled. Once sent, it cannot be changed.'),
    size: 'md',
    body: `<table class="table compact"><thead><tr><th>${tr('Продукт', 'Product')}</th><th class="right">${tr('Количество', 'Quantity')}</th><th class="right">${tr('Сума с ДДС', 'Amount incl. VAT')}</th></tr></thead><tbody>${lines
      .map((l) => {
        const { product, variant } = variantInfo(l.variantId);
        return `<tr><td><div class="cell-main">${L(product.name)}</div><div class="cell-sub">${L(variant.name)}</div></td><td class="right num">${esc(qtyWithContent(l.variantId, l.qty))}</td><td class="right num">${money(withVat(lineTotal(l)))}</td></tr>`;
      })
      .join('')}</tbody></table>
      <div class="row between mt-4"><div class="delivery-strip">${ic('truck', 16)}<span>${tr('Очаквана доставка', 'Expected delivery')}: <b>${esc(fmtDateLong(calcDelivery(p, Date.now())))}</b></span></div>
      <div class="totals" style="min-width:240px">${weight ? `<div class="line"><span class="muted">${tr('Общо количество', 'Total quantity')}</span><span class="num">${esc(weight)}</span></div>` : ''}<div class="line grand"><span>${tr('Общо с ДДС', 'Total incl. VAT')}</span><span class="num">${money(t.gross)}</span></div></div></div>
      ${d.note ? `<div class="callout mt-3">${ic('message', 16)}<div>${esc(d.note)}</div></div>` : ''}`,
    foot: `${btn(tr('Назад', 'Back'), { action: 'closeModal' })}${btn(tr('Изпрати поръчката', 'Send order'), { action: 'qoSubmit', icon: 'check', variant: 'primary' })}`,
  };
};
ACTIONS.qoSubmit = () => {
  const p = currentPartner();
  const d = draftOf(p);
  const lines = quickOrderLines(p);
  if (!lines.length || minOrderGap(p, totals(lines).gross) > 0) return closeModal();
  const now = Date.now();
  const o = makeOrder(state, p, now, lines, 'pending');
  o.note = d.note.trim();
  const t = orderTotals(o);
  const openNotes = openOrderNotes(p.id).length;
  const notesText = openNotes ? bi(` · ${openNotes === 1 ? '1 отворена бележка' : `${openNotes} отворени бележки`} от доставки`, ` · ${openNotes} open delivery note(s)`) : bi('', '');
  notifyAdmin('order', bi(`Нова поръчка №${o.number} от ${p.name}${notesText.bg}`, `New order #${o.number} from ${p.name}${notesText.en}`), `#/admin/orders/${o.id}`);
  notifyPartner(p.id, bi(`Поръчка №${o.number} е получена — статус „Нова поръчка“`, `Order #${o.number} received — status “New order”`), o.id);
  state.drafts[p.id] = { lines: {}, note: '', savedAt: null, itemNotes: {} };
  ui.repeatNotice = null;
  ui.qo.raw = {};
  ui.pOrders.open = { [o.id]: true };
  ui.pOrders.hl = o.id;
  closeModal();
  saveState();
  location.hash = '#/partner/orders';
  toast(tr(`Поръчка №${o.number} е изпратена. Ще получите имейл и известие, когато бъде потвърдена.`, `Order #${o.number} sent. You will get an email and a notification once it is confirmed.`));
  const delay = 700;
  if (state.notify.partnerOnSubmit) {
    setTimeout(() => toast(tr(`До ${p.email}: „Получихме поръчка №${o.number} на стойност ${money(t.gross)} с ДДС.“`, `To ${p.email}: “We received order #${o.number} worth ${money(t.gross)} incl. VAT.”`), 'email'), delay);
  }
};

/* ---------- My orders ---------- */
function pageMyOrders() {
  const p = currentPartner();
  const orders = state.orders.filter((o) => o.partnerId === p.id && o.status !== 'draft').sort((a, b) => b.createdAt - a.createdAt);
  const items = orders
    .map((o) => {
      const open = ui.pOrders.open[o.id];
      const t = orderTotals(o);
      const head = `<div class="p-order-head" data-action="pOrderToggle" data-id="${o.id}">
        <div class="strong num">№${o.number}</div>
        <div><div>${esc(fmtDate(o.createdAt))}</div><div class="cell-sub">${esc(fmtTime(o.createdAt))}</div></div>
        <div>${o.deliveryDate && o.status !== 'rejected' ? `<div class="row">${ic('truck', 14)}<span>${esc(fmtDateLong(o.deliveryDate))}</span></div>${o.status === 'pending' ? `<div class="cell-sub">${tr('очаквана', 'expected')}</div>` : ''}` : '<span class="muted">—</span>'}</div>
        <div class="muted">${o.lines.length} ${tr('продукта', 'items')}</div>
        <div class="num strong right">${money(t.gross)}</div>
        <div class="row" style="justify-content:flex-end">${partnerStatusBadge(o.status)}${ic(open ? 'chevronUp' : 'chevronDown', 16)}</div>
      </div>`;
      if (!open) return `<div class="p-order ${ui.pOrders.hl === o.id ? 'hl' : ''}">${head}</div>`;
      const lines = o.lines
        .map((l) => {
          const { product, variant } = variantInfo(l.variantId);
          return `<tr><td><div class="row">${thumb(product, 'sm')}<div><div class="cell-main">${L(product.name)}</div><div class="cell-sub">${L(variant.name)}</div></div></div></td><td class="right num">${esc(qtyWithContent(l.variantId, l.qty))}</td><td class="right num">${money(withVat(l.unit))}</td><td class="right num strong">${money(withVat(lineTotal(l)))}</td></tr>`;
        })
        .join('');
      const weight = contentSummaryText(o.lines);
      return `<div class="p-order ${ui.pOrders.hl === o.id ? 'hl' : ''}">${head}<div class="p-order-body"><div class="grid g-main">
        <div><div class="card"><table class="table compact"><thead><tr><th>${tr('Продукт', 'Product')}</th><th class="right">${tr('Количество', 'Quantity')}</th><th class="right">${tr('Ед. цена с ДДС', 'Unit price incl. VAT')}</th><th class="right">${tr('Сума с ДДС', 'Amount incl. VAT')}</th></tr></thead><tbody>${lines}</tbody></table>
          <div class="card-foot"><div class="totals" style="max-width:300px;margin-left:auto">${weight ? `<div class="line"><span class="muted">${tr('Общо количество', 'Total quantity')}</span><span class="num">${esc(weight)}</span></div>` : ''}<div class="line grand"><span>${tr('Общо с ДДС', 'Total incl. VAT')}</span><span class="num">${money(t.gross)}</span></div><div class="line small"><span class="muted">${tr('в т.ч. ДДС', 'incl. VAT')}</span><span class="num muted">${money(t.vat)}</span></div></div></div></div>
          ${o.note ? `<div class="callout mt-3">${ic('message', 16)}<div>${L(o.note)}</div></div>` : ''}
          <div class="row mt-3">${btn(tr('Поръчай отново', 'Order again'), { action: 'repeatOrder', data: { id: o.id }, icon: 'repeat', variant: 'primary' })}${o.receiptNumber ? btn(tr('Стокова разписка (PDF)', 'Delivery note (PDF)'), { action: 'showReceipt', data: { id: o.id }, icon: 'file' }) : ''}${btn(tr('Изтегли PDF', 'Download PDF'), { action: 'orderPdf', data: { id: o.id }, icon: 'download' })}</div>
        </div>
        <div class="card pad"><h3 class="mb-3">${tr('История', 'History')}</h3>${historyTimeline(o.history, { partnerView: true })}</div>
      </div></div></div>`;
    })
    .join('');
  const content = `
    <div class="p-hero"><div><h1>${tr('Моите поръчки', 'My orders')}</h1><div class="subtitle">${tr('История на поръчките. Статусите са „Нова поръчка“, „Потвърдена“ и „Изпълнена“, а при всяка смяна получавате имейл. Сумите са с ДДС.', 'Your order history. Statuses are “New order”, “Confirmed” and “Fulfilled”, and you get an email on every change. Amounts include VAT.')}</div></div>${btn(tr('Нова поръчка', 'New order'), { href: '#/partner/order', icon: 'cart', variant: 'primary' })}</div>
    ${orders.length ? items : `<div class="card">${emptyState('history', tr('Още нямате поръчки', 'No orders yet'), '', btn(tr('Към бързата поръчка', 'Go to quick order'), { href: '#/partner/order', variant: 'primary' }))}</div>`}`;
  return portalShell(content, 'orders');
}
ACTIONS.pOrderToggle = (dd) => {
  ui.pOrders.open[dd.id] = !ui.pOrders.open[dd.id];
  ui.pOrders.hl = null;
  render();
};

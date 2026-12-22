/* Admin: price list (an individual price per product for each price group, Р22), price groups,
   quantity discounts by the product's total content (A22), price check. Promotions are a module that is
   off for this client (Р24), so they are not shown. */

function pagePricing() {
  let t = ui.pricingTab === 'categories' ? 'list' : ui.pricingTab;
  if (t === 'quantity' && !state.modules.quantityDiscounts) t = 'list';
  const body = { list: pricingList, groups: pricingGroups, quantity: pricingQuantity, calc: pricingCalc }[t]();
  return `
    ${pageHead(tr('Цени', 'Prices'), tr('Всяка ценова група има собствена цена за всеки продукт. Партньорите виждат цените на своята група, с ДДС.', 'Each price group has its own price for every product. Partners see the prices of their group, with VAT.'))}
    ${tabs(
      [
        { id: 'list', label: tr('Ценова листа', 'Price list'), icon: 'file' },
        { id: 'groups', label: tr('Ценови групи', 'Price groups'), icon: 'users', count: state.priceCategories.length },
        ...(state.modules.quantityDiscounts ? [{ id: 'quantity', label: tr('Отстъпки за количество', 'Quantity discounts'), icon: 'scale' }] : []),
        { id: 'calc', label: tr('Проверка на цена', 'Price check'), icon: 'calculator' },
      ],
      t,
      'pricingTab',
    )}
    ${body}`;
}
ACTIONS.pricingTab = (d) => {
  ui.pricingTab = d.id;
  render();
};

/* ---------- Price list ---------- */
function pricingList() {
  const q = (ui.plQ || '').trim().toLowerCase();
  const groups = state.priceCategories;
  let rows = '';
  for (const c of state.categories) {
    const items = state.products
      .filter((p) => p.categoryId === c.id)
      .flatMap((p) => p.variants.filter((v) => !q || `${p.name.bg} ${p.name.en} ${v.name.bg} ${v.sku}`.toLowerCase().includes(q)).map((v) => [p, v]));
    if (!items.length) continue;
    rows += `<tr class="cat-row"><td colspan="${2 + groups.length}">${L(c.name)}</td></tr>`;
    rows += items
      .map(
        ([p, v]) => `<tr>
        <td><div class="row">${thumb(p, 'sm')}<div><div class="cell-main">${L(p.name)}</div><div class="cell-sub">${L(v.name)} · ${esc(v.sku)}</div></div></div></td>
        <td class="right num muted">${money(v.basePrice)}${perContent(v) ? `/${esc(unitAbbr(v.content.unitId))}` : ''}</td>
        ${groups
          .map((g) => {
            const own = state.priceList[v.id] && state.priceList[v.id][g.id] != null;
            const price = listPrice(v.id, g.id);
            const per = perContent(v) ? `/${unitAbbr(v.content.unitId)}` : '';
            return `<td class="right"><div class="input-suffix" style="width:112px;margin-left:auto"><input class="input sm num-in ${own ? '' : 'muted'}" value="${own ? esc(moneyInput(price)) : ''}" placeholder="${esc(moneyInput(v.basePrice))}" data-onchange="plSet" data-v="${v.id}" data-g="${g.id}"><span>€${per}</span></div><div class="tiny muted mt-1">${perContent(v) ? `${tr('бр.', 'pc')} ≈ ${money(Math.round(price * v.content.qty))} · ` : ''}${tr('с ДДС', 'incl. VAT')} ${money(withVat(price))}${per}</div></td>`;
          })
          .join('')}
      </tr>`,
      )
      .join('');
  }
  return `<div class="callout mb-4">${ic('info', 16)}<div>${tr('Цените се въвеждат без ДДС за всяка ценова група. За тегловите продукти цената е за кг, а цената за брой = цена за кг × приблизителното тегло на разфасовката. Празно поле означава базовата цена. Изпратените поръчки пазят своите цени.', 'Prices are entered without VAT for each price group. Weight products are priced per kg; a piece costs the price per kg × the approximate pack weight. An empty field means the base price. Submitted orders keep their prices.')}</div></div>
    <div class="row between mb-3"><div class="input-group" style="width:300px">${ic('search', 16)}<input class="input" placeholder="${esc(tr('Търсене по продукт или код…', 'Search product or code…'))}" value="${esc(ui.plQ || '')}" data-bind="ui.plQ" data-rerender data-fk="pl-q"></div>
      <div class="row" style="gap:8px"><select class="select sm" style="width:210px" data-bind="ui.plGroup" data-rerender aria-label="${esc(tr('Ценова група', 'Price group'))}"><option value="">${esc(tr('Всички групи (вътрешно)', 'All groups (internal)'))}</option>${options(state.priceCategories, ui.plGroup || '')}</select>
      ${btn(tr('Excel', 'Excel'), { action: 'plExport', icon: 'download', size: 'sm' })}${btn(tr('Сподели', 'Share'), { action: 'openShareFile', data: { kind: 'priceList', ref: ui.plGroup || '' }, icon: 'message', size: 'sm', disabled: !ui.plGroup, title: ui.plGroup ? '' : tr('Изберете група — партньорът вижда само цените на своята група', 'Choose a group — a partner only sees its own group’s prices') })}</div></div>
    <div class="card"><div class="table-wrap"><table class="table qo-table">
      <thead><tr><th>${tr('Продукт', 'Product')}</th><th class="right">${tr('Базова', 'Base')}</th>${groups.map((g) => `<th class="right">${L(g.name)}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody></table></div></div>`;
}
ACTIONS.plSet = (d, el) => {
  const row = (state.priceList[d.v] ||= {});
  const before = listPrice(d.v, d.g);
  const raw = el.value.trim();
  if (!raw) delete row[d.g];
  else {
    const c = parseMoney(raw);
    if (c <= 0) return render();
    row[d.g] = c;
  }
  const after = listPrice(d.v, d.g);
  if (after !== before) {
    audit(bi(`Промени цената на „${variantName(d.v, 'bg')}“ за група „${byId(state.priceCategories, d.g).name.bg}“: ${(before / 100).toFixed(2).replace('.', ',')} € → ${(after / 100).toFixed(2).replace('.', ',')} €`, `Changed the price of “${variantName(d.v, 'en')}” for “${byId(state.priceCategories, d.g).name.en}”`));
    toast(tr('Цената е запазена. Важи за следващите поръчки.', 'Price saved. It applies to the next orders.'));
  }
  commit();
};
ACTIONS.plExport = () => {
  downloadPriceList(ui.plGroup || null);
  toast(tr('Ценовата листа е изтеглена като Excel файл.', 'The price list was downloaded as an Excel file.'));
};

/* ---------- Price groups ---------- */
function pricingGroups() {
  const rows = state.priceCategories
    .map((c) => {
      const n = state.partners.filter((p) => p.priceCategoryId === c.id && p.status !== 'declined').length;
      return `<tr>
        <td>${
          langOn()
            ? `<div class="stack-sm" style="max-width:320px"><div class="row"><span class="lang-tag">BG</span><input class="input sm" value="${esc(c.name.bg)}" data-onchange="pgSet" data-id="${c.id}" data-key="bg"></div><div class="row"><span class="lang-tag">EN</span><input class="input sm" value="${esc(c.name.en)}" data-onchange="pgSet" data-id="${c.id}" data-key="en"></div></div>`
            : `<input class="input sm" style="max-width:320px" value="${esc(c.name.bg)}" data-onchange="pgSet" data-id="${c.id}" data-key="bg">`
        }</td>
        <td class="right num">${n}</td>
        <td class="right">${btn('', { action: 'pgDel', data: { id: c.id }, icon: 'trash', variant: 'ghost', size: 'sm', disabled: n > 0, title: n > 0 ? tr('Има партньори в тази група', 'Partners use this group') : tr('Изтрий', 'Delete') })}</td>
      </tr>`;
    })
    .join('');
  return card(
    tr('Ценови групи', 'Price groups'),
    `<div class="table-wrap"><table class="table"><thead><tr><th>${tr('Име', 'Name')}</th><th class="right">${tr('Партньори', 'Partners')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`,
    {
      flush: true,
      actions: btn(tr('Нова ценова група', 'New price group'), { action: 'pgAdd', icon: 'plus', size: 'sm' }),
      sub: tr('Всеки партньор е в точно една ценова група. Цените на групата се попълват в „Ценова листа“.', 'Each partner is in exactly one price group. The group’s prices are set in “Price list”.'),
    },
  );
}
ACTIONS.pgSet = (d, el) => {
  byId(state.priceCategories, d.id).name[d.key] = el.value.trim();
  commit();
  toast(tr('Запазено.', 'Saved.'));
};
ACTIONS.pgAdd = () => {
  state.priceCategories.push({ id: uid('pc'), name: bi('Нова ценова група', 'New price group') });
  commit();
  toast(tr('Групата е създадена. Попълнете цените ѝ в „Ценова листа“.', 'Group created. Fill in its prices in “Price list”.'));
};
ACTIONS.pgDel = (d) => {
  state.priceCategories = state.priceCategories.filter((c) => c.id !== d.id);
  commit();
};

/* ---------- Quantity discounts (by the product's total content) ---------- */
function pricingQuantity() {
  const used = new Set(state.qtyDiscounts.map((r) => r.productId));
  const cards = state.qtyDiscounts
    .map((r) => {
      const product = byId(state.products, r.productId);
      const u = unitAbbr(ruleUnit(product));
      const tiers = r.tiers
        .map(
          (t, i) => `<div class="row mb-2"><span class="muted" style="width:28px">${tr('от', 'from')}</span>
          <div class="input-suffix" style="width:110px"><input class="input sm num-in" value="${esc(num(t.qty))}" data-onchange="qdTier" data-id="${r.id}" data-i="${i}" data-key="qty"><span>${esc(u)}</span></div>
          <span class="muted">→</span>
          <div class="input-suffix" style="width:96px"><input class="input sm num-in" value="${esc(num(t.percent, 2))}" data-onchange="qdTier" data-id="${r.id}" data-i="${i}" data-key="percent"><span>%</span></div>
          <span class="muted small">${tr('отстъпка', 'discount')}</span>
          ${btn('', { action: 'qdDelTier', data: { id: r.id, i }, icon: 'x', variant: 'ghost', size: 'sm', title: tr('Премахни', 'Remove') })}</div>`,
        )
        .join('');
      return `<div class="card"><div class="card-head"><div class="row">${thumb(product, 'sm')}<div><h2>${L(product.name)}</h2><div class="sub">${tr('Брои се общото количество от всички разфасовки', 'Counts the total of all pack sizes')}</div></div></div><div class="row">${switchEl(r.active, `data-onchange="qdToggle" data-id="${r.id}"`, r.active ? tr('Активна', 'Active') : tr('Изключена', 'Off'))}${btn('', { action: 'qdDel', data: { id: r.id }, icon: 'trash', variant: 'ghost', size: 'sm', title: tr('Изтрий', 'Delete') })}</div></div>
        <div class="card-body">${tiers}${btn(tr('Добави ниво', 'Add tier'), { action: 'qdAddTier', data: { id: r.id }, icon: 'plus', size: 'sm', variant: 'ghost' })}</div></div>`;
    })
    .join('');
  const opts = state.products.filter((p) => !used.has(p.id)).map((p) => `<option value="${p.id}">${L(p.name)}</option>`).join('');
  return `<div class="callout mb-4">${ic('info', 16)}<div>${tr('Пример от заданието: „при 20 кг от продукта — още 3%“. Количеството се брои в кг от всички разфасовки на продукта: 5 опаковки по ~700 г са ≈ 3,5 кг. В бързата поръчка партньорът вижда <b>колко му остава до следващата отстъпка</b>.', 'Example from the brief: “20 kg of the product — another 3% off”. The quantity is counted in kg across all pack sizes: 5 packs of ~700 g are ≈ 3.5 kg. In the quick order the partner sees <b>how much is left to the next discount</b>.')}</div></div>
    <div class="row mb-3"><select class="select" style="max-width:380px" data-onchange="qdAdd"><option value="">${esc(tr('+ Нова отстъпка за количество за…', '+ New quantity discount for…'))}</option>${opts}</select></div>
    <div class="grid g-2">${cards}</div>`;
}
const qd = (id) => byId(state.qtyDiscounts, id);
ACTIONS.qdTier = (d, el) => {
  const t = qd(d.id).tiers[Number(d.i)];
  t[d.key] = d.key === 'percent' ? clamp(parseQty(el.value), 0, 100) : Math.max(0, parseQty(el.value));
  qd(d.id).tiers.sort((a, b) => a.qty - b.qty);
  commit();
};
ACTIONS.qdAddTier = (d) => {
  const r = qd(d.id);
  const last = r.tiers[r.tiers.length - 1];
  r.tiers.push({ qty: last ? last.qty * 2 : 10, percent: last ? last.percent + 2 : 2 });
  commit();
};
ACTIONS.qdDelTier = (d) => {
  qd(d.id).tiers.splice(Number(d.i), 1);
  commit();
};
ACTIONS.qdToggle = (d, el) => {
  qd(d.id).active = el.checked;
  commit();
};
ACTIONS.qdDel = (d) => {
  state.qtyDiscounts = state.qtyDiscounts.filter((r) => r.id !== d.id);
  commit();
};
ACTIONS.qdAdd = (d, el) => {
  if (!el.value) return;
  const p = byId(state.products, el.value);
  state.qtyDiscounts.unshift({ id: uid('qd'), productId: p.id, active: true, tiers: [{ qty: 20, percent: 3 }] });
  audit(bi(`Добави отстъпка за количество за „${p.name.bg}“`, `Added quantity discount for “${p.name.en}”`));
  commit();
};

/* ---------- Price check ---------- */
function pricingCalc() {
  const c = (ui.calc ||= { variantId: 'v-1a', catId: 'pc-retail', qty: '5' });
  if (!byId(state.priceCategories, c.catId)) c.catId = state.priceCategories[0].id;
  const qty = parseQty(c.qty);
  const { variant, product } = variantInfo(c.variantId);
  const basis = productBasis([{ variantId: c.variantId, qty }], product.id);
  const pr = computePrice(c.variantId, c.catId, basis);
  const u = unitAbbr(variant.unitId);
  const line = Math.round(pr.unit * qty);
  const vat = Math.round((line * state.vatRate) / 100);
  const ct = contentTotal(variant, qty);
  const weight = perContent(variant);
  const step = (icon, title, sub, value, muted = false) =>
    `<div class="list-item"><div class="tl-dot ${muted ? 'slate' : ''}">${ic(icon, 13)}</div><div class="grow"><div class="cell-main ${muted ? 'muted' : ''}">${title}</div>${sub ? `<div class="cell-sub">${sub}</div>` : ''}</div><div class="num strong ${muted ? 'muted' : ''}">${value}</div></div>`;
  const tierStep = state.modules.quantityDiscounts
    ? pr.tier
      ? step('scale', `${tr('Отстъпка за количество', 'Quantity discount')} −${num(pr.tier.percent, 2)}%`, '', money(pr.perBasis))
      : step('scale', tr('Отстъпка за количество', 'Quantity discount'), tr('няма', 'none'), '—', true)
    : '';
  return `<div class="grid g-main">
    ${card(tr('Как се образува цената', 'How the price is built'), `
      ${step('file', `${tr('Цена от ценовата листа', 'Price-list price')} — „${esc(groupName(c.catId))}“`, `${L(product.name)}${weight ? ` · ${tr('цена за кг', 'price per kg')}` : ''}`, `${money(pr.list)} / ${esc(unitAbbr(pr.basisUnitId))}`)}
      ${tierStep}
      ${weight ? step('scale', `${tr('Разфасовка', 'Pack size')} ${L(variant.name)}`, tr(`цената за брой = цената за кг × приблизителното тегло (${fmtContent(variant.content.qty, variant.content.unitId)})`, `price per piece = price per kg × approximate weight (${fmtContent(variant.content.qty, variant.content.unitId)})`), `${money(pr.unit)} / ${esc(u)}`) : ''}
      <div class="card-foot"><div class="totals">
        <div class="line"><span>${tr('Единична цена без ДДС', 'Unit price excl. VAT')}</span><span class="num strong">${money(pr.unit)} / ${esc(u)}</span></div>
        <div class="line"><span class="muted">${esc(qtyU(qty, variant.unitId))}${ct ? ` (${esc(fmtContent(ct.qty, ct.unitId, ct.approx))})` : ''} × ${money(pr.unit)}</span><span class="num">${money(line)}</span></div>
        <div class="line"><span class="muted">${tr('ДДС', 'VAT')} ${state.vatRate}%</span><span class="num">${money(vat)}</span></div>
        <div class="line grand"><span>${tr('Общо с ДДС (така го вижда партньорът)', 'Total incl. VAT (as the partner sees it)')}</span><span class="num">${money(line + vat)}</span></div>
      </div></div>`, { flush: true, sub: tr('Същото изчисление се прави при всяка поръчка. Закръгля се само крайната единична цена.', 'The same calculation runs for every order. Only the final unit price is rounded.') })}
    ${card(tr('Параметри', 'Parameters'), `<div class="stack">
      ${field(tr('Продукт и разфасовка', 'Product and pack size'), `<select class="select" data-bind="ui.calc.variantId" data-rerender>${variantOptions(c.variantId)}</select>`)}
      ${field(tr('Ценова група', 'Price group'), `<select class="select" data-bind="ui.calc.catId" data-rerender>${options(state.priceCategories, c.catId)}</select>`)}
      ${field(tr('Брой', 'Quantity'), `<div class="input-suffix"><input class="input num-in" value="${esc(c.qty)}" data-bind="ui.calc.qty" data-rerender data-fk="calc-qty"><span>${esc(u)}</span></div>`, ct ? esc(fmtContent(ct.qty, ct.unitId, ct.approx)) : '')}
    </div>`)}
  </div>`;
}

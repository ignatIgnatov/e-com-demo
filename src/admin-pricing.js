/* Admin: price list (an individual price per product for each price group, Р22), price groups with their minimum
   order, promotions (a % off the group's price for a period; module), quantity discounts by the product's total
   content (A22, module off here), price check. */

function pagePricing() {
  let t = ui.pricingTab === 'categories' ? 'list' : ui.pricingTab;
  if (t === 'quantity' && !state.modules.quantityDiscounts) t = 'list';
  if (t === 'promos' && !state.modules.promotions) t = 'list';
  const body = { list: pricingList, groups: pricingGroups, promos: pricingPromos, quantity: pricingQuantity, calc: pricingCalc }[t]();
  return `
    ${pageHead(tr('Цени', 'Prices'), tr('Всяка ценова група има собствена цена за всеки продукт. Партньорите виждат цените на своята група, с ДДС.', 'Each price group has its own price for every product. Partners see the prices of their group, with VAT.'))}
    ${tabs(
      [
        { id: 'list', label: tr('Ценова листа', 'Price list'), icon: 'file' },
        { id: 'groups', label: tr('Ценови групи', 'Price groups'), icon: 'users', count: state.priceCategories.length },
        ...(state.modules.promotions ? [{ id: 'promos', label: tr('Промоции', 'Promotions'), icon: 'tag', count: state.promotions.filter((x) => promoStatus(x) === 'active').length }] : []),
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
        <td class="right"><div class="input-suffix" style="width:120px;margin-left:auto"><input class="input sm num-in" value="${c.minOrder ? esc(moneyInput(c.minOrder)) : ''}" placeholder="—" data-onchange="pgMin" data-id="${c.id}" aria-label="${esc(tr('Минимална поръчка с ДДС', 'Minimum order incl. VAT'))}"><span>€</span></div></td>
        <td class="right num">${n}</td>
        <td class="right">${btn('', { action: 'pgDel', data: { id: c.id }, icon: 'trash', variant: 'ghost', size: 'sm', disabled: n > 0, title: n > 0 ? tr('Има партньори в тази група', 'Partners use this group') : tr('Изтрий', 'Delete') })}</td>
      </tr>`;
    })
    .join('');
  return card(
    tr('Ценови групи', 'Price groups'),
    `<div class="table-wrap"><table class="table"><thead><tr><th>${tr('Име', 'Name')}</th><th class="right">${tr('Минимална поръчка с ДДС', 'Minimum order incl. VAT')}</th><th class="right">${tr('Партньори', 'Partners')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`,
    {
      flush: true,
      actions: btn(tr('Нова ценова група', 'New price group'), { action: 'pgAdd', icon: 'plus', size: 'sm' }),
      sub: tr('Всеки партньор е в точно една ценова група. Цените на групата се попълват в „Ценова листа“. Под минималната поръчка бутонът за изпращане е заключен — и за партньора, и за поръчка, въведена от служител. Празно поле — без минимум.', 'Each partner is in exactly one price group. The group’s prices are set in “Price list”. Below the minimum order the send button stays locked — for the partner and for an order entered by staff. Empty — no minimum.'),
    },
  );
}
ACTIONS.pgSet = (d, el) => {
  byId(state.priceCategories, d.id).name[d.key] = el.value.trim();
  commit();
  toast(tr('Запазено.', 'Saved.'));
};
ACTIONS.pgMin = (d, el) => {
  const c = byId(state.priceCategories, d.id);
  const raw = el.value.trim();
  const v = raw ? parseMoney(raw) : 0;
  if (raw && !(v > 0)) return render();
  c.minOrder = v;
  audit(bi(`Минимална поръчка за група „${c.name.bg}“: ${v ? `${moneyInput(v)} €` : 'без минимум'}`, `Minimum order of group “${c.name.en}”: ${v ? `${moneyInput(v)} €` : 'none'}`));
  commit();
  toast(tr('Минималната поръчка е запазена. Важи за следващите поръчки.', 'Minimum order saved. It applies to the next orders.'));
};
ACTIONS.pgAdd = () => {
  state.priceCategories.push({ id: uid('pc'), name: bi('Нова ценова група', 'New price group'), minOrder: 7000 });
  commit();
  toast(tr('Групата е създадена. Попълнете цените ѝ в „Ценова листа“.', 'Group created. Fill in its prices in “Price list”.'));
};
ACTIONS.pgDel = (d) => {
  state.priceCategories = state.priceCategories.filter((c) => c.id !== d.id);
  commit();
};

/* ---------- Promotions: a % off the group's price for a period ---------- */
const PROMO_STATUS = {
  active: () => badge(tr('Активна', 'Active'), 'green', true),
  upcoming: () => badge(tr('Предстояща', 'Upcoming'), 'amber', true),
  expired: () => badge(tr('Изтекла', 'Expired'), 'slate'),
  off: () => badge(tr('Спряна', 'Stopped'), 'gray'),
};
function pricingPromos() {
  const order = { active: 0, upcoming: 1, off: 2, expired: 3 };
  const list = [...state.promotions].sort((a, b) => order[promoStatus(a)] - order[promoStatus(b)] || a.to - b.to);
  const rows = list
    .map((pm) => {
      const target = pm.scope === 'product' ? byId(state.products, pm.targetId) : byId(state.categories, pm.targetId);
      const groups = pm.priceCategoryIds.length ? pm.priceCategoryIds.map(groupName).join(', ') : tr('Всички ценови групи', 'All price groups');
      return `<tr>
        <td><div class="row">${pm.scope === 'product' && target ? thumb(target, 'sm') : `<div class="thumb sm center">${ic('layers', 14)}</div>`}<div><div class="cell-main">${L(pm.name)}</div><div class="cell-sub">${pm.scope === 'product' ? L(target?.name) : `${tr('Категория', 'Category')}: ${L(target?.name)}`}</div></div></div></td>
        <td class="right num strong">−${esc(num(pm.percent, 2))}%</td>
        <td class="nowrap">${esc(fmtDate(pm.from))} – ${esc(fmtDate(pm.to))}</td>
        <td class="small">${esc(groups)}</td>
        <td>${PROMO_STATUS[promoStatus(pm)]()}</td>
        <td class="right nowrap"><div class="row" style="justify-content:flex-end">${switchEl(pm.active, `data-onchange="promoToggle" data-id="${pm.id}"`)}${btn('', { action: 'promoEdit', data: { id: pm.id }, icon: 'pencil', variant: 'ghost', size: 'sm', title: tr('Редактирай', 'Edit') })}${btn('', { action: 'promoDel', data: { id: pm.id }, icon: 'trash', variant: 'ghost', size: 'sm', title: tr('Изтрий', 'Delete') })}</div></td>
      </tr>`;
    })
    .join('');
  return `<div class="callout mb-4">${ic('info', 16)}<div>${tr('Промоцията е отстъпка в % от цената на ценовата група за определен период. Партньорите виждат старата цена задраскана, новата цена и етикет „Промо“ — в карусела на началната си страница, в бързата поръчка и на страницата на продукта. Изпратените поръчки пазят своите цени.', 'A promotion is a % off the price group’s price for a period. Partners see the old price struck through, the new price and the label “Promo” — in the carousel on their start page, in the quick order and on the product page. Submitted orders keep their prices.')}</div></div>
    ${card(tr('Промоции', 'Promotions'), list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>${tr('Промоция', 'Promotion')}</th><th class="right">${tr('Отстъпка', 'Discount')}</th><th>${tr('Период', 'Period')}</th><th>${tr('Ценови групи', 'Price groups')}</th><th>${tr('Статус', 'Status')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState('tag', tr('Няма промоции', 'No promotions')), {
      flush: true,
      actions: btn(tr('Нова промоция', 'New promotion'), { action: 'promoNew', icon: 'plus', size: 'sm', variant: 'primary' }),
    })}`;
}
ACTIONS.promoNew = () => {
  const today = startOfDay(Date.now());
  openModal('promo', {}, { id: null, name: '', scope: 'product', targetId: state.products[0].id, percent: '10', from: isoDay(today), to: isoDay(addDays(today, 14)), groups: {} });
};
ACTIONS.promoEdit = (d) => {
  const pm = byId(state.promotions, d.id);
  openModal('promo', {}, { id: pm.id, name: pm.name.bg, scope: pm.scope, targetId: pm.targetId, percent: num(pm.percent, 2), from: isoDay(pm.from), to: isoDay(pm.to), groups: Object.fromEntries(pm.priceCategoryIds.map((id) => [id, true])) });
};
MODALS.promo = () => {
  const f = ui.f;
  const targets = f.scope === 'product' ? state.products : state.categories;
  if (!byId(targets, f.targetId)) f.targetId = targets[0].id;
  return {
    title: f.id ? tr('Промоция', 'Promotion') : tr('Нова промоция', 'New promotion'),
    sub: tr('Отстъпка от цената на ценовата група за периода, включително последния ден.', 'A discount on the price group’s price for the period, the last day included.'),
    size: 'md',
    body: `<div class="stack">
      ${reqField(tr('Име', 'Name'), `<input class="input" autofocus value="${esc(f.name)}" data-bind="ui.f.name" data-oninput="clearFieldErr" data-key="name" placeholder="${esc(tr('напр. Празнична промоция', 'e.g. Holiday promotion'))}">`, 'name')}
      <div class="grid g-2">
        ${field(tr('Промоцията е за', 'The promotion is for'), `<select class="select" data-bind="ui.f.scope" data-rerender><option value="product" ${f.scope === 'product' ? 'selected' : ''}>${esc(tr('Продукт', 'A product'))}</option><option value="category" ${f.scope === 'category' ? 'selected' : ''}>${esc(tr('Категория', 'A category'))}</option></select>`)}
        ${field(f.scope === 'product' ? tr('Продукт', 'Product') : tr('Категория', 'Category'), `<select class="select" data-bind="ui.f.targetId">${options(targets, f.targetId)}</select>`)}
      </div>
      <div class="grid g-3">
        ${reqField(tr('Отстъпка', 'Discount'), `<div class="input-suffix"><input class="input num-in" value="${esc(f.percent)}" data-bind="ui.f.percent" data-oninput="clearFieldErr" data-key="percent"><span>%</span></div>`, 'percent')}
        ${reqField(tr('От', 'From'), `<input type="date" class="input" value="${esc(f.from)}" data-bind="ui.f.from">`, 'from')}
        ${reqField(tr('До', 'Until'), `<input type="date" class="input" value="${esc(f.to)}" data-bind="ui.f.to">`, 'to')}
      </div>
      ${field(tr('Ценови групи', 'Price groups'), `<div class="row wrap">${state.priceCategories.map((g) => `<label class="check"><input type="checkbox" ${f.groups[g.id] ? 'checked' : ''} data-bind="ui.f.groups.${g.id}"> ${L(g.name)}</label>`).join('')}</div>`, tr('Без отметка — за всички ценови групи.', 'None ticked — for all price groups.'))}
    </div>`,
    foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Запази', 'Save'), { action: 'promoSave', icon: 'check', variant: 'primary' })}`,
  };
};
ACTIONS.promoSave = () => {
  const f = ui.f;
  const percent = parseQty(f.percent);
  const from = parseIsoDay(f.from);
  const to = parseIsoDay(f.to);
  const err = {};
  if (!String(f.name).trim()) err.name = tr('Въведете име.', 'Enter a name.');
  if (!(percent > 0 && percent < 100)) err.percent = tr('Между 0 и 100 %.', 'Between 0 and 100 %.');
  if (!from) err.from = tr('Изберете дата.', 'Choose a date.');
  if (!to) err.to = tr('Изберете дата.', 'Choose a date.');
  else if (from && to < from) err.to = tr('Не по-рано от началото.', 'Not before the start.');
  if (Object.keys(err).length) {
    ui.fErr = err;
    return renderModal();
  }
  const data = { name: bi(String(f.name).trim(), String(f.name).trim()), scope: f.scope, targetId: f.targetId, percent, from, to, priceCategoryIds: state.priceCategories.filter((g) => f.groups[g.id]).map((g) => g.id) };
  if (f.id) Object.assign(byId(state.promotions, f.id), data);
  else state.promotions.unshift({ id: uid('pr'), active: true, ...data });
  audit(bi(`${f.id ? 'Промени' : 'Създаде'} промоция „${data.name.bg}“ (−${num(percent, 2)}%)`, `${f.id ? 'Changed' : 'Created'} promotion “${data.name.en}” (−${num(percent, 2)}%)`));
  closeModal();
  commit();
  toast(tr('Промоцията е запазена.', 'Promotion saved.'));
};
ACTIONS.promoToggle = (d, el) => {
  const pm = byId(state.promotions, d.id);
  pm.active = el.checked;
  audit(bi(`${pm.active ? 'Пусна' : 'Спря'} промоция „${pm.name.bg}“`, `${pm.active ? 'Started' : 'Stopped'} promotion “${pm.name.en}”`));
  commit();
};
ACTIONS.promoDel = (d) => {
  const pm = byId(state.promotions, d.id);
  state.promotions = state.promotions.filter((x) => x.id !== d.id);
  audit(bi(`Изтри промоция „${pm.name.bg}“`, `Deleted promotion “${pm.name.en}”`));
  commit();
  toast(tr('Промоцията е изтрита. Изпратените поръчки пазят своите цени.', 'Promotion deleted. Submitted orders keep their prices.'));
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
  const promoStep = state.modules.promotions
    ? pr.promo
      ? step('tag', `${tr('Промоция', 'Promotion')} „${esc(loc(pr.promo.name))}“ −${num(pr.promo.percent, 2)}%`, `${tr('до', 'until')} ${esc(fmtDate(pr.promo.to))}`, `${money(Math.round(pr.list * (1 - pr.promo.percent / 100)))} / ${esc(unitAbbr(pr.basisUnitId))}`)
      : step('tag', tr('Промоция', 'Promotion'), tr('няма за тази група днес', 'none for this group today'), '—', true)
    : '';
  const tierStep = state.modules.quantityDiscounts
    ? pr.tier
      ? step('scale', `${tr('Отстъпка за количество', 'Quantity discount')} −${num(pr.tier.percent, 2)}%`, '', money(pr.perBasis))
      : step('scale', tr('Отстъпка за количество', 'Quantity discount'), tr('няма', 'none'), '—', true)
    : '';
  return `<div class="grid g-main">
    ${card(tr('Как се образува цената', 'How the price is built'), `
      ${step('file', `${tr('Цена от ценовата листа', 'Price-list price')} — „${esc(groupName(c.catId))}“`, `${L(product.name)}${weight ? ` · ${tr('цена за кг', 'price per kg')}` : ''}`, `${money(pr.list)} / ${esc(unitAbbr(pr.basisUnitId))}`)}
      ${promoStep}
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

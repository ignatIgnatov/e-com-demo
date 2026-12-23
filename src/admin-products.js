/* Admin: products list and product editor (bilingual fields, variants, images). */

async function resizeImage(file, max = 900, type = 'image/jpeg', quality = 0.82) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    const ctx = c.getContext('2d');
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(type, quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function priceRange(p) {
  const per = (v) => (perContent(v) ? `/${unitAbbr(v.content.unitId)}` : `/${unitAbbr(v.unitId)}`);
  const labels = [...new Set(p.variants.map((v) => `${money(v.basePrice)}${per(v)}`))];
  return labels.length === 1 ? labels[0] : `${labels[0]} …`;
}

function pageProducts() {
  const f = ui.products;
  const q = f.q.trim().toLowerCase();
  const list = state.products.filter(
    (p) => (f.cat === 'all' || p.categoryId === f.cat) && (!q || `${p.name.bg} ${p.name.en} ${p.variants.map((v) => v.sku).join(' ')}`.toLowerCase().includes(q)),
  );
  const rows = list
    .map((p) => {
      const cat = byId(state.categories, p.categoryId);
      return `<tr class="click" data-action="go" data-href="#/admin/products/${p.id}">
        <td><div class="row">${thumb(p)}<div><div class="cell-main">${L(p.name)}</div><div class="row wrap mt-1">${labelBadges(p) || `<span class="cell-sub">${esc(p.variants.map((v) => v.sku).join(', '))}</span>`}</div></div></div></td>
        <td>${L(cat?.name)}</td>
        <td><div>${p.variants.length} ${p.variants.length === 1 ? tr('разфасовка', 'pack size') : tr('разфасовки', 'pack sizes')}</div><div class="cell-sub">${esc([...new Set(p.variants.map((v) => unitAbbr(v.unitId)))].join(', '))}</div></td>
        <td class="right num">${priceRange(p)}</td>
        <td class="no-row-click">${state.modules.inventory ? p.variants.map((v) => `<div class="row small" style="gap:6px;margin:2px 0">${switchEl(v.available !== false, `data-onchange="availToggle" data-v="${v.id}"`)}<span class="${v.available === false ? '' : 'muted'}" style="${v.available === false ? 'color:var(--red);font-weight:600' : ''}">${L(v.name)}${v.available === false ? ` · ${tr('неналичен', 'not available')}` : ''}</span></div>`).join('') : '—'}</td>
        <td>${p.active ? badge(tr('Активен', 'Active'), 'green', true) : badge(tr('Скрит', 'Hidden'), 'gray', true)}</td>
      </tr>`;
    })
    .join('');
  const chips = [{ id: 'all', name: bi('Всички', 'All') }, ...state.categories]
    .map((c) => `<button type="button" class="chip ${f.cat === c.id ? 'on' : ''}" data-action="productsCat" data-id="${c.id}">${L(c.name)}</button>`)
    .join('');
  return `
    ${pageHead(tr('Продукти', 'Products'), tr('Всеки продукт има разфасовки със собствен код, мерна единица и базова цена. Снимките се качват от тук.', 'Each product has pack sizes with their own code, unit and base price. Images are uploaded here.'), btn(tr('Нов продукт', 'New product'), { href: '#/admin/products/new', icon: 'plus', variant: 'primary' }))}
    <div class="row wrap mb-3">
      <div class="input-group" style="width:300px">${ic('search', 16)}<input class="input" placeholder="${esc(tr('Търсене по име или код…', 'Search by name or code…'))}" value="${esc(f.q)}" data-bind="ui.products.q" data-rerender data-fk="products-q"></div>
      <div class="row wrap">${chips}</div>
    </div>
    <div class="card">${
      list.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>${tr('Продукт', 'Product')}</th><th>${tr('Категория', 'Category')}</th><th>${tr('Разфасовки', 'Pack sizes')}</th><th class="right">${tr('Базова цена без ДДС', 'Base price excl. VAT')}</th><th>${tr('Наличност', 'Stock')}</th><th>${tr('Статус', 'Status')}</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : emptyState('package', tr('Няма намерени продукти', 'No products found'))
    }</div>`;
}
ACTIONS.productsCat = (d) => {
  ui.products.cat = d.id;
  render();
};

/* ---------- Editor ---------- */
function blankVariant() {
  return { id: uid('v'), sku: '', name: bi('', ''), unitId: 'pc', min: '1', step: '1', priceStr: '', priceBasis: 'unit', contentStr: '', contentUnit: 'kg', contentApprox: true, availableDraft: true };
}
function ensureDraft(id) {
  if (ui.pd && ui.pd._route === id) return ui.pd;
  ui.pdErrors = {};
  if (id === 'new') {
    ui.pd = { _route: id, id: 'new', name: bi('', ''), description: bi('', ''), categoryId: state.categories[0].id, labels: [], active: true, images: [], variants: [blankVariant()] };
  } else {
    const p = byId(state.products, id);
    if (!p) return null;
    ui.pd = clone(p);
    ui.pd._route = id;
    ui.pd.variants.forEach((v) => {
      v.priceStr = moneyInput(v.basePrice);
      v.min = String(v.min).replace('.', state.lang === 'en' ? '.' : ',');
      v.step = String(v.step).replace('.', state.lang === 'en' ? '.' : ',');
      v.contentStr = v.content ? String(v.content.qty).replace('.', state.lang === 'en' ? '.' : ',') : '';
      v.contentUnit = v.content ? v.content.unitId : 'kg';
      v.contentApprox = v.content ? v.content.approx : false;
      v.availableDraft = v.available !== false;
    });
  }
  return ui.pd;
}

function pageProductEdit(id) {
  const d = ensureDraft(id);
  if (!d) return emptyState('package', tr('Продуктът не е намерен', 'Product not found'), '', btn(tr('Към продуктите', 'To products'), { href: '#/admin/products' }));
  const e = ui.pdErrors;
  const isNew = d.id === 'new';
  const err = (k) => (e[k] ? `<div class="err">${esc(e[k])}</div>` : '');
  const inv = (k) => (e[k] ? 'invalid' : '');

  const variants = d.variants
    .map(
      (v, i) => `<tr>
      <td><input class="input sm ${inv(`v${i}sku`)}" style="width:88px" value="${esc(v.sku)}" data-bind="ui.pd.variants.${i}.sku" placeholder="SK-400"></td>
      <td><div class="stack-sm" style="min-width:200px"><div class="row">${langOn() ? '<span class="lang-tag">BG</span>' : ''}<input class="input sm ${inv(`v${i}name`)}" value="${esc(v.name.bg)}" data-bind="ui.pd.variants.${i}.name.bg" placeholder="Опаковка ~700 г"></div>${langOn() ? `<div class="row"><span class="lang-tag">EN</span><input class="input sm ${inv(`v${i}name`)}" value="${esc(v.name.en)}" data-bind="ui.pd.variants.${i}.name.en" placeholder="Pack ~700 g"></div>` : ''}
        <div class="row" title="${esc(tr('Колко съдържа една единица, например 0,7 кг в опаковка', 'How much one unit contains, e.g. 0.7 kg in a pack'))}"><span class="tiny muted" style="width:62px">${tr('Съдържание', 'Content')}</span><input class="input sm num-in" style="width:58px" value="${esc(v.contentStr)}" data-bind="ui.pd.variants.${i}.contentStr" placeholder="0,7"><select class="select sm" style="width:62px" data-bind="ui.pd.variants.${i}.contentUnit">${options(state.units.filter((u) => u.dimension !== 'count'), v.contentUnit, (u) => loc(u.abbr))}</select><label class="check tiny"><input type="checkbox" ${v.contentApprox ? 'checked' : ''} data-bind="ui.pd.variants.${i}.contentApprox"> ${tr('прибл.', 'approx.')}</label></div></div></td>
      <td><select class="select sm" style="width:78px" data-bind="ui.pd.variants.${i}.unitId">${options(state.units, v.unitId, (u) => loc(u.abbr))}</select></td>
      ${state.modules.minQuantity ? `<td><input class="input sm num-in" style="width:54px" value="${esc(v.min)}" data-bind="ui.pd.variants.${i}.min"></td>
      <td><input class="input sm num-in" style="width:54px" value="${esc(v.step)}" data-bind="ui.pd.variants.${i}.step"></td>` : ''}
      <td><div class="input-suffix" style="width:96px"><input class="input sm num-in ${inv(`v${i}price`)}" value="${esc(v.priceStr)}" data-bind="ui.pd.variants.${i}.priceStr" placeholder="0,00"><span>€</span></div><select class="select sm mt-1" style="width:96px" data-bind="ui.pd.variants.${i}.priceBasis" title="${esc(tr('Цената е за', 'Price is per'))}"><option value="unit" ${v.priceBasis !== 'content' ? 'selected' : ''}>${tr('за брой', 'per piece')}</option><option value="content" ${v.priceBasis === 'content' ? 'selected' : ''}>${tr('за кг/л', 'per kg/l')}</option></select></td>
      ${state.modules.inventory ? `<td><label class="check small"><input type="checkbox" ${v.availableDraft !== false ? 'checked' : ''} data-bind="ui.pd.variants.${i}.availableDraft"> ${tr('Наличен', 'Available')}</label></td>` : ''}
      <td class="right">${btn('', { action: 'pdDelVariant', data: { i }, icon: 'trash', variant: 'ghost', size: 'sm', title: tr('Премахни', 'Remove'), disabled: d.variants.length === 1 })}</td>
    </tr>`,
    )
    .join('');

  const images = d.images
    .map(
      (img, i) => `<div class="img-tile ${i === 0 ? 'main' : ''}"><img src="${img.src}" alt="">
      ${i === 0 ? `<span class="main-tag">${badge(tr('Основна', 'Main'), 'green')}</span>` : ''}
      <div class="tools">
        ${i > 0 ? `<button type="button" data-action="pdImg" data-op="main" data-i="${i}" title="${esc(tr('Направи основна', 'Make main'))}">${ic('star', 14)}</button>` : ''}
        ${i > 0 ? `<button type="button" data-action="pdImg" data-op="left" data-i="${i}" title="${esc(tr('Наляво', 'Move left'))}">${ic('chevronLeft', 14)}</button>` : ''}
        ${i < d.images.length - 1 ? `<button type="button" data-action="pdImg" data-op="right" data-i="${i}" title="${esc(tr('Надясно', 'Move right'))}">${ic('chevronRight', 14)}</button>` : ''}
        <button type="button" data-action="pdImg" data-op="del" data-i="${i}" title="${esc(tr('Изтрий', 'Delete'))}">${ic('trash', 14)}</button>
      </div></div>`,
    )
    .join('');

  const labelChips = [
    ['new', tr('Ново', 'New')],
    ['top', tr('Топ', 'Top')],
  ]
    .map(([k, l]) => `<button type="button" class="chip ${d.labels.includes(k) ? 'on' : ''}" data-action="pdLabel" data-id="${k}">${d.labels.includes(k) ? ic('check', 14) : ''}${esc(l)}</button>`)
    .join('');

  return `
    ${pageHead(isNew ? tr('Нов продукт', 'New product') : loc(d.name) || tr('Продукт', 'Product'), langOn() ? tr('Всички текстове са на български и английски.', 'All texts are in Bulgarian and English.') : '', `${btn(tr('Отказ', 'Cancel'), { href: '#/admin/products' })}${btn(tr('Запази', 'Save'), { action: 'pdSave', icon: 'save', variant: 'primary' })}`)}
    ${Object.keys(e).length ? `<div class="callout amber mb-4">${ic('alert', 16)}<div>${tr('Има непопълнени полета. Проверете маркираните полета.', 'Some fields are missing. Check the highlighted fields.')}</div></div>` : ''}
    <div class="grid g-main-wide">
      <div class="stack">
        ${card(tr('Основни данни', 'Basic details'), `<div class="stack">
          ${
            langOn()
              ? field(tr('Име', 'Name'), `<div class="lang-pair"><div class="row"><span class="lang-tag">BG</span><input class="input ${inv('name.bg')}" value="${esc(d.name.bg)}" data-bind="ui.pd.name.bg"></div><div class="row"><span class="lang-tag">EN</span><input class="input ${inv('name.en')}" value="${esc(d.name.en)}" data-bind="ui.pd.name.en"></div></div>${err('name.bg')}${err('name.en')}`)
              : field(tr('Име', 'Name'), `<input class="input ${inv('name.bg')}" value="${esc(d.name.bg)}" data-bind="ui.pd.name.bg">${err('name.bg')}`)
          }
          ${
            langOn()
              ? field(tr('Описание', 'Description'), `<div class="lang-pair"><div><span class="lang-tag">BG</span><textarea class="textarea mt-1" data-bind="ui.pd.description.bg">${esc(d.description.bg)}</textarea></div><div><span class="lang-tag">EN</span><textarea class="textarea mt-1" data-bind="ui.pd.description.en">${esc(d.description.en)}</textarea></div></div>`)
              : field(tr('Описание', 'Description'), `<textarea class="textarea" data-bind="ui.pd.description.bg">${esc(d.description.bg)}</textarea>`)
          }
          <div class="grid g-2">
            ${field(tr('Категория', 'Category'), `<select class="select" data-bind="ui.pd.categoryId">${options(state.categories, d.categoryId)}</select>`)}
            ${field(tr('Видим за партньорите', 'Visible to partners'), switchEl(d.active, 'data-bind="ui.pd.active" data-rerender',d.active ? tr('Активен', 'Active') : tr('Скрит', 'Hidden')))}
          </div>
          ${field(tr('Етикети', 'Labels'), `<div class="row wrap">${labelChips}</div>`, tr('Показват се върху продукта в портала за партньори.', 'Shown on the product in the partner portal.'))}
        </div>`)}
      </div>
      <div class="stack">
        ${card(
          tr('Снимки', 'Images'),
          `<div class="img-grid">${images}<label class="img-add">${ic('upload', 20)}<span>${tr('Качи снимки', 'Upload images')}</span><input type="file" accept="image/*" multiple data-onchange="pdUpload"></label></div>
          <div class="hint mt-3">${tr('Първата снимка е основна. Наредете ги със стрелките. Снимките се оразмеряват автоматично.', 'The first image is the main one. Reorder with the arrows. Images are resized automatically.')}</div>`,
        )}
        ${!isNew ? card(tr('Цени по ценови групи', 'Prices by price group'), pricePreviewTable(d), { sub: tr('От ценовата листа, без ДДС / с ДДС', 'From the price list, excl. / incl. VAT'), actions: btn(tr('Ценова листа', 'Price list'), { action: 'goPriceList', size: 'sm', variant: 'ghost', icon: 'file' }) }) : ''}
      </div>
    </div>
    <div class="mt-4">
        ${card(
          tr('Разфасовки', 'Pack sizes'),
          `<div class="table-wrap"><table class="table compact tight"><thead><tr><th>${tr('Код', 'Code')}</th><th>${tr('Разфасовка', 'Pack size')}</th><th>${tr('Мярка', 'Unit')}</th>${state.modules.minQuantity ? `<th>${tr('Мин.', 'Min')}</th><th>${tr('Стъпка', 'Step')}</th>` : ''}<th>${tr('Базова цена', 'Base price')}</th>${state.modules.inventory ? `<th>${tr('Наличност', 'Stock')}</th>` : ''}<th></th></tr></thead><tbody>${variants}</tbody></table></div>
          ${Object.keys(e).some((k) => k.startsWith('v')) ? `<div class="err mt-2">${langOn() ? tr('Всяка разфасовка трябва да има код, име на двата езика и цена.', 'Each pack size needs a code, a name in both languages and a price.') : tr('Всяка разфасовка трябва да има код, име и цена.', 'Each pack size needs a code, a name and a price.')}</div>` : ''}
          <div class="row between mt-3">${btn(tr('Добави разфасовка', 'Add pack size'), { action: 'pdAddVariant', icon: 'plus', size: 'sm' })}<span class="hint">${tr('Базовата цена е без ДДС. Цената за всяка ценова група е в „Цени → Ценова листа“. Без отметка „Наличен“ разфасовката се показва като „Неналичен в момента“ и не може да се поръча.', 'The base price excludes VAT. The price for each price group is in “Prices → Price list”. Without “Available” the pack shows as “Not available at the moment” and cannot be ordered.')}</span></div>`,
          { sub: tr('Всяка разфасовка е отделен ред в бързата поръчка на партньора.', "Each pack size is a separate row in the partner's quick order.") },
        )}
    </div>`;
}

function pricePreviewTable(d) {
  const rows = d.variants
    .filter((v) => state.priceList[v.id])
    .map((v) => {
      const per = perContent(v) ? `/${unitAbbr(v.content.unitId)}` : '';
      return `<tr class="cat-row"><td colspan="3">${esc(loc(v.name))}</td></tr>${state.priceCategories.map((g) => `<tr><td>${L(g.name)}</td><td class="right num">${money(listPrice(v.id, g.id))}${per}</td><td class="right num strong">${money(withVat(listPrice(v.id, g.id)))}${per}</td></tr>`).join('')}`;
    })
    .join('');
  return rows ? `<table class="table compact qo-table"><tbody>${rows}</tbody></table>` : `<div class="muted small">${tr('Цените се попълват в ценовата листа след запазване.', 'Prices are filled in the price list after saving.')}</div>`;
}
ACTIONS.goPriceList = () => {
  ui.pricingTab = 'list';
  location.hash = '#/admin/pricing';
};

ACTIONS.pdLabel = (d) => {
  const l = ui.pd.labels;
  ui.pd.labels = l.includes(d.id) ? l.filter((x) => x !== d.id) : [...l, d.id];
  render();
};
ACTIONS.pdAddVariant = () => {
  ui.pd.variants.push(blankVariant());
  render();
};
ACTIONS.pdDelVariant = (d) => {
  if (ui.pd.variants.length > 1) ui.pd.variants.splice(Number(d.i), 1);
  render();
};
ACTIONS.pdImg = (d) => {
  const imgs = ui.pd.images;
  const i = Number(d.i);
  if (d.op === 'del') imgs.splice(i, 1);
  if (d.op === 'main') imgs.unshift(imgs.splice(i, 1)[0]);
  if (d.op === 'left' && i > 0) [imgs[i - 1], imgs[i]] = [imgs[i], imgs[i - 1]];
  if (d.op === 'right' && i < imgs.length - 1) [imgs[i + 1], imgs[i]] = [imgs[i], imgs[i + 1]];
  render();
};
ACTIONS.pdUpload = async (d, el) => {
  const files = [...(el.files || [])].slice(0, 6);
  if (!files.length) return;
  toast(tr('Снимките се оразмеряват…', 'Resizing images…'), 'info');
  for (const f of files) {
    try {
      ui.pd.images.push({ id: uid('img'), src: await resizeImage(f) });
    } catch {
      toast(tr(`Файлът ${f.name} не е снимка.`, `${f.name} is not an image.`), 'warn');
    }
  }
  render();
  toast(tr(`Качени снимки: ${files.length}. Не забравяйте да запазите продукта.`, `${files.length} image(s) uploaded. Remember to save the product.`));
};

ACTIONS.pdSave = () => {
  const d = ui.pd;
  const e = {};
  if (!d.name.bg.trim()) e['name.bg'] = langOn() ? tr('Въведете име на български.', 'Enter the Bulgarian name.') : tr('Въведете име на продукта.', 'Enter the product name.');
  if (langOn() && !d.name.en.trim()) e['name.en'] = tr('Липсва превод на английски — платформата е двуезична.', 'English translation missing — the platform is bilingual.');
  d.variants.forEach((v, i) => {
    if (!String(v.sku).trim()) e[`v${i}sku`] = 1;
    if (!v.name.bg.trim() || (langOn() && !v.name.en.trim())) e[`v${i}name`] = 1;
    if (parseMoney(v.priceStr) <= 0) e[`v${i}price`] = 1;
  });
  ui.pdErrors = e;
  if (Object.keys(e).length) {
    toast(tr('Продуктът не е запазен: има непопълнени полета.', 'Not saved: some fields are missing.'), 'warn');
    return render();
  }
  const isNew = d.id === 'new';
  const old = isNew ? null : byId(state.products, d.id);
  const p = clone(d);
  delete p._route;
  if (isNew) p.id = uid('p');
  if (!p.images.length) p.images = [{ id: uid('img'), src: productArt({ 'c-cheese': 'cheese', 'c-kash': 'kashkaval', 'c-yog': 'yogurt' }[p.categoryId] || 'butter') }];
  p.variants = p.variants.map((v) => {
    const unit = unitOf(v.unitId);
    // Without the minimum-quantity module every pack is ordered from one unit (a fraction for fractional units).
    const floor = unit.fractional ? 0.001 : 1;
    const min = state.modules.minQuantity ? Math.max(floor, parseQty(v.min) || 1) : floor;
    const step = state.modules.minQuantity ? Math.max(floor, parseQty(v.step) || 1) : floor;
    const cq = parseQty(v.contentStr);
    const content = cq > 0 ? { qty: roundQty(cq), unitId: v.contentUnit, approx: !!v.contentApprox } : null;
    return { id: v.id, sku: v.sku.trim(), name: { bg: v.name.bg.trim(), en: v.name.en.trim() }, unitId: v.unitId, min, step, basePrice: parseMoney(v.priceStr), priceBasis: v.priceBasis === 'content' && content ? 'content' : 'unit', content, available: v.availableDraft !== false, stock: null };
  });
  if (isNew) {
    state.products.push(p);
    audit(bi(`Създаде продукт „${p.name.bg}“`, `Created product “${p.name.en}”`));
  } else {
    const changes = p.variants
      .map((v) => {
        const ov = old.variants.find((x) => x.id === v.id);
        return ov && ov.basePrice !== v.basePrice ? `${v.name.bg}: ${(ov.basePrice / 100).toFixed(2).replace('.', ',')} € → ${(v.basePrice / 100).toFixed(2).replace('.', ',')} €` : null;
      })
      .filter(Boolean);
    state.products[state.products.indexOf(old)] = p;
    audit(
      changes.length
        ? bi(`Промени базовата цена на „${p.name.bg}“ (${changes.join('; ')})`, `Changed base price of “${p.name.en}”`)
        : bi(`Редактира продукт „${p.name.bg}“`, `Edited product “${p.name.en}”`),
    );
  }
  ui.pd = null;
  saveState();
  toast(tr(`Продуктът „${loc(p.name)}“ е запазен. Партньорите виждат промените веднага.`, `Product “${loc(p.name)}” saved. Partners see the changes immediately.`));
  if (isNew) location.hash = `#/admin/products/${p.id}`;
  else render();
};

ACTIONS.availToggle = (d, el) => {
  const { product, variant } = variantInfo(d.v);
  variant.available = el.checked;
  audit(bi(`Маркира „${variantName(variant.id, 'bg')}“ като ${el.checked ? 'наличен' : 'неналичен в момента'}`, `Marked “${variantName(variant.id, 'en')}” as ${el.checked ? 'available' : 'not available at the moment'}`));
  commit();
  toast(el.checked ? tr(`„${loc(product.name)} ${loc(variant.name)}“ отново може да се поръчва.`, `“${loc(product.name)} ${loc(variant.name)}” can be ordered again.`) : tr(`„${loc(product.name)} ${loc(variant.name)}“ е маркиран като неналичен в момента.`, `“${loc(product.name)} ${loc(variant.name)}” is marked as not available at the moment.`), el.checked ? 'success' : 'info');
};

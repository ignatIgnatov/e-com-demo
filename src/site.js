/* Partner portal: only partners with an account use the system (no guest catalogue, no shop for end customers).
   Without an account a visitor sees only the sign-in screen; accounts are created by the admin (Р25). */

const isLoggedIn = () => !!state.session.loggedIn;

function pageSiteHome() {
  if (!isLoggedIn()) return pageSignIn();
  const p = currentPartner();
  const f = ui.site;
  const top = `<div class="p-banner"><div class="pi">${ic('userCheck', 18)}</div><div class="grow"><div class="strong">${tr(`Здравейте, ${p.contact.split(' ')[0]}!`, `Hello, ${p.contact.split(' ')[0]}!`)}</div><div class="small muted">${tr('Виждате вашите цени. Цените са с ДДС.', 'You see your prices. Prices include VAT.')}${minOrderOf(p) ? ` ${tr(`Минимална поръчка: ${money(minOrderOf(p))} с ДДС.`, `Minimum order: ${money(minOrderOf(p))} incl. VAT.`)}` : ''}</div></div>${btn(tr('Бърза поръчка', 'Quick order'), { href: '#/partner/order', icon: 'cart', variant: 'primary' })}</div>`;

  const q = f.q.trim().toLowerCase();
  const products = state.products.filter(
    (pr) => pr.active && (f.cat === 'all' || pr.categoryId === f.cat) && (!q || `${pr.name.bg} ${pr.name.en} ${pr.description.bg} ${pr.description.en}`.toLowerCase().includes(q)),
  );
  const chips = [{ id: 'all', name: bi('Всички', 'All') }, ...state.categories]
    .map((c) => `<button type="button" class="chip ${f.cat === c.id ? 'on' : ''}" data-action="siteCat" data-id="${c.id}">${L(c.name)}</button>`)
    .join('');

  const content = `${top}
    ${promoCarousel(p)}
    <div class="row between wrap mb-3" style="gap:10px">
      <h2 style="font-size:20px">${tr('Нашите продукти', 'Our products')}</h2>
      <div class="row wrap" style="gap:10px"><div class="input-group" style="width:240px">${ic('search', 16)}<input class="input" placeholder="${esc(tr('Търсене…', 'Search…'))}" value="${esc(f.q)}" data-bind="ui.site.q" data-rerender data-fk="site-q"></div><div class="row wrap">${chips}</div></div>
    </div>
    ${products.length ? `<div class="cat-grid">${products.map((pr) => productCard(pr, p)).join('')}</div>` : `<div class="card">${emptyState('search', tr('Няма намерени продукти', 'No products found'))}</div>`}`;
  return portalShell(content, 'home');
}

/** Signed-in partner: "Pack size" field, the price of the chosen pack (with VAT) and an add button (Р20, Р23). */
function packPicker(pr, p) {
  let v = byId(pr.variants, ui.site.sel[pr.id]);
  if (!v) v = pr.variants.find((x) => inStock(x)) || pr.variants[0];
  const price = computePrice(v.id, p.priceCategoryId, 0);
  const out = !inStock(v);
  const qtyText = ui.site.qty[pr.id] ?? num(v.min);
  const select =
    pr.variants.length > 1
      ? `<select class="select sm" data-onchange="siteSel" data-id="${pr.id}" aria-label="${esc(tr('Разфасовка', 'Pack size'))}">${pr.variants
          .map((x) => `<option value="${x.id}" ${x.id === v.id ? 'selected' : ''} ${!inStock(x) ? 'disabled' : ''}>${esc(loc(x.name))}${!inStock(x) ? ` (${esc(tr('неналичен', 'not available'))})` : ''}</option>`)
          .join('')}</select>`
      : `<div class="strong small">${L(v.name)}</div>`;
  return `<div class="vprice">
    <div class="row" style="gap:8px;align-items:flex-end">
      <div class="field grow"><label>${tr('Разфасовка', 'Pack size')}</label>${select}</div>
      <div class="field"><label>${tr('Брой', 'Quantity')}</label><div class="stepper">
        <button type="button" data-action="siteQty" data-id="${pr.id}" data-v="${v.id}" data-dir="-1" aria-label="−">${ic('minus', 14)}</button>
        <input value="${esc(qtyText)}" inputmode="decimal" data-bind="ui.site.qty.${pr.id}" data-fk="sq-${pr.id}" style="width:48px" aria-label="${esc(tr('Брой', 'Quantity'))}" ${out ? 'disabled' : ''}>
        <button type="button" data-action="siteQty" data-id="${pr.id}" data-v="${v.id}" data-dir="1" aria-label="+">${ic('plus', 14)}</button>
      </div></div>
    </div>
    <div class="row between mt-2"><div>${priceWithPromo(price, v)}<div class="tiny muted">${tr('с ДДС', 'incl. VAT')}${basisNote(price, true) ? ` · ${esc(basisNote(price, true))}` : ''}</div>${stockBadge(v) ? `<div class="mt-1">${stockBadge(v)}</div>` : ''}</div>
      ${btn(tr('Добави', 'Add'), { action: 'siteAdd', data: { id: v.id, product: pr.id }, icon: 'plus', variant: 'primary', size: 'sm', disabled: out })}</div>
  </div>`;
}
ACTIONS.siteQty = (d) => {
  const { variant } = variantInfo(d.v);
  const cur = parseQty(ui.site.qty[d.id] ?? variant.min);
  const next = Number(d.dir) > 0 ? (cur < variant.min ? variant.min : roundQty(cur + variant.step)) : Math.max(variant.min, roundQty(cur - variant.step));
  ui.site.qty[d.id] = num(next);
  render();
};
ACTIONS.siteSel = (d, el) => {
  ui.site.sel[d.id] = el.value;
  delete ui.site.qty[d.id];
  render();
};

/** "12,30 €" or, with a promotion, the old price struck through and the new one (with VAT, per unit). */
function priceWithPromo(price, v) {
  const per = `<span class="muted small" style="font-weight:400">/ ${esc(unitAbbr(v.unitId))}</span>`;
  if (!price.promo) return `<div class="strong num nowrap">${money(withVat(price.unit))} ${per}</div>`;
  return `<div class="row nowrap" style="gap:6px;align-items:baseline"><span class="strike small num">${money(withVat(price.listUnit))}</span><span class="strong num promo-price">${money(withVat(price.unit))}</span> ${per}</div>`;
}

function productCard(pr, p) {
  const allOut = pr.variants.every((v) => !inStock(v));
  const promo = p ? activePromoFor(pr, p.priceCategoryId) : null;
  const labels = `${labelBadges(pr, promo)}${allOut ? badge(tr('Неналичен в момента', 'Not available at the moment'), 'red') : ''}`;
  return `<div class="card pcard">
    <button type="button" class="pimg-btn" data-action="zoomImage" data-id="${pr.id}" title="${esc(tr('По-голяма снимка', 'Bigger image'))}"><img class="pimg" src="${productImage(pr)}" alt="${esc(loc(pr.name))}"></button>
    <div class="pbody">
      <div class="row between"><span class="tiny muted">${L(byId(state.categories, pr.categoryId)?.name)}</span><div class="row">${labels}</div></div>
      <h3 class="pname"><a href="${productHref(pr)}">${L(pr.name)}</a></h3>
      <div class="pdesc">${L(pr.description)}</div>
      ${p ? packPicker(pr, p) : `<div class="tiny muted">${tr('Разфасовки', 'Pack sizes')}</div><div class="packs">${pr.variants.map((v) => `<span class="pack">${L(v.name)}</span>`).join('')}</div>`}
    </div>
  </div>`;
}

ACTIONS.siteCat = (d) => {
  ui.site.cat = d.id;
  render();
};

/* ---------- Promotions carousel on the partner's start page ---------- */
// Centred, with arrows on both sides; it moves one product every few seconds without end: after the last product
// come the first ones again. The products are drawn twice, and the track jumps back by one set where both look the
// same, so the jump is not seen.
// The module setting „section_promotions.autoplay_seconds“ (default 5; 0 — only with the arrows).
const PROMO_AUTO_MS = 5000;
/** compact: the lower variant above the quick order — the image on the left, quantity and button in one row. */
function promoCarousel(p, { compact = false } = {}) {
  if (!state.modules.promoCarousel) return '';
  const items = promoProducts(p);
  if (!items.length) return '';
  const card = compact ? promoCardCompact : promoCard;
  const cards = items.map(({ pr, promo }) => card(pr, promo, p)).join('') + items.map(({ pr, promo }) => card(pr, promo, p, true)).join('');
  const arrow = (dir, icon, label) => `<button type="button" class="promo-arrow ${dir > 0 ? 'next' : 'prev'}" data-action="promoScroll" data-dir="${dir}" aria-label="${esc(label)}" title="${esc(label)}">${ic(icon, 20)}</button>`;
  return `<section class="promo-strip${compact ? ' compact mb-4' : ' mb-5'}">
    <div class="promo-head"><h2>${tr('Промоции', 'Promotions')}</h2><div class="small muted">${tr('Вашите цени с ДДС, до края на промоцията.', 'Your prices incl. VAT, until the end of the promotion.')}</div></div>
    <div class="promo-carousel">
      ${arrow(-1, 'chevronLeft', tr('Предишни продукти', 'Previous products'))}
      <div class="promo-track" data-keep-scroll="promo" role="region" aria-label="${esc(tr('Продукти на промоция', 'Products on promotion'))}">${cards}</div>
      ${arrow(1, 'chevronRight', tr('Следващи продукти', 'Next products'))}
    </div>
  </section>`;
}
/** The width of one card with its gap, and of one whole set of products. */
function promoGeometry(track) {
  const gap = parseFloat(getComputedStyle(track).columnGap) || 14;
  const step = promoCardWidth(track) + gap;
  return { step, set: track.querySelectorAll('.promo-card:not(.clone)').length * step };
}
/** Back into the first set: the second set looks the same, so the jump is not seen. */
function promoWrap(track) {
  const { set } = promoGeometry(track);
  if (set && track.scrollLeft >= set - 1) track.scrollLeft -= set;
}
/** One product forward or back, without end in both directions. */
function promoStep(track, dir) {
  if (track.closest('.promo-carousel').classList.contains('fits')) return;
  const { step, set } = promoGeometry(track);
  promoWrap(track);
  if (dir < 0 && track.scrollLeft < step - 1) track.scrollLeft += set;
  track.scrollTo({ left: track.scrollLeft + dir * step, behavior: 'smooth' });
}
// A swipe or a trackpad scroll that ends in the second set goes back into the first one, too.
document.addEventListener('scrollend', (e) => e.target.classList?.contains('promo-track') && promoWrap(e.target), true);
ACTIONS.promoScroll = (d, el) => {
  ui.promoPauseUntil = Date.now() + 2 * PROMO_AUTO_MS; // a manual move pauses the automatic one for a while
  promoStep(el.closest('.promo-carousel').querySelector('.promo-track'), Number(d.dir));
};
/**
 * After each render and on resize: the track is as wide as the whole cards that fit, centred between the arrows, so
 * no card is cut at the edges. When all products fit, the arrows hide and nothing moves.
 */
const PROMO_CARD = 240;
// The width of one card as drawn (the compact variant is wider and lower).
const promoCardWidth = (track) => track.querySelector('.promo-card')?.getBoundingClientRect().width || PROMO_CARD;
function syncCarousels() {
  document.querySelectorAll('.promo-carousel').forEach((box) => {
    const track = box.querySelector('.promo-track');
    const gap = parseFloat(getComputedStyle(track).columnGap) || 14;
    const cs = getComputedStyle(box);
    // The carousel is as wide as its cards (centred), so the room comes from the page around it.
    const room = box.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const count = track.querySelectorAll('.promo-card:not(.clone)').length;
    const w = promoCardWidth(track);
    const shown = Math.min(count, Math.max(1, Math.floor((room + gap) / (w + gap))));
    track.style.maxWidth = `${shown * w + (shown - 1) * gap}px`;
    // All fit: one set, centred, and nothing moves.
    box.classList.toggle('fits', count <= shown);
    if (count <= shown) track.scrollLeft = 0;
  });
}
window.addEventListener('resize', syncCarousels);
// The automatic move waits while the pointer or the focus is on the carousel, while a dialog is open, in a hidden tab
// and when the system asks for reduced motion.
setInterval(() => {
  const track = document.querySelector('.promo-carousel:not(.fits) .promo-track');
  if (!track || document.hidden || ui.modal || Date.now() < (ui.promoPauseUntil || 0)) return;
  const box = track.closest('.promo-carousel');
  if (box.matches(':hover') || box.contains(document.activeElement)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  promoStep(track, 1);
}, PROMO_AUTO_MS);
function promoCard(pr, promo, p, clone = false) {
  let v = byId(pr.variants, ui.site.sel[pr.id]);
  if (!v || !inStock(v)) v = pr.variants.find((x) => inStock(x)) || pr.variants[0];
  const price = computePrice(v.id, p.priceCategoryId, 0);
  const qtyText = ui.site.qty[pr.id] ?? num(v.min);
  const select =
    pr.variants.length > 1
      ? `<select class="select sm" data-onchange="siteSel" data-id="${pr.id}" aria-label="${esc(tr('Разфасовка', 'Pack size'))}">${pr.variants
          .map((x) => `<option value="${x.id}" ${x.id === v.id ? 'selected' : ''} ${!inStock(x) ? 'disabled' : ''}>${esc(loc(x.name))}</option>`)
          .join('')}</select>`
      : `<div class="small strong">${L(v.name)}</div>`;
  return `<div class="card promo-card${clone ? ' clone' : ''}">
    <div class="promo-media"><button type="button" class="pimg-btn" data-action="zoomImage" data-id="${pr.id}" title="${esc(tr('По-голяма снимка', 'Bigger image'))}"><img src="${productImage(pr)}" alt="${esc(loc(pr.name))}"></button>${promoBadge(promo)}</div>
    <div class="promo-body">
      <a class="pname" href="${productHref(pr)}">${L(pr.name)}</a>
      <div class="tiny muted">${tr('до', 'until')} ${esc(fmtDate(promo.to))}</div>
      ${select}
      <div>${priceWithPromo(price, v)}${basisNote(price, true) ? `<div class="tiny muted">${esc(basisNote(price, true))}</div>` : ''}</div>
      <div class="row between" style="gap:8px">
        <span class="small muted">${tr('Брой', 'Quantity')}</span>
        <div class="stepper sm">
          <button type="button" data-action="siteQty" data-id="${pr.id}" data-v="${v.id}" data-dir="-1" aria-label="−">${ic('minus', 13)}</button>
          <input value="${esc(qtyText)}" inputmode="decimal" data-bind="ui.site.qty.${pr.id}" data-fk="${clone ? 'pq2' : 'pq'}-${pr.id}" aria-label="${esc(tr('Брой', 'Quantity'))}">
          <button type="button" data-action="siteQty" data-id="${pr.id}" data-v="${v.id}" data-dir="1" aria-label="+">${ic('plus', 13)}</button>
        </div>
      </div>
      ${btn(tr('Добави към поръчката', 'Add to the order'), { action: 'siteAdd', data: { id: v.id, product: pr.id }, icon: 'cart', variant: 'primary', size: 'sm', cls: 'btn-block' })}
    </div>
  </div>`;
}

/** The lower card above the quick order: image, label, name and price side by side; quantity and button below. */
function promoCardCompact(pr, promo, p, clone = false) {
  let v = byId(pr.variants, ui.site.sel[pr.id]);
  if (!v || !inStock(v)) v = pr.variants.find((x) => inStock(x)) || pr.variants[0];
  const price = computePrice(v.id, p.priceCategoryId, 0);
  const qtyText = ui.site.qty[pr.id] ?? num(v.min);
  const pack =
    pr.variants.length > 1
      ? `<select class="select sm" data-onchange="siteSel" data-id="${pr.id}" aria-label="${esc(tr('Разфасовка', 'Pack size'))}">${pr.variants
          .map((x) => `<option value="${x.id}" ${x.id === v.id ? 'selected' : ''} ${!inStock(x) ? 'disabled' : ''}>${esc(loc(x.name))}</option>`)
          .join('')}</select>`
      : `<div class="tiny muted">${L(v.name)}</div>`;
  return `<div class="card promo-card compact${clone ? ' clone' : ''}">
    <div class="pc-top">
      <button type="button" class="pimg-btn pc-img" data-action="zoomImage" data-id="${pr.id}" title="${esc(tr('По-голяма снимка', 'Bigger image'))}"><img src="${productImage(pr)}" alt="${esc(loc(pr.name))}"></button>
      <div class="pc-info">
        <div class="row" style="gap:6px">${promoBadge(promo)}<span class="tiny muted">${tr('до', 'until')} ${esc(fmtDate(promo.to))}</span></div>
        <a class="pname" href="${productHref(pr)}" target="_blank" rel="noopener">${L(pr.name)}</a>
        ${priceWithPromo(price, v)}
        ${pack}
      </div>
    </div>
    <div class="pc-bottom">
      <div class="stepper sm">
        <button type="button" data-action="siteQty" data-id="${pr.id}" data-v="${v.id}" data-dir="-1" aria-label="−">${ic('minus', 13)}</button>
        <input value="${esc(qtyText)}" inputmode="decimal" data-bind="ui.site.qty.${pr.id}" data-fk="${clone ? 'pc2' : 'pc'}-${pr.id}" aria-label="${esc(tr('Брой', 'Quantity'))}">
        <button type="button" data-action="siteQty" data-id="${pr.id}" data-v="${v.id}" data-dir="1" aria-label="+">${ic('plus', 13)}</button>
      </div>
      ${btn(tr('Добави към поръчката', 'Add to the order'), { action: 'siteAdd', data: { id: v.id, product: pr.id }, icon: 'cart', variant: 'primary', size: 'sm', cls: 'grow' })}
    </div>
  </div>`;
}

/* ---------- Product page (from the catalogue, or in a new tab from the quick order) ---------- */
function pageProduct(id) {
  const pr = byId(state.products, id);
  if (!pr || !pr.active) return portalShell(`<div class="card">${emptyState('search', tr('Продуктът не е намерен', 'Product not found'), '', btn(tr('Към каталога', 'To the catalogue'), { href: '#/partner/home' }))}</div>`, 'home');
  const p = currentPartner();
  const promo = activePromoFor(pr, p.priceCategoryId);
  const cat = byId(state.categories, pr.categoryId);
  const inDraft = pr.variants.filter((v) => (draftOf(p).lines[v.id] || 0) > 0);
  const rows = pr.variants
    .map((v) => {
      const price = computePrice(v.id, p.priceCategoryId, 0);
      return `<tr><td><div class="cell-main">${L(v.name)}</div><div class="cell-sub">${esc(v.sku)}</div></td>${state.modules.minQuantity ? `<td class="nowrap">${tr('мин.', 'min')} ${esc(qtyU(v.min, v.unitId))}${v.step !== v.min ? `, ${tr('стъпка', 'step')} ${esc(num(v.step))}` : ''}</td>` : ''}
        <td class="right nowrap">${priceWithPromo(price, v)}${basisNote(price, true) ? `<div class="tiny muted">${esc(basisNote(price, true))}</div>` : ''}${stockBadge(v) ? `<div class="mt-1">${stockBadge(v)}</div>` : ''}</td></tr>`;
    })
    .join('');
  const content = `
    <div class="crumbs mb-3"><a href="#/partner/home">${tr('Каталог', 'Catalogue')}</a>${ic('chevronRight', 14)}<span>${L(cat?.name)}</span>${ic('chevronRight', 14)}<span class="cur">${L(pr.name)}</span></div>
    <div class="grid product-page">
      <div><button type="button" class="pimg-btn big" data-action="zoomImage" data-id="${pr.id}" title="${esc(tr('Увеличи снимката', 'Enlarge the image'))}"><img src="${productImage(pr)}" alt="${esc(loc(pr.name))}"><span class="zoom-hint">${ic('zoom', 14)} ${tr('Увеличи', 'Enlarge')}</span></button></div>
      <div class="stack">
        <div class="row wrap">${labelBadges(pr, promo)}</div>
        <h1 style="font-size:26px">${L(pr.name)}</h1>
        <p class="muted">${L(pr.description)}</p>
        ${promo ? `<div class="callout amber">${ic('tag', 16)}<div>${tr(`Промоция −${num(promo.percent, 2)}% до ${fmtDate(promo.to)}.`, `Promotion −${num(promo.percent, 2)}% until ${fmtDate(promo.to)}.`)}</div></div>` : ''}
        <div class="card pad">${packPicker(pr, p)}</div>
        ${inDraft.length ? `<div class="callout">${ic('cart', 16)}<div>${tr('Във вашата поръчка', 'In your order')}: ${inDraft.map((v) => `${L(v.name)} — ${esc(qtyWithContent(v.id, draftOf(p).lines[v.id]))}`).join('; ')}</div></div>` : ''}
        <table class="table compact"><thead><tr><th>${tr('Разфасовка', 'Pack size')}</th>${state.modules.minQuantity ? `<th>${tr('Количество', 'Quantity')}</th>` : ''}<th class="right">${tr('Цена с ДДС', 'Price incl. VAT')}</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="row wrap">${btn(tr('Към бързата поръчка', 'Go to quick order'), { href: '#/partner/order', icon: 'cart', variant: 'primary' })}${btn(tr('Към каталога', 'To the catalogue'), { href: '#/partner/home', icon: 'arrowLeft' })}</div>
        <div class="hint">${tr('Добавеното тук влиза в същата чернова, която виждате в „Бърза поръчка“ — и в другия раздел на браузъра.', 'What you add here goes into the same draft you see in “Quick order” — also in the other browser tab.')}</div>
      </div>
    </div>`;
  return portalShell(content, 'product');
}
ACTIONS.siteAdd = (d) => {
  const p = currentPartner();
  const { product, variant } = variantInfo(d.id);
  const cur = draftOf(p).lines[d.id] || 0;
  const want = d.product && ui.site.qty[d.product] != null ? parseQty(ui.site.qty[d.product]) : variant.min;
  const q = fitQty(variant, cur + Math.max(want, 0));
  if (tracksStock(variant) && q > variant.stock) return toast(tr(`Налични са само ${qtyU(variant.stock, variant.unitId)}.`, `Only ${qtyU(variant.stock, variant.unitId)} in stock.`), 'warn');
  setDraftQty(p, d.id, q);
  saveState();
  if (ui.modal) renderModal();
  render();
  if (d.product) delete ui.site.qty[d.product];
  const onOrder = parseRoute().parts[1] === 'order';
  // Above the quick order: the row must be in view, so a search or a category that hides it is cleared.
  if (onOrder && (ui.qo.q || ui.qo.cat !== 'all')) {
    ui.qo.q = '';
    ui.qo.cat = 'all';
  }
  toast(
    onOrder
      ? tr(`В поръчката: ${loc(product.name)} ${loc(variant.name)} — ${qtyWithContent(variant.id, q)}; редът е в таблицата по-долу.`, `In your order: ${loc(product.name)} ${loc(variant.name)} — ${qtyWithContent(variant.id, q)}; the row is in the table below.`)
      : tr(`В поръчката: ${loc(product.name)} ${loc(variant.name)} — ${qtyWithContent(variant.id, q)}; изпратете я от „Бърза поръчка“.`, `In your order: ${loc(product.name)} ${loc(variant.name)} — ${qtyWithContent(variant.id, q)}; send it from “Quick order”.`),
  );
};

/* ---------- Sign in / register / sign out ---------- */
function pageSignIn() {
  if (!ui.login) {
    const last = byId(state.partners, state.session.partnerId);
    ui.login = { email: last && last.status === 'active' ? last.email : '', password: '', error: '' };
  }
  const f = ui.login;
  const t = state.theme;
  const c = state.company;
  return portalShell(
    `<div class="signin-wrap"><div class="card signin-card">
      <div class="signin-logo">${logoMark(t, 26)}</div>
      <h1>${tr('Вход за партньори', 'Partner sign-in')}</h1>
      <p class="muted">${tr('Влезте, за да видите вашите цени и да поръчате.', 'Sign in to see your prices and order.')}</p>
      ${f.error ? `<div class="callout amber mt-3">${ic('alert', 16)}<div>${esc(f.error)}</div></div>` : ''}
      <div class="stack mt-4">
        ${field(tr('Имейл', 'Email'), `<input class="input" type="email" autofocus value="${esc(f.email)}" data-bind="ui.login.email" data-fk="login-email">`)}
        ${field(tr('Парола', 'Password'), `<input class="input" type="password" placeholder="••••••••" value="${esc(f.password)}" data-bind="ui.login.password" data-fk="login-pass">`, tr('В демото паролата не се проверява.', 'In the demo the password is not checked.'))}
        ${btn(tr('Вход', 'Sign in'), { action: 'siteLoginSubmit', icon: 'arrowRight', variant: 'primary', cls: 'btn-block' })}
        <div class="row between"><button type="button" class="link-btn small" data-action="siteForgot">${tr('Забравена парола?', 'Forgot your password?')}</button>${state.site.allowRegistration ? `<button type="button" class="link-btn small" data-action="siteRegister">${tr('Нямате профил? Регистрация', 'No account? Register')}</button>` : ''}</div>
      </div>
      ${state.site.allowRegistration ? '' : `<div class="divider"></div><div class="small muted">${ic('phone', 14)} ${tr('Нямате профил? Свържете се с нас', 'No account yet? Contact us')}: <b>${esc(c.phone)}</b> · ${esc(c.email)}</div>`}
    </div></div>`,
    'signin',
  );
}
ACTIONS.siteLogin = () => {
  ui.login = null;
  if (location.hash !== '#/partner/home') location.hash = '#/partner/home';
  else render();
};
ACTIONS.siteLoginSubmit = () => {
  const f = ui.login;
  const email = String(f.email || '').trim().toLowerCase();
  const p = state.partners.find((x) => x.email.toLowerCase() === email);
  const fail = (msg) => {
    f.error = msg;
    render();
  };
  if (!email) return fail(tr('Въведете имейла си.', 'Enter your email.'));
  if (!p) return fail(tr('Няма профил с този имейл.', 'There is no account with this email.'));
  if (p.status === 'pending') return fail(tr('Регистрацията ви още чака одобрение от доставчика. Ще получите имейл, когато профилът бъде активиран.', 'Your registration is still awaiting approval. You will get an email once the account is activated.'));
  if (p.status === 'declined') return fail(tr('Регистрацията не е одобрена. Свържете се с доставчика.', 'The registration was not approved. Please contact the supplier.'));
  if (p.status === 'blocked') return fail(tr('Достъпът до профила е спрян. Свържете се с доставчика.', 'Access to this account is disabled. Please contact the supplier.'));
  ui.login = null;
  loginAs(p);
};
function loginAs(p, quiet = false) {
  state.session.partnerId = p.id;
  state.session.loggedIn = true;
  ui.qo.raw = {};
  ui.pOrders = { open: {}, hl: null };
  commit();
  if (!quiet) toast(tr(`Добре дошли, ${p.contact.split(' ')[0]}! Вече виждате вашите цени.`, `Welcome, ${p.contact.split(' ')[0]}! You now see your prices.`));
}
function logout(quiet = false) {
  state.session.loggedIn = false;
  ui.login = null;
  ui.qo.raw = {};
  saveState();
  if (location.hash !== '#/partner/home') location.hash = '#/partner/home';
  else render();
  if (!quiet) toast(tr('Излязохте от профила.', 'You signed out.'), 'info');
}
ACTIONS.siteLogout = () => logout();
ACTIONS.siteForgot = () => {
  const email = String((ui.login && ui.login.email) || '').trim();
  toast(email ? tr(`До ${email}: линк за нова парола.`, `To ${email}: a link to set a new password.`) : tr('Въведете имейла си.', 'Enter your email.'), email ? 'email' : 'warn');
};

ACTIONS.siteRegister = () =>
  openModal('siteRegister', {}, { name: '', eik: '', contact: '', phone: '', email: '', address: '', message: '', terms: false, error: '' });
MODALS.siteRegister = () => {
  const f = ui.f;
  const inp = (key, label, type = 'text', attrs = '') => field(label, `<input class="input" type="${type}" value="${esc(f[key])}" data-bind="ui.f.${key}" ${attrs}>`);
  return {
    title: tr('Регистрация на партньор', 'Partner registration'),
    sub: tr('След одобрение от доставчика ще получите имейл и ще виждате вашите цени.', "Once the supplier approves you, you'll get an email and see your prices."),
    size: 'md',
    body: `<div class="stack">
      ${f.error ? `<div class="callout amber">${ic('alert', 16)}<div>${esc(f.error)}</div></div>` : ''}
      <div class="grid g-2">
        <div class="span-2">${inp('name', tr('Име на фирмата', 'Company name'), 'text', 'autofocus')}</div>
        ${inp('eik', tr('ЕИК', 'UIC'))}${inp('contact', tr('Лице за контакт', 'Contact person'))}
        ${inp('email', tr('Имейл', 'Email'), 'email')}${inp('phone', tr('Телефон', 'Phone'), 'tel')}
        <div class="span-2">${inp('address', tr('Адрес за доставка', 'Delivery address'))}</div>
        <div class="span-2">${field(tr('Съобщение (по желание)', 'Message (optional)'), `<textarea class="textarea" style="min-height:60px" data-bind="ui.f.message" placeholder="${esc(tr('напр. какви продукти ви интересуват', 'e.g. which products you are interested in'))}">${esc(f.message)}</textarea>`)}</div>
      </div>
      <label class="check"><input type="checkbox" ${f.terms ? 'checked' : ''} data-bind="ui.f.terms"> ${tr('Съгласен съм с общите условия и политиката за поверителност', 'I agree to the terms and the privacy policy')}</label>
    </div>`,
    foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Изпрати регистрацията', 'Send registration'), { action: 'siteRegisterSubmit', icon: 'check', variant: 'primary' })}`,
  };
};
ACTIONS.siteRegisterSubmit = () => {
  const f = ui.f;
  const v = (k) => String(f[k] || '').trim();
  const fail = (msg) => {
    f.error = msg;
    renderModal();
  };
  if (!v('name') || !v('eik') || !v('contact') || !v('email') || !v('phone')) return fail(tr('Попълнете име на фирмата, ЕИК, лице за контакт, имейл и телефон.', 'Fill in company name, UIC, contact person, email and phone.'));
  if (!/^\S+@\S+\.\S+$/.test(v('email'))) return fail(tr('Имейлът не е валиден.', 'The email is not valid.'));
  if (state.partners.some((p) => p.email.toLowerCase() === v('email').toLowerCase())) return fail(tr('Вече има профил с този имейл. Опитайте да влезете.', 'An account with this email already exists. Try signing in.'));
  if (!f.terms) return fail(tr('Моля, приемете общите условия.', 'Please accept the terms.'));
  const now = Date.now();
  const p = {
    id: uid('p'),
    name: v('name'),
    eik: v('eik'),
    contact: v('contact'),
    phone: v('phone'),
    email: v('email'),
    address: v('address'),
    priceCategoryId: null,
    deliveryDay: null,
    status: 'pending',
    lang: state.lang,
    createdAt: now,
    message: v('message') ? bi(v('message'), v('message')) : null,
  };
  state.partners.push(p);
  notifyAdmin('registration', bi(`Нова регистрация: ${p.name}`, `New registration: ${p.name}`), '#/admin/partners/pending');
  closeModal();
  commit();
  toast(tr('Благодарим! Регистрацията е изпратена за одобрение.', 'Thank you! Your registration was sent for approval.'));
  setTimeout(() => toast(tr(`До ${p.email}: „Получихме вашата регистрация. Ще ви пишем, когато профилът бъде активиран.“`, `To ${p.email}: “We received your registration. We will email you once the account is activated.”`), 'email'), 700);
};

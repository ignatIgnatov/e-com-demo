/* Business rules: prices, pack content, delivery dates, totals. Money = integer euro cents (excl. VAT). */

function variantInfo(variantId) {
  for (const product of state.products) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (variant) return { product, variant };
  }
  return { product: null, variant: null };
}
function variantName(variantId, lang) {
  const { product, variant } = variantInfo(variantId);
  if (!product) return '—';
  const l = lang || state.lang;
  return `${product.name[l] || product.name.bg} — ${variant.name[l] || variant.name.bg}`;
}
const correctionText = (variantId, before, after) =>
  bi(
    `Коригирано количество „${variantName(variantId, 'bg')}“: ${String(before).replace('.', ',')} → ${String(after).replace('.', ',')}`,
    `Quantity changed for “${variantName(variantId, 'en')}”: ${before} → ${after}`,
  );
const groupName = (id) => loc(byId(state.priceCategories, id)?.name);

/* ---------- Pack content (A22): "Pack ~700 g" → 5 packs ≈ 3.5 kg ---------- */
function contentTotal(variant, qty) {
  if (!variant || !variant.content) return null;
  return { qty: roundQty(qty * variant.content.qty), unitId: variant.content.unitId, approx: variant.content.approx };
}
/** Formats a content quantity, using grams for small masses: 0.7 kg → "700 г". */
function fmtContent(qty, unitId, approx = false) {
  const u = unitOf(unitId);
  let text;
  if (u && u.dimension === 'mass' && qty < 1) text = `${num(Math.round(qty * 1000))} ${unitAbbr('g')}`;
  else text = `${num(qty, 2)} ${unitAbbr(unitId)}`;
  return `${approx ? '≈ ' : ''}${text}`;
}
/** Sum of the content of order lines per unit: { kg: {qty, approx}, l: {...} }. */
function contentSummary(lines) {
  const out = {};
  for (const l of lines) {
    const c = contentTotal(variantInfo(l.variantId).variant, l.qty);
    if (!c) continue;
    const x = (out[c.unitId] ||= { qty: 0, approx: false });
    x.qty = roundQty(x.qty + c.qty);
    x.approx = x.approx || c.approx;
  }
  return out;
}
const contentSummaryText = (lines) =>
  Object.entries(contentSummary(lines))
    .map(([unitId, x]) => fmtContent(x.qty, unitId, x.approx))
    .join(' · ');
/** "5 оп. ≈ 3,5 кг" */
function qtyWithContent(variantId, qty) {
  const { variant } = variantInfo(variantId);
  const c = contentTotal(variant, qty);
  return `${qtyU(qty, variant.unitId)}${c && (variant.unitId === 'pk' || c.approx) ? ` ${fmtContent(c.qty, c.unitId, true)}` : ''}`;
}

/* ---------- Prices ---------- */
/** Price list (Р22): the individual price of a variant for a price group; falls back to the base price. */
function listPrice(variantId, groupId) {
  const row = state.priceList[variantId];
  if (row && row[groupId] != null) return row[groupId];
  return variantInfo(variantId).variant.basePrice;
}
const withVat = (cents) => Math.round((cents * (100 + state.vatRate)) / 100);
const perContent = (variant) => variant && variant.priceBasis === 'content' && variant.content;
/** "8,20 €/кг × ~400 г" — how a piece price of a weight product is formed. */
function basisNote(pr, vat = false) {
  if (!perContent(pr.variant)) return '';
  const c = pr.variant.content;
  return `${money(vat ? withVat(pr.perBasis) : pr.perBasis)}/${unitAbbr(c.unitId)} × ${fmtContent(c.qty, c.unitId, false).replace(/^/, c.approx ? '~' : '')}`;
}

function promoStatus(p, at = Date.now()) {
  if (!p.active) return 'off';
  if (at < p.from) return 'upcoming';
  if (at > p.to + DAY - 1) return 'expired';
  return 'active';
}
function activePromoFor(product, catId, at) {
  if (!state.modules.promotions) return null; // the promotions module
  return (
    state.promotions
      .filter(
        (p) =>
          promoStatus(p, at) === 'active' &&
          (p.scope === 'product' ? p.targetId === product.id : p.targetId === product.categoryId) &&
          (!p.priceCategoryIds.length || p.priceCategoryIds.includes(catId)),
      )
      .sort((a, b) => b.percent - a.percent)[0] || null
  );
}

/** Quantity discount rules are per product and count its total content (e.g. kg of all packs). */
const qtyRuleFor = (productId) => (state.modules.quantityDiscounts ? state.qtyDiscounts.find((r) => r.productId === productId && r.active) : null);
const ruleUnit = (product) => product.variants.find((v) => v.content)?.content.unitId || product.variants[0].unitId;
/** Total content of one product across order lines — the basis for its quantity discount. */
function productBasis(lines, productId) {
  let total = 0;
  for (const l of lines) {
    const { product, variant } = variantInfo(l.variantId);
    if (!product || product.id !== productId) continue;
    total += variant.content ? l.qty * variant.content.qty : l.qty;
  }
  return roundQty(total);
}

/**
 * Price pipeline: price-list price for the group (Р22) → promotion (a % off that price for a period) → quantity
 * discount by the product's total content in the order (A22, module off here). Only the final unit price is rounded
 * (half-up to a cent).
 */
function computePrice(variantId, groupId, basisQty = 0, at = Date.now()) {
  const { product, variant } = variantInfo(variantId);
  const base = variant.basePrice;
  const list = listPrice(variantId, groupId);
  let price = list;
  const promo = activePromoFor(product, groupId, at);
  if (promo) price = list * (1 - promo.percent / 100);
  const rule = qtyRuleFor(product.id);
  let tier = null;
  let next = null;
  if (rule) {
    for (const t of [...rule.tiers].sort((a, b) => a.qty - b.qty)) {
      if (basisQty >= t.qty) tier = t;
      else {
        next = t;
        break;
      }
    }
  }
  if (tier) price *= 1 - tier.percent / 100;
  // Weight products: the price list is per kg; one piece = price per kg × approximate pack weight (Р20, A22).
  const factor = perContent(variant) ? variant.content.qty : 1;
  return {
    unit: Math.round(price * factor + 1e-9),
    perBasis: Math.round(price + 1e-9),
    listUnit: Math.round(list * factor + 1e-9),
    basisUnitId: perContent(variant) ? variant.content.unitId : variant.unitId,
    base,
    list,
    promo,
    tier,
    next,
    rule,
    ruleUnit: ruleUnit(product),
    basisQty,
    product,
    variant,
    groupId,
  };
}
/** Re-prices all lines of an order (quantity discounts depend on the whole order). Manual prices stay. */
function repriceOrder(o, at = o.createdAt) {
  const p = byId(state.partners, o.partnerId);
  for (const l of o.lines) {
    if (l.override) continue;
    const { product } = variantInfo(l.variantId);
    l.unit = computePrice(l.variantId, p.priceCategoryId, productBasis(o.lines, product.id), at).unit;
  }
}

const lineTotal = (l) => Math.round(l.unit * l.qty);
function totals(lines) {
  const net = sum(lines, lineTotal);
  const vat = Math.round((net * state.vatRate) / 100);
  return { net, vat, gross: net + vat };
}
const orderTotals = (o) => totals(o.lines);

/** Delivery date: the partner's next delivery day; orders after the cut-off hour move one day later. */
function calcDelivery(partner, createdAt) {
  const [ch, cm] = String(state.notify?.cutoff || '14:00').split(':').map(Number);
  const d = new Date(createdAt);
  const afterCutoff = d.getHours() * 60 + d.getMinutes() >= ch * 60 + (cm || 0);
  let day = addDays(startOfDay(createdAt), afterCutoff ? 2 : 1);
  // Without a delivery day (optional, Р53): the next working day after the cut-off (no Sundays).
  if (!partner || !partner.deliveryDay) return new Date(day).getDay() === 0 ? addDays(day, 1) : day;
  const jsDay = partner.deliveryDay % 7;
  for (let i = 0; i < 7 && new Date(day).getDay() !== jsDay; i++) day = addDays(day, 1);
  return day;
}

const receiptNo = (n) => String(n).padStart(7, '0');

/* ---------- Stock (Р27) ---------- */
const tracksStock = (variant) => state.modules.inventory && variant && variant.stock != null;
const inStock = (variant) => !state.modules.inventory || !variant || (variant.available !== false && (!tracksStock(variant) || variant.stock > 0));
function stockBadge(variant) {
  if (!inStock(variant)) return badge(tr('Неналичен в момента', 'Not available at the moment'), 'red');
  if (!tracksStock(variant)) return '';
  if (variant.stock <= 10) return badge(tr(`Остават ${num(variant.stock)}`, `${num(variant.stock)} left`), 'amber');
  return '';
}

/** The minimum order of the partner's price group, with VAT, in cents (0: none). It applies to every order. */
const minOrderOf = (p) => (p && byId(state.priceCategories, p.priceCategoryId)?.minOrder) || 0;
/** How much is missing to the minimum order (0 when it is reached). */
const minOrderGap = (p, gross) => Math.max(0, minOrderOf(p) - gross);
/** Products of the partner's group with an active promotion now, the biggest discount first. */
function promoProducts(p, at = Date.now()) {
  if (!state.modules.promotions || !p) return [];
  return state.products
    .filter((pr) => pr.active && pr.variants.some((v) => inStock(v)))
    .map((pr) => ({ pr, promo: activePromoFor(pr, p.priceCategoryId, at) }))
    .filter((x) => x.promo)
    .sort((a, b) => b.promo.percent - a.promo.percent);
}

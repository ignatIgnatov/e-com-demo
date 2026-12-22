/* Partner portal: only partners with an account use the system (no guest catalogue, no shop for end customers).
   Without an account a visitor sees only the sign-in screen; accounts are created by the admin (Р25). */

const isLoggedIn = () => !!state.session.loggedIn;

function pageSiteHome() {
  if (!isLoggedIn()) return pageSignIn();
  const p = currentPartner();
  const f = ui.site;
  const top = `<div class="p-banner"><div class="pi">${ic('userCheck', 18)}</div><div class="grow"><div class="strong">${tr(`Здравейте, ${p.contact.split(' ')[0]}!`, `Hello, ${p.contact.split(' ')[0]}!`)}</div><div class="small muted">${tr(`Виждате вашите цени — ценова група „${groupName(p.priceCategoryId)}“. Цените са с ДДС.`, `You see your own prices — price group “${groupName(p.priceCategoryId)}”. Prices include VAT.`)}</div></div>${btn(tr('Бърза поръчка', 'Quick order'), { href: '#/partner/order', icon: 'cart', variant: 'primary' })}</div>`;

  const q = f.q.trim().toLowerCase();
  const products = state.products.filter(
    (pr) => pr.active && (f.cat === 'all' || pr.categoryId === f.cat) && (!q || `${pr.name.bg} ${pr.name.en} ${pr.description.bg} ${pr.description.en}`.toLowerCase().includes(q)),
  );
  const chips = [{ id: 'all', name: bi('Всички', 'All') }, ...state.categories]
    .map((c) => `<button type="button" class="chip ${f.cat === c.id ? 'on' : ''}" data-action="siteCat" data-id="${c.id}">${L(c.name)}</button>`)
    .join('');

  const content = `${top}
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
    <div class="row between mt-2"><div><div class="strong num">${money(withVat(price.unit))} <span class="muted small" style="font-weight:400">/ ${esc(unitAbbr(v.unitId))}</span></div><div class="tiny muted">${tr('с ДДС', 'incl. VAT')}${basisNote(price, true) ? ` · ${esc(basisNote(price, true))}` : ''}</div>${stockBadge(v) ? `<div class="mt-1">${stockBadge(v)}</div>` : ''}</div>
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

function productCard(pr, p) {
  const allOut = pr.variants.every((v) => !inStock(v));
  const labels = `${labelBadges(pr)}${allOut ? badge(tr('Неналичен в момента', 'Not available at the moment'), 'red') : ''}`;
  return `<div class="card pcard">
    <img class="pimg" src="${productImage(pr)}" alt="" data-action="siteProduct" data-id="${pr.id}">
    <div class="pbody">
      <div class="row between"><span class="tiny muted">${L(byId(state.categories, pr.categoryId)?.name)}</span><div class="row">${labels}</div></div>
      <h3 class="pname" data-action="siteProduct" data-id="${pr.id}">${L(pr.name)}</h3>
      <div class="pdesc">${L(pr.description)}</div>
      ${p ? packPicker(pr, p) : `<div class="tiny muted">${tr('Разфасовки', 'Pack sizes')}</div><div class="packs">${pr.variants.map((v) => `<span class="pack">${L(v.name)}</span>`).join('')}</div>`}
    </div>
  </div>`;
}

MODALS.siteProduct = () => {
  const pr = byId(state.products, ui.modal.productId);
  const p = isLoggedIn() ? currentPartner() : null;
  const rows = pr.variants
    .map((v) => {
      const price = p ? computePrice(v.id, p.priceCategoryId, 0) : null;
      return `<tr><td><div class="cell-main">${L(v.name)}</div><div class="cell-sub">${esc(v.sku)}</div></td><td class="nowrap">${tr('мин.', 'min')} ${esc(qtyU(v.min, v.unitId))}</td>
        ${price ? `<td class="right nowrap"><span class="strong num">${money(withVat(price.unit))}</span> <span class="muted small">/ ${esc(unitAbbr(v.unitId))}</span>${basisNote(price, true) ? `<div class="tiny muted">${esc(basisNote(price, true))}</div>` : ''}${stockBadge(v) ? `<div class="mt-1">${stockBadge(v)}</div>` : ''}</td>` : ''}
      </tr>`;
    })
    .join('');
  return {
    title: loc(pr.name),
    sub: esc(loc(byId(state.categories, pr.categoryId)?.name)),
    size: 'md',
    body: `<div class="grid" style="grid-template-columns:220px minmax(0,1fr);gap:20px;align-items:start">
      <img src="${productImage(pr)}" alt="" style="width:100%;border-radius:12px;border:1px solid var(--border)">
      <div class="stack"><div class="row wrap">${labelBadges(pr)}</div><p>${L(pr.description)}</p>
        ${p ? packPicker(pr, p) : ''}
        <table class="table compact"><thead><tr><th>${tr('Разфасовка', 'Pack size')}</th><th>${tr('Мярка', 'Unit')}</th>${p ? `<th class="right">${tr('Цена с ДДС', 'Price incl. VAT')}</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>
      </div></div>`,
    foot: p
      ? `${btn(tr('Затвори', 'Close'), { action: 'closeModal' })}${btn(tr('Към бързата поръчка', 'Go to quick order'), { action: 'siteToOrder', icon: 'cart', variant: 'primary' })}`
      : `${btn(tr('Затвори', 'Close'), { action: 'closeModal' })}${state.site.allowRegistration ? btn(tr('Регистрация', 'Register'), { action: 'siteRegister' }) : ''}${btn(tr('Вход', 'Sign in'), { action: 'siteLogin', icon: 'lock', variant: 'primary' })}`,
  };
};

ACTIONS.siteCat = (d) => {
  ui.site.cat = d.id;
  render();
};
ACTIONS.siteProduct = (d) => openModal('siteProduct', { productId: d.id });
ACTIONS.siteToOrder = () => {
  closeModal();
  location.hash = '#/partner/order';
};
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
  toast(tr(`В поръчката: ${loc(product.name)} ${loc(variant.name)} — ${qtyWithContent(variant.id, q)}. Изпратете я от „Бърза поръчка“.`, `In your order: ${loc(product.name)} ${loc(variant.name)} — ${qtyWithContent(variant.id, q)}. Send it from “Quick order”.`));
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
  const cat = byId(state.priceCategories, p.priceCategoryId);
  if (!quiet) toast(tr(`Добре дошли, ${p.contact.split(' ')[0]}! Вече виждате вашите цени (${loc(cat?.name)}).`, `Welcome, ${p.contact.split(' ')[0]}! You now see your prices (${loc(cat?.name)}).`));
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

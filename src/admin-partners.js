/* Admin: partners (клиенти), registrations awaiting approval. */

function partnerStats(p) {
  const os = state.orders.filter((o) => o.partnerId === p.id && o.status !== 'rejected');
  const since = addDays(Date.now(), -90);
  const rev = sum(os.filter((o) => o.createdAt >= since && o.status !== 'pending'), (o) => orderTotals(o).net);
  const last = os.reduce((m, o) => Math.max(m, o.createdAt), 0);
  return { count: os.length, rev, last };
}

function pagePartners(tab) {
  const active = state.partners.filter((p) => p.status === 'active' || p.status === 'blocked');
  const pending = state.partners.filter((p) => p.status === 'pending');
  const t = tab === 'pending' ? 'pending' : 'active';
  const q = ui.partners.q.trim().toLowerCase();

  let body;
  if (t === 'active') {
    const list = active.filter((p) => !q || p.name.toLowerCase().includes(q) || p.eik.includes(q) || p.contact.toLowerCase().includes(q));
    const rows = list
      .map((p) => {
        const s = partnerStats(p);
        const cat = byId(state.priceCategories, p.priceCategoryId);
        return `<tr class="click" data-action="openPartner" data-id="${p.id}">
          <td><div class="row"><div class="avatar">${esc(initials(p.name))}</div><div><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${esc(p.contact)} · ${esc(p.email)}</div></div></div></td>
          <td class="num">${esc(p.eik)}</td>
          <td>${badge(loc(cat?.name), 'green')}</td>
          <td>${esc(deliveryDayLabel(p))}</td>
          <td class="right num">${s.count}</td>
          <td class="right num strong">${money(s.rev)}</td>
          <td>${s.last ? esc(timeAgo(s.last)) : '—'}</td>
          <td>${p.status === 'blocked' ? badge(tr('Спрян достъп', 'Access disabled'), 'red') : badge(tr('Активен', 'Active'), 'green', true)}</td>
        </tr>`;
      })
      .join('');
    body = `<div class="row mb-3"><div class="input-group" style="width:340px">${ic('search', 16)}<input class="input" placeholder="${esc(tr('Търсене по име, ЕИК или лице за контакт…', 'Search by name, UIC or contact…'))}" value="${esc(ui.partners.q)}" data-bind="ui.partners.q" data-rerender data-fk="partners-q"></div></div>
      <div class="card">${
        list.length
          ? `<div class="table-wrap"><table class="table"><thead><tr><th>${tr('Партньор', 'Partner')}</th><th>${tr('ЕИК', 'UIC')}</th><th>${tr('Ценова група', 'Price group')}</th><th>${tr('Ден за доставка', 'Delivery day')}</th><th class="right">${tr('Поръчки', 'Orders')}</th><th class="right">${tr('Оборот 90 дни', 'Revenue 90 days')}</th><th>${tr('Последна поръчка', 'Last order')}</th><th>${tr('Статус', 'Status')}</th></tr></thead><tbody>${rows}</tbody></table></div>`
          : emptyState('users', tr('Няма намерени партньори', 'No partners found'))
      }</div>`;
  } else {
    body = pending.length
      ? `<div class="grid g-2">${pending.map(registrationCard).join('')}</div>`
      : `<div class="card">${emptyState('userCheck', tr('Няма чакащи регистрации', 'No pending registrations'), tr('Когато фирма се регистрира през сайта, ще я видите тук.', 'When a business registers on the website, it will appear here.'))}</div>`;
  }

  return `
    ${pageHead(tr('Партньори', 'Partners'), tr('Профилите се създават от администратора. Всеки партньор (или обект) вижда цените на своята ценова група и има ден за доставка.', 'Accounts are created by the admin. Each partner (or site) sees the prices of its price group and has a delivery day.'), `${btn(tr('Импорт от Excel', 'Import from Excel'), { action: 'openImport', icon: 'upload' })}${btn(tr('Нов партньор', 'New partner'), { action: 'openNewPartner', icon: 'userPlus', variant: 'primary' })}`)}
    ${tabs(
      [
        { id: 'active', label: tr('Партньори', 'Partners'), count: active.length },
        ...(state.site.allowRegistration || pending.length ? [{ id: 'pending', label: tr('Регистрации от сайта', 'Website registrations'), count: pending.length, countTone: pending.length ? 'amber' : '' }] : []),
      ],
      t,
      'partnersTab',
    )}
    ${body}`;
}
ACTIONS.partnersTab = (d) => {
  location.hash = d.id === 'pending' ? '#/admin/partners/pending' : '#/admin/partners';
};

function registrationCard(p) {
  const reg = (ui.partners.reg ||= {});
  const r = (reg[p.id] ||= { cat: 'pc-retail', day: 2 });
  return `<div class="card">
    <div class="card-head"><div class="row"><div class="avatar">${esc(initials(p.name))}</div><div><h2>${esc(p.name)}</h2><div class="sub">${tr('Регистрация', 'Registered')} ${esc(timeAgo(p.createdAt))} · ${esc(fmtDateTime(p.createdAt))}</div></div></div>${badge(tr('Чака одобрение', 'Pending'), 'amber', true)}</div>
    <div class="card-body stack">
      <dl class="dl"><dt>${tr('ЕИК', 'UIC')}</dt><dd>${esc(p.eik)}</dd><dt>${tr('Лице за контакт', 'Contact')}</dt><dd>${esc(p.contact)}</dd><dt>${tr('Телефон', 'Phone')}</dt><dd>${esc(p.phone)}</dd><dt>${tr('Имейл', 'Email')}</dt><dd>${esc(p.email)}</dd><dt>${tr('Адрес', 'Address')}</dt><dd>${esc(p.address)}</dd></dl>
      ${p.message ? `<div class="callout">${ic('message', 16)}<div>„${L(p.message)}“</div></div>` : ''}
      <div class="grid g-2">
        ${field(tr('Ценова група', 'Price group'), `<select class="select" data-bind="ui.partners.reg.${p.id}.cat">${options(state.priceCategories, r.cat)}</select>`)}
        ${field(tr('Ден за доставка', 'Delivery day'), `<select class="select" data-bind="ui.partners.reg.${p.id}.day"><option value="" ${r.day ? '' : 'selected'}>${tr('— Без фиксиран ден —', '— No fixed day —')}</option>${dayOptions(r.day)}</select>`)}
      </div>
    </div>
    <div class="card-foot row between">${btn(tr('Откажи', 'Decline'), { action: 'regReject', data: { id: p.id }, variant: 'danger', size: 'sm' })}${btn(tr('Одобри и изпрати покана', 'Approve and send invitation'), { action: 'regApprove', data: { id: p.id }, icon: 'check', variant: 'primary', size: 'sm' })}</div>
  </div>`;
}
ACTIONS.regApprove = (d) => {
  const p = byId(state.partners, d.id);
  const r = ui.partners.reg[p.id];
  p.status = 'active';
  p.priceCategoryId = r.cat;
  p.deliveryDay = Number(r.day) || null;
  state.notifications.forEach((n) => n.kind === 'registration' && n.text.bg.includes(p.name) && (n.read = true));
  audit(bi(`Одобри регистрацията на ${p.name} (${loc(byId(state.priceCategories, r.cat).name)})`, `Approved registration of ${p.name}`));
  commit();
  toast(tr(`${p.name} е одобрен с ценова група „${loc(byId(state.priceCategories, r.cat).name)}“.`, `${p.name} approved with price group “${loc(byId(state.priceCategories, r.cat).name)}”.`));
  setTimeout(() => toast(tr(`До ${p.email}: „Профилът ви е одобрен. Вече можете да влезете и да поръчвате.“`, `To ${p.email}: “Your account is approved. You can now sign in and order.”`), 'email'), 600);
};
ACTIONS.regReject = (d) => {
  const p = byId(state.partners, d.id);
  p.status = 'declined';
  audit(bi(`Отказа регистрацията на ${p.name}`, `Declined registration of ${p.name}`));
  commit();
  toast(tr(`Регистрацията на ${p.name} е отказана.`, `Registration of ${p.name} declined.`), 'info');
};

/* ---------- Partner form (new / edit) ---------- */
function partnerForm() {
  const f = ui.f;
  const inp = (key, attrs = '') => `<input class="input" ${attrs} value="${esc(f[key])}" data-bind="ui.f.${key}" data-oninput="clearFieldErr" data-key="${key}">`;
  const pick = (placeholder) => (f.$new ? `<option value="" ${f.priceCategoryId ? '' : 'selected'} disabled>${esc(placeholder)}</option>` : '');
  return `<div class="stack">
    <div class="form-legend"><span class="req">*</span> ${tr('Задължително поле', 'Required field')}</div>
    <div class="grid g-2">
      <div class="span-2">${reqField(tr('Име на фирмата', 'Company name'), inp('name', 'autofocus'), 'name')}</div>
      ${reqField(tr('ЕИК', 'UIC'), inp('eik', 'inputmode="numeric" maxlength="13"'), 'eik', tr('9 или 13 цифри.', '9 or 13 digits.'))}
      ${field(tr('Лице за контакт', 'Contact person'), `<input class="input" value="${esc(f.contact)}" data-bind="ui.f.contact">`)}
      ${reqField(tr('Имейл (за вход)', 'Email (sign-in)'), inp('email', 'type="email"'), 'email')}
      ${field(tr('Телефон', 'Phone'), `<input class="input" value="${esc(f.phone)}" data-bind="ui.f.phone">`)}
      <div class="span-2">${reqField(tr('Адрес за доставка', 'Delivery address'), inp('address'), 'address')}</div>
      ${reqField(
        tr('Ценова група', 'Price group'),
        `<select class="select" data-bind="ui.f.priceCategoryId" data-oninput="clearFieldErr" data-key="priceCategoryId">${pick(tr('— Изберете —', '— Choose —'))}${options(state.priceCategories, f.priceCategoryId)}</select>`,
        'priceCategoryId',
        tr('Определя цените, които партньорът вижда.', 'Defines the prices the partner sees.'),
      )}
      ${field(
        tr('Ден за доставка', 'Delivery day'),
        `<select class="select" data-bind="ui.f.deliveryDay"><option value="" ${f.deliveryDay ? '' : 'selected'}>${tr('— Без фиксиран ден —', '— No fixed day —')}</option>${dayOptions(f.deliveryDay)}</select>`,
        tr('По избор. Без него датата на доставка е следващият работен ден; при потвърждението може да се смени.', 'Optional. Without it the delivery date is the next working day; it can be changed at confirmation.'),
      )}
      ${ui.modal.type === 'partnerEdit' ? field(tr('Достъп до портала', 'Portal access'), switchEl(f.status !== 'blocked', 'data-bind="ui.f.active"', tr('Активен', 'Active'))) : ''}
    </div>
  </div>`;
}
// Front-end check of the required fields (the server checks the same).
function partnerErrors(f) {
  const v = (k) => String(f[k] ?? '').trim();
  const e = {};
  if (!v('name')) e.name = tr('Въведете името на фирмата.', 'Enter the company name.');
  if (!v('eik')) e.eik = tr('Въведете ЕИК.', 'Enter the UIC.');
  else if (!/^\d{9}(\d{4})?$/.test(v('eik'))) e.eik = tr('ЕИК е 9 или 13 цифри.', 'The UIC has 9 or 13 digits.');
  if (!v('email')) e.email = tr('Въведете имейл — с него партньорът влиза в системата.', 'Enter an email — the partner signs in with it.');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) e.email = tr('Невалиден имейл адрес.', 'Invalid email address.');
  else if (state.partners.some((p) => p.id !== ui.modal.partnerId && String(p.email).toLowerCase() === v('email').toLowerCase()))
    e.email = tr('Вече има партньор с този имейл.', 'A partner with this email already exists.');
  if (!v('address')) e.address = tr('Въведете адрес за доставка.', 'Enter a delivery address.');
  if (!v('priceCategoryId')) e.priceCategoryId = tr('Изберете ценова група.', 'Choose a price group.');
  return e;
}
const PARTNER_FIELDS = ['name', 'eik', 'contact', 'email', 'phone', 'address', 'priceCategoryId', 'deliveryDay', 'status'];

ACTIONS.openPartner = (d) => {
  const p = byId(state.partners, d.id);
  const f = Object.fromEntries(PARTNER_FIELDS.map((k) => [k, p[k]]));
  f.active = p.status !== 'blocked';
  openModal('partnerEdit', { partnerId: p.id }, f);
};
ACTIONS.openNewPartner = () =>
  openModal('partnerNew', {}, { $new: true, name: '', eik: '', contact: '', email: '', phone: '', address: '', priceCategoryId: '', deliveryDay: '' });

MODALS.partnerEdit = () => {
  const p = byId(state.partners, ui.modal.partnerId);
  const s = partnerStats(p);
  return {
    title: p.name,
    sub: `${s.count} ${tr('поръчки', 'orders')} · ${tr('оборот за 90 дни', 'revenue last 90 days')} ${money(s.rev)}`,
    size: 'md',
    body: partnerForm() + partnerOrderNotesSection(p) + partnerNotesSection(p),
    foot: `${btn(tr('Нова поръчка за този партньор', 'New order for this partner'), { action: 'openNewOrder', data: { partner: p.id }, icon: 'cart', cls: 'mr-auto' })}<span class="grow"></span>${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Запази', 'Save'), { action: 'savePartner', icon: 'save', variant: 'primary' })}`,
  };
};
MODALS.partnerNew = () => ({
  title: tr('Нов партньор', 'New partner'),
  sub: tr('Партньорът получава покана по имейл, за да зададе парола.', 'The partner receives an email invitation to set a password.'),
  size: 'md',
  body: partnerForm(),
  foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Създай и изпрати покана', 'Create and send invitation'), { action: 'savePartner', icon: 'mail', variant: 'primary' })}`,
});
ACTIONS.savePartner = () => {
  const f = ui.f;
  ui.fErr = partnerErrors(f);
  const bad = Object.keys(ui.fErr);
  if (bad.length) {
    renderModal();
    document.querySelector('#modal .field.has-err .input, #modal .field.has-err .select')?.focus();
    return toast(tr(`Попълнете задължителните полета (${bad.length}).`, `Fill in the required fields (${bad.length}).`), 'warn');
  }
  ['name', 'eik', 'email', 'address'].forEach((k) => (f[k] = String(f[k]).trim()));
  const isNew = ui.modal.type === 'partnerNew';
  if (isNew) {
    const p = { id: uid('p'), status: 'active', lang: 'bg', createdAt: Date.now() };
    PARTNER_FIELDS.filter((k) => k !== 'status').forEach((k) => (p[k] = f[k]));
    p.deliveryDay = Number(p.deliveryDay) || null;
    state.partners.push(p);
    audit(bi(`Създаде партньор ${p.name}`, `Created partner ${p.name}`));
    closeModal();
    commit();
    toast(tr(`Партньорът ${p.name} е създаден.`, `Partner ${p.name} created.`));
    setTimeout(() => toast(tr(`До ${p.email}: покана за вход с линк за задаване на парола.`, `To ${p.email}: sign-in invitation with a link to set a password.`), 'email'), 600);
  } else {
    const p = byId(state.partners, ui.modal.partnerId);
    const oldCat = p.priceCategoryId;
    PARTNER_FIELDS.filter((k) => k !== 'status').forEach((k) => (p[k] = f[k]));
    p.deliveryDay = Number(p.deliveryDay) || null;
    p.status = f.active ? 'active' : 'blocked';
    audit(
      oldCat !== p.priceCategoryId
        ? bi(`Промени ценовата група на ${p.name}: ${byId(state.priceCategories, oldCat).name.bg} → ${byId(state.priceCategories, p.priceCategoryId).name.bg}`, `Changed price group of ${p.name}`)
        : bi(`Редактира партньор ${p.name}`, `Edited partner ${p.name}`),
    );
    closeModal();
    commit();
    toast(tr('Промените са запазени.', 'Changes saved.'));
  }
};

/* ---------- Import from Excel (Р26) ---------- */
const IMPORT_COLS = [
  ['name', bi('Име на фирмата', 'Company name')],
  ['eik', bi('ЕИК', 'UIC')],
  ['contact', bi('Лице за контакт', 'Contact person')],
  ['email', bi('Имейл', 'Email')],
  ['phone', bi('Телефон', 'Phone')],
  ['address', bi('Адрес за доставка', 'Delivery address')],
  ['group', bi('Ценова група', 'Price group')],
  ['day', bi('Ден за доставка', 'Delivery day')],
];
ACTIONS.openImport = () => openModal('import', {}, { rows: null, fileName: '' });
ACTIONS.importTemplate = () => {
  const head = IMPORT_COLS.map(([, n]) => ({ v: loc(n), s: 1 }));
  const g = loc(state.priceCategories[0].name);
  XLSX.download(`${tr('shablon-partnyori', 'partners-template')}.xlsx`, tr('Партньори', 'Partners'), [
    head,
    ['Магазин „Пример“ ЕООД', '200000017', 'Иван Иванов', 'ivan@example.bg', '+359 88 000 0000', 'гр. Смолян, ул. „Пример“ 1', g, dayOfWeekName(2)],
  ], [36, 14, 22, 28, 18, 36, 22, 16]);
};
function parseDay(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
  for (let d = 1; d <= 6; d++) {
    if ([dayOfWeekName(d).toLowerCase(), new Intl.DateTimeFormat('bg-BG', { weekday: 'long' }).format(new Date(2024, 0, d)).toLowerCase(), new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(new Date(2024, 0, d)).toLowerCase()].includes(s)) return d;
  }
  return null;
}
ACTIONS.importFile = async (d, el) => {
  const file = el.files && el.files[0];
  if (!file) return;
  let rows;
  try {
    rows = await XLSX.read(file);
  } catch {
    return toast(tr('Файлът не може да бъде прочетен. Използвайте шаблона (.xlsx).', 'The file cannot be read. Use the template (.xlsx).'), 'warn');
  }
  const headerIdx = rows.findIndex((r) => r.some((c) => String(c).trim()));
  const header = (rows[headerIdx] || []).map((c) => String(c).trim().toLowerCase());
  const col = {};
  IMPORT_COLS.forEach(([key, n]) => (col[key] = header.findIndex((h) => h === n.bg.toLowerCase() || h === n.en.toLowerCase())));
  const missing = IMPORT_COLS.filter(([key]) => ['name', 'eik', 'email', 'address', 'group'].includes(key) && col[key] < 0).map(([, n]) => loc(n));
  if (missing.length) return toast(tr(`Липсват колони: ${missing.join(', ')}. Използвайте шаблона.`, `Missing columns: ${missing.join(', ')}. Use the template.`), 'warn');
  const groupByName = (v) => state.priceCategories.find((g) => [g.name.bg, g.name.en].some((n) => n.toLowerCase() === String(v).trim().toLowerCase()));
  const parsed = rows
    .slice(headerIdx + 1)
    .filter((r) => r.some((c) => String(c).trim()))
    .map((r, i) => {
      const get = (k) => (col[k] >= 0 ? String(r[col[k]] ?? '').trim() : '');
      const x = { line: headerIdx + i + 2, name: get('name'), eik: get('eik'), contact: get('contact'), email: get('email'), phone: get('phone'), address: get('address'), groupRaw: get('group'), dayRaw: get('day') };
      const group = groupByName(x.groupRaw);
      x.priceCategoryId = group?.id;
      x.deliveryDay = parseDay(x.dayRaw);
      const errors = [];
      if (!x.name) errors.push(tr('липсва име', 'missing name'));
      if (!/^\d{9}(\d{4})?$/.test(x.eik)) errors.push(tr('невалиден ЕИК', 'invalid UIC'));
      if (!/^\S+@\S+\.\S+$/.test(x.email)) errors.push(tr('невалиден имейл', 'invalid email'));
      if (!x.address) errors.push(tr('липсва адрес за доставка', 'missing delivery address'));
      if (!group) errors.push(tr(`непозната ценова група „${x.groupRaw}“`, `unknown price group “${x.groupRaw}”`));
      if (x.dayRaw && !x.deliveryDay) errors.push(tr(`непознат ден „${x.dayRaw}“`, `unknown day “${x.dayRaw}”`));
      x.errors = errors;
      x.existing = state.partners.find((p) => p.email.toLowerCase() === x.email.toLowerCase());
      return x;
    });
  ui.f.rows = parsed;
  ui.f.fileName = file.name;
  renderModal();
};
MODALS.import = () => {
  const f = ui.f;
  const rows = f.rows;
  let body;
  if (!rows) {
    body = `<div class="stack">
      <div class="callout">${ic('info', 16)}<div>${tr('Изтеглете шаблона, попълнете партньорите и го качете. Нищо не се записва, преди да видите прегледа. Експортът от Микроинвест ще се разпознава автоматично (адаптер за колоните).', 'Download the template, fill in the partners and upload it. Nothing is saved before you see the preview. The Microinvest export will be recognised automatically (a column adapter).')}</div></div>
      <div class="row wrap">${btn(tr('Изтегли шаблона', 'Download the template'), { action: 'importTemplate', icon: 'download' })}
        <label class="btn btn-primary" style="cursor:pointer">${ic('upload', 16)}<span>${tr('Качи попълнения файл', 'Upload the filled file')}</span><input type="file" accept=".xlsx" style="display:none" data-onchange="importFile"></label></div>
    </div>`;
  } else {
    const ok = rows.filter((r) => !r.errors.length);
    const news = ok.filter((r) => !r.existing).length;
    const upd = ok.length - news;
    const bad = rows.length - ok.length;
    body = `<div class="stack">
      <div class="grid g-3">
        <div class="card pad"><div class="muted small">${tr('Нови', 'New')}</div><div class="strong" style="font-size:18px">${news}</div></div>
        <div class="card pad"><div class="muted small">${tr('За обновяване', 'To update')}</div><div class="strong" style="font-size:18px">${upd}</div></div>
        <div class="card pad"><div class="muted small">${tr('С грешки (пропускат се)', 'With errors (skipped)')}</div><div class="strong" style="font-size:18px;color:${bad ? 'var(--red)' : 'inherit'}">${bad}</div></div>
      </div>
      <div class="table-wrap" style="max-height:320px;overflow:auto"><table class="table compact"><thead><tr><th>${tr('Ред', 'Row')}</th><th>${tr('Фирма', 'Company')}</th><th>${tr('Ценова група', 'Price group')}</th><th>${tr('Ден', 'Day')}</th><th>${tr('Резултат', 'Result')}</th></tr></thead><tbody>${rows
        .map(
          (r) => `<tr><td class="num muted">${r.line}</td><td><div class="cell-main">${esc(r.name || '—')}</div><div class="cell-sub">${esc(r.email)}</div></td><td>${esc(r.groupRaw)}</td><td>${esc(r.dayRaw)}</td><td>${
            r.errors.length ? badge(r.errors.join(', '), 'red') : r.existing ? badge(tr('Обновяване', 'Update'), 'slate') : badge(tr('Нов', 'New'), 'green')
          }</td></tr>`,
        )
        .join('')}</tbody></table></div>
    </div>`;
  }
  return {
    title: tr('Импорт на партньори от Excel', 'Import partners from Excel'),
    sub: rows ? esc(f.fileName) : tr('Новите партньори получават покана по имейл за задаване на парола.', 'New partners receive an email invitation to set a password.'),
    size: 'lg',
    body,
    foot: rows
      ? `${btn(tr('Друг файл', 'Another file'), { action: 'importReset' })}${btn(tr('Внеси', 'Import'), { action: 'importConfirm', icon: 'check', variant: 'primary', disabled: !rows.some((r) => !r.errors.length) })}`
      : btn(tr('Затвори', 'Close'), { action: 'closeModal' }),
  };
};
ACTIONS.importReset = () => {
  ui.f.rows = null;
  renderModal();
};
ACTIONS.importConfirm = () => {
  const ok = ui.f.rows.filter((r) => !r.errors.length);
  let news = 0;
  for (const r of ok) {
    const data = { name: r.name, eik: r.eik, contact: r.contact, email: r.email, phone: r.phone, address: r.address, priceCategoryId: r.priceCategoryId, deliveryDay: r.deliveryDay };
    if (r.existing) Object.assign(r.existing, data);
    else {
      state.partners.push({ id: uid('p'), status: 'active', lang: 'bg', createdAt: Date.now(), ...data });
      news++;
    }
  }
  const skipped = ui.f.rows.length - ok.length;
  audit(bi(`Внесе партньори от Excel: ${news} нови, ${ok.length - news} обновени`, `Imported partners from Excel: ${news} new, ${ok.length - news} updated`));
  closeModal();
  commit();
  toast(tr(`Внесени: ${news} нови и ${ok.length - news} обновени.${skipped ? ` Пропуснати редове с грешки: ${skipped}.` : ''}`, `Imported: ${news} new and ${ok.length - news} updated.${skipped ? ` Rows skipped with errors: ${skipped}.` : ''}`));
  if (news) setTimeout(() => toast(tr(`Изпратени покани по имейл: ${news}.`, `Email invitations sent: ${news}.`), 'email'), 600);
};

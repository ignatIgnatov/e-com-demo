/* Admin: settings — company & delivery note, units, staff & roles, notifications, audit log. */

function pageSettings() {
  const t = ui.settingsTab;
  const body = { company: settingsCompany, units: settingsUnits, staff: settingsStaff, notify: settingsNotify, audit: settingsAudit }[t]();
  return `
    ${pageHead(tr('Настройки', 'Settings'), tr('Данните на Вашата фирма, мерните единици, служителите и правата им. Настройките на модулите се задават от нас в конфигурацията на системата.', 'Your company data, units, staff and their permissions. Module settings are set by us in the system configuration.'))}
    ${tabs(
      [
        { id: 'company', label: state.modules.documents ? tr('Фирма и стокова разписка', 'Company & delivery note') : tr('Фирма', 'Company'), icon: 'building' },
        { id: 'units', label: tr('Мерни единици', 'Units'), icon: 'ruler' },
        { id: 'staff', label: tr('Служители и права', 'Staff & permissions'), icon: 'shield' },
        { id: 'notify', label: tr('Известия', 'Notifications'), icon: 'bell' },
        { id: 'audit', label: tr('Одит лог', 'Audit log'), icon: 'history' },
      ],
      t,
      'settingsTab',
    )}
    ${body}`;
}
ACTIONS.settingsTab = (d) => {
  ui.settingsTab = d.id;
  render();
};

/* ---------- Company ---------- */
function settingsCompany() {
  const c = state.company;
  const inp = (key, label, hint = '') => field(label, `<input class="input" value="${esc(c[key])}" data-onchange="companySet" data-key="${key}">`, hint);
  const sample = state.orders.filter((o) => o.receiptNumber).slice(-1)[0];
  return `<div class="grid g-main-wide">
    ${card(tr('Данни на фирмата', 'Company details'), `<div class="grid g-2">
      <div class="span-2">${inp('name', tr('Име на фирмата', 'Company name'), tr('Показва се в имейлите и в справките.', 'Shown in emails and reports.'))}</div>
      ${inp('eik', tr('ЕИК', 'UIC'))}${inp('vat', tr('ДДС номер', 'VAT number'))}
      <div class="span-2">${inp('address', tr('Адрес', 'Address'))}</div>
      ${inp('mol', tr('МОЛ', 'Manager'))}${inp('phone', tr('Телефон', 'Phone'))}
      <div class="span-2">${inp('email', tr('Имейл за поръчки', 'Orders email'))}</div>
    </div>`, { sub: tr('Промените се запазват автоматично.', 'Changes are saved automatically.') })}
    ${state.modules.documents ? `<div class="stack">
      ${card(tr('Стокова разписка', 'Delivery note'), `<div class="stack">
        ${field(tr('Следващ номер', 'Next number'), `<input class="input num-in" style="width:160px" value="${c.receiptNext}" data-onchange="companySet" data-key="receiptNext">`, tr('Номерата са последователни. Фактурите остават в счетоводната програма.', 'Numbers are sequential. Invoices stay in the accounting software.'))}
        ${field(tr('Цени в разписката', 'Prices on the note'), switchEl(c.receiptShowPrices, 'data-onchange="companyPrices"', c.receiptShowPrices ? tr('Показвай цени и суми', 'Show prices and totals') : tr('Само количества', 'Quantities only')))}
        ${sample ? btn(tr('Преглед на образеца', 'Preview the template'), { action: 'showReceipt', data: { id: sample.id }, icon: 'eye' }) : ''}
      </div>`)}
      <div class="callout">${ic('info', 16)}<div>${tr('Логото на разписката е логото от „Визия“.', 'The logo on the note is the one from “Appearance”.')}</div></div>
    </div>` : `<div class="callout">${ic('info', 16)}<div>${tr('Стокова разписка от системата не се издава: документите за продажба се издават от Микроинвест.', 'The system issues no delivery note: Microinvest issues the sales documents.')}</div></div>`}
  </div>`;
}
ACTIONS.companySet = (d, el) => {
  const c = state.company;
  if (d.key === 'receiptNext') c.receiptNext = Math.max(1, Math.round(parseQty(el.value)) || c.receiptNext);
  else c[d.key] = el.value.trim();
  audit(bi('Промени данните на фирмата', 'Changed company details'));
  commit();
  toast(tr('Запазено.', 'Saved.'));
};
ACTIONS.companyPrices = (d, el) => {
  state.company.receiptShowPrices = el.checked;
  commit();
};

/* ---------- Units ---------- */
function settingsUnits() {
  const rows = state.units
    .map((u) => {
      const used = state.products.some((p) => p.variants.some((v) => v.unitId === u.id || v.content?.unitId === u.id));
      const inp = (k, w) => `<input class="input sm" style="width:${w}px" value="${esc(u[k.split('.')[0]][k.split('.')[1]])}" data-onchange="unitSet" data-id="${u.id}" data-key="${k}">`;
      return `<tr>${
        langOn()
          ? `<td><div class="row"><span class="lang-tag">BG</span>${inp('name.bg', 150)}</div></td><td><div class="row"><span class="lang-tag">EN</span>${inp('name.en', 150)}</div></td><td>${inp('abbr.bg', 70)}</td><td>${inp('abbr.en', 70)}</td>`
          : `<td>${inp('name.bg', 180)}</td><td>${inp('abbr.bg', 70)}</td>`
      }
        <td>${esc({ mass: tr('маса', 'mass'), volume: tr('обем', 'volume'), count: tr('брой / опаковка', 'count / pack') }[u.dimension] || '—')}${u.dimension !== 'count' ? ` <span class="muted small">× ${num(u.factor, 3)}</span>` : ''}</td>
        <td>${switchEl(u.fractional, `data-onchange="unitFrac" data-id="${u.id}"`, u.fractional ? tr('Да (напр. 2,5)', 'Yes (e.g. 2.5)') : tr('Не', 'No'))}</td>
        <td class="right">${btn('', { action: 'unitDel', data: { id: u.id }, icon: 'trash', variant: 'ghost', size: 'sm', disabled: used, title: used ? tr('Използва се от продукти', 'Used by products') : tr('Изтрий', 'Delete') })}</td></tr>`;
    })
    .join('');
  return card(
    tr('Мерни единици', 'Units of measure'),
    `<div class="table-wrap"><table class="table"><thead><tr>${langOn() ? `<th>${tr('Име', 'Name')}</th><th></th><th>${tr('Съкр. BG', 'Abbr. BG')}</th><th>${tr('Съкр. EN', 'Abbr. EN')}</th>` : `<th>${tr('Име', 'Name')}</th><th>${tr('Съкращение', 'Abbreviation')}</th>`}<th>${tr('Вид', 'Kind')}</th><th>${tr('Дробни количества', 'Fractional quantities')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`,
    { flush: true, sub: tr('Справочникът е общ за всички продукти. Мебелен магазин би добавил „комплект“, а сладкарница — „тава“.', 'Shared by all products. A furniture shop would add “set”, a bakery “tray”.'), actions: btn(tr('Нова мерна единица', 'New unit'), { action: 'unitAdd', icon: 'plus', size: 'sm' }) },
  );
}
ACTIONS.unitSet = (d, el) => {
  const u = byId(state.units, d.id);
  const [a, b] = d.key.split('.');
  u[a][b] = el.value.trim();
  commit();
};
ACTIONS.unitFrac = (d, el) => {
  byId(state.units, d.id).fractional = el.checked;
  commit();
};
ACTIONS.unitAdd = () => {
  state.units.push({ id: uid('u'), name: bi('Нова', 'New'), abbr: bi('ед.', 'unit'), fractional: false, dimension: 'count', factor: 1 });
  commit();
};
ACTIONS.unitDel = (d) => {
  state.units = state.units.filter((u) => u.id !== d.id);
  commit();
};

/* ---------- Staff & roles ---------- */
function settingsStaff() {
  const staff = state.staff
    .map(
      (s) => `<tr><td><div class="row"><div class="avatar">${esc(initials(s.name))}</div><div><div class="cell-main">${esc(s.name)}</div><div class="cell-sub">${esc(s.email)}</div></div></div></td>
      <td><select class="select sm" style="width:180px" data-onchange="staffRole" data-id="${s.id}" ${s.id === 's1' ? 'disabled' : ''}>${options(state.roles, s.roleId)}</select></td>
      <td>${s.twoFa ? badge(tr('2FA включена', '2FA on'), 'green') : badge(tr('Без 2FA', 'No 2FA'), 'amber')}</td>
      <td class="muted">${s.lastLogin ? esc(timeAgo(s.lastLogin)) : tr('Поканен', 'Invited')}</td></tr>`,
    )
    .join('');
  const levels = [
    ['none', tr('Няма', 'None')],
    ['view', tr('Преглед', 'View')],
    ['edit', tr('Редакция', 'Edit')],
  ];
  const matrix = PERM_SECTIONS.map(
    (sec) =>
      `<tr><td class="strong">${L(sec.name)}</td>${state.roles
        .map(
          (r) =>
            `<td><select class="select sm" style="width:118px;margin:0 auto" data-onchange="permSet" data-role="${r.id}" data-sec="${sec.id}" ${r.locked ? 'disabled' : ''}>${levels.map(([k, l]) => `<option value="${k}" ${r.perms[sec.id] === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td>`,
        )
        .join('')}</tr>`,
  ).join('');
  return `<div class="stack">
    ${card(tr('Служители', 'Staff'), `<div class="table-wrap"><table class="table"><thead><tr><th>${tr('Служител', 'Staff member')}</th><th>${tr('Роля', 'Role')}</th><th>${tr('Защита', 'Security')}</th><th>${tr('Последен вход', 'Last sign-in')}</th></tr></thead><tbody>${staff}</tbody></table></div>`, {
      flush: true,
      actions: btn(tr('Покани служител', 'Invite staff'), { action: 'staffInvite', icon: 'userPlus', size: 'sm', variant: 'primary' }),
    })}
    ${card(tr('Роли и права по секции', 'Roles and permissions by section'), `<div class="table-wrap"><table class="table perm-table compact"><thead><tr><th>${tr('Секция', 'Section')}</th>${state.roles.map((r) => `<th>${L(r.name)}${r.locked ? ` ${ic('lock', 12)}` : ''}</th>`).join('')}</tr></thead><tbody>${matrix}</tbody></table></div>`, {
      flush: true,
      sub: tr('Менюто на всеки служител показва само секциите, до които има достъп. Собственикът има пълни права.', 'Each staff member only sees the sections they can access. The owner has full rights.'),
    })}
  </div>`;
}
ACTIONS.staffRole = (d, el) => {
  const s = byId(state.staff, d.id);
  s.roleId = el.value;
  audit(bi(`Смени ролята на ${s.name}: ${loc(byId(state.roles, el.value).name)}`, `Changed role of ${s.name}`));
  commit();
  toast(tr('Ролята е сменена.', 'Role changed.'));
};
ACTIONS.permSet = (d, el) => {
  const r = byId(state.roles, d.role);
  r.perms[d.sec] = el.value;
  audit(bi(`Промени правата на роля „${r.name.bg}“`, `Changed permissions of role “${r.name.en}”`));
  commit();
};
ACTIONS.staffInvite = () => openModal('staffInvite', {}, { name: '', email: '', roleId: 'r-orders' });
MODALS.staffInvite = () => ({
  title: tr('Покана за служител', 'Invite a staff member'),
  sub: tr('Служителят получава имейл, задава парола и двуфакторна защита.', 'The staff member gets an email to set a password and two-factor authentication.'),
  body: `<div class="stack">${field(tr('Име', 'Name'), `<input class="input" autofocus value="${esc(ui.f.name)}" data-bind="ui.f.name">`)}${field(tr('Имейл', 'Email'), `<input class="input" type="email" value="${esc(ui.f.email)}" data-bind="ui.f.email">`)}${field(tr('Роля', 'Role'), `<select class="select" data-bind="ui.f.roleId">${options(state.roles, ui.f.roleId)}</select>`)}</div>`,
  foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Изпрати покана', 'Send invitation'), { action: 'staffInviteSave', icon: 'mail', variant: 'primary' })}`,
});
ACTIONS.staffInviteSave = () => {
  const f = ui.f;
  if (!f.name.trim() || !f.email.trim()) return toast(tr('Попълнете име и имейл.', 'Fill in name and email.'), 'warn');
  state.staff.push({ id: uid('s'), name: f.name.trim(), email: f.email.trim(), roleId: f.roleId, twoFa: false, lastLogin: null });
  audit(bi(`Покани служител ${f.name.trim()}`, `Invited staff member ${f.name.trim()}`));
  const email = f.email.trim();
  closeModal();
  commit();
  toast(tr(`До ${email}: покана за достъп до админ панела.`, `To ${email}: invitation to the admin panel.`), 'email');
};

/* ---------- Notifications ---------- */
function settingsNotify() {
  const n = state.notify;
  const sw = (key, label, hint) => `<div class="row between" style="padding:10px 0;border-bottom:1px solid var(--border)"><div><div class="strong">${esc(label)}</div><div class="hint">${esc(hint)}</div></div>${switchEl(n[key], `disabled data-onchange="notifySwitch" data-key="${key}"`)}</div>`;
  return `<div class="grid g-2">
    ${card(tr('Към вас (администратора)', 'To you (the admin)'), `
      ${sw('newOrderEmail', tr('Нова поръчка — имейл', 'New order — email'), n.adminEmail)}
      <div class="mt-4">${field(tr('Имейл за известия', 'Notification email'), `<input class="input" value="${esc(n.adminEmail)}" data-onchange="notifySet" data-key="adminEmail">`)}</div>
      <div class="hint mt-3">${tr('Известията в приложението (камбанката горе вдясно) са винаги включени — за Вас и за партньорите. Известия през WhatsApp или друг чат на този етап няма.', 'In-app notifications (the bell at the top right) are always on — for you and for the partners. There are no WhatsApp or other chat notifications at this stage.')}</div>`)}
    <div class="stack">
      ${card(tr('Към партньорите', 'To partners'), `
        <div class="callout mb-3">${ic('lock', 16)}<div>${tr('Настройка на модул: задава се от нас в конфигурацията на системата (.env). Тук е само за преглед — кажете ни, ако искате промяна.', 'A module setting: we set it in the system configuration (.env). Shown here for reference — tell us if you want a change.')}</div></div>
                ${sw('partnerOnSubmit', tr('Статус „Нова поръчка“', 'Status “New order”'), tr('Имейл „Получихме поръчката ви“', 'Email “We received your order”'))}
        ${sw('partnerOnApprove', tr('Статус „Потвърдена“', 'Status “Confirmed”'), (state.modules.documents ? tr('Имейл със стоковата разписка (PDF) и датата на доставка', 'Email with the delivery note (PDF) and delivery date') : tr('Имейл с датата на доставка', 'Email with the delivery date')))}
        ${sw('partnerOnDelivered', tr('Статус „Изпълнена“', 'Status “Fulfilled”'), tr('Имейл „Поръчката ви е изпълнена“', 'Email “Your order has been fulfilled”'))}
        ${langOn() ? `<div class="hint mt-3">${tr('Имейлите са на езика, избран в профила на партньора (български или английски).', "Emails use the language set in the partner's profile (Bulgarian or English).")}</div>` : ''}`)}
      ${card(tr('Краен час за поръчки', 'Order cut-off time'), field(tr('Поръчки след този час се доставят с един ден по-късно', 'Orders after this time are delivered one day later'), `<input type="time" class="input" style="width:140px" value="${esc(n.cutoff)}" disabled data-onchange="notifySet" data-key="cutoff">`))}
    </div>
  </div>`;
}
ACTIONS.notifySwitch = (d, el) => {
  state.notify[d.key] = el.checked;
  commit();
};
ACTIONS.notifySet = (d, el) => {
  state.notify[d.key] = el.value.trim();
  commit();
  toast(tr('Запазено.', 'Saved.'));
};

/* ---------- Audit log ---------- */
function settingsAudit() {
  const rows = state.audit
    .slice(0, 60)
    .map((a) => `<tr><td class="nowrap muted">${esc(fmtDateTime(a.at))}</td><td class="nowrap"><div class="row"><div class="avatar" style="width:26px;height:26px;font-size:10px">${esc(initials(a.who))}</div>${esc(a.who)}</div></td><td>${L(a.text)}</td></tr>`)
    .join('');
  return card(tr('Одит лог', 'Audit log'), `<div class="table-wrap"><table class="table"><thead><tr><th>${tr('Кога', 'When')}</th><th>${tr('Кой', 'Who')}</th><th>${tr('Какво', 'What')}</th></tr></thead><tbody>${rows}</tbody></table></div>`, {
    flush: true,
    sub: tr('Всяка промяна в админ панела се записва: кой, кога и какво е променил.', 'Every change in the admin panel is recorded: who, when and what.'),
  });
}

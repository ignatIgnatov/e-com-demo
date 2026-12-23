/* Admin: users — everybody who signs in, in one place: the customers' accounts (each shop signs in with its own
   email) and the staff by role, plus the roles and their rights. The two kinds of accounts stay separate (own
   sign-in and sessions); this page only shows them together. Roles are the client's data: Администратор is built in
   (every right, also the rights of modules enabled later), Мениджър is a ready role the admin may change, and the
   admin adds roles of their own. Only staff with the right „Потребители и права“ see this page. */

function pageUsers() {
  let t = ui.usersTab || 'partners';
  if (t !== 'partners' && t !== 'roles' && !byId(state.roles, t)) t = 'partners';
  const items = [
    { id: 'partners', label: tr('Клиенти', 'Customers'), icon: 'building', count: state.partners.filter((p) => p.status === 'active' || p.status === 'blocked').length },
    ...state.roles.map((r) => ({ id: r.id, label: loc(r.name), icon: r.locked ? 'shield' : 'userCheck', count: state.staff.filter((s) => s.roleId === r.id).length })),
    { id: 'roles', label: tr('Роли и права', 'Roles & rights'), icon: 'lock' },
  ];
  const body = t === 'partners' ? usersPartners() : t === 'roles' ? usersRoles() : usersStaff(byId(state.roles, t));
  return `
    ${pageHead(tr('Потребители', 'Users'), tr('Всички, които влизат в системата: клиентите (магазините), служителите по роли и правата на всяка роля.', 'Everybody who signs in: the customers (shops), the staff by role and the rights of each role.'), btn(tr('Нов служител', 'New staff member'), { action: 'staffInvite', data: { role: byId(state.roles, t) ? t : '' }, icon: 'userPlus', variant: 'primary' }))}
    ${tabs(items, t, 'usersTab')}
    ${body}`;
}
ACTIONS.usersTab = (d) => {
  ui.usersTab = d.id;
  render();
};

/* ---------- Customers: the sign-in accounts of the shops ---------- */
function usersPartners() {
  const q = (ui.usersQ || '').trim().toLowerCase();
  const list = state.partners.filter((p) => (p.status === 'active' || p.status === 'blocked') && (!q || `${p.name} ${p.email} ${p.contact}`.toLowerCase().includes(q)));
  const rows = list
    .map((p) => {
      const access = p.status === 'blocked' ? badge(tr('Спрян достъп', 'Access disabled'), 'red') : p.lastLogin ? badge(tr('Активен', 'Active'), 'green', true) : badge(tr('Поканен', 'Invited'), 'amber');
      return `<tr>
        <td><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${esc(p.contact)}</div></td>
        <td>${esc(p.email)}</td>
        <td>${esc(groupName(p.priceCategoryId))}</td>
        <td>${access}</td>
        <td class="muted nowrap">${p.lastLogin ? esc(timeAgo(p.lastLogin)) : tr('още не е влизал', 'not signed in yet')}</td>
        <td class="right nowrap"><div class="row" style="justify-content:flex-end">
          ${!p.lastLogin && p.status !== 'blocked' ? btn(tr('Нова покана', 'New invitation'), { action: 'userInvite', data: { id: p.id }, icon: 'mail', size: 'sm', variant: 'ghost' }) : ''}
          ${btn(p.status === 'blocked' ? tr('Пусни достъпа', 'Enable access') : tr('Спри достъпа', 'Disable access'), { action: 'userAccess', data: { id: p.id }, icon: p.status === 'blocked' ? 'check' : 'lock', size: 'sm', variant: 'ghost' })}
          ${btn('', { action: 'openPartner', data: { id: p.id }, icon: 'pencil', size: 'sm', variant: 'ghost', title: tr('Профил на клиента', 'Customer profile') })}
        </div></td>
      </tr>`;
    })
    .join('');
  return `<div class="callout mb-4">${ic('info', 16)}<div>${tr('Всеки магазин влиза със своя имейл. Данните на фирмата, ценовата група и графикът се редактират в „Партньори“; тук е достъпът: покана, спиране и пускане на достъпа. Нови клиенти се създават в „Партньори“.', 'Each shop signs in with its own email. Company data, price group and schedule are edited under “Partners”; here is the access: invitation, disabling and enabling. New customers are created under “Partners”.')}</div></div>
    <div class="row mb-3"><div class="input-group" style="width:300px">${ic('search', 16)}<input class="input" placeholder="${esc(tr('Търсене по име или имейл…', 'Search by name or email…'))}" value="${esc(ui.usersQ || '')}" data-bind="ui.usersQ" data-rerender data-fk="users-q"></div></div>
    <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>${tr('Клиент', 'Customer')}</th><th>${tr('Имейл за вход', 'Sign-in email')}</th><th>${tr('Ценова група', 'Price group')}</th><th>${tr('Достъп', 'Access')}</th><th>${tr('Последен вход', 'Last sign-in')}</th><th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="6">${emptyState('search', tr('Няма намерени клиенти', 'No customers found'))}</td></tr>`}</tbody></table></div></div>`;
}
ACTIONS.userInvite = (d) => {
  const p = byId(state.partners, d.id);
  audit(bi(`Изпрати нова покана до ${p.name}`, `Sent a new invitation to ${p.name}`));
  commit();
  toast(tr(`До ${p.email}: покана за вход в портала за поръчки.`, `To ${p.email}: invitation to the ordering portal.`), 'email');
};
ACTIONS.userAccess = (d) => {
  const p = byId(state.partners, d.id);
  p.status = p.status === 'blocked' ? 'active' : 'blocked';
  // A disabled account is signed out at once.
  if (p.status === 'blocked' && state.session.partnerId === p.id) state.session.loggedIn = false;
  audit(bi(`${p.status === 'blocked' ? 'Спря' : 'Пусна'} достъпа на ${p.name}`, `${p.status === 'blocked' ? 'Disabled' : 'Enabled'} access of ${p.name}`));
  commit();
  toast(p.status === 'blocked' ? tr('Достъпът е спрян. Клиентът вече не може да влиза.', 'Access disabled. The customer can no longer sign in.') : tr('Достъпът е пуснат.', 'Access enabled.'));
};

/* ---------- Staff of one role ---------- */
function rightsSummary(r) {
  const by = (lvl) => PERM_SECTIONS.filter((sec) => (r.perms[sec.id] || 'none') === lvl).map((sec) => loc(sec.name));
  const part = (label, names) => (names.length ? `<div><span class="muted">${label}:</span> ${esc(names.join(', '))}</div>` : '');
  return `${part(tr('Редакция', 'Edit'), by('edit'))}${part(tr('Само преглед', 'View only'), by('view'))}${part(tr('Без достъп', 'No access'), by('none'))}`;
}
function usersStaff(r) {
  const me = currentAdmin();
  const list = state.staff.filter((s) => s.roleId === r.id);
  const rows = list
    .map((s) => {
      const fixed = s.owner || s.id === me.id;
      const why = s.owner ? tr('Първият администратор се променя само от нас.', 'The first administrator is changed only by us.') : tr('Собствения си акаунт не променяте оттук.', 'You do not change your own account here.');
      return `<tr class="${s.active === false ? 'muted' : ''}">
        <td><div class="row"><div class="avatar">${esc(initials(s.name))}</div><div><div class="cell-main">${esc(s.name)}${s.id === me.id ? ` ${badge(tr('Вие', 'You'), 'green')}` : ''}${s.owner ? ` ${badge(tr('Първи администратор', 'First administrator'), 'slate')}` : ''}</div><div class="cell-sub">${esc(s.email)}</div></div></div></td>
        <td><select class="select sm" style="width:170px" data-onchange="staffRole" data-id="${s.id}" ${fixed ? `disabled title="${esc(why)}"` : ''}>${options(state.roles, s.roleId)}</select></td>
        <td>${s.twoFa ? badge(tr('2FA включена', '2FA on'), 'green') : badge(tr('Без 2FA', 'No 2FA'), 'amber')}</td>
        <td>${s.active === false ? badge(tr('Изключен', 'Disabled'), 'red') : s.lastLogin ? badge(tr('Активен', 'Active'), 'green', true) : badge(tr('Поканен', 'Invited'), 'amber')}</td>
        <td class="muted nowrap">${s.lastLogin ? esc(timeAgo(s.lastLogin)) : '—'}</td>
        <td class="right nowrap"><div class="row" style="justify-content:flex-end">
          ${btn(tr('Нова парола', 'New password'), { action: 'staffPassword', data: { id: s.id }, icon: 'mail', size: 'sm', variant: 'ghost', disabled: fixed, title: fixed ? why : '' })}
          ${btn(s.active === false ? tr('Включи', 'Enable') : tr('Изключи', 'Disable'), { action: 'staffStatus', data: { id: s.id }, icon: s.active === false ? 'check' : 'lock', size: 'sm', variant: 'ghost', disabled: fixed, title: fixed ? why : '' })}
        </div></td>
      </tr>`;
    })
    .join('');
  const about = r.locked
    ? tr('Пълни права, включително потребителите и правата на ролите. Получава автоматично и правата на модулите, които се включат по-късно. Администратор може да направи и друг служител администратор.', 'Full rights, including users and the rights of the roles. Automatically gets the rights of modules enabled later. An administrator can make another staff member an administrator too.')
    : tr('Правата на ролята се променят в „Роли и права“ и важат веднага за всички служители с нея.', 'The rights of the role are changed under “Roles & rights” and apply at once to every staff member with it.');
  return `<div class="grid g-main-wide">
    <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>${tr('Служител', 'Staff member')}</th><th>${tr('Роля', 'Role')}</th><th>${tr('Защита', 'Security')}</th><th>${tr('Статус', 'Status')}</th><th>${tr('Последен вход', 'Last sign-in')}</th><th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="6">${emptyState('users', tr('Няма служители с тази роля', 'No staff with this role'))}</td></tr>`}</tbody></table></div></div>
    ${card(`${tr('Роля', 'Role')} „${loc(r.name)}“`, `<div class="stack-sm small">${rightsSummary(r)}<div class="hint mt-2">${about}</div></div>`)}
  </div>`;
}
ACTIONS.staffRole = (d, el) => {
  const s = byId(state.staff, d.id);
  if (s.owner || s.id === currentAdmin().id) return render();
  s.roleId = el.value;
  audit(bi(`Смени ролята на ${s.name}: ${byId(state.roles, el.value).name.bg}`, `Changed the role of ${s.name}: ${byId(state.roles, el.value).name.en}`));
  commit();
  toast(tr(`${s.name} вече е с роля „${loc(byId(state.roles, el.value).name)}“. Важи от следващото действие.`, `${s.name} now has the role “${loc(byId(state.roles, el.value).name)}”. It applies from the next action.`));
};
ACTIONS.staffStatus = (d) => {
  const s = byId(state.staff, d.id);
  if (s.owner || s.id === currentAdmin().id) return;
  s.active = s.active === false;
  audit(bi(`${s.active ? 'Включи' : 'Изключи'} служител ${s.name}`, `${s.active ? 'Enabled' : 'Disabled'} staff member ${s.name}`));
  commit();
  toast(s.active ? tr(`${s.name} отново може да влиза.`, `${s.name} can sign in again.`) : tr(`${s.name} е изключен и излиза от всички устройства.`, `${s.name} is disabled and signed out everywhere.`));
};
ACTIONS.staffPassword = (d) => {
  const s = byId(state.staff, d.id);
  if (s.owner || s.id === currentAdmin().id) return;
  audit(bi(`Изпрати линк за нова парола на ${s.name}`, `Sent a new password link to ${s.name}`));
  commit();
  toast(tr(`До ${s.email}: линк за нова парола. Старите сесии се затварят.`, `To ${s.email}: a link to set a new password. Old sessions are closed.`), 'email');
};
ACTIONS.staffInvite = (d = {}) => openModal('staffInvite', {}, { name: '', email: '', roleId: d.role || 'r-manager' });
MODALS.staffInvite = () => ({
  title: tr('Нов служител', 'New staff member'),
  sub: tr('Служителят получава имейл, задава парола и двуфакторна защита.', 'The staff member gets an email to set a password and two-factor authentication.'),
  body: `<div class="stack">${reqField(tr('Име', 'Name'), `<input class="input" autofocus value="${esc(ui.f.name)}" data-bind="ui.f.name" data-oninput="clearFieldErr" data-key="name">`, 'name')}${reqField(tr('Имейл', 'Email'), `<input class="input" type="email" value="${esc(ui.f.email)}" data-bind="ui.f.email" data-oninput="clearFieldErr" data-key="email">`, 'email')}${reqField(tr('Роля', 'Role'), `<select class="select" data-bind="ui.f.roleId">${options(state.roles, ui.f.roleId)}</select>`, 'roleId')}</div>`,
  foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Изпрати покана', 'Send invitation'), { action: 'staffInviteSave', icon: 'mail', variant: 'primary' })}`,
});
ACTIONS.staffInviteSave = () => {
  const f = ui.f;
  const email = String(f.email || '').trim();
  const err = {};
  if (!String(f.name || '').trim()) err.name = tr('Въведете име.', 'Enter a name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) err.email = tr('Въведете валиден имейл.', 'Enter a valid email.');
  else if (state.staff.some((s) => s.email.toLowerCase() === email.toLowerCase())) err.email = tr('Има служител с този имейл.', 'A staff member has this email.');
  if (Object.keys(err).length) {
    ui.fErr = err;
    return renderModal();
  }
  state.staff.push({ id: uid('s'), name: f.name.trim(), email, roleId: f.roleId, active: true, twoFa: false, lastLogin: null });
  audit(bi(`Покани служител ${f.name.trim()} с роля „${byId(state.roles, f.roleId).name.bg}“`, `Invited staff member ${f.name.trim()} as “${byId(state.roles, f.roleId).name.en}”`));
  ui.usersTab = f.roleId;
  closeModal();
  commit();
  toast(tr(`До ${email}: покана за достъп до админ панела.`, `To ${email}: invitation to the admin panel.`), 'email');
};

/* ---------- Roles and their rights ---------- */
// A ready template: everything except managing products, prices, users and rights (products and prices: view only).
const MANAGER_TEMPLATE = { dashboard: 'edit', orders: 'edit', partners: 'edit', products: 'view', pricing: 'view', reports: 'edit', settings: 'edit', users: 'none' };
function usersRoles() {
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
            `<td><select class="select sm" style="width:118px;margin:0 auto" data-onchange="permSet" data-role="${r.id}" data-sec="${sec.id}" ${r.locked ? 'disabled' : ''}>${levels.map(([k, l]) => `<option value="${k}" ${(r.perms[sec.id] || 'none') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td>`,
        )
        .join('')}</tr>`,
  ).join('');
  const head = state.roles
    .map((r) => {
      const n = state.staff.filter((s) => s.roleId === r.id).length;
      const del = r.locked ? ic('lock', 12) : btn('', { action: 'roleDel', data: { id: r.id }, icon: 'trash', variant: 'ghost', size: 'sm', disabled: n > 0, title: n > 0 ? tr('Има служители с тази роля', 'Staff have this role') : tr('Изтрий ролята', 'Delete the role') });
      return `<th><div class="row" style="justify-content:center;gap:4px">${L(r.name)} ${del}</div></th>`;
    })
    .join('');
  return card(tr('Роли и права по раздели', 'Roles and rights by section'), `<div class="table-wrap"><table class="table perm-table compact"><thead><tr><th>${tr('Раздел', 'Section')}</th>${head}</tr></thead><tbody>${matrix}</tbody></table></div>`, {
    flush: true,
    actions: btn(tr('Нова роля', 'New role'), { action: 'roleAdd', icon: 'plus', size: 'sm' }),
    sub: tr('Менюто на всеки служител показва само разделите, до които има достъп. „Преглед“ показва раздела без промени. Администраторът има пълни права и не се променя. Никой не дава права, които сам няма.', 'Each staff member’s menu shows only the sections they can access. “View” shows a section without changes. The administrator has full rights and cannot be changed. Nobody grants rights they do not have.'),
  });
}
ACTIONS.permSet = (d, el) => {
  const r = byId(state.roles, d.role);
  if (r.locked) return render();
  r.perms[d.sec] = el.value;
  audit(bi(`Промени правата на роля „${r.name.bg}“`, `Changed the rights of role “${r.name.en}”`));
  commit();
};
ACTIONS.roleAdd = () => openModal('roleNew', {}, { name: '', template: 'manager' });
MODALS.roleNew = () => ({
  title: tr('Нова роля', 'New role'),
  sub: tr('Ролята е набор от права по раздели. После може да ги промените в таблицата.', 'A role is a set of rights by section. You can change them in the table afterwards.'),
  body: `<div class="stack">${reqField(tr('Име на ролята', 'Role name'), `<input class="input" autofocus value="${esc(ui.f.name)}" data-bind="ui.f.name" data-oninput="clearFieldErr" data-key="name" placeholder="${esc(tr('напр. Търговски представител', 'e.g. Sales rep'))}">`, 'name')}
    ${field(tr('Започни от', 'Start from'), `<select class="select" data-bind="ui.f.template"><option value="manager" ${ui.f.template === 'manager' ? 'selected' : ''}>${esc(tr('Шаблон „Мениджър“ — без продукти, цени и потребители', 'Template “Manager” — no products, prices or users'))}</option><option value="empty" ${ui.f.template === 'empty' ? 'selected' : ''}>${esc(tr('Без права', 'No rights'))}</option></select>`)}</div>`,
  foot: `${btn(tr('Отказ', 'Cancel'), { action: 'closeModal' })}${btn(tr('Създай', 'Create'), { action: 'roleSave', icon: 'check', variant: 'primary' })}`,
});
ACTIONS.roleSave = () => {
  const name = String(ui.f.name || '').trim();
  const taken = state.roles.some((r) => r.name.bg.toLowerCase() === name.toLowerCase());
  if (!name || taken) {
    ui.fErr = { name: name ? tr('Има роля с това име.', 'A role has this name.') : tr('Въведете име.', 'Enter a name.') };
    return renderModal();
  }
  const perms = ui.f.template === 'manager' ? { ...MANAGER_TEMPLATE } : Object.fromEntries(PERM_SECTIONS.map((sec) => [sec.id, 'none']));
  state.roles.push({ id: uid('r'), name: bi(name, name), perms });
  audit(bi(`Създаде роля „${name}“`, `Created role “${name}”`));
  closeModal();
  commit();
  toast(tr(`Ролята „${name}“ е създадена.`, `Role “${name}” created.`));
};
ACTIONS.roleDel = (d) => {
  const r = byId(state.roles, d.id);
  if (r.locked || state.staff.some((s) => s.roleId === r.id)) return;
  state.roles = state.roles.filter((x) => x.id !== r.id);
  audit(bi(`Изтри роля „${r.name.bg}“`, `Deleted role “${r.name.en}”`));
  commit();
};

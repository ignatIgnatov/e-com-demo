/* Admin: appearance (colours, radius, font, logo) with live preview of the partner portal. */

const FONTS = {
  modern: { name: bi('Модерен', 'Modern'), stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" },
  classic: { name: bi('Класически', 'Classic'), stack: "Georgia, 'Times New Roman', serif" },
  rounded: { name: bi('Закръглен', 'Rounded'), stack: "'Avenir Next', 'Nunito', 'Segoe UI', system-ui, sans-serif" },
};

function portalVars(t) {
  return [
    `--brand:${t.primary}`,
    `--brand-hover:${mix(t.primary, '#000000', 0.12)}`,
    `--brand-ink:${mix(t.primary, '#000000', 0.35)}`,
    `--brand-soft:${t.soft}`,
    `--brand-soft-2:${mix(t.soft, t.primary, 0.16)}`,
    `--p-radius:${t.radius}px`,
    `--p-font:${(FONTS[t.font] || FONTS.modern).stack}`,
  ].join(';');
}

function themeDraft() {
  return (ui.themeDraft ||= clone(state.theme));
}

function themePreview(t) {
  const cat = 'pc-retail';
  const items = ['p-8', 'p-3', 'p-1'].map((id) => byId(state.products, id)).filter(Boolean);
  const cards = items
    .map((p) => {
      const v = p.variants[0];
      const pr = computePrice(v.id, cat, 0);
      return `<div class="card" style="overflow:hidden"><img src="${productImage(p)}" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block">
        <div style="padding:12px"><div class="row between"><div class="strong ellipsis">${L(p.name)}</div>${labelBadges(p)}</div>
        <div class="muted small">${L(v.name)}</div>
        <div class="row between mt-2"><div><span class="strong num">${money(withVat(pr.unit))}</span> <span class="tiny muted">${tr('с ДДС', 'incl. VAT')}</span></div><button type="button" class="btn btn-primary btn-sm">${ic('plus', 14)}${tr('Добави', 'Add')}</button></div></div></div>`;
    })
    .join('');
  return `<div class="preview-frame">
    <div class="preview-chrome"><i></i><i></i><i></i><div class="url">${ic('lock', 11)} portal.mandra-demo.bg</div></div>
    <div class="portal theme-preview" style="${portalVars(t)};min-height:0">
      <div class="p-header" style="position:static"><div class="p-header-in" style="padding:0 18px;height:58px">
        <div class="p-logo"><div class="lg">${logoMark(t, 18)}</div><span>${esc(t.shopName)}</span></div>
        <nav class="p-nav"><a class="on">${ic('cart', 15)}${tr('Бърза поръчка', 'Quick order')}</a><a>${ic('history', 15)}${tr('Моите поръчки', 'My orders')}</a></nav>
        <div class="grow"></div><div class="avatar" style="background:var(--brand-soft);color:var(--brand-ink)">ХД</div>
      </div></div>
      <div style="padding:18px">
        <div class="p-banner"><div class="pi">${ic('tag', 18)}</div><div class="grow"><div class="strong">${tr('Нов продукт: Масло краве 82%', 'New: Butter 82%')}</div><div class="small muted">${tr('Пакет 125 г, вече в каталога', 'Pack 125 g, now in the catalogue')}</div></div><button type="button" class="btn btn-primary btn-sm">${tr('Виж', 'View')}</button></div>
        <div class="grid g-3">${cards}</div>
      </div>
    </div>
  </div>`;
}

function pageTheme() {
  const t = themeDraft();
  const dirty = JSON.stringify(t) !== JSON.stringify(state.theme);
  const presets = THEME_PRESETS.map(
    (p) => `<button type="button" class="preset ${t.preset === p.id ? 'on' : ''}" data-action="themePreset" data-id="${p.id}">
      <div class="sw"><span style="background:${p.primary}"></span><span style="background:${mix(p.primary, '#ffffff', 0.45)}"></span><span style="background:${p.soft}"></span></div>
      <div class="pn">${L(p.name)}</div></button>`,
  ).join('');
  const color = (key, label) =>
    field(label, `<div class="row"><input type="color" value="${t[key]}" data-oninput="themeLive" data-onchange="themeCommit" data-key="${key}"><input class="input" style="width:120px;font-family:ui-monospace,monospace" value="${t[key]}" data-onchange="themeHex" data-key="${key}"></div>`);
  return `
    ${pageHead(tr('Визия', 'Appearance'), tr('Цветове, шрифт и лого на портала за партньори. Промените се публикуват веднага, без програмиране и без нова версия.', 'Colours, font and logo of the partner portal. Changes go live immediately, without programming or a new release.'), `${dirty ? `${badge(tr('Непубликувани промени', 'Unpublished changes'), 'amber', true)}${btn(tr('Отхвърли', 'Discard'), { action: 'themeDiscard' })}` : ''}${btn(tr('Публикувай', 'Publish'), { action: 'themePublish', icon: 'upload', variant: 'primary', disabled: !dirty })}`)}
    <div class="grid" style="grid-template-columns:380px minmax(0,1fr);align-items:start">
      <div class="stack">
        ${card(tr('Готови палитри', 'Ready-made palettes'), `<div class="grid g-2" style="gap:10px">${presets}</div>`, { sub: tr('Отправна точка — после всичко може да се промени.', 'A starting point — everything can be changed afterwards.') })}
        ${card(tr('Цветове и форма', 'Colours and shape'), `<div class="stack">
          ${color('primary', tr('Основен цвят (бутони, акценти)', 'Primary colour (buttons, accents)'))}
          ${color('soft', tr('Светъл фон (ленти, маркирани редове)', 'Light background (banners, highlighted rows)'))}
          ${field(tr('Заобленост на ъглите', 'Corner radius'), `<div class="row"><input type="range" min="0" max="20" value="${t.radius}" data-oninput="themeLive" data-onchange="themeCommit" data-key="radius"><span class="num strong" style="width:44px;text-align:right" id="radius-val">${t.radius}px</span></div>`)}
          ${field(tr('Шрифт', 'Font'), miniSeg(Object.entries(FONTS).map(([id, f]) => ({ id, label: loc(f.name) })), t.font, 'themeFont'))}
        </div>`)}
        ${card(tr('Лого и име', 'Logo and name'), `<div class="stack">
          <div class="row"><div class="brand-logo" style="width:56px;height:56px;border-radius:14px;background:${t.primary}">${logoMark(t, 24)}</div>
            <label class="btn btn-outline btn-sm" style="cursor:pointer">${ic('upload', 15)}<span>${tr('Качи лого', 'Upload logo')}</span><input type="file" accept="image/*" style="display:none" data-onchange="themeLogo"></label>
            ${t.logo ? btn(tr('Премахни', 'Remove'), { action: 'themeLogoDel', size: 'sm', variant: 'ghost' }) : ''}</div>
          ${field(tr('Име на магазина', 'Shop name'), `<input class="input" value="${esc(t.shopName)}" data-bind="ui.themeDraft.shopName" data-onchange="themeCommit">`)}
        </div>`)}
      </div>
      <div class="stack" style="position:sticky;top:calc(var(--demo-h) + 80px)">
        <div class="row between"><h2>${tr('Преглед на живо', 'Live preview')}</h2>${btn(tr('Отвори портала', 'Open the portal'), { action: 'switchView', data: { view: 'partner' }, icon: 'eye', size: 'sm', variant: 'ghost' })}</div>
        ${themePreview(t)}
        <div class="hint">${tr('Така партньорите виждат портала за поръчки. Публикувайте, за да приложите промените.', 'This is how partners see the ordering portal. Publish to apply the changes.')}</div>
      </div>
    </div>`;
}

ACTIONS.themePreset = (d) => {
  const p = THEME_PRESETS.find((x) => x.id === d.id);
  Object.assign(themeDraft(), { preset: p.id, primary: p.primary, soft: p.soft });
  render();
};
ACTIONS.themeLive = (d, el) => {
  const t = themeDraft();
  t[d.key] = d.key === 'radius' ? Number(el.value) : el.value;
  if (d.key !== 'radius') t.preset = 'custom';
  const pv = document.querySelector('.theme-preview');
  if (pv) pv.setAttribute('style', `${portalVars(t)};min-height:0`);
  const rv = document.getElementById('radius-val');
  if (rv && d.key === 'radius') rv.textContent = `${t.radius}px`;
};
ACTIONS.themeCommit = () => render();
ACTIONS.themeHex = (d, el) => {
  const v = el.value.trim();
  if (/^#?[0-9a-f]{6}$/i.test(v)) {
    themeDraft()[d.key] = v.startsWith('#') ? v : `#${v}`;
    themeDraft().preset = 'custom';
  } else toast(tr('Въведете цвят във формат #3f7d5c.', 'Enter a colour like #3f7d5c.'), 'warn');
  render();
};
ACTIONS.themeFont = (d) => {
  themeDraft().font = d.id;
  render();
};
ACTIONS.themeLogo = async (d, el) => {
  const f = el.files && el.files[0];
  if (!f) return;
  try {
    themeDraft().logo = await resizeImage(f, 256, 'image/png');
    render();
  } catch {
    toast(tr('Файлът не е снимка.', 'The file is not an image.'), 'warn');
  }
};
ACTIONS.themeLogoDel = () => {
  themeDraft().logo = null;
  render();
};
ACTIONS.themeDiscard = () => {
  ui.themeDraft = null;
  render();
};
ACTIONS.themePublish = () => {
  state.theme = clone(themeDraft());
  audit(bi('Публикува нова визия на портала', 'Published a new portal appearance'));
  commit();
  toast(tr('Визията е публикувана. Партньорите я виждат веднага — без нова версия на системата.', 'Appearance published. Partners see it immediately — no new release needed.'));
};

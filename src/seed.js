/* Demo data. Everything is fictional. Dates are relative to "today" so the demo always looks fresh.
   Follows the client's answers (Р20–Р31): price groups with an individual price per product, prices with VAT,
   promotions with an old and a new price, a minimum order, accounts created by the admin, Bulgarian-only site,
   packs with an approximate content, stock. Staff roles: Администратор (everything) and Мениджър (no product and
   price management). */

const SCHEMA = 18;

function defaultSite() {
  return {
    // Only partners use the system: without an account a visitor sees only the sign-in screen (no guest catalogue).
    allowRegistration: false, // Р25: accounts are created by the admin
  };
}

const THEME_PRESETS = [
  { id: 'fresh', name: bi('Млечна свежест', 'Dairy fresh'), primary: '#3f7d5c', soft: '#e9f3ec' },
  { id: 'mint', name: bi('Мента', 'Mint'), primary: '#3d8574', soft: '#e5f2ee' },
  { id: 'forest', name: bi('Гора', 'Forest'), primary: '#2d5a43', soft: '#e3ece6' },
  { id: 'olive', name: bi('Маслина', 'Olive'), primary: '#66753a', soft: '#eff1e3' },
  { id: 'linen', name: bi('Дърво и лен', 'Wood & linen'), primary: '#86694c', soft: '#f3eee6' },
];

const PERM_SECTIONS = [
  { id: 'dashboard', name: bi('Табло', 'Dashboard') },
  { id: 'orders', name: bi('Поръчки', 'Orders') },
  { id: 'partners', name: bi('Партньори', 'Partners') },
  { id: 'products', name: bi('Продукти и наличности', 'Products & stock') },
  { id: 'pricing', name: bi('Цени', 'Prices') },
  { id: 'reports', name: bi('Справки', 'Reports') },
  { id: 'settings', name: bi('Настройки', 'Settings') },
  { id: 'users', name: bi('Потребители и права', 'Users & permissions') },
];
const ALL_EDIT = Object.fromEntries(PERM_SECTIONS.map((p) => [p.id, 'edit']));
const MIN_ORDER = 7000; // 70,00 € with VAT, the default minimum order of every price group

// Price list factor per price group, used only to generate believable demo prices.
const GROUP_FACTORS = { 'pc-retail': 0.95, 'pc-horeca': 0.92, 'pc-wholesale': 0.88 };

function seedState() {
  const now = Date.now();
  const today = startOfDay(now);
  const s = {
    v: SCHEMA,
    lang: 'bg',
    seedDay: today,
    view: 'admin',
    session: { partnerId: 'p1', adminId: 's1', loggedIn: false },
    site: defaultSite(),
    // Enabled by us per installation (A15). documents: no delivery note — Microinvest issues the sales documents (Р44).
    // languages off: Bulgarian only (Р21, Р46). orderNotes: staff notes on an order, e.g. a product refused at delivery.
    // promotions on: the partner sees the old price struck through, the new price and the label „Промо“.
    // minQuantity off: no minimum quantity or step per pack — every pack from 1 piece; only the minimum order value.
    // promoCarousel on: the promotions carousel on the partner's start page (another client may leave it off);
    // promoCarouselQuickOrder: the module's setting „section_promotions.show_on_quick_order“ (above the quick order too).
    modules: { promotions: true, quantityDiscounts: false, inventory: true, documents: false, languages: false, orderNotes: true, minQuantity: false, promoCarousel: true, promoCarouselQuickOrder: true },
    vatRate: 20,
    company: {
      name: 'Мандра Демо ООД',
      eik: '204000123',
      vat: 'BG204000123',
      address: 'гр. Смолян, ул. „Млечна“ 1',
      mol: 'Мария Петрова',
      phone: '+359 88 000 1234',
      email: 'poruchki@mandra-demo.bg',
      receiptStart: 1001,
      receiptNext: 1001,
      receiptShowPrices: true,
    },
    notify: {
      adminEmail: 'poruchki@mandra-demo.bg',
      newOrderEmail: true,
      partnerOnSubmit: true,
      partnerOnApprove: true,
      partnerOnDelivered: true,
      cutoff: '14:00',
    },
    theme: { preset: 'fresh', primary: '#3f7d5c', soft: '#e9f3ec', radius: 12, font: 'modern', logo: null, shopName: 'Мандра Демо' },
    units: [
      { id: 'pk', name: bi('Опаковка', 'Pack'), abbr: bi('оп.', 'pk'), fractional: false, dimension: 'count', factor: 1 },
      { id: 'pc', name: bi('Брой', 'Piece'), abbr: bi('бр.', 'pcs'), fractional: false, dimension: 'count', factor: 1 },
      { id: 'kg', name: bi('Килограм', 'Kilogram'), abbr: bi('кг', 'kg'), fractional: true, dimension: 'mass', factor: 1 },
      { id: 'g', name: bi('Грам', 'Gram'), abbr: bi('г', 'g'), fractional: false, dimension: 'mass', factor: 0.001 },
      { id: 'l', name: bi('Литър', 'Litre'), abbr: bi('л', 'l'), fractional: true, dimension: 'volume', factor: 1 },
      { id: 'ctn', name: bi('Кашон', 'Carton'), abbr: bi('каш.', 'ctn'), fractional: false, dimension: 'count', factor: 1 },
    ],
    categories: [
      { id: 'c-cheese', name: bi('Сирене', 'White cheese') },
      { id: 'c-kash', name: bi('Кашкавал', 'Kashkaval') },
      { id: 'c-yog', name: bi('Кисело мляко', 'Yogurt') },
      { id: 'c-other', name: bi('Масло, извара и мляко', 'Butter, curd & milk') },
    ],
    products: [],
    // Price groups (Р22). The price of each product for each group lives in priceList.
    priceCategories: [
      { id: 'pc-retail', name: bi('Магазини', 'Shops'), minOrder: MIN_ORDER },
      { id: 'pc-horeca', name: bi('Ресторанти и хотели', 'Restaurants & hotels'), minOrder: MIN_ORDER },
      { id: 'pc-wholesale', name: bi('Търговци на едро', 'Wholesalers'), minOrder: MIN_ORDER },
    ],
    priceList: {}, // { [variantId]: { [groupId]: cents excl. VAT } }
    pricing: { combine: 'best' },
    promotions: [], // seeded below: a discount for a period on the price of the partner's group
    // Quantity discounts by the total content of a product in the order, e.g. kg of all its packs (A22).
    qtyDiscounts: [], // owner, 16.12.2026: no quantity discounts for this client (module off)
    partners: [],
    // The first administrator is created by us when the system is installed and cannot be changed from the panel.
    staff: [
      { id: 's1', name: 'Мария Петрова', email: 'maria@mandra-demo.bg', roleId: 'r-admin', owner: true, active: true, twoFa: true, lastLogin: now - 6 * 60000 },
      { id: 's4', name: 'Стефан Колев', email: 'stefan@mandra-demo.bg', roleId: 'r-admin', active: true, twoFa: true, lastLogin: now - 5 * HOUR },
      { id: 's2', name: 'Георги Иванов', email: 'georgi@mandra-demo.bg', roleId: 'r-manager', active: true, twoFa: true, lastLogin: now - 2 * HOUR },
      { id: 's5', name: 'Ива Маринова', email: 'iva@mandra-demo.bg', roleId: 'r-manager', active: true, twoFa: false, lastLogin: now - 28 * HOUR },
      { id: 's3', name: 'Елена Стоянова', email: 'elena@mandra-demo.bg', roleId: 'r-warehouse', active: true, twoFa: false, lastLogin: now - 26 * HOUR },
    ],
    // Roles are the client's data. Администратор is built in: every right, also the rights of modules enabled later.
    // Мениджър is a ready role the admin can change: everything except managing products, prices, users and rights.
    roles: [
      { id: 'r-admin', name: bi('Администратор', 'Administrator'), locked: true, perms: { ...ALL_EDIT } },
      {
        id: 'r-manager',
        name: bi('Мениджър', 'Manager'),
        perms: { dashboard: 'edit', orders: 'edit', partners: 'edit', products: 'view', pricing: 'view', reports: 'edit', settings: 'edit', users: 'none' },
      },
      {
        id: 'r-warehouse',
        name: bi('Склад', 'Warehouse'),
        perms: { dashboard: 'view', orders: 'view', partners: 'none', products: 'edit', pricing: 'none', reports: 'none', settings: 'none', users: 'none' },
      },
    ],
    orders: [],
    nextOrderNumber: 1001,
    drafts: {},
    notifications: [],
    partnerInbox: [],
    itemNotes: [],
    orderNotes: [], // delivery notes on orders, staff only (module orderNotes)
    audit: [],
  };

  /* ---------- Products: packs with an approximate content (Р20, A22) and stock (Р27) ---------- */
  const P = (id, name, categoryId, art, labels, description, variants) => ({
    id,
    name,
    categoryId,
    labels,
    active: true,
    description,
    images: [{ id: `${id}-img1`, src: productArt(art) }],
    variants: variants.map(([vid, sku, vname, unitId, min, step, basePrice, content, stock, priceBasis = 'unit']) => ({
      id: vid,
      sku,
      name: vname,
      unitId,
      min,
      step,
      basePrice, // per sales unit, or per content unit (e.g. €/kg) when priceBasis = 'content'
      priceBasis,
      content: content ? { qty: content[0], unitId: content[1], approx: content[2] } : null,
      available: stock !== 0, // Р27: the admin marks "not available at the moment"; real stock is not known
      stock: null,
    })),
  });
  const pk = (g) => bi(`~${g} г`, `~${g} g`);
  s.products = [
    P('p-1', bi('Сирене краве', "Cow's milk white cheese"), 'c-cheese', 'cheese', ['top'],
      bi('Класическо бяло саламурено сирене от краве мляко, зряло минимум 45 дни.', "Classic white brine cheese from cow's milk, matured for at least 45 days."),
      [['v-1a', 'SK-04', pk(400), 'pc', 1, 1, 820, [0.4, 'kg', true], 240, 'content'], ['v-1b', 'SK-07', pk(700), 'pc', 1, 1, 800, [0.7, 'kg', true], 180, 'content'], ['v-1c', 'SK-T16', bi('Тенекия ~16 кг', 'Tin ~16 kg'), 'pc', 1, 1, 720, [16, 'kg', true], 12, 'content']]),
    P('p-2', bi('Сирене овче', "Sheep's milk white cheese"), 'c-cheese', 'cheese', [],
      bi('Бяло саламурено сирене от овче мляко с плътен вкус.', "White brine cheese from sheep's milk with a rich taste."),
      [['v-2a', 'SO-04', pk(400), 'pc', 1, 1, 1190, [0.4, 'kg', true], 90, 'content'], ['v-2b', 'SO-07', pk(700), 'pc', 1, 1, 1170, [0.7, 'kg', true], 64, 'content']]),
    P('p-3', bi('Кашкавал краве', "Cow's milk kashkaval"), 'c-kash', 'kashkaval', ['top'],
      bi('Кашкавал от краве мляко, зрял минимум 60 дни.', "Kashkaval from cow's milk, matured for at least 60 days."),
      [['v-3a', 'KK-03', pk(300), 'pc', 1, 1, 1190, [0.3, 'kg', true], 300, 'content'], ['v-3b', 'KK-PITA', bi('Пита ~7 кг', 'Wheel ~7 kg'), 'pc', 1, 1, 1080, [7, 'kg', true], 25, 'content']]),
    P('p-4', bi('Кашкавал овче', "Sheep's milk kashkaval"), 'c-kash', 'kashkaval', [],
      bi('Кашкавал от овче мляко, отлежал.', "Aged kashkaval from sheep's milk."),
      [['v-4a', 'KO-PITA', bi('Пита ~7 кг', 'Wheel ~7 kg'), 'pc', 1, 1, 1580, [7, 'kg', true], 0, 'content']]),
    P('p-5', bi('Кашкавал пушен', 'Smoked kashkaval'), 'c-kash', 'smoked', [],
      bi('Кашкавал, пушен по традиционен начин с букови стърготини.', 'Kashkaval smoked the traditional way over beech wood.'),
      [['v-5a', 'KP-03', pk(300), 'pc', 1, 1, 1290, [0.3, 'kg', true], 8, 'content']]),
    P('p-6', bi('Кисело мляко 3,6%', 'Yogurt 3.6%'), 'c-yog', 'yogurt', ['top'],
      bi('Кисело мляко с жива закваска, 3,6% масленост.', 'Live-culture yogurt, 3.6% fat.'),
      [['v-6a', 'KM36-400', bi('Кофичка 400 г', 'Cup 400 g'), 'pc', 1, 1, 95, [0.4, 'kg', false], 900], ['v-6b', 'KM36-3', bi('Кофа 3 кг', 'Tub 3 kg'), 'pc', 1, 1, 640, [3, 'kg', false], 60]]),
    P('p-7', bi('Кисело мляко 2%', 'Yogurt 2%'), 'c-yog', 'yogurt', [],
      bi('Кисело мляко с жива закваска, 2% масленост.', 'Live-culture yogurt, 2% fat.'),
      [['v-7a', 'KM2-400', bi('Кофичка 400 г', 'Cup 400 g'), 'pc', 1, 1, 85, [0.4, 'kg', false], 600]]),
    P('p-8', bi('Масло краве 82%', 'Butter 82%'), 'c-other', 'butter', ['new'],
      bi('Краве масло, 82% масленост.', 'Cow butter, 82% fat.'),
      [['v-8a', 'MS-125', bi('Пакет 125 г', 'Pack 125 g'), 'pc', 1, 1, 210, [0.125, 'kg', false], 200]]),
    P('p-9', bi('Извара', 'Curd cheese'), 'c-other', 'curd', [],
      bi('Прясна извара, подходяща за баница и десерти.', 'Fresh curd cheese for pastries and desserts.'),
      [['v-9a', 'IZ-500', bi('Кофичка 500 г', 'Cup 500 g'), 'pc', 1, 1, 180, [0.5, 'kg', false], 120]]),
    P('p-10', bi('Прясно мляко 3%', 'Fresh milk 3%'), 'c-other', 'milk', [],
      bi('Пастьоризирано прясно мляко, 3% масленост.', 'Pasteurised fresh milk, 3% fat.'),
      [['v-10a', 'PM-1L', bi('Бутилка 1 л', 'Bottle 1 l'), 'pc', 1, 1, 135, [1, 'l', false], 480]]),
  ];
  // Price list: an individual price per product for each group (rounded to 5 cents to look like real lists).
  for (const p of s.products) {
    for (const v of p.variants) {
      s.priceList[v.id] = {};
      for (const g of s.priceCategories) s.priceList[v.id][g.id] = Math.round((v.basePrice * GROUP_FACTORS[g.id]) / 5) * 5;
    }
  }

  /* ---------- Promotions: a discount for a period on the price of the partner's group ---------- */
  const promo = (id, name, targetId, percent, fromDays, toDays) => ({
    id, name, active: true, scope: 'product', targetId, priceCategoryIds: [], percent, from: addDays(today, fromDays), to: addDays(today, toDays),
  });
  s.promotions = [
    promo('pr-1', bi('Празнична промоция', 'Holiday promotion'), 'p-3', 10, -3, 12),
    promo('pr-2', bi('Седмица на киселото мляко', 'Yogurt week'), 'p-6', 15, -1, 6),
    promo('pr-3', bi('Масло на промоция', 'Butter on promotion'), 'p-8', 12, -5, 9),
    promo('pr-4', bi('Пушен кашкавал', 'Smoked kashkaval'), 'p-5', 8, 0, 20),
    promo('pr-6', bi('Краве сирене', "Cow's cheese"), 'p-1', 6, -2, 10),
    promo('pr-7', bi('Извара за празниците', 'Curd for the holidays'), 'p-9', 10, -4, 8),
    promo('pr-8', bi('Прясно мляко', 'Fresh milk'), 'p-10', 7, -1, 13),
    promo('pr-5', bi('Овче сирене', "Sheep's cheese"), 'p-2', 10, 5, 19), // upcoming: not shown to partners yet
    promo('pr-9', bi('Кисело мляко 2%', 'Yogurt 2%'), 'p-7', 12, -21, -1), // ended yesterday: a repeated order shows the change
  ];

  /* ---------- Partners (created by the admin, Р25; each site is its own profile, Р30) ---------- */
  const partner = (id, name, eik, contact, phone, email, address, priceCategoryId, deliveryDay, extra = {}) => ({
    id, name, eik, contact, phone, email, address, priceCategoryId, deliveryDay, status: 'active', lang: 'bg', createdAt: addDays(today, -200), ...extra,
  });
  s.partners = [
    partner('p1', 'Хранителни стоки „Дъбрава“ ЕООД', '204118352', 'Николай Димитров', '+359 88 412 3301', 'poruchki@dabrava-demo.bg', 'гр. Смолян, бул. „България“ 41', 'pc-retail', 2),
    partner('p2', 'Ресторант „Старата лоза“ ООД', '115648203', 'Петя Георгиева', '+359 87 655 1902', 'kuhnia@staratalozademo.bg', 'гр. Пловдив, ул. „Капитан Райчо“ 18', 'pc-horeca', 4),
    partner('p3', 'Мини маркет „Слънчоглед“ ЕТ', '126009871', 'Стоян Колев', '+359 89 220 4417', 'slanchogled@demo-shop.bg', 'гр. Асеновград, ул. „Цар Иван Асен II“ 7', 'pc-retail', 1),
    partner('p4', '„Деликатеси Балкан“ ЕООД', '205331470', 'Илияна Маринова', '+359 88 730 5528', 'zarejdane@balkan-demo.bg', 'гр. София, бул. „Цариградско шосе“ 115', 'pc-wholesale', 3),
    partner('p5', 'Хотел „Панорама“ АД', '120554219', 'Красимир Петков', '+359 87 118 6640', 'f-and-b@panorama-demo.bg', 'гр. Чепеларе, ул. „Родопска“ 2', 'pc-horeca', 5),
    partner('p6', 'Бистро „Липите“ ООД', '204997613', 'Даниела Тодорова', '+359 89 541 0073', 'bistro@lipite-demo.bg', 'гр. Смолян, ул. „Родопи“ 3', 'pc-horeca', 2),
    partner('p7', 'Супермаркет „Родина“ ЕООД — обект Кърджали', '206120448', 'Христо Янев', '+359 88 964 2251', 'kardzhali@rodina-demo.bg', 'гр. Кърджали, бул. „Беломорски“ 52', 'pc-wholesale', 1),
    partner('p7b', 'Супермаркет „Родина“ ЕООД — обект Момчилград', '206120448', 'Ваня Христова', '+359 88 964 2252', 'momchilgrad@rodina-demo.bg', 'гр. Момчилград, ул. „Тракия“ 4', 'pc-wholesale', 3),
  ];

  // Sign-in accounts of the partners: when each last signed in (null: invited, has not signed in yet).
  const lastSeen = { p1: 40, p2: 3 * 60, p3: 26 * 60, p4: 50 * 60, p5: 5 * 60, p6: 9 * 24 * 60, p7: 30, p7b: null };
  s.partners.forEach((p) => {
    p.lastLogin = lastSeen[p.id] == null ? null : now - lastSeen[p.id] * 60000;
  });

  state = s; // the pricing helpers read the global state
  generateOrders(s, now);
  return s;
}

/* Typical baskets per price group: [variantId, min, max, step] */
const BASKETS = {
  'pc-retail': [['v-1a', 6, 24, 1], ['v-1b', 4, 12, 1], ['v-3a', 6, 20, 1], ['v-5a', 2, 4, 1], ['v-6a', 12, 48, 6], ['v-7a', 12, 36, 6], ['v-8a', 10, 30, 5], ['v-9a', 4, 12, 1], ['v-10a', 12, 36, 6], ['v-2a', 4, 10, 1]],
  'pc-horeca': [['v-1b', 6, 20, 1], ['v-1c', 1, 2, 1], ['v-3b', 1, 3, 1], ['v-6b', 2, 6, 1], ['v-8a', 10, 20, 5], ['v-9a', 5, 10, 1], ['v-2b', 4, 10, 1]],
  'pc-wholesale': [['v-1c', 2, 5, 1], ['v-3b', 2, 5, 1], ['v-1a', 24, 60, 1], ['v-3a', 20, 50, 1], ['v-6a', 48, 120, 6], ['v-2b', 10, 24, 1], ['v-10a', 36, 72, 6]],
};

function pickLines(r, catId, n) {
  const pool = [...(BASKETS[catId] || BASKETS['pc-retail'])];
  const lines = [];
  for (let i = 0; i < n && pool.length; i++) {
    const [vid, min, max, step] = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const steps = Math.floor((max - min) / step);
    lines.push({ variantId: vid, qty: roundQty(min + Math.floor(r() * (steps + 1)) * step) });
  }
  return lines;
}

function makeOrder(s, partner, createdAt, lines, status, extra = {}) {
  const o = {
    id: `o${s.nextOrderNumber}`,
    number: s.nextOrderNumber++,
    partnerId: partner.id,
    createdAt,
    status,
    lines: lines.map((l, i) => ({ id: `l${i}`, variantId: l.variantId, qty: l.qty, unit: 0, override: false })),
    deliveryDate: calcDelivery(partner, createdAt),
    note: '',
    history: [{ at: createdAt, who: partner.contact, kind: 'created', text: bi('Поръчката е изпратена от партньора', 'Order submitted by the partner') }],
    ...extra,
  };
  repriceOrder(o, createdAt);
  s.orders.push(o);
  return o;
}

function generateOrders(s, now) {
  const r = rng(20261216);
  const today = startOfDay(now);
  const active = s.partners.filter((p) => p.status === 'active');
  const approvers = ['Мария Петрова', 'Георги Иванов'];
  const raw = [];
  for (let w = 10; w >= 0; w--) {
    for (const p of active) {
      if (w > 0 && r() < 0.1) continue;
      const weekStart = startOfWeek(addDays(today, -7 * w));
      const delivery = addDays(weekStart, p.deliveryDay - 1);
      const createdAt = addDays(delivery, -(1 + Math.floor(r() * 2))) + (8 + Math.floor(r() * 5)) * HOUR + Math.floor(r() * 60) * 60000;
      if (createdAt > now - 4 * HOUR) continue; // future orders; fresh ones are added below
      raw.push({ p, createdAt, n: 3 + Math.floor(r() * 4) });
    }
  }
  raw.sort((a, b) => a.createdAt - b.createdAt);
  for (const { p, createdAt, n } of raw) {
    const o = makeOrder(s, p, createdAt, pickLines(r, p.priceCategoryId, n), 'approved');
    if (r() < 0.25) o.note = pickNote(r);
    approveSeeded(s, o, approvers[Math.floor(r() * 2)], r);
    if (o.deliveryDate < today) {
      o.status = 'delivered';
      o.history.push({ at: o.deliveryDate + 11 * HOUR, who: 'Елена Стоянова', kind: 'delivered', text: bi('Изпълнена', 'Fulfilled') });
    }
  }
  // Fresh pending orders for the live demo.
  const pend = [
    ['p6', now - 5 * HOUR - 20 * 60000, [['v-1b', 8], ['v-3b', 2], ['v-9a', 6], ['v-8a', 10]], bi('Моля, доставете преди 10:00 — имаме банкет.', 'Please deliver before 10:00 — we have a banquet.')],
    ['p4', now - 3 * HOUR - 10 * 60000, [['v-1c', 4], ['v-3b', 5], ['v-3a', 30], ['v-6a', 96], ['v-10a', 48]], null],
    ['p2', now - 25 * 60000, [['v-1b', 12], ['v-3b', 2], ['v-6b', 4], ['v-2b', 6]], null],
  ];
  for (const [pid, at, lines, note] of pend) {
    const p = byId(s.partners, pid);
    const o = makeOrder(s, p, at, lines.map(([variantId, qty]) => ({ variantId, qty })), 'pending');
    if (note) o.note = note;
    s.notifications.push({ id: uid('n'), at, kind: 'order', read: false, link: `#/admin/orders/${o.id}`, text: bi(`Нова поръчка №${o.number} от ${p.name}`, `New order #${o.number} from ${p.name}`) });
  }
  // A new order entered by the admin (e.g. taken by phone) on behalf of a partner (Р29).
  const p5 = byId(s.partners, 'p5');
  const adminOrder = makeOrder(s, p5, now - 70 * 60000, [{ variantId: 'v-1b', qty: 10 }, { variantId: 'v-3a', qty: 12 }, { variantId: 'v-6b', qty: 3 }], 'pending', { createdBy: 'Георги Иванов' });
  adminOrder.history = [
    { at: adminOrder.createdAt, who: 'Георги Иванов', kind: 'created', text: bi('Въведена от администратора (по телефона)', 'Entered by the admin (by phone)') },
    { at: adminOrder.createdAt + 60000, who: 'system', kind: 'email', text: bi('Имейл до партньора: нова поръчка', 'Email to the partner: new order') },
  ];
  s.notifications.sort((a, b) => b.at - a.at);

  // The partner's in-app notifications for the latest orders (Р36).
  const statusText = { pending: ['получена — статус „Нова поръчка“', 'received — status “New order”'], approved: ['потвърдена', 'confirmed'], delivered: ['изпълнена', 'fulfilled'] };
  for (const pid of ['p1', 'p2']) {
    s.orders.filter((o) => o.partnerId === pid && statusText[o.status]).sort((a, b) => b.createdAt - a.createdAt).slice(0, 3).forEach((o, i) => {
      const [bg, en] = statusText[o.status];
      s.partnerInbox.push({ id: uid('pn'), partnerId: pid, at: o.approvedAt || o.createdAt, read: i > 0, orderId: o.id, text: bi(`Поръчка №${o.number} е ${bg}`, `Order #${o.number} is ${en}`) });
    });
  }
  s.partnerInbox.sort((a, b) => b.at - a.at);

  // Product notes carried to the next orders (Р37).
  const lastP1 = s.orders.filter((o) => o.partnerId === 'p1' && o.status === 'delivered').sort((a, b) => b.createdAt - a.createdAt)[0];
  s.itemNotes = [
    { id: 'in-1', partnerId: 'p1', productId: 'p-10', orderId: lastP1 && lastP1.id, text: 'При последната доставка 2 бр. бяха без етикет — при следващата доставка +2 бр.', status: 'active', validUntil: null, createdBy: 'admin', author: 'Елена Стоянова', at: now - 2 * DAY },
    { id: 'in-2', partnerId: 'p1', productId: 'p-1', orderId: null, text: 'Клиентът иска по-дълъг срок на годност.', status: 'closed', validUntil: null, createdBy: 'admin', author: 'Георги Иванов', at: now - 20 * DAY },
  ];

  // Delivery notes on orders (module orderNotes): one open note of „Старата лоза“, whose new order is waiting, and one done.
  const lastDelivered = (pid) => s.orders.filter((o) => o.partnerId === pid && o.status === 'delivered').sort((a, b) => b.createdAt - a.createdAt)[0];
  const o2 = lastDelivered('p2');
  const o4 = lastDelivered('p4');
  s.orderNotes = [];
  if (o2) {
    const yog = o2.lines.map((l) => s.products.find((pr) => pr.variants.some((v) => v.id === l.variantId))).find((pr) => pr && pr.categoryId === 'c-yog');
    const at = o2.deliveryDate + 13 * HOUR;
    s.orderNotes.push({ id: 'on-1', orderId: o2.id, partnerId: 'p2', productId: yog ? yog.id : null, text: 'При доставката клиентът отказа 4 бр. — кофичките бяха спукани при транспорта. Да се приспаднат от фактурата и да се заменят със следващата доставка.', status: 'new', at, author: 'Елена Стоянова' });
    o2.history.push({ at, who: 'Елена Стоянова', kind: 'orderNote', text: bi('Бележка от доставката: клиентът отказа 4 бр. — спукани кофички при транспорта.', 'Delivery note: the customer refused 4 pcs — cups broken in transport.') });
  }
  if (o4) {
    const at = o4.deliveryDate + 12 * HOUR;
    s.orderNotes.push({ id: 'on-2', orderId: o4.id, partnerId: 'p4', productId: null, text: 'Липсваше 1 кашон при разтоварването — доставен на следващия ден.', status: 'done', at, author: 'Георги Иванов', doneAt: at + DAY, doneBy: 'Георги Иванов' });
    o4.history.push({ at, who: 'Георги Иванов', kind: 'orderNote', text: bi('Бележка от доставката: липсваше 1 кашон при разтоварването.', 'Delivery note: 1 carton was missing at unloading.') });
  }

  // Audit log samples.
  const lastApproved = s.orders.filter((o) => o.approvedAt).slice(-4);
  s.audit = [
    ...lastApproved.map((o) => ({ at: o.approvedAt, who: o.approvedBy, text: bi(`Потвърди поръчка №${o.number}`, `Confirmed order #${o.number}`) })),
    { at: now - 2 * DAY - 3 * HOUR, who: 'Мария Петрова', text: bi('Промени цената на „Кашкавал краве — Пита ~7 кг“ за група „Ресторанти и хотели“', 'Changed the price of “Cow’s milk kashkaval — Wheel ~7 kg” for “Restaurants & hotels”') },
    { at: now - 3 * DAY - 5 * HOUR, who: 'Елена Стоянова', text: bi('Маркира „Кашкавал овче — Пита ~7 кг“ като неналичен в момента', 'Marked “Sheep’s milk kashkaval — Wheel ~7 kg” as not available at the moment') },
    { at: now - 6 * DAY, who: 'Мария Петрова', text: bi('Внесе 8 партньори от Excel', 'Imported 8 partners from Excel') },
  ].sort((a, b) => b.at - a.at);
}

function pickNote(r) {
  const notes = [
    bi('Моля, доставете до 9:00.', 'Please deliver by 9:00.'),
    bi('Обадете се преди доставка.', 'Please call before delivery.'),
    bi('Разтоварване от задния вход.', 'Unload at the back entrance.'),
  ];
  return notes[Math.floor(r() * notes.length)];
}

function approveSeeded(s, o, who, r) {
  const at = o.createdAt + (40 + Math.floor(r() * 140)) * 60000;
  if (r() < 0.18 && o.lines.length > 1) {
    const l = o.lines[0];
    const { variant } = variantInfo(l.variantId);
    const before = l.qty;
    const after = roundQty(Math.max(variant.min, l.qty - variant.step * (variant.min > 1 ? 1 : 2)));
    if (after !== before) {
      l.qty = after;
      o.history.push({ at: at - 5 * 60000, who, kind: 'edit', text: correctionText(l.variantId, before, after) });
      repriceOrder(o, o.createdAt);
    }
  }
  o.approvedAt = at;
  o.approvedBy = who;
  if (s.modules.documents) o.receiptNumber = s.company.receiptNext++;
  o.history.push({ at, who, kind: 'approved', text: o.receiptNumber ? bi(`Потвърдена · стокова разписка №${String(o.receiptNumber).padStart(7, '0')}`, `Confirmed · delivery note #${String(o.receiptNumber).padStart(7, '0')}`) : bi('Потвърдена', 'Confirmed') });
  o.history.push({ at: at + 60000, who: 'system', kind: 'email', text: bi('Имейл до партньора: поръчката е потвърдена (с датата на доставка)', 'Email to the partner: order confirmed (with the delivery date)') });
}

/* The partner's own order as a PDF file, made in the browser without a library: each A4 page is drawn on a canvas
   (so Cyrillic needs no embedded font) and goes into the file as a picture. */

const PDF = (() => {
  const W = 595;
  const H = 842;
  const SCALE = 200 / 72; // 200 dpi: sharp on paper
  const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

  /** pages: one list of drawing functions per page; each gets the 2D context with a point (1/72 in) as its unit. */
  function build(title, pages) {
    const enc = new TextEncoder();
    const parts = [];
    const offsets = [];
    let size = 0;
    const put = (x) => {
      const bytes = typeof x === 'string' ? enc.encode(x) : x;
      parts.push(bytes);
      size += bytes.length;
    };
    const obj = (n, dict, stream = null) => {
      offsets[n] = size;
      put(`${n} 0 obj\n${stream ? dict.replace(/>>$/, `/Length ${stream.length} >>`) : dict}\n`);
      if (stream) {
        put('stream\n');
        put(stream);
        put('\nendstream\n');
      }
      put('endobj\n');
    };
    // Text outside ASCII is written in a PDF as UTF-16BE.
    const utf16 = `<FEFF${[...Array(title.length).keys()].map((i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;

    put('%PDF-1.4\n');
    put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // tells programs that the file is binary
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`);
    obj(3, `<< /Title ${utf16} >>`);
    pages.forEach((ops, i) => {
      const n = 4 + i * 3;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(W * SCALE);
      canvas.height = Math.round(H * SCALE);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(SCALE, SCALE);
      for (const op of ops) op(ctx);
      const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]), (c) => c.charCodeAt(0));
      obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
      obj(n + 1, '<< >>', enc.encode(`q ${W} 0 0 ${H} 0 0 cm /P Do Q`));
      obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode >>`, jpeg);
    });
    const xref = size;
    const count = 4 + pages.length * 3;
    put(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
    put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  function download(filename, title, pages) {
    const url = URL.createObjectURL(build(title, pages));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const measure = document.createElement('canvas').getContext('2d');
  const setFont = (ctx, size, bold) => {
    ctx.font = `${bold ? 700 : 400} ${size}px ${FONT}`;
  };
  /** Splits a text into lines of at most `width` points; a word longer than the line is cut. */
  function wrap(text, width, size, bold = false) {
    setFont(measure, size, bold);
    const fits = (s) => measure.measureText(s).width <= width;
    const out = [];
    for (const paragraph of String(text).split('\n')) {
      let line = '';
      for (let word of paragraph.split(' ')) {
        if (fits(line ? `${line} ${word}` : word)) {
          line = line ? `${line} ${word}` : word;
          continue;
        }
        if (line) out.push(line);
        while (!fits(word) && word.length > 1) {
          let k = word.length - 1;
          while (k > 1 && !fits(word.slice(0, k))) k--;
          out.push(word.slice(0, k));
          word = word.slice(k);
        }
        line = word;
      }
      out.push(line);
    }
    return out;
  }
  const text = (s, x, y, { size = 9.5, bold = false, color = '#22302a', align = 'left' } = {}) => (ctx) => {
    setFont(ctx, size, bold);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  };
  const rect = (x, y, w, h, color) => (ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  return { W, H, build, download, wrap, text, rect };
})();

/** The order as its customer sees it in "My orders": prices with VAT, without the price group or anything internal. */
function orderPdfPages(o) {
  const { W, H, wrap, text, rect } = PDF;
  const M = 42;
  const R = W - M;
  const BOTTOM = H - 62; // under it is only the footer
  const MUTED = '#66756d';
  const LINE = '#d9e2dc';
  const c = state.company;
  const p = byId(state.partners, o.partnerId);
  const t = orderTotals(o);
  const pages = [];
  let ops;
  let y;
  const newPage = () => {
    ops = [];
    pages.push(ops);
    y = M;
  };
  const lines = (list, x, step, style) => {
    list.forEach((s, i) => ops.push(text(s, x, y + i * step, style)));
    return list.length * step;
  };

  newPage();
  ops.push(rect(0, 0, W, 6, state.theme.primary));
  // The company on the left, how to reach it on the right.
  y += 12;
  const contacts = [...wrap(c.address, 210, 9), c.phone, c.email].filter(Boolean);
  contacts.forEach((s, i) => ops.push(text(s, R, y + i * 13, { size: 9, color: MUTED, align: 'right' })));
  const name = wrap(c.name, 280, 14, true);
  const nameH = lines(name, M, 17, { size: 14, bold: true });
  ops.push(text(`${tr('ЕИК', 'UIC')} ${c.eik} · ${tr('ДДС №', 'VAT No.')} ${c.vat}`, M, y + nameH, { size: 9, color: MUTED }));
  y += Math.max(nameH + 13, contacts.length * 13);
  ops.push(rect(M, y, R - M, 1, LINE));

  y += 32;
  ops.push(text(`${tr('Поръчка', 'Order')} №${o.number}`, M, y, { size: 19, bold: true }));
  ops.push(text(STATUS[o.status].label(), R, y, { size: 11, bold: true, color: state.theme.primary, align: 'right' }));

  y += 26;
  const half = (R - M) / 2;
  const block = (x, label, first, rest) => {
    const top = y;
    ops.push(text(label, x, y, { size: 8.5, color: MUTED }));
    y += 14;
    y += lines(wrap(first, half - 16, 10.5, true), x, 14, { size: 10.5, bold: true });
    for (const s of rest.filter(Boolean)) y += lines(wrap(s, half - 16, 9.5), x, 13, {});
    const bottom = y;
    y = top;
    return bottom;
  };
  const left = block(M, tr('Клиент', 'Customer'), p.name, [p.eik && `${tr('ЕИК', 'UIC')} ${p.eik}`, p.address]);
  const hasDelivery = o.deliveryDate && o.status !== 'rejected';
  const right = block(
    M + half,
    hasDelivery && o.status === 'pending' ? tr('Очаквана доставка', 'Expected delivery') : tr('Доставка', 'Delivery'),
    hasDelivery ? fmtDateLong(o.deliveryDate) : '—',
    [`${tr('Поръчана на', 'Ordered on')} ${fmtDateTime(o.createdAt)}`],
  );
  y = Math.max(left, right) + 8;

  const colQty = 372;
  const colUnit = 462;
  const tableHead = () => {
    ops.push(rect(M, y, R - M, 22, state.theme.soft));
    const h = { size: 8.5, bold: true, color: '#3b4a42' };
    ops.push(text(tr('Продукт', 'Product'), M + 8, y + 14.5, h));
    ops.push(text(tr('Количество', 'Quantity'), colQty, y + 14.5, { ...h, align: 'right' }));
    ops.push(text(tr('Ед. цена с ДДС', 'Unit price incl. VAT'), colUnit, y + 14.5, { ...h, align: 'right' }));
    ops.push(text(tr('Сума с ДДС', 'Amount incl. VAT'), R - 8, y + 14.5, { ...h, align: 'right' }));
    y += 22;
  };
  tableHead();
  for (const l of o.lines) {
    const { product, variant } = variantInfo(l.variantId);
    const title = wrap(loc(product.name), 215, 10, true);
    const pack = wrap(loc(variant.name), 215, 9);
    const h = 12 + title.length * 13 + pack.length * 12;
    if (y + h > BOTTOM) {
      newPage();
      tableHead();
    }
    const base = y + 16;
    ops.push(text(qtyWithContent(l.variantId, l.qty), colQty, base, { size: 10, align: 'right' }));
    ops.push(text(money(withVat(l.unit)), colUnit, base, { size: 10, align: 'right' }));
    ops.push(text(money(withVat(lineTotal(l))), R - 8, base, { size: 10, bold: true, align: 'right' }));
    const top = y;
    y = base;
    y += lines(title, M + 8, 13, { size: 10, bold: true });
    lines(pack, M + 8, 12, { size: 9, color: MUTED });
    y = top + h;
    ops.push(rect(M, y, R - M, 0.6, LINE));
  }

  // The totals stay together: on a new page when they don't fit under the last row.
  const weight = contentSummaryText(o.lines);
  if (y + 84 > BOTTOM) newPage();
  y += 24;
  const totalLine = (label, value, style, step) => {
    ops.push(text(label, 330, y, { ...style }));
    ops.push(text(value, R - 8, y, { ...style, align: 'right' }));
    y += step;
  };
  if (weight) totalLine(tr('Общо количество', 'Total quantity'), weight, { size: 9.5, color: MUTED }, 20);
  totalLine(tr('Общо с ДДС', 'Total incl. VAT'), money(t.gross), { size: 13, bold: true }, 17);
  totalLine(tr('в т.ч. ДДС', 'incl. VAT'), money(t.vat), { size: 9.5, color: MUTED }, 24);

  if (o.note) {
    const note = wrap(loc(o.note), R - M, 9.5);
    if (y + 28 > BOTTOM) newPage();
    y += 14;
    ops.push(text(tr('Бележка към поръчката', 'Note to the order'), M, y, { size: 8.5, color: MUTED }));
    y += 14;
    for (const s of note) {
      if (y > BOTTOM) {
        newPage();
        y += 12;
      }
      ops.push(text(s, M, y));
      y += 13;
    }
  }

  pages.forEach((page, i) => {
    const style = { size: 8.5, color: MUTED };
    page.push(rect(M, H - 48, R - M, 0.6, LINE));
    page.push(text(tr('Копие на Вашата поръчка. Не е документ за продажба.', 'A copy of your order. Not a sales document.'), M, H - 33, style));
    page.push(text(`${tr('Поръчка', 'Order')} №${o.number} · ${tr(`стр. ${i + 1} от ${pages.length}`, `page ${i + 1} of ${pages.length}`)}`, R, H - 33, { ...style, align: 'right' }));
  });
  return pages;
}
ACTIONS.orderPdf = (d) => {
  const o = byId(state.orders, d.id);
  PDF.download(`${tr('poruchka', 'order')}-${o.number}.pdf`, `${tr('Поръчка', 'Order')} №${o.number}`, orderPdfPages(o));
  toast(tr('Поръчката е изтеглена като PDF файл.', 'The order was downloaded as a PDF file.'));
};

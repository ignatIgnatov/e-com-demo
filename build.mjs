// Builds the client demo into ONE self-contained HTML file (no dependencies, works offline).
// Usage: node build.mjs (from this folder). Lives outside the platform repository on purpose.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(join(dir, 'src', f), 'utf8');

const JS = [
  'core.js',
  'icons.js',
  'xlsx.js',
  'seed.js',
  'pricing.js',
  'store.js',
  'components.js',
  'admin-dashboard.js',
  'admin-orders.js',
  'admin-partners.js',
  'admin-products.js',
  'admin-pricing.js',
  'admin-reports.js',
  'admin-theme.js',
  'admin-settings.js',
  'admin-users.js',
  'site.js',
  'partner.js',
  'pdf.js',
  'share.js',
  'notes.js',
  'app.js',
];

const js = JS.map((f) => `// ---- ${f}\n${src(f)}`).join('\n');
if (/<\/script/i.test(js)) throw new Error('JS must not contain a closing script tag');

// Syntax check before writing the HTML.
mkdirSync(join(dir, 'dist'), { recursive: true });
const bundle = join(dir, 'dist', 'bundle.js');
writeFileSync(bundle, js);
execFileSync(process.execPath, ['--check', bundle], { stdio: 'inherit' });

const html = src('index.html')
  .replace('/*__CSS__*/', () => src('styles.css'))
  .replace('/*__JS__*/', () => js);

const out = join(dir, 'Демо - Система за онлайн поръчки.html');
writeFileSync(out, html);
console.log(`Built ${out} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);

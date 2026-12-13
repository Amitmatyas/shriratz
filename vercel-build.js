const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'public');
const SKIP = new Set(['.git', '.github', 'node_modules', 'public', 'push']);
const DYNAMIC = [
  /<form[\s>]/i,
  /localStorage|sessionStorage|indexedDB/,
  /serviceWorker/,
  /\bfetch\s*\(|XMLHttpRequest|WebSocket/,
  /rel=["']manifest["']/i,
  /<input[\s>]|<textarea[\s>]/i
];

function pages(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (SKIP.has(e.name)) return [];
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return pages(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

function kind(html) {
  const m = html.match(/<meta\s+name=["']deploy["']\s+content=["'](static|dynamic)["']/i);
  if (m) return m[1];
  return DYNAMIC.some((r) => r.test(html)) ? 'dynamic' : 'static';
}

fs.rmSync(OUT, { recursive: true, force: true });
const put = (rel, data) => {
  const to = path.join(OUT, 'shriratz', rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
};

const live = [];
for (const file of pages(ROOT)) {
  const rel = path.relative(ROOT, file);
  const html = fs.readFileSync(file, 'utf8');
  const k = kind(html);
  console.log(k.padEnd(8), rel);
  if (k === 'static') { put(rel, html); live.push(rel); }
}
put('favicon.svg', fs.readFileSync(path.join(ROOT, 'favicon.svg')));
fs.writeFileSync(path.join(OUT, 'index.html'), `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>שרירץ</title>
<link rel="icon" type="image/svg+xml" href="/shriratz/favicon.svg"><style>body{margin:0;background:#0A0E1A;color:#f2f3f7;font:17px/1.6 system-ui,sans-serif;padding:40px 20px;max-width:640px;margin:auto}a{color:#ff5a3c}</style></head><body><h1>שרירץ</h1><ul>${live.map((r) => `<li><a href="/shriratz/${r}">${r.replace(/\.html$/, '')}</a></li>`).join('')}</ul></body></html>`);
console.log(`${live.length} static page(s) published`);

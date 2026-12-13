const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'public');
const SKIP = new Set(['.git', '.github', 'node_modules', 'public', 'push']);
const DYNAMIC = [
  /<form[^>]*\saction=["'][^"'#]/i,
  /localStorage|sessionStorage|indexedDB/,
  /serviceWorker/,
  /\bfetch\s*\(|XMLHttpRequest|WebSocket/,
  /rel=["']manifest["']/i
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
  const to = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
};
const fix = (html) => html.replace(/\/shriratz\//g, '/');

let n = 0;
for (const file of pages(ROOT)) {
  const rel = path.relative(ROOT, file);
  const html = fs.readFileSync(file, 'utf8');
  const k = kind(html);
  console.log(k.padEnd(8), rel);
  if (k === 'static') { put(rel, fix(html)); n++; }
}
put('favicon.svg', fs.readFileSync(path.join(ROOT, 'favicon.svg')));
put('404.html', `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 · שרירץ</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;background:#0A0E1A;color:#f2f3f7;font:17px/1.6 system-ui,sans-serif}h1{font-size:64px;margin:0;color:#ff5a3c}a{color:#f2f3f7}</style></head><body><div><h1>404</h1><p>הדף לא נמצא</p><a href="/">לדף הבית</a></div></body></html>`);
console.log(`${n} static page(s) published`);

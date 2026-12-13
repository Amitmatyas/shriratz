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
put('apple-touch-icon.png', fs.readFileSync(path.join(ROOT, 'apple-touch-icon.png')));
console.log(`${n} static page(s) published`);

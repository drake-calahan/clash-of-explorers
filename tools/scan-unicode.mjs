// Scan de caractères parasites (CJK, arabe/persan, indien, combinants) dans les textes du projet.
// Usage : node tools/scan-unicode.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function badChars(t) {
  const bad = new Set();
  for (const c of t) {
    const n = c.codePointAt(0);
    if ((n >= 0x300 && n <= 0x36f) ||   // diacritiques combinants
        (n >= 0x4e00 && n <= 0x9fff) || // CJK
        (n >= 0x3040 && n <= 0x30ff) || // kana
        (n >= 0xac00 && n <= 0xd7af) || // hangul
        (n >= 0x0600 && n <= 0x06ff) || // arabe
        (n >= 0x0750 && n <= 0x077f) ||
        (n >= 0x0900 && n <= 0x097f) || // devanagari
        (n >= 0x0980 && n <= 0x09ff))   // bengali
      bad.add(c + ' U+' + n.toString(16));
  }
  return [...bad];
}

const SKIP = new Set(['.git', '.profil-cdp', '.profil', 'shots', 'node_modules', 'vendor']);
const files = [];
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(p); }
    else if (/\.(md|js|mjs|css|html|json|bat)$/.test(e.name)) files.push(p);
  }
}
for (const d of ['docs', 'src', 'tests', 'tools', 'data']) walk(d);
for (const f of ['README.md', 'STATE.md', 'AGENTS.md', 'index.html']) {
  try { if (statSync(f).isFile()) files.push(f); } catch {}
}

let total = 0;
for (const f of new Set(files)) {
  const bad = badChars(readFileSync(f, 'utf8'));
  if (bad.length) { console.log(f, bad); total++; }
}
console.log(total === 0 ? 'SCAN OK : aucun caractère parasite' : 'FICHIERS AFFECTÉS: ' + total);
process.exit(total === 0 ? 0 : 1);

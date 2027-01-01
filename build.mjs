// Joins index.html and src/ back into one self-contained page: dist/dustline-rally.html
// Usage: node build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const html = read('index.html');
const css = '<style>\n' + read('src/fonts.css') + read('src/style.css') + '</style>';
// scripts are joined in the order index.html lists them
const names = [...html.matchAll(/<script src="src\/([^"]+)"><\/script>/g)].map((m) => m[1]);
const js = '<script>\n' + names.map((n, i) => {
  const code = read('src/' + n);
  return `// ==== ${n} ====\n` + (i ? code.replace(/^'use strict';\n/, '') : code);
}).join('') + '</script>';
const out = html
  .replace(/<!-- CSS -->[\s\S]*?<!-- \/CSS -->/, () => css)
  .replace(/<!-- JS -->[\s\S]*?<!-- \/JS -->/, () => js);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/dustline-rally.html'), out);
console.log(`dist/dustline-rally.html: ${names.length} scripts, ${(out.length / 1024).toFixed(0)} KB`);

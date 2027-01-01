// Joins index.html and src/ back into one self-contained page: dist/dustline-rally.html
// Also makes dist/site, the version for a website: the same page plus what a phone needs to install it and play offline.
// Usage: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

// ---- dist/site ----
const site = join(root, 'dist/site'), app = ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const head = (version) => `<title>Dustline Rally</title>
<meta name="description" content="A pixel rally through seven countries. Plays offline.">
<meta name="dustline-version" content="${version}">
<meta name="theme-color" content="#11131a">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Dustline">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">
`;
if (out.split('</head>').length !== 2) throw new Error('index.html needs exactly one </head>');
// the version is a fingerprint of everything on the site, so phones update when, and only when, something changed
const print = createHash('sha256').update(out).update(head('')).update(read('src/app/sw.js'));
for (const f of app) print.update(readFileSync(join(root, 'src/app', f)));
const version = print.digest('hex').slice(0, 7);
mkdirSync(site, { recursive: true });
writeFileSync(join(site, 'index.html'), out.replace('<title>Dustline Rally</title>\n', '').replace('</head>', () => head(version) + '</head>'));
writeFileSync(join(site, 'sw.js'), read('src/app/sw.js').replace('__VERSION__', version));
for (const f of app) copyFileSync(join(root, 'src/app', f), join(site, f));
console.log(`dist/site: version ${version}`);

// For the tests of the website in dist/site, as phones install it.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { playwright, root } from './helpers.mjs';

const SITE = root + 'dist/site';
export const VERSION = /VERSION = '(\w+)'/.exec(readFileSync(SITE + '/sw.js', 'utf8'))[1];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export const PIXEL = playwright.devices['Pixel 7'], IPHONE = playwright.devices['iPhone 13'];

// serves the site under /dustline-rally/, as GitHub does. page and worker are the versions it claims to have
export function site() {
  const s = { page: VERSION, worker: VERSION }, sockets = new Set();
  const server = createServer((req, res) => {
    const name = new URL(req.url, 'http://x').pathname.replace(/^\/dustline-rally\//, '') || 'index.html', path = join(SITE, name);
    if (name.startsWith('/') || !existsSync(path)) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(path);
    if (name === 'index.html') body = body.toString().replace(`content="${VERSION}"`, `content="${s.page}"`);
    if (name === 'sw.js') body = body.toString().replace(VERSION, s.worker);
    res.writeHead(200, { 'content-type': TYPES[extname(path)], 'cache-control': 'max-age=600' }); res.end(body);
  });
  server.on('connection', (c) => { sockets.add(c); c.on('close', () => sockets.delete(c)); });
  s.start = () => new Promise((done) => server.listen(s.port || 0, '127.0.0.1', () => { s.port = server.address().port; s.url = `http://localhost:${s.port}/dustline-rally/`; done(s); }));
  s.stop = () => new Promise((done) => { server.close(done); for (const c of sockets) c.destroy(); });
  return s;
}

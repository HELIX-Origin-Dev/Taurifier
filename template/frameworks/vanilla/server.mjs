import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const root = resolve(process.cwd());
createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = resolve(root, rel);
  if (full !== root && !full.startsWith(root + sep)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }
  if (existsSync(full) && statSync(full).isFile()) {
    res.writeHead(200, { 'Content-Type': types[extname(full)] || 'application/octet-stream' });
    res.end(readFileSync(full));
  } else {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(1420, () => console.log('vanilla dev server http://localhost:1420'));

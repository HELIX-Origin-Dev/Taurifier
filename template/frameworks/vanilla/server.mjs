import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const root = resolve(process.cwd());

function collectFiles(dir, prefix = '', out = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const key = prefix ? `${prefix}/${entry.name}` : `/${entry.name}`;
    if (entry.isDirectory()) collectFiles(full, key, out);
    else if (entry.isFile()) out.set(key, full);
  }
  return out;
}

createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const lookupKey = urlPath === '/' ? '/index.html' : urlPath;
  const allowedFiles = collectFiles(root);
  const full = allowedFiles.get(lookupKey);
  if (full) {
    res.writeHead(200, { 'Content-Type': types[extname(full)] || 'application/octet-stream' });
    res.end(readFileSync(full));
  } else {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(1420, () => console.log('vanilla dev server http://localhost:1420'));

import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const file = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
  const full = join(process.cwd(), file);
  if (existsSync(full)) {
    res.writeHead(200, { 'Content-Type': types[extname(full)] || 'application/octet-stream' });
    res.end(readFileSync(full));
  } else {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(1420, () => console.log('vanilla dev server http://localhost:1420'));

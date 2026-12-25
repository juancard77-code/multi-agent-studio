#!/usr/bin/env node
/**
 * tools/serve-board.cjs — lightweight zero-dependency local server for board-viewer.html.
 * Serves the project root (read-only) on http://localhost:4173/tools/board-viewer.html.
 *
 * Usage: node tools/serve-board.cjs [port]
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = parseInt(process.argv[2] || process.env.PORT || '4173', 10) || 4173;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/api/studio') {
    const files = ['studio.json', 'MAIN-BOARD.md', 'BACKLOG.md', 'RECURRING.md', 'LATER.md', 'PROGRESS-MAP.md'];
    const payload = {};
    for (const f of files) {
      const p = path.join(ROOT, f);
      if (fs.existsSync(p)) payload[f] = fs.readFileSync(p, 'utf8');
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(payload));
    return;
  }

  const target = urlPath === '/' ? 'tools/board-viewer.html' : urlPath.replace(/^\/+/, '');
  const safePath = path.resolve(ROOT, target);
  if (!safePath.startsWith(ROOT + path.sep) && safePath !== ROOT) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(safePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  fs.createReadStream(safePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Multi-Agent Card Studio board viewer running at http://127.0.0.1:${PORT}/`);
  console.log('Press Ctrl+C to stop.');
});

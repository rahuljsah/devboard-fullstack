'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createBoardStore } = require('./db');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Request payload too large.'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

function createServer(dbPath) {
  const store = createBoardStore(dbPath);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { status: 'ok', cards: store.listCards().length });
      }

      if (pathname === '/api/cards' && req.method === 'GET') {
        const cards = store.listCards({
          q: url.searchParams.get('q') || '',
          priority: url.searchParams.get('priority') || '',
          label: url.searchParams.get('label') || '',
        });
        return sendJson(res, 200, { cards });
      }

      if (pathname === '/api/cards' && req.method === 'POST') {
        const body = await readJson(req);
        const created = store.createCard(body);
        return sendJson(res, 201, created);
      }

      const cardMatch = pathname.match(/^\/api\/cards\/(\d+)$/);
      if (cardMatch) {
        const id = Number(cardMatch[1]);
        if (req.method === 'PATCH') {
          const body = await readJson(req);
          const updated = store.updateCard(id, body);
          if (!updated) return sendJson(res, 404, { error: 'Card not found.' });
          return sendJson(res, 200, updated);
        }
        if (req.method === 'DELETE') {
          const deleted = store.deleteCard(id);
          if (!deleted) return sendJson(res, 404, { error: 'Card not found.' });
          return sendJson(res, 200, { deleted: true });
        }
      }

      const safePath = pathname === '/' ? '/index.html' : pathname;
      const resolved = path.normalize(path.join(PUBLIC_DIR, safePath));
      if (resolved.startsWith(PUBLIC_DIR) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        const ext = path.extname(resolved);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        return fs.createReadStream(resolved).pipe(res);
      }

      return sendJson(res, 404, { error: 'Not found.' });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad request.' });
    }
  });

  server.on('close', () => store.close());
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer(process.env.DB_PATH);
  server.listen(port, () => {
    console.log(`DevBoard running at http://127.0.0.1:${port}`);
  });
}

module.exports = { createServer };

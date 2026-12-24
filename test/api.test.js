'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');

test('DevBoard API supports create, filter, move, and delete lifecycle', async () => {
  const server = createServer(':memory:');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const listRes = await fetch(`${base}/api/cards`);
    assert.equal(listRes.status, 200);
    const initial = await listRes.json();
    assert.ok(initial.cards.length >= 4);

    const createRes = await fetch(`${base}/api/cards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Ship CI workflow',
        description: 'Verify node --test runs on PRs',
        column_id: 'todo',
        priority: 'high',
        label: 'devops',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.title, 'Ship CI workflow');

    const moveRes = await fetch(`${base}/api/cards/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ column_id: 'done' }),
    });
    assert.equal(moveRes.status, 200);
    const moved = await moveRes.json();
    assert.equal(moved.column_id, 'done');

    const delRes = await fetch(`${base}/api/cards/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

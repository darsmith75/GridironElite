const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const express = require('express');

const databasePath = require.resolve('../database');
require.cache[databasePath] = {
  id: databasePath,
  filename: databasePath,
  loaded: true,
  exports: {
    prepare() {
      throw new Error('Retired rating endpoints must not access the database');
    }
  }
};

const aiRouter = require('../routes/ai');

test('player pages do not render or request AI ratings', () => {
  for (const file of ['player-profile.html', 'player-detail.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
    assert.doesNotMatch(html, /myRatingBadge|playerRatingBadge|generateRatingBtn/);
    assert.doesNotMatch(html, /\/api\/ai\/player\/[^`'"]+\/rating/);
  }
});

test('AI rating endpoints are unavailable without affecting summary routes', async t => {
  const app = express();
  app.use((req, res, next) => {
    req.session = req.headers['x-test-auth'] ? { userId: 1, role: 'player' } : {};
    next();
  });
  app.use('/api', aiRouter);

  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/ai/player/1`;

  for (const [path, method] of [['/rating', 'GET'], ['/rating/generate', 'POST']]) {
    const unauthorized = await fetch(baseUrl + path, { method });
    assert.equal(unauthorized.status, 401);

    const response = await fetch(baseUrl + path, {
      method,
      headers: { 'x-test-auth': 'true' }
    });
    assert.equal(response.status, 410);
    assert.deepEqual(await response.json(), { error: 'AI player ratings are no longer available' });
  }

  const summary = await fetch(`http://127.0.0.1:${server.address().port}/api/ai/player/invalid/summary`, {
    headers: { 'x-test-auth': 'true' }
  });
  assert.equal(summary.status, 400);
});

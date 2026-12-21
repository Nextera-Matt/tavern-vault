// Search engines: the app host says noindex, the public site does not.
// Runs the real server on its own port.
//
// Run with: node --test tests/seo-hosts.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startServer } = require('./server-harness');

const PORT = 3995;
let server;

test.before(async () => {
  server = await startServer(PORT);
});

test.after(() => {
  if (server) server.stop();
});

// fetch() won't let us set Host, and the Host header is what picks the site.
function get(path, host) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path, headers: { Host: host } }, (res) => {
      res.resume();
      res.on('end', () => resolve(res));
    });
    req.on('error', reject);
    req.end();
  });
}

test('the table app asks search engines not to index it', async () => {
  const res = await get('/', 'dnd.tavernvault.co.uk');
  assert.equal(res.headers['x-robots-tag'], 'noindex');
});

test('the public site can be indexed', async () => {
  const res = await get('/', 'tavernvault.co.uk');
  assert.equal(res.headers['x-robots-tag'], undefined);
});

test('the app host sends the guide pages to the public site', async () => {
  for (const page of ['/self-hosting/', '/roll20-import/']) {
    const res = await get(page, 'dnd.tavernvault.co.uk');
    assert.equal(res.statusCode, 301, page);
    assert.equal(res.headers.location, `https://tavernvault.co.uk${page}`, page);
  }
});

test('the public site does not send the guide pages to the app', async () => {
  for (const page of ['/self-hosting/', '/roll20-import/']) {
    const res = await get(page, 'tavernvault.co.uk');
    assert.notEqual(res.statusCode, 302, page);
    assert.notEqual(res.statusCode, 301, page);
  }
});

test('the app host still sends /site to the public site', async () => {
  const res = await get('/site/', 'dnd.tavernvault.co.uk');
  assert.equal(res.statusCode, 301);
  assert.equal(res.headers.location, 'https://tavernvault.co.uk/');
});

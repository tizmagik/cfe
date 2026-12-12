import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker.js';

const origin = 'https://www.christforeveryone.org';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
function upload(title, signupUrl = '', bytes = png) {
  const form = new FormData();
  form.set('image', new File([bytes], 'event.png', { type: 'image/png' }));
  form.set('title', title);
  form.set('signupUrl', signupUrl);
  return form;
}

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const code = randomBytes(32).toString('base64url');
  const env = {
    QA_ENVIRONMENT: 'production',
    FLYER_CODE_SHA256: createHash('sha256').update(code).digest('hex'),
    FLYER_LOGIN_LIMITER: { limit: async () => ({ success: true }) },
    QA_DB: {
      prepare(sql) {
        let args = [];
        return {
          bind(...values) {
            args = values.map(v => v instanceof ArrayBuffer ? new Uint8Array(v) : v);
            return this;
          },
          async first(column) {
            const row = db.prepare(sql).get(...args);
            return (column ? row?.[column] : row) ?? null;
          },
          async all() { return { success: true, results: db.prepare(sql).all(...args) }; },
          async run() { return { success: true, meta: db.prepare(sql).run(...args) }; },
        };
      },
      async batch(statements) { return Promise.all(statements.map(s => s.run())); },
    },
  };
  let cookie;
  const request = (method, path, body, extra = {}) => {
    const headers = method === 'GET' ? {} : { Origin: origin, 'X-Flyer-Admin': '1' };
    if (cookie) headers.Cookie = cookie;
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const url = new URL(path, origin + '/api/flyers/');
    return worker.fetch(new Request(url, { method, headers: { ...headers, ...extra }, body }), env);
  };
  async function login() {
    const response = await request('POST', 'session', { code });
    assert.ok(response.ok);
    const setCookie = response.headers.get('Set-Cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Secure/i);
    assert.doesNotMatch(setCookie, /Domain=/i);
    cookie = setCookie.split(';')[0];
  }
  const list = async () => (await (await request('GET', '/api/flyers')).json()).flyers;
  return { request, login, list, code, env };
}

test('flyer management requires a valid same-origin session and revokes it on logout', async t => {
  const { request, login, code, env } = fixture(t);
  const signedIn = async () => (await (await request('GET', 'session')).json()).authenticated;
  assert.equal(await signedIn(), false);
  assert.equal((await request('POST', '/api/flyers', upload('Private'))).status, 401);
  assert.equal((await request('POST', 'session', { code: 'x'.repeat(43) })).status, 401);
  await login();
  assert.equal(await signedIn(), true);
  for (const headers of [{ Origin: 'https://other.example' }, { 'X-Flyer-Admin': '' }]) {
    assert.equal((await request('POST', '/api/flyers', upload('Private'), headers)).status, 403);
  }
  assert.ok((await request('DELETE', 'session')).ok);
  assert.equal(await signedIn(), false); // Replay the original cookie.
  env.QA_ENVIRONMENT = 'preview';
  assert.equal((await request('POST', 'session', { code })).ok, false);
});

test('public flyers show newest first, honor one pin across uploads, and remove deleted images', async t => {
  const { request, login, list } = fixture(t);
  const titles = async () => (await list()).map(f => f.title);
  const add = async title => assert.ok((await request('POST', '/api/flyers', upload(title))).ok);
  const pin = async id => assert.ok((await request('PUT', 'pin', { id })).ok);
  assert.deepEqual(await list(), []);
  await login();
  await add('First');
  await add('Second');
  assert.deepEqual(await titles(), ['Second', 'First']);
  const [second, first] = await list();
  const image = await request('GET', first.src);
  assert.equal(image.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
  await pin(first.id);
  await add('Third');
  assert.deepEqual(await titles(), ['First', 'Third', 'Second']);
  await pin(second.id);
  assert.deepEqual((await list()).filter(f => f.pinned).map(f => f.title), ['Second']);
  await pin(null);
  assert.deepEqual(await titles(), ['Third', 'Second', 'First']);
  assert.ok((await request('DELETE', first.id)).ok);
  assert.deepEqual(await titles(), ['Third', 'Second']);
  assert.equal((await request('GET', first.src)).status, 404);
});

test('flyer uploads reject unsafe links, oversized files and fake image bytes', async t => {
  const { login, request, list } = fixture(t);
  await login();
  for (const form of [upload('Event', 'javascript:alert(1)'), upload('Event', 'http://example.org'),
    upload('Event', '', '<html>'), upload('Event', '', Buffer.alloc(1_400_001)), upload('')]) {
    const response = await request('POST', '/api/flyers', form);
    assert.ok(response.status >= 400 && response.status < 500);
  }
  assert.deepEqual(await list(), []);
});

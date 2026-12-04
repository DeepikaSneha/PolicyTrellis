import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import test from 'node:test';

test('the Node adapter preserves the HTTPS origin for chat and member access', { timeout: 15000 }, async () => {
  const origin = 'https://policytrellis.example';
  const app = spawn(process.execPath, ['server/node.mjs', '--host', '127.0.0.1', '--port', '0'], {
    env: { ...process.env, PUBLIC_ORIGIN: '', RENDER_EXTERNAL_URL: origin, EVERSURE_DB_PATH: ':memory:' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const output = createInterface({ input: app.stdout });
  const closed = once(app, 'close');
  try {
    const ready = await Promise.race([once(output, 'line'), closed.then(() => {
      throw new Error('PolicyTrellis exited before listening');
    })]);
    const port = ready[0].match(/localhost:(\d+)$/)?.[1];
    assert.ok(port, 'The server printed its listening port');

    const base = 'http://127.0.0.1:' + port;
    const post = (path, body, requestOrigin = origin, cookie = '') => fetch(base + path, {
      method: 'POST',
      headers: { origin: requestOrigin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });
    const chat = { session: randomUUID(), account: 'pro-active', scenario: 'normal', message: 'Hello' };
    const streamed = await post('/api/chat', chat);
    assert.equal(streamed.status, 200);
    assert.match(await streamed.text(), /event: metrics/);

    const account = { name: 'Proxy Test', email: 'proxy@example.test', password: 'fictional-proxy-password' };
    const registered = await post('/api/auth/register', account);
    assert.equal(registered.status, 200);
    assert.match(registered.headers.get('set-cookie'), /; Secure/);
    assert.equal((await registered.json()).account.email, account.email);
    const memberCookie = registered.headers.get('set-cookie').split(';')[0];
    const session = async cookie => (await fetch(base + '/api/auth/session', { headers: { cookie } })).json();
    assert.equal((await session(memberCookie)).account.email, account.email);
    const logout = await post('/api/auth/logout', {}, origin, memberCookie);
    assert.equal(logout.status, 200);
    assert.equal((await session(memberCookie)).account, null);

    assert.equal((await post('/api/auth/login', { ...account, password: 'incorrect-test-password' })).status, 401);
    const login = await post('/api/auth/login', account);
    assert.equal(login.status, 200);
    assert.match(login.headers.get('set-cookie'), /; Secure/);

    assert.equal((await post('/api/chat', chat, 'https://different.example')).status, 403);
    assert.equal((await post('/api/auth/login', account, 'https://different.example')).status, 403);
  } finally {
    output.close();
    app.kill();
    await closed;
  }
});

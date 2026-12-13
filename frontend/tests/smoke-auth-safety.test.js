import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

test('account-creating rate-limit smoke refuses remote origins before making requests', () => {
  const script = fileURLToPath(new URL('./smoke-auth.mjs', import.meta.url));
  for (const base of ['https://example.com:8443', 'http://localhost.example.com:8001',
    'http://127.0.0.1:8001/public', 'http://name:password@127.0.0.1:8001', 'http://localhost']) {
    const result = spawnSync(process.execPath, [script], {
      env: { ...process.env, KWIZBOX_TEST_URL: base },
      encoding: 'utf8',
      timeout: 5000,
    });
    assert.equal(result.status, 1, base);
    assert.match(result.stderr, /must be a loopback HTTP\(S\) origin/, base);
    assert.equal(result.stdout, '', `Started requests for ${base}`);
  }
});

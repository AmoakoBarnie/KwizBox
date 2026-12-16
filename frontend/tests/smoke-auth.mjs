/**
 * KwizBox CI smoke test — security hardening checks.
 *
 * No browser required. Hits the backend API directly (Node 20+ global fetch)
 * and asserts:
 *   1. register/login/guest set an HttpOnly, Secure, SameSite=Strict cookie
 *      instead of returning a JWT in the response body / localStorage.
 *   2. /auth/me works via the cookie (no Authorization bearer token).
 *   3. Security headers are present (X-Content-Type-Options, Referrer-Policy,
 *      CSP, Strict-Transport-Security, etc.) on a normal response.
 *   4. Rate limiting kicks in (limit exceeded → 429 Too Many Requests).
 *   5. /admin/token requires the admin credentials.
 *
 * Run locally (backend must be up):
 *   KWIZBOX_TEST_URL=http://127.0.0.1:8001 node frontend/tests/smoke-auth.mjs
 *
 * CI:
 *   node frontend/tests/smoke-auth.mjs
 *
 * This test creates fixture accounts and intentionally exhausts rate limits.
 * Only an isolated loopback backend is accepted.
 */
import { randomUUID } from 'node:crypto';

const baseUrl = new URL(process.env.KWIZBOX_TEST_URL || 'http://127.0.0.1:8001');
if (!['http:', 'https:'].includes(baseUrl.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(baseUrl.hostname) || !baseUrl.port ||
    baseUrl.username || baseUrl.password ||
    baseUrl.pathname !== '/' || baseUrl.search || baseUrl.hash) {
  throw new Error('KWIZBOX_TEST_URL must be a loopback HTTP(S) origin with an explicit port, without credentials or a path');
}
const BASE = baseUrl.origin;
const registeredNickname = `ci_e2e_${randomUUID().slice(0, 24)}`;
const failures = [];
let passed = 0;

function check(name, cond, extra = '') {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL  ${name}  ${extra}`);
  }
}

// ---- tiny cookie jar (Node fetch does not manage cookies for us) ----
const cookieJar = new Map();
function addCookies(headers) {
  // Set-Cookie may contain Expires commas. Read each field separately and keep
  // only the first name=value pair, never cookie attributes in request headers.
  for (const value of headers.getSetCookie()) {
    const pair = value.split(';', 1)[0];
    const equals = pair.indexOf('=');
    if (equals < 1) continue;
    const name = pair.slice(0, equals).trim();
    if (name === 'kwizbox_access') cookieJar.set(name, pair.slice(equals + 1));
  }
}

function redactedCookie(value) {
  return value.replace(/(^|,\s*)([^=;,\s]+)=[^;]*/g, '$1$2=<redacted>');
}

async function request(method, path, body) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (cookieJar.size) headers.Cookie = Array.from(cookieJar.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await fetch(BASE + path, {
    method,
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  addCookies(res.headers);
  return res;
}

// ---- 1. Register → HttpOnly + Secure + SameSite cookie + /auth/me via cookie ----
console.log('auth: register + cookie');
{
  const nick = registeredNickname;
  const res = await request('POST', '/auth/register', {
    nickname: nick,
    password: 'TestPass123!',
    class_level: 'B4',
    school_code: '',
    security_question: 'pet',
    security_answer: 'dog',
  });
  check('register 200', res.status === 200, `got ${res.status}`);
  const setCookie = res.headers.get('set-cookie') || '';
  check('set-cookie returned', /kwizbox_access/.test(setCookie), redactedCookie(setCookie));
  check('cookie HttpOnly', /httponly/i.test(setCookie), redactedCookie(setCookie));
  check('cookie Secure', /secure/i.test(setCookie), redactedCookie(setCookie));
  check('cookie SameSite=Strict', /samesite\s*=\s*strict/i.test(setCookie), redactedCookie(setCookie));
  const body = await res.json();
  check('response has user', !!body.user, 'missing user object');
  check('register exposes no JWT in JSON', !('access_token' in body) && !('token' in body));
  const me = await request('GET', '/auth/me');
  check('me via cookie 200', me.status === 200, `got ${me.status}`);
  const meBody = await me.json();
  check('me.nickname matches', meBody.nickname === nick, meBody.nickname || '');
  check('me.is_guest false', meBody.is_guest === false, '');
}

// ---- 2. Login → cookie ----
console.log('auth: login + cookie');
{
  const nickname = registeredNickname;
  cookieJar.clear();
  const res = await request('POST', '/auth/login', {
    nickname,
    password: 'TestPass123!',
  });
  check('login 200', res.status === 200, `got ${res.status}`);
  const setCookie = res.headers.get('set-cookie') || '';
  check('login set-cookie HttpOnly', /httponly/i.test(setCookie));
  check('login set-cookie Secure', /secure/i.test(setCookie));
  check('login cookie SameSite=Strict', /samesite\s*=\s*strict/i.test(setCookie));
  // No token in the response body (cookie only)
  const body = await res.json();
  check('no JWT in body', !('access_token' in body) && !('token' in body));
  const me = await request('GET', '/auth/me');
  check('login cookie authenticates me', me.status === 200 && (await me.json()).nickname === nickname);
}

// ---- 3. Guest mode → cookie ----
console.log('auth: guest + cookie');
{
  cookieJar.clear();
  const res = await request('POST', '/auth/guest', {
    nickname: 'GuestCI',
    class_level: 'B6',
    school_code: '',
  });
  check('guest 200', res.status === 200, `got ${res.status}`);
  const setCookie = res.headers.get('set-cookie') || '';
  check('guest set-cookie HttpOnly', /httponly/i.test(setCookie));
  check('guest set-cookie Secure', /secure/i.test(setCookie));
  check('guest cookie SameSite=Strict', /samesite\s*=\s*strict/i.test(setCookie));
  const body = await res.json();
  check('guest returns user', body.user?.is_guest === true);
  check('guest exposes no JWT in JSON', !('access_token' in body) && !('token' in body));
  const me = await request('GET', '/auth/me');
  check('guest cookie authenticates me', me.status === 200 && (await me.json()).is_guest === true);
}
// ---- 4. /auth/me without cookie returns 401 ----
console.log('auth: me without cookie');
{
  const res = await fetch(BASE + '/auth/me', { headers: {}, redirect: 'error', signal: AbortSignal.timeout(10000) });
  check('me without cookie 401', res.status === 401, `got ${res.status}`);
}

// ---- 5. Security headers on /health ----
console.log('security headers: /health');
{
  const res = await request('GET', '/health');
  check('health 200', res.status === 200, `got ${res.status}`);
  const h = res.headers;
  check('X-Content-Type-Options: nosniff', h.get('x-content-type-options') === 'nosniff', h.get('x-content-type-options') || '');
  check('Referrer-Policy set', typeof h.get('referrer-policy') === 'string' && h.get('referrer-policy').length > 0, h.get('referrer-policy') || '');
  check('CSP present', typeof h.get('content-security-policy') === 'string' && h.get('content-security-policy').length > 0, (h.get('content-security-policy') || '').slice(0, 60));
  const csp = h.get('content-security-policy') || '';
  check('CSP allows blob textures', /img-src[^;]*blob:/.test(csp) && /connect-src[^;]*blob:/.test(csp), csp);
  check('CSP allows Google fonts', /style-src[^;]*fonts\.googleapis\.com/.test(csp) && /font-src[^;]*fonts\.gstatic\.com/.test(csp), csp);
  check('Strict-Transport-Security present', typeof h.get('strict-transport-security') === 'string', h.get('strict-transport-security') || '');
  check('X-Frame-Options DENY', h.get('x-frame-options') === 'DENY', h.get('x-frame-options') || '');
  check('Permissions-Policy present', typeof h.get('permissions-policy') === 'string', (h.get('permissions-policy') || '').slice(0, 60));
  check('COOP present', typeof h.get('cross-origin-opener-policy') === 'string', (h.get('cross-origin-opener-policy') || '').slice(0, 60));
}

// ---- 6. Rate limiting: exceed /auth/register (limit 10/minute) → 429 ----
console.log('rate limit: /auth/register (10/min → 429)');
{
  const nickname = `ci_rl_${randomUUID().slice(0, 24)}`;
  let got429 = false;
  for (let i = 0; i < 12; i += 1) {
    const response = await request('POST', '/auth/register', {
      nickname,
      password: 'TestPass123!',
      class_level: 'B4',
      school_code: '',
      security_question: 'pet',
      security_answer: 'dog',
    });
    await response.arrayBuffer();
    if (response.status === 429) { got429 = true; break; }
    // Repeated nickname is a normal 409; a server failure is not evidence of
    // throttling and must not be hidden by a later 429.
    if (![200, 409].includes(response.status)) {
      check('register burst remains healthy', false, `got ${response.status}`);
      break;
    }
  }
  check('rapid register calls throttled (429 seen)', got429, 'rate limiter not enforcing within window');
}

// ---- 7. Rate limiting: exceed /quiz/check (limit 30/min → 429) ----
console.log('rate limit: /quiz/check (30/min → 429)');
{
  // check_answer uses optional_user (guest OK); burst 35 rapid calls → 429 on 31st.
  const qid = 1;
  let got429 = false;
  for (let i = 0; i < 35; i += 1) {
    const r = await request('POST', '/quiz/check', {
      question_id: qid,
      selected_index: 0,
    });
    await r.arrayBuffer();
    if (r.status === 429) { got429 = true; break; }
    // An empty Rust fixture may legitimately lack question 1. This is a
    // rate-limit check, not the grading acceptance test.
    if (![200, 404].includes(r.status)) {
      check('quiz/check burst remains healthy', false, `got ${r.status}`);
      break;
    }
  }
  check('rapid /quiz/check throttled (429 seen)', got429, 'rate limiter not enforcing /quiz/check within window');
}

// ---- 8. /admin/token bad creds → 401 ----
console.log('admin: /admin/token bad creds');
{
  const res = await request('POST', '/admin/token', {
    username: 'admin',
    password: 'WrongPass!',
  });
  check('admin/token 401', res.status === 401, `got ${res.status}`);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  console.error('FAILURES:\n  ' + failures.join('\n  '));
  process.exit(1);
}
console.log('Smoke test passed.');

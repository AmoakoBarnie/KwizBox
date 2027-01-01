import test from 'node:test'
import assert from 'node:assert/strict'
import { supportEmail } from '../src/supportEmail.js'

test('accept a configured public contact without mail headers', () => {
  assert.equal(supportEmail(' help+school@example.org '), 'help+school@example.org')
  const published = supportEmail()
  assert.match(published, /^[^@\s]+@[^@\s]+\.[^@\s]+$/)
  for (const value of [undefined, '', 'mailto:case@example.org', 'help@example.org?subject=test',
    'help@example.org\r\nCc:someone@example.org', 'help%0a@example.org', 'me@', 'not an address']) {
    assert.equal(supportEmail(value), published)
  }
})

test('malformed mailboxes fall back to the published address', () => {
  const fallback = supportEmail()
  for (const value of [null, 1, {}, '   ', '.a@example.org', 'a.@example.org', 'a..b@example.org',
    'a@-example.org', 'a@example-.org', 'a@example..org', 'a@example.org.', 'a@@example.org',
    'a@example.org\n', 'a@localhost', 'a@a.org,b@b.org', 'a@a.org#fragment',
    'a'.repeat(65) + '@example.org', 'a@' + 'x'.repeat(64) + '.org',
    'a@' + ('x'.repeat(63) + '.').repeat(4) + 'org']) {
    assert.equal(supportEmail(value), fallback)
  }
})

test('public aliases, subdomains and permitted boundary lengths work', () => {
  for (const value of ['first.last+team@school-1.example.org', 'a@b.co',
    'a'.repeat(64) + '@' + 'b'.repeat(63) + '.org']) {
    assert.equal(supportEmail(' ' + value + ' '), value)
  }
})

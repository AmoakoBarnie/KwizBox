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

// The existing published contact remains available in builds with no override.
const publishedContact = 'amoakobarnie@gmail.com'

// A build may supply a public service address. Do not accept mailto parameters.
export function supportEmail(value) {
  const email = typeof value === 'string' ? value.trim() : ''
  return /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ? email : publishedContact
}

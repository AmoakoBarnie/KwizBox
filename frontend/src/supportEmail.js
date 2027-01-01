// The existing published contact remains available in builds with no override.
const publishedContact = 'amoakobarnie@gmail.com'

// A deliberately small public mailto subset. Never accept headers or escapes.
export function supportEmail(value) {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) return publishedContact
  const email = value.trim()
  const [local, domain, extra] = email.split('@')
  if (extra !== undefined || !domain || email.length > 254 || local.length > 64 ||
      !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(local)) return publishedContact
  const labels = domain.split('.')
  const validLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
  return labels.length >= 2 && labels.every(label => validLabel.test(label)) ? email : publishedContact
}

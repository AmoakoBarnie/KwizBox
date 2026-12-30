/** Native builds can share the public web app rather than their local origin. */
export function publicAppUrl(configured = import.meta.env?.VITE_PUBLIC_APP_URL) {
  try {
    const url = new URL(configured)
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href
  } catch {}
  return 'https://kwizbox-gh.fly.dev/'
}

// This preference applies to all profiles sharing this browser.
const key = 'kwizbox:duel-chat-disabled'

export function chatAllowed() {
  try { return localStorage.getItem(key) !== 'yes' } catch { return false }
}

export function setChatAllowed(enabled) {
  try {
    if (enabled) localStorage.removeItem(key)
    else localStorage.setItem(key, 'yes')
    window.dispatchEvent(new Event('kwizbox-chat-preference'))
    return true
  } catch { return false }
}

export function watchChatPreference(refresh) {
  window.addEventListener('storage', refresh)
  window.addEventListener('kwizbox-chat-preference', refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener('kwizbox-chat-preference', refresh)
  }
}

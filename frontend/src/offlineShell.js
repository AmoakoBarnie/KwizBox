// Registration never blocks rendering or authentication, and never reloads an
// open quiz. Native Capacitor already bundles its shell; Vite dev has no worker.
let status = 'unavailable'
let registration
let statusSequence = 0
let repairAttemptedWorker
let repairPending
const listeners = new Set()
export const getOfflineShellStatus = () => status
export function subscribeOfflineShell(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function publish(next) {
  status = next
  listeners.forEach((listener) => listener(next))
}

async function hasCompleteShell(worker, repair = false) {
  if (!worker) return false
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const finish = (ready) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(ready)
    }
    const timer = setTimeout(() => finish(false), repair ? 35000 : 2000)
    channel.port1.onmessage = ({ data }) => finish(data?.type === 'KWIZBOX_SHELL_STATUS' && data.ready === true)
    try { worker.postMessage({ type: repair ? 'KWIZBOX_SHELL_REPAIR' : 'KWIZBOX_SHELL_STATUS' }, [channel.port2]) } catch { finish(false) }
  })
}

export async function refreshOfflineShellStatus() {
  if (!registration) return status
  const sequence = ++statusSequence
  const worker = registration.active
  let ready = registration.waiting ? false : await hasCompleteShell(worker)
  if (!ready && worker && !registration.waiting && navigator.onLine !== false) {
    if (repairAttemptedWorker !== worker) {
      repairAttemptedWorker = worker
      const pending = hasCompleteShell(worker, true)
      repairPending = { worker, pending }
      pending.finally(() => { if (repairPending?.pending === pending) repairPending = null })
    }
    if (repairPending?.worker === worker) ready = await repairPending.pending
  }
  if (sequence !== statusSequence) return status
  // A waiting update may appear while the previous active worker replies.
  if (registration.waiting) publish('waiting')
  else if (ready) publish('ready')
  else publish(registration.installing ? 'preparing' : 'unavailable')
  return status
}

export async function registerOfflineShell({ production, native = false }) {
  if (native) { publish('native'); return }
  if (!production || !globalThis.isSecureContext || !globalThis.navigator?.serviceWorker) {
    publish('unsupported')
    return
  }
  publish('preparing')
  try {
    registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
  } catch {
    // An offline update check may fail although the previously installed shell
    // is usable. Ask that registration for its actual cache completeness.
    try { registration = await navigator.serviceWorker.getRegistration('/') } catch {}
  }
  if (!registration) { publish('unavailable'); return }
  try {
    const observe = () => {
      const worker = registration.installing
      worker?.addEventListener('statechange', () => { refreshOfflineShellStatus().catch(() => publish('unavailable')) })
      refreshOfflineShellStatus().catch(() => publish('unavailable'))
    }
    registration.addEventListener('updatefound', observe)
    observe()
    window.addEventListener('online', () => {
      repairAttemptedWorker = null
      registration.update().catch(() => { /* The installed worker may still be repairable. */ })
        .then(refreshOfflineShellStatus).catch(() => publish('unavailable'))
    })
  } catch {
    publish('unavailable')
  }
}

export const offlineShellMessages = {
  ready: 'Ready to reopen offline in this browser. Keep a saved question pack on this device.',
  native: 'The app is installed on this device. Save a question pack to practice offline.',
  preparing: 'Preparing offline reopening. Keep KwizBox open and connected until it is ready.',
  waiting: 'An app update is ready. After finishing your quiz, close all KwizBox tabs and reopen while connected.',
  unavailable: 'Offline reopening is not ready. Keep this page open to use saved questions, or reconnect and reload.',
  unsupported: 'This browser cannot save the app for offline reopening. Saved practice works while this page stays open.',
}

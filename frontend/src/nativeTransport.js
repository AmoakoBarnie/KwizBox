import { Capacitor, registerPlugin } from '@capacitor/core'

// A small JS facade; the Android implementation is the security boundary.
// Never fall back to WebView fetch after a native error: a write may already
// have reached the server, and the WebView has a different cookie store.
const plugin = registerPlugin('KwizBoxTransport')
let sequence = 0
const nextId = () => `kwizbox-${Date.now()}-${++sequence}`
const abortError = () => new DOMException('The request was cancelled.', 'AbortError')
const MAX_PUBLIC_MEDIA_BYTES = 5 * 1024 * 1024
const MAX_PUBLIC_MEDIA_BASE64 = 4 * Math.ceil(MAX_PUBLIC_MEDIA_BYTES / 3)
const PUBLIC_IMAGE_TYPES = new Set(['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'])

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

export function createNativeTransport(bridge) {
  async function invoke(method, options, signal) {
    if (signal?.aborted) throw abortError()
    const id = nextId()
    let cancel
    const aborted = new Promise((_, reject) => {
      cancel = () => {
        // Cancellation is best effort at the network boundary. The caller
        // must retry an ambiguous quiz submission with the original body.
        Promise.resolve(bridge.cancelRequest({ id })).catch(() => {})
        reject(abortError())
      }
      signal?.addEventListener('abort', cancel, { once: true })
    })
    try {
      const native = bridge[method]({ id, ...options })
      const result = await Promise.race([native, aborted])
      if (signal?.aborted) throw abortError()
      return result
    } finally {
      signal?.removeEventListener('abort', cancel)
    }
  }

  async function request(url, { method = 'GET', headers = {}, body, signal } = {}) {
    const result = await invoke('request', {
      url, method, headers: Object.fromEntries(new Headers(headers)),
      ...(body === undefined ? {} : { body }),
    }, signal)
    return new Response([204, 205, 304].includes(result.status) ? null : result.body, {
      status: result.status,
      headers: result.headers,
    })
  }

  async function publicMedia(url, {
    method = 'GET', headers, body, credentials = 'omit', redirect = 'error', signal,
  } = {}) {
    if (method !== 'GET' || body !== undefined || credentials !== 'omit' || redirect !== 'error'
      || (headers && [...new Headers(headers)].length)) {
      throw new Error('Public images require an anonymous GET without caller headers or a body.')
    }
    // Native accepts only {id,url}. No caller headers, cookie options or HTTP
    // method can cross into the public-image client or the authenticated API client.
    const result = await invoke('getPublicMedia', { url }, signal)
    const nativeHeaders = new Headers(result.headers)
    const type = (nativeHeaders.get('content-type') || '').split(';')[0].trim().toLowerCase()
    const encoded = result.base64
    if (result.status !== 200 || !PUBLIC_IMAGE_TYPES.has(type)
      || typeof encoded !== 'string' || !encoded.length || encoded.length > MAX_PUBLIC_MEDIA_BASE64
      || encoded.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(encoded)) {
      throw new Error('Native image response is invalid or exceeds the 5 MiB limit.')
    }
    let decoded
    try { decoded = atob(encoded) } catch { throw new Error('Native image bytes are invalid.') }
    if (!decoded.length || decoded.length > MAX_PUBLIC_MEDIA_BYTES
      || Number(nativeHeaders.get('content-length')) !== decoded.length) {
      throw new Error('Native image response is incomplete or exceeds the 5 MiB limit.')
    }
    const bytes = new Uint8Array(decoded.length)
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i)
    // Recreate only public metadata: a native response can never import cookies
    // or expose arbitrary server headers through this image facade.
    return new Response(bytes, { status: 200, headers: {
      'content-type': type, 'content-length': String(bytes.length),
    } })
  }

  // The hook consumes the familiar WebSocket event surface, but the socket
  // lives in Android and shares only the private native session cookie jar.
  function socket(url) {
    const id = nextId()
    let listener
    let closed = false
    const ws = {
      readyState: 0,
      onopen: null, onmessage: null, onclose: null, onerror: null,
      send(data) {
        if (ws.readyState !== 1) throw new Error('The duel is not connected.')
        bridge.sendSocket({ id, data }).catch(() => fail())
      },
      close() {
        if (closed) return
        closed = true
        ws.readyState = 3
        listener?.remove().catch(() => {})
        bridge.closeSocket({ id }).catch(() => {})
        ws.onclose?.({ code: 1000, reason: '' })
      },
    }
    function fail() {
      if (closed) return
      ws.onerror?.({ type: 'error' })
      // A consumer need not install onerror or close explicitly.
      ws.close()
    }
    Promise.resolve().then(async () => {
      listener = await bridge.addListener('socketEvent', event => {
        if (event.id !== id || closed) return
        if (event.type === 'open') {
          ws.readyState = 1
          ws.onopen?.({ type: 'open' })
        } else if (event.type === 'message') {
          ws.onmessage?.({ data: event.data })
        } else if (event.type === 'error') {
          fail()
        } else if (event.type === 'close') {
          closed = true
          ws.readyState = 3
          listener?.remove().catch(() => {})
          ws.onclose?.({ code: event.code, reason: event.reason || '' })
        }
      })
      if (closed) {
        await listener.remove()
        return
      }
      await bridge.connectSocket({ id, url })
      if (closed) await bridge.closeSocket({ id })
    }).catch(fail)
    return ws
  }

  return { request, publicMedia, socket, clearSession: () => bridge.clearSession() }
}

const native = createNativeTransport(plugin)

export function apiFetch(url, options) {
  return isNativeAndroid() ? native.request(url, options) : fetch(url, options)
}

export function publicMediaFetch(url, options) {
  return isNativeAndroid() ? native.publicMedia(url, options) : fetch(url, options)
}

export function openDuelSocket(url) {
  return isNativeAndroid() ? native.socket(url) : new WebSocket(url)
}

export async function clearNativeSession() {
  if (isNativeAndroid()) await native.clearSession()
}

// A failed decorative renderer must never prevent login or gameplay.
let supported
let decoderSupport

// Older WebViews may support WebGL but reject WebAssembly under the bundled
// CSP. Probe before importing Meshopt, whose module initializes a WASM promise.
export function supportsModelDecoder() {
  if (!decoderSupport) {
    decoderSupport = Promise.resolve()
      .then(() => WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])))
      .then(() => true, () => false)
  }
  return decoderSupport
}

export function supportsWebGL() {
  if (supported !== undefined) return supported
  if (typeof document === 'undefined') return false
  let context
  try {
    // The bundled Three.js renderer requires WebGL 2.
    context = document.createElement('canvas').getContext('webgl2')
    supported = Boolean(context)
  } catch {
    supported = false
  } finally {
    // Release the capability probe; the actual mascot owns its own context.
    try { context?.getExtension('WEBGL_lose_context')?.loseContext() } catch {}
  }
  return supported
}

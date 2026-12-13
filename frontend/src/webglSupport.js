// A failed decorative renderer must never prevent login or gameplay.
let supported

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

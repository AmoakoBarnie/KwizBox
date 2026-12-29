import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { initSound, playSound, setPageActive, setScene } from '../sound.js'

// Sound follows the activity. Spoken lessons, admin and policy pages have
// no music bed. Reading, revision and offline rounds get the lighter mix.
function sceneFor(path, query) {
  if (path === '/challenge') return 'duel'
  if (path === '/quiz') {
    const params = new URLSearchParams(query)
    if (params.get('offline') === 'true') return 'focus'
    if (params.has('challenge')) return 'duel'
    if (params.get('listening') === 'true') return null
    return 'focus'
  }
  if (path === '/learning') return 'focus'
  if (['/', '/login', '/signup', '/play', '/choose-quiz', '/summary',
    '/profile', '/settings', '/leaderboard'].includes(path)) return 'lobby'
  return null
}

function cueFor(control) {
  const explicit = control.closest('[data-sound]')?.dataset.sound
  if (explicit) return explicit
  if (control.matches('summary')) return control.parentElement.open ? 'close' : 'open'
  if (control.matches('.back, .back-link')) return 'back'
  if (control.hasAttribute('aria-expanded')) return control.getAttribute('aria-expanded') === 'true' ? 'close' : 'open'
  if (control.matches('[aria-pressed], [role=tab], [role=radio], .chip, .tab')) return 'select'
  return 'click'
}

// Start the context on the activating gesture, before a synchronous local
// answer or drag can be graded. Do not start music from typing or scrolling.
function prepare(event) {
  if (!event.isTrusted || event.button > 0 || event.repeat) return
  if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return
  if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return
  if (event.type === 'pointerup' && event.pointerType === 'mouse') return
  const target = event.target
  if (target.closest?.('.sound-controls, .audio-settings, .listening-player, .listening-setup')) return
  if (target.closest?.('button:enabled, a[href], summary, .order-handle, [role=button]')) void initSound()
}

// Native clicks cover touch, pointer, keyboard and assistive activation.
// Capture before route changes remove the target. Typing and focus stay quiet.
function interact(event) {
  if (!event.isTrusted || event.target.closest?.('.sound-controls, .audio-settings, .listening-player, .listening-setup')) return
  const selector = event.type === 'change' ? 'select, input[type=checkbox], input[type=radio]'
    : 'button, a[href], summary, [role=button], [role=tab], [role=radio]'
  const control = event.target.closest?.(selector)
  if (!control || control.matches(':disabled, [aria-disabled=true]')) return
  const cue = event.type === 'change'
    ? (control.closest('[data-sound]')?.dataset.sound || (control.matches('input[type=checkbox]') ? 'toggle' : 'select'))
    : cueFor(control)
  const at = performance.now()
  void initSound().then(ready => {
    // Drop the original tap if an OS permission delay outlasts the action.
    if (ready && cue !== 'none' && performance.now() - at < 180) playSound(cue)
  })
}

export default function SoundController() {
  const { pathname, search } = useLocation()
  useEffect(() => { setScene(sceneFor(pathname, search)) }, [pathname, search])
  useEffect(() => {
    const visible = () => setPageActive(!document.hidden)
    const hide = () => setPageActive(false)
    visible()
    const gestures = ['pointerdown', 'pointerup', 'keydown']
    for (const name of gestures) document.addEventListener(name, prepare, true)
    document.addEventListener('click', interact, true)
    document.addEventListener('change', interact, true)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', visible)
    return () => {
      for (const name of gestures) document.removeEventListener(name, prepare, true)
      document.removeEventListener('click', interact, true)
      document.removeEventListener('change', interact, true)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', visible)
      hide()
    }
  }, [])
  return null
}

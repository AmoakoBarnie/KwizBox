import { useId, useRef, useState } from 'react'
import { Icon } from './Icon.jsx'
import SoundSettings from './SoundSettings.jsx'
import { useSoundPreferences } from '../useSoundPreferences.js'
import { initSound, toggleMute } from '../sound.js'
import '../soundControls.css'

export default function SoundToggle() {
  const { muted } = useSoundPreferences()
  const dialog = useRef(null)
  const opener = useRef(null)
  const [open, setOpen] = useState(false)
  const id = useId()

  function showSettings() {
    initSound()
    if (!dialog.current.open) dialog.current.showModal()
    setOpen(true)
  }

  return (
    <div className="sound-controls" data-sound="none">
      <button type="button" className="sound-toggle" aria-pressed={muted}
        aria-label="Mute game sounds"
        title={muted ? 'Unmute game sounds' : 'Mute game sounds'}
        onClick={() => { toggleMute(); initSound() }}>
        <Icon name={muted ? 'mute' : 'sound'} />
      </button>
      <button ref={opener} type="button" className="sound-settings-toggle"
        aria-label="Audio controls" title="Audio controls" aria-haspopup="dialog"
        aria-expanded={open} aria-controls={id} onClick={showSettings}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round">
          <path d="M5 3v7m0 5v6M12 3v2m0 5v11M19 3v10m0 5v3" />
          <circle cx="5" cy="12.5" r="2.5" /><circle cx="12" cy="7.5" r="2.5" /><circle cx="19" cy="15.5" r="2.5" />
        </svg>
      </button>
      <dialog ref={dialog} id={id} className="sound-dialog" aria-labelledby={`${id}-title`}
        onClose={() => { setOpen(false); opener.current?.focus() }}
        onClick={event => { if (event.target === event.currentTarget) dialog.current.close() }}>
        <div className="sound-dialog-content">
          <header className="sound-dialog-header">
            <h2 id={`${id}-title`}><Icon name="headphones" /> Sound settings</h2>
            <button type="button" className="sound-dialog-close" aria-label="Close sound settings"
              onClick={() => dialog.current.close()}><Icon name="close" /></button>
          </header>
          {open && <SoundSettings />}
        </div>
      </dialog>
    </div>
  )
}

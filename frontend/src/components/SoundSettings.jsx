import { useId, useState } from 'react'
import { useSoundPreferences } from '../useSoundPreferences.js'
import { initSound, playSound, resetSoundPreferences, updateSoundPreferences } from '../sound.js'
import { Icon } from './Icon.jsx'
import '../soundControls.css'

function Volume({ label, value, onChange, id }) {
  return (
    <div className="audio-volume">
      <label htmlFor={id}>{label}<output htmlFor={id}>{Math.round(value * 100)}%</output></label>
      <input id={id} type="range" min="0" max="100" step="1"
        value={Math.round(value * 100)} aria-label={label} aria-valuetext={`${Math.round(value * 100)} percent`}
        onChange={event => onChange(Number(event.target.value) / 100)} />
    </div>
  )
}

export default function SoundSettings() {
  const preferences = useSoundPreferences()
  const id = useId()
  const [notice, setNotice] = useState('')
  const canPreview = !preferences.muted && preferences.effectsEnabled
    && preferences.masterVolume > 0 && preferences.effectsVolume > 0

  function change(patch) {
    const saved = updateSoundPreferences(patch)
    initSound()
    setNotice(saved ? '' : 'These changes last until you reload. Browser storage is unavailable.')
  }

  async function preview() {
    await initSound()
    const played = playSound('correct')
    setNotice(played ? 'Playing an answer sound at your chosen volume.'
      : 'Sound is not ready. Try again, or check your device volume.')
  }

  return (
    <div className="audio-settings" data-sound="none">
      <p className="audio-intro">Make KwizBox comfortable for you. These settings stay on this device.</p>
      <label className="audio-choice audio-master">
        <span><strong>Game audio</strong><small>Turn all game music and effects on or off.</small></span>
        <input type="checkbox" aria-label="Game audio" checked={!preferences.muted}
          onChange={event => change({ muted: !event.target.checked })} />
      </label>
      <Volume label="Master volume" id={`${id}-master`} value={preferences.masterVolume}
        onChange={value => change({ masterVolume: value })} />
      <fieldset className="audio-channel">
        <legend>Background music</legend>
        <label className="audio-choice">
          <span>Music</span>
          <input type="checkbox" checked={preferences.musicEnabled}
            onChange={event => change({ musicEnabled: event.target.checked })} />
        </label>
        <Volume label="Music volume" id={`${id}-music`} value={preferences.musicVolume}
          onChange={value => change({ musicVolume: value })} />
      </fieldset>
      <fieldset className="audio-channel">
        <legend>Game feedback</legend>
        <label className="audio-choice">
          <span>Sound effects</span>
          <input type="checkbox" checked={preferences.effectsEnabled}
            onChange={event => change({ effectsEnabled: event.target.checked })} />
        </label>
        <Volume label="Effects volume" id={`${id}-effects`} value={preferences.effectsVolume}
          onChange={value => change({ effectsVolume: value })} />
      </fieldset>
      <label className="audio-choice audio-quiet">
        <span><strong>Quiet mode</strong><small>Keep answer and error feedback. Pause music and decorative sounds.</small></span>
        <input type="checkbox" aria-label="Quiet mode" checked={preferences.quietMode}
          onChange={event => change({ quietMode: event.target.checked })} />
      </label>
      <p className="audio-note">Listening lesson recordings have their own Play and Pause controls. Game audio stays quiet while a recording plays.</p>
      <div className="audio-actions">
        <button type="button" className="btn small" disabled={!canPreview} onClick={preview}>
          <Icon name="sound" /> Preview effect
        </button>
        <button type="button" className="btn small" onClick={() => {
          resetSoundPreferences()
          initSound()
          setNotice('Audio preferences reset.')
        }}>Reset audio</button>
      </div>
      {!canPreview && <p className="audio-note">To preview, turn on game audio and sound effects and raise their volumes above zero.</p>}
      <p role="status" className="audio-status">{notice}</p>
    </div>
  )
}

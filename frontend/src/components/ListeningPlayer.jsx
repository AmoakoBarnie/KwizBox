import { useEffect, useRef, useState } from 'react'
import { validAudio } from '../listening.js'
import { endNarration, startNarration, testHeadphones } from '../sound.js'
import { Icon } from './Icon.jsx'
import './ListeningPlayer.css'

export function ListeningSetup({ assisted, onChange }) {
  const stop = useRef()
  const [hint, setHint] = useState('Start with a low volume.')
  useEffect(() => () => stop.current?.(), [])
  function test() {
    stop.current?.()
    try {
      stop.current = testHeadphones()
      setHint('Did you hear a beep? If not, check your device volume and headphones.')
    } catch {
      setHint('Sound check unavailable. You can practise with transcripts.')
    }
  }
  return (
    <div className="listening-setup">
      <label>
        <input type="checkbox" checked={assisted} onChange={e => onChange(e.target.checked)} />
        <span>Read along with transcripts<small>{assisted
          ? 'Read before answering. Dictation is skipped.'
          : 'The transcript appears after your answer.'}</small></span>
      </label>
      <button type="button" onClick={test}><Icon name="sound" /> Test headphones</button>
      <small role="status">{hint}</small>
    </div>
  )
}

function time(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

// Only a user gesture starts a download. Replays seek the same media element,
// and same-origin HTTP caching can reuse clips across questions and reviews.
function Player({ audio, reveal, assisted }) {
  const ref = useRef(null)
  const [duration, setDuration] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    const node = ref.current
    const panel = node.closest('details')
    function pauseIfHidden() {
      if (document.hidden || (panel && !panel.open)) node.pause()
    }
    panel?.addEventListener('toggle', pauseIfHidden)
    document.addEventListener('visibilitychange', pauseIfHidden)
    return () => {
      panel?.removeEventListener('toggle', pauseIfHidden)
      document.removeEventListener('visibilitychange', pauseIfHidden)
      node.pause()
      endNarration(node)
    }
  }, [])

  function stopped(node) {
    endNarration(node)
    setPlaying(false)
    setWaiting(false)
  }

  function unavailable(node) {
    stopped(node)
    setFailed(true)
  }

  async function play(restart = false) {
    const node = ref.current
    if (!restart && !node.paused) {
      node.pause()
      return
    }
    if (failed) node.load()
    if (restart || node.ended) node.currentTime = 0
    node.defaultPlaybackRate = node.playbackRate = speed
    setFailed(false)
    setWaiting(node.readyState < 3)
    try {
      await node.play()
    } catch (error) {
      if (error.name !== 'AbortError' && node === ref.current) unavailable(node)
    }
  }

  const label = failed ? 'Retry' : playing ? 'Pause' : elapsed > 0 && elapsed < duration ? 'Resume' : 'Play'
  return (
    <section className="listening-player" aria-label={audio.category}>
      <audio ref={ref} src={audio.url} preload="none"
        onPlay={event => {
          const node = event.currentTarget
          if (node.paused) return
          startNarration(node)
          setPlaying(true)
        }}
        onPlaying={() => setWaiting(false)}
        onWaiting={() => setWaiting(true)}
        onPause={event => stopped(event.currentTarget)}
        onEnded={event => stopped(event.currentTarget)}
        onError={event => unavailable(event.currentTarget)}
        onTimeUpdate={event => setElapsed(event.currentTarget.currentTime)}
        onDurationChange={event => {
          const seconds = event.currentTarget.duration
          setDuration(Number.isFinite(seconds) ? seconds : 0)
        }} />
      <div className="listening-title"><Icon name="headphones" /> {audio.category}</div>
      <div className="listening-timeline">
        <span>{time(elapsed)}</span>
        <input type="range" min="0" max={duration} value={Math.min(duration, elapsed)}
          aria-label="Recording position" aria-valuetext={time(elapsed)}
          step="0.1" disabled={!duration}
          onChange={event => {
            const seconds = Number(event.target.value)
            ref.current.currentTime = seconds
            setElapsed(seconds)
          }} />
        <span>{duration ? time(duration) : '–:––'}</span>
      </div>
      <div className="listening-tools">
        <button type="button" className="listening-play" onClick={() => play()}>
          <Icon name={playing ? 'pause' : 'play'} /> {label}
        </button>
        <button type="button" onClick={() => play(true)} aria-label="Replay from start" title="Replay from start">
          <Icon name="refresh" /><span>Replay</span>
        </button>
        <select aria-label="Playback speed" value={speed}
          onChange={event => {
            const rate = Number(event.target.value)
            ref.current.defaultPlaybackRate = ref.current.playbackRate = rate
            setSpeed(rate)
          }}>
          {[0.75, 1, 1.25].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
        </select>
      </div>
      {waiting && <small role="status">Loading recording…</small>}
      {failed && <small role="alert">Recording unavailable. Check your connection and retry.
        {!assisted && !reveal && ' You can also start a new round with transcripts.'}</small>}
      {(assisted || reveal) && audio.transcript && (
        <div className="listening-transcript">
          <b>{assisted ? 'Read along' : 'Transcript'}</b>
          <p>{audio.transcript}</p>
        </div>
      )}
    </section>
  )
}

export default function ListeningPlayer({ audio, reveal = false, assisted = false }) {
  if (!validAudio(audio, audio?.transcript != null)) return <p role="alert">Recording unavailable.</p>
  return <Player key={audio.url} audio={audio} reveal={reveal} assisted={assisted} />
}

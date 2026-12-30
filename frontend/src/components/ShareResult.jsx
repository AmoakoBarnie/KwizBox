import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { buildShareCardPng, downloadBlob, sharePngBlob } from '../shareCard.js'
import { formatShareText, shareDetails } from '../resultPresentation.js'
import { playSound } from '../sound.js'
import { Icon } from './Icon.jsx'

export default function ShareResult({ result, cfg, user, onClose }) {
  const dialog = useRef(null)
  const [named, setNamed] = useState(false)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const nickname = result._owner_id != null && String(result._owner_id) === String(user?.id)
    ? user?.nickname : ''
  const card = useMemo(() => shareDetails(result, cfg, named ? nickname : ''), [result, cfg, named, nickname])
  const text = formatShareText(card)
  // Never let a previous render be shared while the replacement is preparing.
  const current = preview?.card === card ? preview : null

  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  useEffect(() => {
    let cancelled = false
    let url
    setMessage('')
    // Render before the tap to keep the native share call inside the user gesture.
    buildShareCardPng(card).then(blob => {
      if (cancelled) return
      url = URL.createObjectURL(blob)
      setPreview({ card, blob, url })
    }).catch(() => {
      if (!cancelled) setPreview({ card, failed: true })
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [card])

  function notify(label, cue) {
    setMessage(label)
    playSound(cue)
  }

  async function sendImage(share) {
    if (!current?.blob || busy) return
    setBusy(true)
    setMessage('')
    try {
      const file = 'kwizbox-result.png'
      const outcome = share ? await sharePngBlob(current.blob, file, text) : downloadBlob(current.blob, file)
      if (outcome === 'shared') notify('Image shared', 'confirm')
      else notify('Image downloaded', 'download')
    } catch (error) {
      if (error?.name !== 'AbortError') {
        notify(share ? 'Could not share the image. Try Save PNG.' : 'Could not save the image.', 'error')
      }
    } finally {
      setBusy(false)
    }
  }

  async function sendText(share) {
    setMessage('')
    if (share && navigator.share) {
      try {
        await navigator.share({ title: 'KwizBox Result', text })
        notify('Text shared', 'confirm')
        return
      } catch (error) {
        if (error?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      notify('Copied to clipboard', 'confirm')
    } catch {
      notify('Could not copy the result', 'error')
    }
  }

  return (
    <dialog className="share-modal share-card" aria-label="Share result" ref={dialog}
      onCancel={() => { playSound('close'); onClose() }}>
      <div className="share-heading">
        <strong>Share result</strong>
        <button type="button" className="share-card-close" aria-label="Close" data-sound="close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {current?.url ? (
        <img className="result-preview" width="1080" height="1350" src={current.url} alt={text} />
      ) : current?.failed ? (
        <div role="alert">Image unavailable. You can still share the text.<p className="share-copy">{text}</p></div>
      ) : (
        <div className="result-preview" role="status">Preparing image…</div>
      )}
      {nickname && (
        <label className="share-name">
          <input type="checkbox" checked={named} disabled={busy} onChange={e => setNamed(e.target.checked)} />
          Include my nickname
        </label>
      )}
      <div className="share-actions">
        <button className="share-action primary" disabled={!current?.blob || busy} onClick={() => sendImage(true)}>
          <Icon name="picture" /> Share Image
        </button>
        <button className="share-action" disabled={!current?.blob || busy} onClick={() => sendImage(false)}>
          <Icon name="download" /> Save PNG
        </button>
        <button className="share-action" onClick={() => sendText(false)}><Icon name="copy" /> Copy Text</button>
        <button className="share-action" onClick={() => sendText(true)}><Icon name="share" /> Share Text</button>
      </div>
      <div className="share-message" role="status">{message}</div>
    </dialog>
  )
}

import { subjectLabel } from '../subjects.js'
import ListeningPlayer from '../components/ListeningPlayer.jsx'
import { isDictation, isListening, listeningParams, supportsListening } from '../listening.js'
import { calculationParams, isCalculation, supportsCalculations } from '../calculations.js'
import { Solution } from '../components/CalculationAnswer.jsx'
import { Icon } from '../components/Icon.jsx'
import ReadingPanel from '../components/ReadingPanel.jsx'
import { readingParams, supportsReading } from '../reading.js'
import { PairReview } from '../components/PairAnswer.jsx'
import { answerText, isInteractive, isPair } from '../interactiveAnswers.js'
import DuelChat from '../components/DuelChat.jsx'
import { classLabel } from '../classLevels.js'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import Mascot, { useStillMascots } from '../components/Mascot.jsx'
import Campus from '../components/Campus.jsx'
import DuelLeaderboard from '../components/DuelLeaderboard.jsx'
import MistakeRevision from '../components/MistakeRevision.jsx'
import { ThemeTrophy, ThemeMark } from '../components/ThemeArt.jsx'
import Confetti from '../components/Confetti.jsx'
import { evaluateBadges, loadBadges, saveBadges } from '../badges.js'
import { playSound } from '../sound.js'
import { buildShareCardPng, downloadBlob, sharePngBlob, safeFilename } from '../shareCard.js'
import { bestAnswerStreak, buildShareText } from '../resultPresentation.js'
import { eligibleRevisionItems, PERFECT_RUN_TARGET, perfectRunParams } from '../quizRules.js'
import { accountTheme, coinsLabel, earnedCoins, missionCoins, serverBadgeIds, totalEarnedCoins, walletBalance } from '../rewards.js'
import { useState, useEffect, useMemo, useRef } from 'react'

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: 0.035 * Math.min(i, 5), duration: 0.24, ease: 'easeOut' } }),
}

/** Step-by-step explanation with collapsible steps */
function ExplanationSteps({ explanation }) {
  const [expanded, setExpanded] = useState(false)
  const steps = explanation
    .split(/(?<=\.)\s+|(?=→)|\n+/)
    .map(s => s.trim())
    .filter(Boolean)

  if (steps.length === 0) return null
  if (steps.length === 1) {
    return <p className="rq-explain"><Icon name="bulb" /> {steps[0]}</p>
  }

  return (
    <div className="rq-steps">
      <button className="rq-steps-toggle" aria-expanded={expanded} data-sound={expanded ? 'close' : 'reveal'} onClick={() => setExpanded(e => !e)}>
        {expanded ? '▾ Hide steps' : '▸ Show all steps'}
      </button>
      <ol className={`rq-steps-list ${expanded ? 'open' : ''}`}>
        {steps.map((s, i) => (
          <li key={i} className={i === 0 ? 'first' : ''}>
            {s}
          </li>
        ))}
      </ol>
      {!expanded && <p className="rq-explain rq-first"><Icon name="bulb" /> {steps[0]}</p>}
    </div>
  )
}

function renderReviewItem({ f, n }) {
  return (
    <motion.div
      key={f.question_id}
      className={`review ${f.is_correct ? 'correct' : 'wrong'}`}
      variants={fadeUp}
      custom={n}
      initial="hidden"
      animate="show"
    >
      <p className="rq">
        <span className="rq-num">{n + 1}</span>
        <span className={`rq-tag ${f.is_correct ? 'ok' : 'no'}`}>
          {f.is_correct ? <><Icon name="correct" /> Right</> : <><Icon name="wrong" /> Wrong</>}
        </span>
        {f.points != null && <span className="rq-points">+{f.points} pts</span>}
      </p>
      {isListening(f) && <ListeningPlayer audio={f.audio} reveal />}
      {f.passage && <ReadingPanel passage={f.passage} evidence={f.evidence} />}
      <p className="rq-q">{f.question}</p>
      {isPair(f) ? (
        <PairReview question={f} choice={f.selected_indices} correct={f.correct_indices} />
      ) : <>
        <p className="rq-a">
          Your answer:{' '}
          <b>{isInteractive(f) || isCalculation(f) || isDictation(f) || f.question_type === 'fill_blank'
            ? answerText(f, f, 'selected')
            : f.selected_index >= 0
            ? `${String.fromCharCode(65 + f.selected_index)}. ${f.options[f.selected_index]}`
            : '— (no answer)'}
          </b>
        </p>
        {!f.is_correct && (
          <p className="rq-correct">
            Correct answer:{' '}
            <b>{!isInteractive(f) && !isCalculation(f) && !isDictation(f) && f.question_type !== 'fill_blank' && String.fromCharCode(65 + f.correct_index) + '. '}{answerText(f, f)}</b>
          </p>
        )}
      </>}
      {isCalculation(f) ? <Solution question={f} explanation={f.explanation} />
        : f.explanation && <ExplanationSteps explanation={f.explanation} />}
    </motion.div>
  )
}


/**
 * Shareable result card shown in a modal before sharing.
 * The text actions are unchanged; the PNG buttons render the same result on a
 * canvas so it can be saved/shared as an image (WhatsApp, Instagram, etc.).
 */
function ShareCard({ result, cfg, user, onClose, onCopy, onShare, onToast }) {
  const { total, correct, accuracy, score } = result
  const bestStreak = bestAnswerStreak(result)
  const pct = Math.round(accuracy * 100)
  const grade = pct >= 90 ? "A" : pct >= 75 ? "B" : pct >= 60 ? "C" : pct >= 45 ? "D" : "F"
  const gradeColor = pct >= 90 ? "var(--gold)" : pct >= 75 ? "#4ade80" : pct >= 60 ? "#a78bfa" : pct >= 45 ? "#fbbf24" : "var(--muted)"
  const now = new Date()
  const dateStr = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
  const initials = user && user.nickname ? user.nickname.charAt(0).toUpperCase() : "A"
  const [pngBusy, setPngBusy] = useState(false)
  const [pngErr, setPngErr] = useState('')

  async function makePng() {
    const blob = await buildShareCardPng({ result, cfg, user })
    return { blob, filename: safeFilename(user?.nickname) }
  }

  async function handleSavePng() {
    setPngBusy(true); setPngErr('')
    try {
      const { blob, filename } = await makePng()
      downloadBlob(blob, filename)
      onToast?.('Image saved — share it anywhere!')
      playSound('download')
    } catch (e) {
      setPngErr(e.message || 'Could not create the image')
      playSound('error')
    } finally { setPngBusy(false) }
  }

  async function handleSharePng() {
    setPngBusy(true); setPngErr('')
    try {
      const { blob, filename } = await makePng()
      const how = await sharePngBlob(blob, filename, buildShareText(result, cfg, user))
      onToast?.(how === 'shared' ? 'Shared!' : 'Image saved — share it anywhere!')
      playSound(how === 'shared' ? 'confirm' : 'download')
    } catch (e) {
      if (e?.name !== 'AbortError') {
        setPngErr(e.message || 'Could not create the image')
        playSound('error')
      }
    } finally { setPngBusy(false) }
  }

  return (
    <motion.div
      className="share-overlay"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <motion.div
        className="share-modal"
        initial={{ opacity: 0, scale: 0.92, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 20 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
      >
        <div className="share-card">
          {/* Header */}
          <div className="share-card-header">
            <div className="share-card-globe"><Icon name="globe" /></div>
            <div className="share-card-title">
              <div className="share-card-brand">KwizBox</div>
              <div className="share-card-sub">Quiz Result</div>
            </div>
            <button className="share-card-close" data-sound="close" aria-label="Close share card" onClick={onClose}><Icon name="close" /></button>
          </div>

          {/* Player */}
          <div className="share-player">
            <div className="share-player-avatar">{initials}</div>
            <div className="share-player-info">
              <div className="share-player-name">{user && user.nickname ? user.nickname : "Anonymous"}</div>
              <div className="share-player-meta">{classLabel(cfg?.class_level)} {subjectLabel(cfg?.subject, cfg?.class_level)} · {dateStr}</div>
            </div>
          </div>

          {/* Score + Grade */}
          <div className="share-score-row">
            <div className="share-score-big">
              <span className="share-score-num">{score}</span>
              <span className="share-score-unit">pts</span>
            </div>
            <div className="share-grade" style={{ color: gradeColor }}>
              <span className="share-grade-letter">{grade}</span>
              <span className="share-grade-label">{pct}%</span>
            </div>
          </div>

          {/* Stats */}
          <div className="share-stats">
            <div className="share-stat">
              <div className="share-stat-num">{correct}/{total}</div>
              <div className="share-stat-label">Correct</div>
            </div>
            <div className="share-stat">
              <div className="share-stat-num">{pct}%</div>
              <div className="share-stat-label">Accuracy</div>
            </div>
            <div className="share-stat">
              <div className="share-stat-num">{bestStreak}<Icon name="flame" /></div>
              <div className="share-stat-label">Best Streak</div>
            </div>
          </div>

          {/* Accuracy bar */}
          <div className="share-bar-wrap">
            <div className="share-bar-track">
              <motion.div
                className="share-bar-fill"
                initial={{ scaleX: 0 }} animate={{ scaleX: pct / 100 }}
                transition={{ duration: 1.0, ease: "easeOut" }}
              />
            </div>
            <div className="share-bar-labels">
              <span>0%</span>
              <span className="share-bar-pct">{pct}%</span>
              <span>100%</span>
            </div>
          </div>

          {/* Actions */}
          <div className="share-actions">
            <motion.button
              className="share-action primary"
              onClick={handleSharePng}
              disabled={pngBusy}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}
            >
              <span className="share-action-icon"><Icon name="picture" /></span>
              {pngBusy ? 'Preparing image…' : 'Share Image'}
            </motion.button>
            <motion.button
              className="share-action"
              onClick={handleSavePng}
              disabled={pngBusy}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}
            >
              <span className="share-action-icon"><Icon name="download" /></span>
              Save PNG
            </motion.button>
            <motion.button
              className="share-action"
              onClick={onCopy}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}
            >
              <span className="share-action-icon"><Icon name="copy" /></span>
              Copy Text
            </motion.button>
            <motion.button
              className="share-action"
              onClick={onShare}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}
            >
              <span className="share-action-icon"><Icon name="share" /></span>
              Share Text
            </motion.button>
            <motion.button
              className="share-action ghost"
              data-sound="close"
              onClick={onClose}
              whileHover={{ scale: 1.03 }}
            >
              Close
            </motion.button>
          </div>
          {pngErr && <p className="share-png-err" role="alert"><Icon name="alert" /> {pngErr}</p>}

          {/* Footer */}
          <div className="share-card-footer">
            <span><Icon name="ghana" /> KwizBox</span>
            <span>Made for Ghanaian schools</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}


function RoundReview({ feedback, canRevise }) {
  const [order, setOrder] = useState(canRevise ? 'missed' : 'original')
  const missed = feedback.filter(f => !f.is_correct).length
  const items = feedback.map((f, n) => ({ f, n }))
  if (order === 'missed') items.sort((a, b) => Number(a.f.is_correct) - Number(b.f.is_correct))
  return <div className="summary-right">
    <div className="review-controls">
      <h2 className="review-title">Answer review</h2>
      {missed > 0 && missed < items.length && (
        <select value={order} aria-label="Answer order" onChange={e => setOrder(e.target.value)}>
          <option value="missed">Missed first</option>
          <option value="original">Quiz order</option>
        </select>
      )}
    </div>
    <div className="review-list">{items.map(renderReviewItem)}</div>
  </div>
}

function RoundScore({ score, total, correct, bestStreak, pct, feedback, theme, revision, assisted }) {
  const marks = feedback.length === total && total > 0
  return <section className="round-score" aria-label="Round summary">
    <div className="round-numbers">
      <div><b className="big-score">{score}</b>Points</div>
      <div><b>{pct}%</b>Accuracy</div>
      <div><b>{bestStreak}</b>Best streak</div>
    </div>
    <div className="round-tally">
      <strong><ThemeMark theme={theme} /> This round</strong>
      <span>{correct}/{total} correct{correct !== total && <> · {total - correct} to revisit</>}</span>
    </div>
    {marks && <ol className="round-strip" aria-label="Results in question order"
      style={{ '--result-cols': Math.min(total, 12) }}>
      {feedback.map((entry, i) =>
        <li key={i} data-result={entry.is_correct ? 'right' : 'missed'}
          aria-label={`Question ${i + 1}, ${entry.is_correct ? 'correct' : 'missed'}`}>
          {entry.is_correct ? <Icon name="check" /> : i + 1}
        </li>)}
    </ol>}
    {revision.length > 0 && <MistakeRevision items={revision} assisted={assisted} />}
  </section>
}


function renderSummary({
  result, cfg, nav, user, isGuest, still, fromStorage = false, revisionItems = [],
  showShareCard, setShowShareCard, shareToast, setShareToast,
}) {
  // Offline results are device-local: never award badges/XP or imply that a
  // server leaderboard was updated.
  const theme = accountTheme(user)
  const offline = result.offline === true
  const duelCode = !offline && result.challenge?.code
  // KwizCoins are server-awarded on submit; offline results never carry a
  // rewards block and must never imply coins were earned.
  const coinsEarned = offline ? 0 : earnedCoins(result.rewards)
  const missionEarned = offline ? 0 : missionCoins(result.rewards)
  const totalCoinsEarned = offline ? 0 : totalEarnedCoins(result.rewards)
  const coinBalance = walletBalance(result.rewards)

  const { total, correct, accuracy, score, streak, feedback } = result
  // `streak` on a normal submit is the DAY streak; the in-quiz best streak now
  // comes back separately as `best_streak` (server-computed). Challenge-mode
  // client results set streak = client-tracked best streak, hence the fallback.
  const bestStreak = bestAnswerStreak(result)
  const dayStreak = result.daily_streak ?? 0
  const pct = Math.round(accuracy * 100)
  const mistakes = feedback.filter((f) => !f.is_correct)
  const revisionMistakes = eligibleRevisionItems({ result, cfg, revisionItems, fromStorage })
  const perfectRunGoal = cfg?.perfect_run === true
    && !offline && !cfg.offline && !duelCode && !cfg.daily && !result.unofficial
  const shortPractice = perfectRunGoal && total < PERFECT_RUN_TARGET
  const replayListening = cfg?.listening && supportsListening(cfg) && !offline && !duelCode && !result.unofficial
  const replayReading = cfg?.reading_passages && supportsReading(cfg) && !offline && !duelCode && !result.unofficial
  const replayCalculations = cfg?.calculations && supportsCalculations(cfg) && !offline && !duelCode && !result.unofficial
  const replayParams = perfectRunGoal ? perfectRunParams(cfg)
    : replayListening ? listeningParams(cfg).toString()
    : replayCalculations ? calculationParams(cfg).toString()
    : replayReading ? readingParams(cfg).toString() : null
  const perfectRunSuccess = perfectRunGoal
    && total >= PERFECT_RUN_TARGET
    && correct === total
    && mistakes.length === 0
  const perfectScore = perfectRunGoal ? perfectRunSuccess : pct === 100 && total >= 5
  const celebrate = pct >= 50
  const highScore = pct >= 80
  let headline = perfectScore ? 'PERFECT SCORE!' : highScore ? 'Brilliant!' : pct >= 50 ? 'Good effort!' : 'Keep practising!'
  if (perfectRunSuccess) headline = 'Perfect Run complete!'
  if (shortPractice) headline = correct === total ? 'Perfect practice score!' : 'Practice complete!'
  const isSHS = typeof cfg?.class_level === 'string' && ['S1', 'S2', 'S3'].includes(cfg?.class_level)

  const flash = (msg) => {
    setShareToast(msg)
    setTimeout(() => setShareToast(null), 2200)
  }

  async function shareText(native) {
    const text = buildShareText(result, cfg, user)
    if (native && navigator.share) {
      try {
        await navigator.share({ title: 'KwizBox Result', text })
        flash('Shared!')
        playSound('confirm')
        return
      } catch (error) {
        if (error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      flash('Copied to clipboard!')
      playSound('confirm')
    } catch {
      flash('Copy failed')
      playSound('error')
    }
  }

  return (
    <motion.div className={`screen summary${duelCode ? ' duel-summary' : ''}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>

      {perfectScore && !still && <Confetti theme={theme} />}

      <header className="summary-top">
        <Campus compact />
        <motion.div className="mascot-frame"
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.18, type: 'spring', stiffness: 200, damping: 14 }}
        >
          <Mascot
            type={isSHS ? 'shs' : 'youth'}
            state={celebrate ? 'celebrate' : 'encourage'}
            size={130}
            gender={user?.avatar?.gender}
            classLevel={cfg?.class_level}
            avatar={user?.avatar}
          />
        </motion.div>
        <div className="result-title">
          <motion.div className={`trophy trophy-${perfectScore ? 'gold' : highScore ? 'gold' : pct >= 50 ? 'green' : 'muted'}`}
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: perfectScore ? 300 : 220, damping: 12, delay: 0.05 }}
          >
            {highScore ? <ThemeTrophy theme={theme} /> : <Icon name={pct >= 50 ? 'star' : 'plant'} />}
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className={`summary-heading ${perfectScore ? 'gold' : highScore ? 'gold' : pct >= 50 ? 'green' : ''}`}
          >
            {headline}
          </motion.h2>

          {!perfectRunGoal && pct >= 50 && (
            <motion.div className="summary-sub"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 240, damping: 14 }}
            >
              {perfectScore ? 'Every answer correct — you are on fire!'
                : highScore ? `So close to perfect! ${correct}/${total} right.`
                : `You got ${correct} right out of ${total}. Keep going!`
              }
            </motion.div>
          )}
        </div>
      </header>

      {offline && (
        <p className="offline-practice-banner summary-offline-banner" role="status">
          <Icon name="offline" /> Offline practice result · saved on this device only. XP, badges and leaderboards were not updated.
          {result.offline_config?.subject && (
            <> Pack: {classLabel(result.offline_config?.class_level)} · {subjectLabel(result.offline_config.subject, result.offline_config.class_level)}
              {result.offline_config.topic ? ` · ${result.offline_config.topic}` : ''}.</>
          )}
        </p>
      )}

      {perfectRunGoal && (
        <div className={`perfect-run-result${perfectRunSuccess ? ' success' : ''}`} role="status">
          {perfectRunSuccess ? (
            <p><Icon name="gem" /> <strong>{correct}/{total} correct!</strong> You got every question right. Brilliant work!</p>
          ) : shortPractice ? (
            <p>
              <strong>{correct}/{total} correct in practice.</strong> A Perfect Run needs all {PERFECT_RUN_TARGET} questions.
              {' '}Try a wider selection for a full round.
            </p>
          ) : (
            <p>
              <strong>{correct}/{total} correct.</strong>{' '}
              {revisionMistakes.length
                ? 'Practice the questions you missed below, then try for 12 out of 12.'
                : 'Try again for 12 out of 12.'}
            </p>
          )}
        </div>
      )}

      {/* MAIN GRID: score and stats on left, review on right (stacked on mobile) */}
      <div className="summary-grid">
        {/* LEFT COLUMN */}
        <div className="summary-left">
          <RoundScore score={score} total={total} correct={correct} bestStreak={bestStreak} pct={pct}
            feedback={feedback} theme={theme} revision={revisionMistakes} assisted={cfg?.transcript_assist} />
          {(cfg?.daily || result.daily_streak > 0 || duelCode || result.unofficial) && (
            <div className="round-context">
              {cfg?.daily && (
                <motion.span
                  className="daily-badge"
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.35, type: 'spring', stiffness: 300, damping: 14 }}
                >
                  <Icon name="sun" /> Daily Challenge
                </motion.span>
              )}
              {result?.daily_streak > 0 && (
                <motion.span
                  className="daily-badge"
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.42, type: 'spring', stiffness: 300, damping: 14 }}
                >
                  <Icon name="flame" /> {result.daily_streak}-day streak
                </motion.span>
              )}
              {result?.challenge?.code && (
                <motion.span
                  className="daily-badge"
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.4, type: 'spring', stiffness: 300, damping: 14 }}
                >
                  <Icon name="duel" /> Challenge {result.challenge.code}
                </motion.span>
              )}
              {result?.unofficial && (
                <motion.span
                  className="unofficial-note"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.45 }}
                >
                  <Icon name="alert" /> Unofficial result — {result.unofficial_reason || 'not saved to the challenge leaderboard'}. <button className="linklike" onClick={() => nav('/challenge')}>Challenge hub</button>
                </motion.span>
              )}
            </div>
          )}

          {totalCoinsEarned > 0 && (
            <p className="reward-coins" role="status">
              <Icon name="coin" /> +{coinsLabel(totalCoinsEarned)} earned
              {coinsEarned > 0 && missionEarned > 0
                ? ` (${coinsLabel(coinsEarned)} + mission ${coinsLabel(missionEarned)})`
                : ''}
              {coinBalance != null ? ` · Balance: ${coinsLabel(coinBalance)}` : ''}
            </p>
          )}
          {missionEarned > 0 && (
            <p className="reward-mission" role="status">
              <Icon name="target" /> Mission complete! +{coinsLabel(missionEarned)}
            </p>
          )}

          {duelCode && <DuelLeaderboard key={duelCode} code={duelCode} />}
          {duelCode && <DuelChat code={duelCode} stage="results" />}

          {/* Keep the next game, standings and sharing actions together. */}
          <div className={`summary-actions${revisionMistakes.length && result.session_id > 0 && user ? ' round-follow-up' : ''}`}>
            <motion.button
              className={`btn action-btn action-btn-wide${revisionMistakes.length ? '' : ' primary'}`}
              onClick={() => {
                if (replayParams) {
                  nav(`/quiz?${replayParams}`, { state: { replayPerfectRun: perfectRunGoal } })
                } else if (offline) {
                  nav(result.offline_pack_id
                    ? `/quiz?offline=true&pack=${encodeURIComponent(result.offline_pack_id)}`
                    : '/quiz?offline=true')
                } else {
                  nav('/play')
                }
              }}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45, type: 'spring', stiffness: 250, damping: 14 }}
            >
              <span className="action-icon" aria-hidden="true"><Icon name="refresh" /></span>{' '}
              {perfectRunGoal ? 'Try Perfect Run Again' : offline ? 'Practice again' : 'Play Again'}
            </motion.button>
            {user && !offline && !duelCode && !result.unofficial && result.session_id > 0 && (
              <button className="btn action-btn action-btn-wide round-notebook"
                aria-label={mistakes.length ? 'Open Mistake Notebook' : undefined}
                onClick={() => nav('/learning?' + new URLSearchParams({
                  class_level: cfg?.class_level || user.class_level, view: mistakes.length ? 'notebook' : 'today',
                }))}>
                {mistakes.length ? 'Mistake Notebook' : 'My Learning'}
              </button>
            )}

            {replayParams && (
              <button
                type="button"
                className="btn action-btn action-btn-wide"
                onClick={() => nav(`/choose-quiz?${replayParams}`)}
              >
                Change selection
              </button>
            )}

            {!offline && (
              <motion.button
                className="btn action-btn"
                onClick={() => nav(duelCode ? '/challenge' : '/leaderboard')}
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55, type: 'spring', stiffness: 250, damping: 14 }}
              >
                <span className="action-icon" aria-hidden="true"><Icon name="gold" /></span>
                {duelCode ? 'Duel room' : 'Leaderboard'}
              </motion.button>
            )}

            <AnimatePresence>
              {showShareCard && (
                <ShareCard
                  result={result}
                  cfg={cfg}
                  user={user}
                  onClose={() => setShowShareCard(false)}
                  onToast={flash}
                  onCopy={() => shareText(false)}
                  onShare={() => shareText(true)}
                />
              )}
            </AnimatePresence>
            <motion.button
              className="btn action-btn share-btn" data-sound="open"
              onClick={() => setShowShareCard(true)}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.62, type: "spring", stiffness: 250, damping: 14 }}
            >
              <span className="action-icon"><Icon name="share" /></span>
              Share Result
            </motion.button>
            <AnimatePresence>
              {shareToast && (
                <motion.div
                  className="share-toast"
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  {shareToast}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Guest nudge — only when signed-in guest */}
          {user && isGuest && (
            <motion.div className="guest-nudge"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <p className="gn-title"><Icon name="controller" /> Nice game! Create a free account for your next quiz.</p>
              <p className="gn-sub">Save future progress and join the leaderboard. Scores from this guest session will not transfer.</p>
              <div className="row">
                <button className="btn primary" onClick={() => nav('/', { state: { openTab: 'signup' } })}>
                  Create account & continue
                </button>
                <button className="btn" onClick={() => nav('/play')}>Play as guest again</button>
              </div>
            </motion.div>
          )}
        </div>

        <RoundReview feedback={feedback} canRevise={revisionMistakes.length > 0} />
      </div>
    </motion.div>
  )
}

export default function Summary() {
  const still = useStillMascots()
  const { state } = useLocation()
  const nav = useNavigate()
  const { user, isGuest } = useAuth()
  const result = state?.result
  const cfg = state?.cfg
  // Browser history survives reloads. Only offer local practice in the
  // same document that submitted the round, including after SPA navigation.
  const revisionItems = state?.revisionTimeOrigin === performance.timeOrigin
    ? state?.revisionItems ?? []
    : []

  const [showShareCard, setShowShareCard] = useState(false)
  const [shareToast, setShareToast] = useState(null)

  // Refresh/direct-navigation fallback: read the cached result once, during the
  // first render. The old code called setTriedStorage() while rendering and then
  // returned the summary — React discards that tree on the render-phase update
  // and re-renders into the "No results" branch, so the fallback never worked.
  const [stored] = useState(() => {
    try {
      const savedResult = JSON.parse(localStorage.getItem('kwizbox_last_result') || 'null')
      const savedCfg = JSON.parse(localStorage.getItem('kwizbox_last_cfg') || 'null')
      return savedResult ? { result: savedResult, cfg: savedCfg } : null
    } catch (_) {
      return null
    }
  })
  const effectiveResult = result || stored?.result
  const effectiveCfg = cfg ?? stored?.cfg

  // History and the refresh cache may outlive a sign-out. Old unowned
  // results may be viewed without rewards, but cannot issue badges.
  const displayResult = useMemo(() => {
    if (!effectiveResult) return null
    if (effectiveResult._owner_id != null) {
      return String(user?.id) === String(effectiveResult._owner_id) ? effectiveResult : null
    }
    return effectiveResult.rewards ? { ...effectiveResult, rewards: undefined } : effectiveResult
  }, [effectiveResult, user?.id])

  const announcedResult = useRef(null)
  const soundedResult = useRef(null)
  const freshAudio = Boolean(result && state?.audioTimeOrigin === performance.timeOrigin && state?.audioEventId)
  useEffect(() => {
    if (!result || !displayResult || displayResult._owner_id == null || !user || isGuest
        || displayResult.offline || displayResult.unofficial || announcedResult.current === result) return
    if (window.__lastQuizUserId !== user.id) delete window.__lastQuizBadgeIds
    window.__lastQuizResult = displayResult
    window.__lastQuizCfg = cfg
    window.__lastQuizUserId = user.id
    // Use only the server's awards for rewards-enabled learners. Never
    // copy them to the legacy badge cache or award them again on refresh.
    const serverMode = Boolean(displayResult.rewards) || serverBadgeIds(user.progress?.rewards) !== null
    let awards
    if (serverMode) {
      announcedResult.current = result
      const ids = displayResult.rewards?.new_badges
      awards = Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
    } else {
      const legacy = evaluateBadges(displayResult, cfg, loadBadges(user.id), user.progress)
      saveBadges(legacy.newBadges, user.id)
      awards = legacy.newlyAwarded
    }
    if (awards.length) {
      window.__lastQuizBadgeIds = [...(window.__lastQuizBadgeIds || []), ...awards]
      if (freshAudio && soundedResult.current !== result) {
        soundedResult.current = result
        playSound('badge', { key: state.audioEventId })
      }
    }
  }, [result, displayResult, cfg, user?.id, user?.progress, isGuest, freshAudio, state?.audioEventId])

  useEffect(() => {
    if (!freshAudio || !displayResult || soundedResult.current === result) return
    soundedResult.current = result
    const { correct, total, unofficial } = displayResult
    const perfect = !unofficial && total >= (effectiveCfg?.perfect_run ? PERFECT_RUN_TARGET : 5)
      && correct === total
    // Guests and downloaded practice receive completion feedback too, without
    // implying that an offline result earned server badges, coins or a win.
    const mission = !displayResult.offline && missionCoins(displayResult.rewards) > 0
    const cue = unofficial ? 'error' : perfect ? 'perfect' : mission ? 'mission' : 'complete'
    playSound(cue, { key: state.audioEventId })
  }, [freshAudio, displayResult, result, effectiveCfg?.perfect_run, state?.audioEventId])

  if (!displayResult) {
    return (
      <div className="screen center">
        <p>No results to show.</p>
        <button className="btn primary" onClick={() => nav('/play')}>Play again</button>
      </div>
    )
  }

  return renderSummary({
    result: displayResult,
    cfg: effectiveCfg,
    nav, user, isGuest, still,
    fromStorage: !result,
    revisionItems: result ? revisionItems : [],
    showShareCard, setShowShareCard, shareToast, setShareToast,
  })
}

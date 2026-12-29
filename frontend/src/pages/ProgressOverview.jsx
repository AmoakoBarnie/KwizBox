import { subjectLabel } from '../subjects.js'
import { useNavigate } from 'react-router-dom'
import { Icon, LeagueIcon, LevelIcon } from '../components/Icon.jsx'
import { StatArt } from '../components/ProgressArt.jsx'
import { ThemeMark } from '../components/ThemeArt.jsx'
import { classLabel } from '../classLevels.js'
import { accountTheme, personalRecordsOf, rankEntryForSubject } from '../rewards.js'

const percent = value => Math.round((value ?? 0) * 100)

function Stat({ value, label, icon }) {
  return (
    <div className="stat-card">
      {icon && <span className="stat-card-icon"><StatArt name={icon} /></span>}
      <b className="stat-card-value" data-long={String(value).length > 5 || undefined}>{value ?? 0}</b>
      <span className="stat-card-label">{label}</span>
    </div>
  )
}

function Level({ xp, league, theme }) {
  const progress = percent(xp?.progress)
  return (
    <>
      <div className="section-header">
        <h2 className="section-title">
          {xp ? <><LevelIcon level={xp.level} /> Level {xp.level} · {xp.name}</> : <><Icon name="chart" /> Your stats</>}
        </h2>
        {league && <span className="league-chip"><LeagueIcon league={league.name} /> {league.name} league</span>}
      </div>
      {xp && <div className="xp-bar-wrap">
        <div className="xp-track" style={{ '--level-progress': progress + '%' }}>
          <div className="xp-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}
            aria-label={`Level ${xp.level} progress`}>
            <div className="xp-bar-fill" />
          </div>
          <span className="xp-marker"><ThemeMark theme={theme} /></span>
        </div>
        <div className="xp-bar-label">
          {xp.next_threshold != null
            ? <><span>{xp.points} / {xp.next_threshold} pts</span><strong>{xp.points_to_next ?? xp.next_threshold - xp.points} to Level {xp.level + 1}</strong></>
            : <strong>{xp.points} pts · Max level!</strong>}
        </div>
      </div>}
      {league && <div className="league-sub">
        {league.weekly_points} pts this week · {league.next_name
          ? `${league.points_to_next} more to ${league.next_name}`
          : 'Top league!'}
      </div>}
    </>
  )
}

function Subjects({ subjects, rewards }) {
  return (
    <section className="subjects progress-subjects">
      <h2 className="section-title"><Icon name="books" /> Accuracy by subject</h2>
      {subjects.length === 0 && <p className="hint">Finish a quiz to see your subject scores here.</p>}
      {subjects.map(s => {
        const entry = rankEntryForSubject(rewards, s.class_level, s.subject)
        const next = entry?.next_rank
        const score = percent(s.accuracy)
        const showDetails = s.topics?.length > 0 || next
        const row = (
          <span className="progress-subject-line">
            <b>{subjectLabel(s.subject, s.class_level)}</b><strong>{score}%</strong>
            <span className="subject-meter"><span style={{ width: score + '%' }} /></span>
            <span className="section-hint">{classLabel(s.class_level)} · {s.questions_answered} {s.questions_answered === 1 ? 'question' : 'questions'}</span>
            {entry?.rank && <span className="rank-chip"><Icon name="chart" /> {entry.rank}</span>}
          </span>
        )
        const key = s.class_level + s.subject
        if (!showDetails) return <div key={key} className="progress-subject">{row}</div>
        return (
          <details key={key} className="progress-subject">
            <summary>{row}</summary>
            {next && <p className="hint">
              {entry.rank ? 'Next rank' : 'First rank'} · {next.name} needs {next.min_distinct_correct} different questions correct out of {entry.pool_size},
              {' '}{next.min_distinct_seen} seen, {next.min_adjusted_accuracy_percent}% adjusted accuracy and {next.min_mastered_topics} mastered topics.
            </p>}
            <div className="topics">
              {s.topics?.map(t => (
                <span key={t.topic} className={t.mastered ? 'topic-chip mastered' : 'topic-chip'}>
                  {t.topic} {t.mastered ? <Icon name="gold" label="Mastered" /> : `· ${percent(t.accuracy)}%`}
                </span>
              ))}
            </div>
          </details>
        )
      })}
    </section>
  )
}

function Activity({ activity }) {
  // The server groups completed sessions by UTC date, including zero-point days.
  const days = new Map(activity.map(row => [row.day, row.score]))
  const today = Date.now()
  const cells = Array.from({ length: 56 }, (_, i) => {
    const day = new Date(today - (55 - i) * 86400000).toISOString().slice(0, 10)
    const score = days.get(day)
    return { day, score, level: score == null ? 0 : score < 40 ? 1 : score < 100 ? 2 : 3 }
  })
  const active = cells.filter(cell => cell.level > 0).length
  return (
    <section className="subjects progress-activity">
      <div className="section-header">
        <h2 className="section-title"><Icon name="calendar" /> Activity</h2>
        <span className="section-hint">Last 8 weeks</span>
      </div>
      <div className="heat-grid" role="img" aria-label={`Played on ${active} of the last 56 days`}>
        {cells.map(({ day, score, level }) => (
          <span key={day} className={`heat-cell h${level}`} title={score == null ? day : `${day} · ${score} pts`} />
        ))}
      </div>
      <div className="activity-key">
        <strong>{active} {active === 1 ? 'day' : 'days'} played</strong>
        <span>Fewer pts</span>
        {[1, 2, 3].map(level => <span key={level} className={`heat-cell h${level}`} />)}
        <span>More pts</span>
      </div>
    </section>
  )
}

function Records({ records }) {
  return (
    <section className="subjects progress-records">
      <h2 className="section-title"><Icon name="trophy" /> Personal bests</h2>
      <dl>
        <div><dt>Best score</dt><dd>{records.best_score} pts</dd></div>
        <div><dt>Best accuracy</dt><dd>{records.best_accuracy_percent == null
          ? `Needs a ${records.comparable_min_questions}+ question quiz` : `${records.best_accuracy_percent}%`}</dd></div>
        <div><dt>Perfect runs</dt><dd>{records.perfect_runs}</dd></div>
        <div><dt>Longest quiz streak</dt><dd>{records.longest_quiz_streak}</dd></div>
        <div><dt>Best day</dt><dd>{records.best_day_score} pts</dd></div>
      </dl>
    </section>
  )
}

export default function ProgressOverview({ user }) {
  const nav = useNavigate()
  const p = user.progress
  const overall = p?.overall
  const records = personalRecordsOf(p?.rewards)
  return (
    <div className="progress-overview">
      <div className="progress-highlights">
        <Stat label="Total points" value={overall?.lifetime_score ?? user.lifetime_score} icon="star" />
        <Stat label="Accuracy" value={percent(overall?.accuracy) + '%'} icon="target" />
        <Stat label="Day streak" value={overall?.current_streak ?? user.current_streak} icon="flame" />
      </div>
      <div className="progress-columns">
        <div className="progress-stack">
          <section className="subjects progress-level">
            <Level xp={p?.xp} league={p?.league} theme={accountTheme(user)} />
            <div className="progress-breakdown">
              <Stat label="Questions done" value={overall?.questions_answered ?? user.total_questions} />
              <Stat label="Correct answers" value={overall?.correct ?? user.total_correct} />
              <Stat label="Topics mastered" value={p?.topics_mastered} />
              <Stat label="Best day streak" value={overall?.longest_streak ?? user.longest_streak} />
            </div>
          </section>
          <div className="row progress-actions">
            <button className="btn primary" onClick={() => nav('/learning')}><Icon name="books" /> My Learning</button>
            <button className="btn" onClick={() => nav('/play')}><Icon name="play" /> Play</button>
          </div>
          {p?.activity?.length > 0 && <Activity activity={p.activity} />}
        </div>
        <div className="progress-stack">
          <Subjects subjects={p?.subjects || []} rewards={p?.rewards} />
          {records?.sessions_completed > 0 && <Records records={records} />}
        </div>
      </div>
    </div>
  )
}

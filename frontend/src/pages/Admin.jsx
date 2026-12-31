import QuestionInbox from '../components/QuestionInbox.jsx'
import { BrandIcon } from '../components/Wordmark.jsx'
import CampusHeader from '../components/CampusHeader.jsx'
import { editorPaths, subjectLabel } from '../subjects.js'
import { Icon } from '../components/Icon.jsx'
import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { isInteractive, isPair, validPairColumns, validSelection } from '../interactiveAnswers.js'
import { api, mediaUrl } from '../api.js'

const ADMIN_TOKEN = 'ghana_admin_token'
const ADMIN_INFO = 'ghana_admin_info'

function Stat({ label, value }) {
  return (
    <motion.div className="stat-card"
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </motion.div>
  )
}

export default function Admin() {
  const nav = useNavigate()
  const [token, setToken] = useState(localStorage.getItem(ADMIN_TOKEN) || '')
  const [me, setMe] = useState(null)
  const [tab, setTab] = useState('dashboard')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const perms = me ? new Set(me.permissions) : new Set()

  const doLogin = async (username, password) => {
    setErr(''); setBusy(true)
    try {
      const r = await api.admin.login({ username, password })
      const info = await api.admin.me(r.access_token)
      localStorage.setItem(ADMIN_TOKEN, r.access_token)
      localStorage.setItem(ADMIN_INFO, JSON.stringify({ username: r.username, role: r.role, full_name: r.full_name }))
      setToken(r.access_token)
      setTab(info.permissions.includes('users') ? 'dashboard' : 'reports')
      setMe(info)
    } catch (e) { setErr(e.message || 'Login failed') }
    finally { setBusy(false) }
  }

  const logout = () => {
    localStorage.removeItem(ADMIN_TOKEN); localStorage.removeItem(ADMIN_INFO)
    setToken(''); setMe(null)
  }

  useEffect(() => {
    if (token && !me) {
      api.admin.me(token).then(info => {
        setTab(info.permissions.includes('users') ? 'dashboard' : 'reports')
        setMe(info)
      }).catch(() => { logout() })
    }
  }, [token])

  if (!token || !me) {
    return <AdminLogin onHome={() => nav('/')} onLogin={doLogin} err={err} busy={busy} />
  }

  return (
    <div className="screen admin">
      <button className="back" onClick={() => nav('/')}>‹ Home</button>
      <div className="admin-nav">
        <div className="admin-brand"><BrandIcon size={28} /> KwizBox Admin <span className="role-badge">{me.role}</span></div>
        <nav className="admin-tabs" aria-label="Admin sections">
          {perms.has('users') && <button aria-pressed={tab==='dashboard'} className={tab==='dashboard'?'tab active':'tab'} onClick={()=>setTab('dashboard')}>Dashboard</button>}
          {perms.has('users') && <button aria-pressed={tab==='users'} className={tab==='users'?'tab active':'tab'} onClick={()=>setTab('users')}>Users</button>}
          {perms.has('questions') && <button aria-pressed={tab==='questions'} className={tab==='questions'?'tab active':'tab'} onClick={()=>setTab('questions')}>Questions</button>}
          {perms.has('questions') && <button aria-pressed={tab==='reports'} className={tab==='reports'?'tab active':'tab'} onClick={()=>setTab('reports')}>Question reports</button>}
          {perms.has('schools') && <button aria-pressed={tab==='schools'} className={tab==='schools'?'tab active':'tab'} onClick={()=>setTab('schools')}>School Codes</button>}
          {perms.has('leaderboard') && <button aria-pressed={tab==='leaderboard'} className={tab==='leaderboard'?'tab active':'tab'} onClick={()=>setTab('leaderboard')}>Leaderboards</button>}
          {perms.has('monitor') && <button aria-pressed={tab==='monitor'} className={tab==='monitor'?'tab active':'tab'} onClick={()=>setTab('monitor')}>Live / Monitor</button>}
          {perms.has('settings') && <button aria-pressed={tab==='settings'} className={tab==='settings'?'tab active':'tab'} onClick={()=>setTab('settings')}>Settings</button>}
          {perms.has('audit') && <button aria-pressed={tab==='audit'} className={tab==='audit'?'tab active':'tab'} onClick={()=>setTab('audit')}>Audit Log</button>}
          {perms.has('settings') && <button aria-pressed={tab==='admins'} className={tab==='admins'?'tab active':'tab'} onClick={()=>setTab('admins')}>Admins</button>}
        </nav>
        <button className="btn ghost" onClick={logout}>Logout</button>
      </div>
      <div className="admin-body">
        <motion.div key={tab}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
          {tab === 'dashboard' && <Dashboard token={token} perms={perms} />}
          {tab === 'users' && <Users token={token} />}
          {tab === 'questions' && <Questions token={token} />}
          {tab === 'reports' && perms.has('questions') && <QuestionInbox token={token} />}
          {tab === 'schools' && <SchoolCodes token={token} />}
          {tab === 'leaderboard' && <Leaderboards token={token} />}
          {tab === 'monitor' && <Monitor token={token} />}
          {tab === 'settings' && <Settings token={token} />}
          {tab === 'audit' && <Audit token={token} />}
          {tab === 'admins' && <Admins token={token} />}
        </motion.div>
      </div>
    </div>
  )
}

function AdminLogin({ onHome, onLogin, err, busy }) {
  const [u, setU] = useState(''); const [p, setP] = useState('')
  const [localErr, setLocalErr] = useState('')
  const handleSubmit = (e) => {
    e.preventDefault()
    setLocalErr('')
    onLogin(u, p)
  }
  return (
    <form className="screen admin-login" onSubmit={handleSubmit}>
      <button type="button" className="back" onClick={onHome}>‹ Home</button>
      <CampusHeader title="Admin Login" icon="kwizbox" />
      {(localErr || err) && <p className="err">{(localErr || err)}</p>}
      <input aria-label="Username" placeholder="Username" value={u} onChange={e=>{setU(e.target.value); setLocalErr('')}} autoFocus />
      <input type="password" aria-label="Password" placeholder="Password" value={p} onChange={e=>setP(e.target.value)} />
      <button type="submit" className="btn primary big" disabled={busy}>Login</button>
      <p className="hint">Authorized staff only. Use a separate browser profile from learners. Activity is logged and audited.</p>
    </form>
  )
}

function Dashboard({ token }) {
  const [d, setD] = useState(null)
  useEffect(()=>{ api.admin.dashboard(token).then(setD).catch(()=>{}) }, [token])
  if (!d) return <div className="spinner" />
  return (
    <div>
      <h2>Dashboard</h2>
      <div className="stat-grid">
        <Stat label="Registered Users" value={d.registered_users} />
        <Stat label="Active (24h)" value={d.active_players} />
        <Stat label="Online Now" value={d.online_players} />
        <Stat label="Total Questions" value={d.total_questions} />
        <Stat label="Active Questions" value={d.active_questions} />
        <Stat label="Schools" value={d.schools} />
        <Stat label="Games Played" value={d.games_played} />
        <Stat label="Avg Accuracy" value={(d.avg_accuracy*100).toFixed(1)+'%'} />
      </div>
      <h3>Recent Activity</h3>
      <ul className="activity">
        {d.recent_activity.map((a,i)=>(<li key={i}><span className="t">{a.time?.slice(11,19)}</span> {a.text}</li>))}
      </ul>
    </div>
  )
}

function Users({ token }) {
  const [reports, setReports] = useState([])
  useEffect(() => {
    let current = true
    api.admin.chatReports(token).then(rows => { if (current) setReports(rows) })
      .catch(() => { if (current) setReports(null) })
    return () => { current = false }
  }, [token])
  const [list, setList] = useState([])
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState(null)
  const [msg, setMsg] = useState('')
  useEffect(()=>{ load() }, [search])
  const load = () => api.admin.users(search?{search}:{}, token).then(setList).catch(()=>{})
  const open = (id) => api.admin.userDetail(id, token).then(setDetail)
    .catch(() => setMsg('Could not open this account.'))
  const toggle = async (u) => {
    await api.admin.setUserStatus(u.id, { is_active: u.account_status==='disabled' }, token)
    setMsg(`User ${u.account_status==='disabled'?'activated':'disabled'}`); load()
    if (detail) open(u.id)
  }
  return (
    <div>
      {reports === null && <p role="alert">Could not load duel reports.</p>}
      {reports?.length > 0 && <details>
        <summary>Duel chat reports ({reports.length} players)</summary>
        <p>Review each account before taking action. Each reporting player counts once.</p>
        {reports.map(row => <p key={row.player}>
          {row.guest ? <span>Guest #{row.player}</span> :
            <button className="btn small" onClick={() => open(row.player)}>Review player #{row.player}</button>}
          {' · '}{row.reports} reported · {new Date(row.latest * 1000).toLocaleDateString()}
        </p>)}
      </details>}
      <input placeholder="Search username…" value={search} onChange={e=>setSearch(e.target.value)} />
      {msg && <p className="hint">{msg}</p>}
      <table className="grid-table">
        <thead><tr><th>#</th><th>Username</th><th>Class</th><th>School</th><th>Score</th><th>Acc</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {list.map(u=>(
            <tr key={u.id}>
              <td>{u.id}</td><td>{u.nickname}{u.is_online && <Icon name="online" label="Online" />}</td><td>{u.class_level}</td>
              <td>{u.school_code||'-'}</td><td>{u.lifetime_score}</td><td>{(u.accuracy*100).toFixed(0)}%</td>
              <td><span className={u.account_status==='disabled'?'badge off':'badge on'}>{u.account_status}</span></td>
              <td><button className="btn small" onClick={()=>open(u.id)}>View</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {detail && (
        <div className="modal">
          <h3>{detail.nickname}</h3>
          <p>School: {detail.school||'-'} · Code: {detail.school_code||'-'} · Registered: {detail.created_at?.slice(0,10)}</p>
          <p>Last active: {detail.last_played?.slice(0,10)||'never'}</p>
          <h4>Game Statistics</h4>
          <p>Games: {detail.games_played} · Questions: {detail.total_questions} · Correct: {detail.total_correct} · Wrong: {(detail.total_questions||0)-(detail.total_correct||0)}</p>
          <p>Accuracy: {(detail.accuracy*100).toFixed(1)}% · Score: {detail.lifetime_score} · Rank by score</p>
          <p>Streak: {detail.current_streak} (best {detail.longest_streak}) · Status: {detail.account_status}</p>
          <h4>Game History</h4>
          <table className="grid-table">
            <thead><tr><th>Date</th><th>Score</th><th>Q</th><th>Correct</th><th>Subject</th><th>Result</th></tr></thead>
            <tbody>{detail.games.map(g=>(
              <tr key={g.id}><td>{g.date?.slice(0,10)}</td><td>{g.score}</td><td>{g.total}</td><td>{g.correct}</td><td>{g.subject}</td><td>{g.status}</td></tr>
            ))}</tbody>
          </table>
          <button className="btn primary" onClick={()=>toggle(detail)}>{detail.account_status==='disabled'?'Activate':'Disable'} account</button>
          <button className="btn ghost" onClick={()=>setDetail(null)}>Close</button>
        </div>
      )}
    </div>
  )
}

function Questions({ token }) {
  const [manifest, setManifest] = useState(null)
  const [catalogueError, setCatalogueError] = useState(false)
  useEffect(() => {
    let active = true
    api.curriculum.manifest().then(value => { if (active) setManifest(value) })
      .catch(() => { if (active) setCatalogueError(true) })
    return () => { active = false }
  }, [])
  const [list, setList] = useState([])
  const [search, setSearch] = useState('')
  const [f, setF] = useState({})
  const [editing, setEditing] = useState(null)
  const [msg, setMsg] = useState('')
  const load = () => { const p={limit:100}; if(search)p.search=search; Object.assign(p,f); api.admin.questions(p,token).then(setList).catch(()=>{}) }
  useEffect(()=>{ load() }, [search, f])
  const save = async (q) => {
    if (q.id) await api.admin.updateQuestion(q.id, q, token); else await api.admin.createQuestion(q, token)
    setMsg('Saved'); setEditing(null); load()
  }
  const del = async (id) => { if (confirm('Delete question?')) { await api.admin.deleteQuestion(id, token); setMsg('Deleted'); load() } }
  const tog = async (q) => { await api.admin.setQuestionActive(q.id, {is_active:!q.is_active}, token); load() }
  return (
    <div>
      {catalogueError && <p role="alert">Curriculum unavailable. Reload before editing question paths.</p>}
      <input placeholder="Search…" value={search} onChange={e=>setSearch(e.target.value)} />
      <select value={f.class_level||''} onChange={e=>setF({...f,class_level:e.target.value||undefined,subject:undefined})}><option value="">All classes</option>{['B4','B5','B6','B7','B8','B9','S1','S2','S3'].map(c=><option key={c}>{c}</option>)}</select>
      <select value={f.subject||''} onChange={e=>setF({...f,subject:e.target.value||undefined})}><option value="">All subjects</option>{Object.keys(editorPaths(manifest, f.class_level)).map(c=><option key={c} value={c}>{subjectLabel(c, f.class_level)}</option>)}</select>
      <select value={f.question_type||''} onChange={e=>setF({...f,question_type:e.target.value||undefined})}><option value="">All types</option><option value="mcq">MCQ</option><option value="true_false">True/False</option><option value="image_mcq">Image MCQ</option>
          <option value="fill_blank">Typed blank</option>
          <option value="blank_choice">Blank with choices</option>
          <option value="picture_id">Picture identification</option>
          <option value="multi_select">Multiple correct answers</option>
          <option value="ordering">Arrange in order</option>
          <option value="matching">Match pairs</option>
          <option value="diagram_label">Label a diagram</option>
          <option value="reading">Reading comprehension</option>
          <option value="listening">Listening</option>
          <option value="dictation">Dictation</option>
          <option value="calculation">Mathematical calculation</option></select>
      <button className="btn primary" onClick={()=>setEditing({class_level:'B4',subject:'Mathematics',topic:'',strand:'',difficulty:'Easy',question:'',options:['','','',''],answer_index:0,explanation:'',question_type:'mcq',image_url:''})}>+ New Question</button>
      {msg && <p className="hint">{msg}</p>}
      <table className="grid-table">
        <thead><tr><th>ID</th><th>Q</th><th>Type</th><th>Subject</th><th>Answered</th><th>Correct%</th><th>Active</th><th></th></tr></thead>
        <tbody>
          {list.map(q=>(
            <tr key={q.id}>
              <td>{q.id}</td><td>{q.question.slice(0,50)}…</td><td>{q.question_type||'mcq'}</td><td>{q.subject}</td>
              <td>{q.times_answered}</td><td>{q.correct_rate!=null?(q.correct_rate*100).toFixed(0)+'%':'-'}</td>
              <td><Icon name={q.is_active ? 'correct' : 'wrong'} label={q.is_active ? 'Active' : 'Inactive'} /></td>
              <td>
                {['reading', 'calculation', 'listening', 'dictation'].includes(q.question_type) ? <small>Reviewed {q.question_type === 'reading' ? 'passage' : q.question_type} · Read only</small>
                  : <button className="btn small" onClick={()=>setEditing(q)}>Edit</button>}
                <button className="btn small" onClick={()=>tog(q)}>{q.is_active?'Off':'On'}</button>
                {!['reading', 'calculation', 'listening', 'dictation'].includes(q.question_type) && <button className="btn small danger" onClick={()=>del(q.id)}>Del</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && <QuestionEditor manifest={manifest} key={editing.id || 'new'} q={editing} onSave={save} onCancel={()=>setEditing(null)} />}
    </div>
  )
}

const diagrams = Array.from({length: 18}, (_, i) =>
  '/media/questions/u3-' + String(i + 1).padStart(2, '0') + '.svg')
  .concat(Array.from({length: 27}, (_, i) => '/media/questions/jhs-' + String(i + 1).padStart(2, '0') + '.svg'))

function readPair(cell) {
  try {
    const row = JSON.parse(cell)
    if (Array.isArray(row) && row.length === 2 && row.every(v => typeof v === 'string')) return row
  } catch { /* Incomplete drafts must be filled in before saving. */ }
  return ['', '']
}

function PairEditor({ rows, diagram, image, indices, set, setOpt, canSave }) {
  function edit(i, column, value) {
    const row = [...rows[i]]
    row[column] = value
    setOpt(i, JSON.stringify(row))
  }
  function choose(i, index) {
    const key = [...indices]
    key[i] = index
    set('answer_index', Number(key.map(n => n + 1).join('')))
  }
  return (
    <fieldset style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <legend>{diagram ? 'Diagram and marker descriptions' : 'Match the two columns'}</legend>
      {diagram && <>
        <label>Reviewed diagram <select value={image || ''} onChange={e => set('image_url', e.target.value)}>
          <option value="">Choose a diagram</option>
          {diagrams.map((url, i) => <option key={url} value={url}>{i < 18 ? 'Diagram ' + (i + 1) : 'JHS diagram ' + (i - 17)}</option>)}
        </select></label>
        {diagrams.includes(image) && <img style={{ display: 'block', maxWidth: '100%' }}
          src={mediaUrl(image)} alt={rows.map(([prompt], i) => (i+1) + '. ' + prompt).join(' ')} />}
        <p>Describe each numbered marker so someone can solve the question without seeing the image.</p>
      </>}
      {rows.map(([left, right], i) => <div key={i}>
        <label>{diagram ? 'Marker' : 'Prompt'} {i+1}
          <input value={left} onChange={e => edit(i, 0, e.target.value)} />
        </label>
        <label>Choice {'ABCD'[i]}
          <input value={right} onChange={e => edit(i, 1, e.target.value)} />
        </label>
      </div>)}
      <h4>Answer preview</h4>
      {rows.map(([prompt], i) => <label key={i} style={{display: 'block'}}>
        {i+1}. {prompt} → <select aria-label={'Answer for ' + (i+1)} style={{maxWidth:'100%'}}
          value={indices[i]} onChange={e => choose(i, Number(e.target.value))}>
          {rows.map(([,choice], j) => <option key={j} value={j}>{'ABCD'[j]}. {choice}</option>)}
        </select>
      </label>)}
      {!canSave && <p>Complete both columns with distinct entries, use each answer once and choose a diagram if needed.</p>}
      <p>Saving a draft does not publish it to the reviewed catalogue.</p>
    </fieldset>
  )
}

function QuestionEditor({ q, manifest, onSave, onCancel }) {
  const [d, setD] = useState(JSON.parse(JSON.stringify({
    question_type: 'mcq', image_url: '', options: ['','','',''], ...q,
  })))
  const set=(k,v)=>setD({...d,[k]:v})
  const paths = editorPaths(manifest, d.class_level)
  const topics = paths[d.subject] || {}
  const details = topics[d.topic] || []
  const pathValid = details.includes(d.sub_topic)
  const setOpt=(i,v)=>{const o=[...d.options];o[i]=v;set('options',o)}
  const [error, setError] = useState('')
  const pair = isPair(d)
  const diagram = d.question_type === 'diagram_label'
  const rows = pair ? d.options.map(readPair) : []
  const setType = question_type => {
    const nextPair = isPair({ question_type })
    const tf = question_type === 'true_false'
    const values = pair ? rows.map(row => row[1]) : [...d.options, '', ''].slice(0, 4)
    const options = tf ? ['True', 'False'] : nextPair
      ? values.map((value, i) => JSON.stringify([rows[i]?.[0] || '', value])) : values
    setD({ ...d, question_type, options, image_url: nextPair || pair ? '' : d.image_url,
      answer_index: nextPair ? (pair ? d.answer_index : 1234) : 0 })
    setError('')
  }
  // Editors choose in plain language. Only the admin API uses the stored integer key.
  const ordering = d.question_type === 'ordering'
  const indices = pair || ordering
    ? (d.answer_index ? String(d.answer_index).split('').map(n => Number(n) - 1) : [])
    : d.options.map((_, i) => i).filter(i => d.answer_index & (1 << i))
  const toggleKey = i => {
    if (!ordering) return set('answer_index', d.answer_index ^ (1 << i))
    const next = indices.includes(i) ? indices.filter(n => n !== i) : [...indices, i]
    set('answer_index', Number(next.map(n => n + 1).join('')))
  }
  const canSave = pair ? validSelection(d, indices) &&
    (!diagram || diagrams.includes(d.image_url)) && validPairColumns({
      prompts: rows.map(row => row[0].replace(/\s+/g, ' ')),
      options: rows.map(row => row[1].replace(/\s+/g, ' ')),
    }) : !isInteractive(d) || (validSelection(d, indices) &&
    d.options.every(o => o.trim()) && new Set(d.options.map(o => o.trim().toLowerCase())).size === 4)
  const save = async () => {
    try { await onSave(d) } catch (err) { setError(err.message || 'Could not save this question.') }
  }
  useEffect(() => {
    document.getElementById('question-editor')?.scrollIntoView({ block: 'start' })
  }, [])
  const isTF = d.question_type === 'true_false'
  const shown = isTF ? (d.options||[]).slice(0,2) : (d.options||['','','',''])
  return (
    <div id="question-editor" className="modal">
      <h3>{d.id?'Edit':'New'} Question</h3>
      <div className="row">
        <label>Type: <select value={d.question_type||'mcq'} onChange={e=>setType(e.target.value)}>
          <option value="mcq">Multiple choice</option>
          <option value="true_false">True / False</option>
          <option value="image_mcq">Image MCQ</option>
          <option value="fill_blank">Typed blank</option>
          <option value="blank_choice">Blank with choices</option>
          <option value="picture_id">Picture identification</option>
          <option value="multi_select">Multiple correct answers</option>
          <option value="ordering">Arrange in order</option>
          <option value="matching">Match pairs</option>
          <option value="diagram_label">Label a diagram</option>
        </select></label>
      </div>
      <input value={d.question} onChange={e=>set('question',e.target.value)} placeholder="Question" />
      {!pair && <input value={d.image_url||''} onChange={e=>set('image_url',e.target.value)} placeholder="Image URL (optional, e.g. /media/questions/lever.svg)" />}
      {d.question_type === 'fill_blank' && <p>Use one ___ blank. Enter the answer and three distinct review choices. Use digits for Mathematics or one English word for other subjects.</p>}
      {pair ? <PairEditor {...{ rows, diagram, indices, set, setOpt, canSave }} image={d.image_url} />
        : shown.map((o,i)=>(<input key={i} value={o} onChange={e=>setOpt(i,e.target.value)} placeholder={isTF ? (i===0?'True':'False') : `Option ${i+1}`} />))}
      {!pair && isInteractive(d) && <fieldset style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <legend>{ordering ? 'Choose all four items in the correct order' : 'Choose two or three correct answers'}</legend>
        {shown.map((option, i) => (
          <button key={i} type="button" className={'btn small ' + (indices.includes(i) ? 'primary' : 'ghost')}
            aria-pressed={indices.includes(i)} onClick={() => toggleKey(i)}
            style={{ display: 'block', whiteSpace: 'normal', textAlign: 'left', maxWidth: '100%', marginBottom: 6 }}>
            {indices.includes(i) && (ordering ? (indices.indexOf(i) + 1) + '. ' : '✓ ')}
            {option || 'Option ' + (i + 1)}
          </button>
        ))}
        <p aria-live="polite">Answer preview — {indices.map(i => shown[i] || 'Option ' + (i + 1)).join(ordering ? ' → ' : ' · ') || 'Choose an option'}</p>
        <button className="btn ghost small" onClick={() => set('answer_index', 0)}>Clear answer</button>
        {!canSave && <p>Enter four distinct options and complete the answer key before saving.</p>}
        <p>Saving a draft does not publish it to the reviewed catalogue.</p>
      </fieldset>}
      <div className="row">
        {!isInteractive(d) && <label>Answer: <select value={d.answer_index} onChange={e=>set('answer_index',+e.target.value)}>{shown.map((_,i)=><option key={i} value={i}>{isTF ? (i===0?'True':'False') : (i+1)}</option>)}</select></label>}
        <label>Class: <select value={d.class_level} onChange={e=>setD({...d,class_level:e.target.value,subject:'',topic:'',strand:'',sub_topic:''})}>{['B4','B5','B6','B7','B8','B9','S1','S2','S3'].map(c=><option key={c}>{c}</option>)}</select></label>
        <label>Subject: <select value={paths[d.subject] ? d.subject : ''} onChange={e=>setD({...d,subject:e.target.value,topic:'',strand:'',sub_topic:''})}><option value="">Select subject</option>{Object.keys(paths).map(c=><option key={c} value={c}>{subjectLabel(c, d.class_level)}</option>)}</select></label>
        <label>Difficulty: <select value={d.difficulty} onChange={e=>set('difficulty',e.target.value)}>{['Easy','Medium','Hard'].map(c=><option key={c}>{c}</option>)}</select></label>
      </div>
      <label>Topic <select value={topics[d.topic] ? d.topic : ''} onChange={e=>setD({...d,topic:e.target.value,strand:e.target.value,sub_topic:''})}>
        <option value="">Select a topic</option>
        {Object.keys(topics).map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>Sub-topic <select value={pathValid ? d.sub_topic : ''} onChange={e=>set('sub_topic',e.target.value)}>
        <option value="">Select a sub-topic</option>
        {details.map(name => <option key={name}>{name}</option>)}
      </select></label>
      {!pathValid && <p>Choose a reviewed class, subject, topic and sub-topic before saving.</p>}
      <input value={d.explanation} onChange={e=>set('explanation',e.target.value)} placeholder="Explanation" />
      {error && <p role="alert">{error}</p>}
      <button className="btn primary" disabled={!canSave || !pathValid} onClick={save}>Save</button>
      <button className="btn ghost" onClick={onCancel}>Cancel</button>
    </div>
  )
}

function SchoolCodes({ token }) {
  const [list, setList] = useState([])
  const [name, setName] = useState(''); const [school, setSchool] = useState(''); const [count, setCount] = useState(1)
  const load = () => api.admin.schoolCodes(token).then(setList).catch(()=>{})
  useEffect(()=>{ load() }, [])
  const create = async () => { await api.admin.createSchoolCodes({name, school, count:+count}, token); setName(''); setSchool(''); load() }
  const tog = async (c) => { await api.admin.updateSchoolCode(c.id, {is_active:!c.is_active}, token); load() }
  return (
    <div>
      <div className="row">
        <input placeholder="Code name (e.g. Adisadel JHS 1)" value={name} onChange={e=>setName(e.target.value)} />
        <input placeholder="School" value={school} onChange={e=>setSchool(e.target.value)} />
        <input type="number" min="1" max="20" value={count} onChange={e=>setCount(e.target.value)} style={{width:60}} />
        <button className="btn primary" onClick={create}>Generate</button>
      </div>
      <table className="grid-table">
        <thead><tr><th>Code</th><th>Name</th><th>School</th><th>Used</th><th>Active</th><th></th></tr></thead>
        <tbody>{list.map(c=>(
          <tr key={c.id}><td><code>{c.code}</code></td><td>{c.name}</td><td>{c.school||'-'}</td><td>{c.users_using}</td><td><Icon name={c.is_active ? 'correct' : 'wrong'} label={c.is_active ? 'Active' : 'Inactive'} /></td><td><button className="btn small" onClick={()=>tog(c)}>{c.is_active?'Disable':'Enable'}</button></td></tr>
        ))}</tbody>
      </table>
    </div>
  )
}

function Leaderboards({ token }) {
  const [scope, setScope] = useState('global')
  const [rows, setRows] = useState([])
  const [classLevel, setClassLevel] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(()=>{
    const p={scope, limit:50}; if(classLevel)p.class_level=classLevel
    api.admin.leaderboard(p, token).then(setRows).catch(()=>{})
  }, [scope, classLevel])
  const exportCsv = async () => {
    setMsg('')
    try {
      const blob = await api.admin.exportDownload('leaderboard', { scope }, token)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `leaderboard-${scope}.csv`; a.click()
      URL.revokeObjectURL(url)
    } catch (e) { setMsg(e.message || 'Export failed') }
  }
  return (
    <div>
      <div className="tabs tabs-4">
        {['global','daily','weekly','monthly'].map(s=>(<button key={s} className={scope===s?'tab active':'tab'} onClick={()=>setScope(s)}>{s}</button>))}
      </div>
      {scope!=='global' && <select value={classLevel} onChange={e=>setClassLevel(e.target.value)}><option value="">All classes</option>{['B4','B5','B6','B7','B8','B9','S1','S2','S3'].map(c=><option key={c}>{c}</option>)}</select>}
      <ol className="board">
        {rows.map(r=>(
          <li key={r.rank} className="board-row"><span className="rank">{r.rank}</span><span className="name">{r.nickname} {r.class_level}</span><span className="pts">{r.lifetime_score} pts</span><span className="acc">{(r.accuracy*100).toFixed(0)}%</span></li>
        ))}
      </ol>
      <a className="btn small" href={api.admin.exportUrl('leaderboard')+'?scope='+scope} target="_blank" rel="noreferrer" onClick={(e)=>{e.preventDefault(); exportCsv()}}>Export CSV</a>
      {msg && <p className="err">{msg}</p>}
    </div>
  )
}

function Monitor({ token }) {
  const [m, setM] = useState(null)
  const refresh = () => api.admin.monitor(token).then(setM).catch(()=>{})
  useEffect(()=>{ refresh(); const t=setInterval(refresh,5000); return ()=>clearInterval(t) }, [])
  if (!m) return <div className="spinner" />
  return (
    <div>
      <div className="stat-grid">
        <Stat label="Active Games" value={m.active_games} />
        <Stat label="Completed" value={m.completed_games} />
        <Stat label="Abandoned" value={m.abandoned_games} />
        <Stat label="Playing Now" value={m.players_currently_playing} />
      </div>
      <h3><Icon name="online" /> LIVE PLAYERS</h3>
      <table className="grid-table">
        <thead><tr><th>Player</th><th>School</th><th>Score</th><th>Status</th><th>Started</th></tr></thead>
        <tbody>{m.live_players.map((p,i)=>(<tr key={i}><td>{p.nickname}</td><td>{p.school}</td><td>{p.score}</td><td>{p.status}</td><td>{p.started_at?.slice(11,19)}</td></tr>))}</tbody>
      </table>
      <p className="hint">Auto-refreshes every 5s.</p>
    </div>
  )
}

function Settings({ token }) {
  const [s, setS] = useState({})
  const [msg, setMsg] = useState('')
  useEffect(()=>{ api.admin.settings(token).then(setS).catch(()=>{}) }, [])
  const upd = async (k) => { await api.admin.updateSetting(k, {value:String(s[k])}, token); setMsg(`Saved ${k}`) }
  return (
    <div>
      {Object.entries(s).map(([k,v])=>(
        <div className="row" key={k}><label style={{minWidth:200}}>{k}</label>
          <input value={v} onChange={e=>setS({...s,[k]:e.target.value})} /><button className="btn small" onClick={()=>upd(k)}>Save</button></div>
      ))}
      {msg && <p className="hint">{msg}</p>}
    </div>
  )
}

function Audit({ token }) {
  const [rows, setRows] = useState([])
  useEffect(()=>{ api.admin.audit(token).then(setRows).catch(()=>{}) }, [])
  return (
    <table className="grid-table">
      <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
      <tbody>{rows.map(a=>(
        <tr key={a.id}><td>{a.created_at?.slice(0,19)}</td><td>{a.admin_username}</td><td>{a.action}</td><td>{a.target||'-'}</td><td>{a.detail||'-'}</td></tr>
      ))}</tbody>
    </table>
  )
}

function Admins({ token }) {
  const [list, setList] = useState([])
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [r, setR] = useState('moderator')
  const load = () => api.admin.admins(token).then(setList).catch(()=>{})
  useEffect(()=>{ load() }, [])
  const create = async () => { await api.admin.createAdmin({username:u,password:p,role:r}, token); setU(''); setP(''); load() }
  return (
    <div>
      <div className="row">
        <input placeholder="username" value={u} onChange={e=>setU(e.target.value)} />
        <input type="password" placeholder="password" value={p} onChange={e=>setP(e.target.value)} />
        <select value={r} onChange={e=>setR(e.target.value)}>{['super_admin','question_manager','school_manager','moderator'].map(x=><option key={x}>{x}</option>)}</select>
        <button className="btn primary" onClick={create}>Add Admin</button>
      </div>
      <table className="grid-table">
        <thead><tr><th>Username</th><th>Role</th><th>Active</th></tr></thead>
        <tbody>{list.map(a=>(<tr key={a.id}><td>{a.username}</td><td>{a.role}</td><td><Icon name={a.is_active ? 'correct' : 'wrong'} label={a.is_active ? 'Active' : 'Inactive'} /></td></tr>))}</tbody>
      </table>
    </div>
  )
}

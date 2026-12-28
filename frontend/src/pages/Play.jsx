import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import PlayBanner from '../components/PlayBanner.jsx'
import PlayModes from '../components/PlayModes.jsx'

export default function Play() {
  const { user } = useAuth()
  const nav = useNavigate()
  return (
    <div className="screen play mode-picker">
      <button className="back" onClick={() => nav('/')}>‹ Home</button>
      <PlayBanner classLevel={user?.class_level} avatar={user?.avatar} />
      <PlayModes />
      {user && <button className="btn primary" onClick={() => nav('/learning')}>My Learning</button>}
    </div>
  )
}

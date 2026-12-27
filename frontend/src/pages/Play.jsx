import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import Mascot from '../components/Mascot.jsx'
import PlayModes from '../components/PlayModes.jsx'

export default function Play() {
  const { user } = useAuth()
  const nav = useNavigate()
  return (
    <div className="screen play mode-picker">
      <button className="back" onClick={() => nav('/')}>‹ Home</button>
      <div className="mode-mascot">
        <Mascot state="thinking" size={120} classLevel={user?.class_level || 'B4'} avatar={user?.avatar} />
      </div>
      <PlayModes />
      {user && <button className="btn primary" onClick={() => nav('/learning')}>My Learning</button>}
    </div>
  )
}

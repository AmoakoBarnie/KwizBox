import { useMatch } from 'react-router-dom'
import Campus from './Campus.jsx'
import ModeIcon from './ModeIcon.jsx'
import { BrandIcon } from './Wordmark.jsx'

// Reuse the play artwork without loading a second 3D canvas on detail pages.
export default function CampusHeader({ title, icon, children, policy = false }) {
  const isAbout = useMatch('/about')
  return (
    <header className={policy ? 'campus-header policy-hero' : 'campus-header'}>
      <Campus compact />
      <div className="campus-heading">
        <h1 className={policy ? 'policy-title' : undefined}>{title}</h1>
        {children}
      </div>
      {isAbout || icon === 'kwizbox' ? <BrandIcon size={80} /> : <ModeIcon mode={icon} />}
    </header>
  )
}

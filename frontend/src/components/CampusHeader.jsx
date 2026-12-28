import Campus from './Campus.jsx'
import ModeIcon from './ModeIcon.jsx'

// Reuse the play artwork without loading a second 3D canvas on detail pages.
export default function CampusHeader({ title, icon, children, policy = false }) {
  return (
    <header className={policy ? 'campus-header policy-hero' : 'campus-header'}>
      <Campus compact />
      <div className="campus-heading">
        <h1 className={policy ? 'policy-title' : undefined}>{title}</h1>
        {children}
      </div>
      <ModeIcon mode={icon} />
    </header>
  )
}

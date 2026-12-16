import { Link } from 'react-router-dom'
import { UsersRound } from 'lucide-react'
import { useAuth } from '../auth/useAuth.js'
import ChildWorkspace from '../components/ChildWorkspace.jsx'
import useParentChildren from './useParentChildren.js'

export default function ParentDashboardPage() {
  const { user } = useAuth()
  const { children, activeChild, setSelectedChildId, loadingChildren, childrenError } = useParentChildren()

  return (
    <section className="page-container">
      <header className="page-hero">
        <h1>Parent Dashboard</h1>
        <p>Welcome back, {user.name}.</p>
        <div className="profile-actions">
          {children.length > 1 ? (
            <select aria-label="Child" value={activeChild.id}
              onChange={event => setSelectedChildId(Number(event.target.value))}>
              {children.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          ) : activeChild && <strong>{activeChild.name}</strong>}
          <Link to="/parent/specialists"><UsersRound size={16} /> Manage specialists</Link>
        </div>
      </header>
      {childrenError ? <p className="alert-error" role="alert">{childrenError}</p>
        : activeChild ? <ChildWorkspace key={activeChild.id} childId={activeChild.id} user={user} />
        : <p className="page-card">{loadingChildren ? 'Loading...' : 'No child profile is linked to your account yet.'}</p>}
    </section>
  )
}

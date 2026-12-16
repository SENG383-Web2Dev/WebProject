import { useEffect, useState } from 'react'
import { Check, UserRound } from 'lucide-react'
import { useAuth } from '../auth/useAuth.js'
import { fetchChildProfileRequest, fetchSpecialistChildrenRequest } from '../api/client.js'
import ChildWorkspace from '../components/ChildWorkspace.jsx'

// Mount the workspace only after access for this selection has been confirmed.
function LinkedChild({ child, user }) {
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    fetchChildProfileRequest(child.id)
      .then(data => { if (!ignore) setProfile(data) })
      .catch(err => {
        if (!ignore) {
          setError(err.status === 403 ? 'You no longer have access to this child.'
            : err.message || 'Could not load child profile.')
        }
      })
    return () => { ignore = true }
  }, [child.id])

  if (error) return <p className="alert-error" role="alert">{error}</p>
  if (!profile) return <p className="page-card">Loading child workspace...</p>

  const birthDate = profile.birthDate || child.birthDate
  return (
    <>
      <div className="child-details">
        <h2>{profile.name}</h2>
        <span>Parent: {child.parentName}</span>
        {birthDate && <span>Birth date: {birthDate}</span>}
      </div>
      <ChildWorkspace childId={child.id} user={user} />
    </>
  )
}

export default function SpecialistChildrenPage() {
  const { user } = useAuth()
  const [children, setChildren] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    fetchSpecialistChildrenRequest()
      .then(data => {
        if (!ignore) {
          setChildren(data)
          setSelected(data[0])
        }
      })
      .catch(err => { if (!ignore) setError(err.message || 'Could not load linked children.') })
      .finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [])

  return (
    <section className="page-container specialist-page">
      <header className="page-hero">
        <h1>My Children</h1>
        <p>Signed in as {user.name}.</p>
        <div className="child-list" role="group" aria-label="Linked children">
          {children.map(child => (
            <button key={child.id} type="button" aria-pressed={selected === child} onClick={() => setSelected(child)}>
              <UserRound size={16} />
              {child.name}
              <span>{child.specialistType} <span className="visually-hidden">· Parent: {child.parentName}</span></span>
              {selected === child && <Check size={16} />}
            </button>
          ))}
        </div>
      </header>
      {error ? <p className="alert-error" role="alert">{error}</p>
        : selected ? <LinkedChild key={selected.id} child={selected} user={user} />
        : <p className="page-card">{loading ? 'Loading linked children...' : 'No children are currently linked to your account.'}</p>}
    </section>
  )
}

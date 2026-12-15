import { useEffect, useState } from 'react'
import {
  createObservationRequest,
  fetchChildObservationsRequest,
  updateObservationRequest,
} from '../api/client.js'
import { NotebookPen, Plus } from 'lucide-react'
import { formatDayLabel } from '../utils/week.js'
import ObservationForm from './ObservationForm.jsx'

/**
 * Observations about one child (FR-M5-01 to FR-M5-04).
 * The parent and linked specialists see them newest first; a linked specialist (`canWrite`)
 * adds new ones and edits only their own. An edited observation is marked as "edited".
 * The child never sees this component (FR-M5-05).
 */
function ObservationList({ childId, currentUserId, canWrite = false, onChange }) {
  const [observations, setObservations] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // null: no form, 'new': add form, a number: the id of the observation being edited
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!childId) {
      return
    }
    let ignore = false

    async function loadObservations() {
      setLoading(true)
      setLoadError('')
      try {
        const data = await fetchChildObservationsRequest(childId)
        if (!ignore) {
          setObservations(data)
        }
      } catch (error) {
        if (!ignore) {
          setObservations([])
          setLoadError(
            error.status === 403
              ? "You do not have access to this child's observations."
              : error.message || 'Could not load the observations.'
          )
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadObservations()
    return () => {
      ignore = true
    }
  }, [childId, reloadKey])

  function openForm(target) {
    setSaveError('')
    setEditing(target)
  }

  async function handleSave(values) {
    setSaving(true)
    setSaveError('')
    try {
      if (editing === 'new') {
        await createObservationRequest(childId, values)
      } else {
        await updateObservationRequest(editing, values)
      }
      setEditing(null)
      setReloadKey((key) => key + 1)
      onChange?.()
    } catch (error) {
      setSaveError(error.message || 'Could not save the observation.')
    } finally {
      setSaving(false)
    }
  }

  function renderObservations() {
    if (loading) {
      return <p className="card-text">Loading observations...</p>
    }
    if (loadError) {
      return (
        <p className="alert-error" role="alert">
          {loadError}
        </p>
      )
    }
    if (observations.length === 0) {
      return <p className="card-text">No observations yet.</p>
    }

    return (
      <ul className="observation-list">
        {observations.map((observation) => {
          const isOwn = canWrite && observation.authorId !== null && observation.authorId === currentUserId
          if (editing === observation.id) {
            return (
              <li key={observation.id} id={`observation-${observation.id}`}>
                <ObservationForm
                  initialObservation={observation}
                  submitting={saving}
                  serverError={saveError}
                  onSubmit={handleSave}
                  onCancel={() => setEditing(null)}
                />
              </li>
            )
          }
          return (
            // The id can be the target of a source link in the AI summary (FR-M8-05)
            <li key={observation.id} id={`observation-${observation.id}`} className="observation">
              <div className="observation-header">
                <span className="observation-date">{formatDayLabel(observation.observedOn)}</span>
                <span className="observation-author">{observation.authorName ?? 'Unknown'}</span>
                {observation.edited && <span className="observation-edited">edited</span>}
              </div>
              <p className="observation-body">{observation.body}</p>
              {isOwn && editing === null && (
                <button type="button" className="btn-secondary" onClick={() => openForm(observation.id)}>
                  Edit
                </button>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className="observation-section">
      <div className="page-header">
        <h2><NotebookPen /> Observations</h2>
        {canWrite && editing === null && (
          <button type="button" className="btn-secondary" onClick={() => openForm('new')}>
            <Plus size={16} /> Add observation
          </button>
        )}
      </div>

      {canWrite && editing === 'new' && (
        <ObservationForm
          submitting={saving}
          serverError={saveError}
          onSubmit={handleSave}
          onCancel={() => setEditing(null)}
        />
      )}

      {renderObservations()}
    </div>
  )
}

export default ObservationList

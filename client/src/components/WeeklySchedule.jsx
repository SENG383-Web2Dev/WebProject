import { useEffect, useState } from 'react'
import {
  createEventRequest,
  deleteEventRequest,
  fetchChildEventsRequest,
  updateEventRequest,
} from '../api/client.js'
import { CalendarDays, Plus } from 'lucide-react'
import WeekNav from './WeekNav.jsx'
import { formatDayLabel, formatWeekRange, getWeekDays, getWeekStart, parseDateString, toDateString } from '../utils/week.js'
import EventForm from './EventForm.jsx'

/**
 * Weekly schedule of one child (FR-M3-01 to FR-M3-05).
 * The parent and linked specialists can add events and edit or delete their own; the child only views.
 */
function WeeklySchedule({ initialWeek, week: selectedWeek, onWeekChange, ...props }) {
  const [localWeek, setLocalWeek] = useState(() => initialWeek || getWeekStart())
  const week = selectedWeek ?? localWeek
  const setWeek = onWeekChange ?? setLocalWeek
  return (
    <ScheduleForWeek key={`${props.childId}-${week}`} {...props} week={week} setWeek={setWeek} />
  )
}

function ScheduleForWeek({ childId, currentUserId, canEdit = false, week, setWeek, tasks = [], onChange }) {
  const [today] = useState(() => toDateString(new Date()))
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // null = no form, 'new' = add form, an event object = edit form
  const [formTarget, setFormTarget] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    if (!childId) {
      return
    }
    let ignore = false

    async function loadEvents() {
      setLoading(true)
      setLoadError('')
      try {
        const data = await fetchChildEventsRequest(childId, week)
        if (!ignore) {
          setEvents(data)
        }
      } catch (error) {
        if (!ignore) {
          setEvents([])
          setLoadError(
            error.status === 403
              ? 'You do not have access to this child\'s schedule.'
              : error.message || 'Could not load the schedule.'
          )
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadEvents()
    return () => {
      ignore = true
    }
  }, [childId, week, reloadKey])

  async function handleSave(values) {
    setSaving(true)
    setSaveError('')
    try {
      if (formTarget === 'new') {
        await createEventRequest(childId, values)
      } else {
        await updateEventRequest(formTarget.id, values)
      }
      setFormTarget(null)
      const savedWeek = getWeekStart(parseDateString(values.startTime.slice(0, 10)))
      setWeek(current => current === week ? savedWeek : current)
      setReloadKey((key) => key + 1)
      onChange?.()
    } catch (error) {
      setSaveError(error.message || 'Could not save the event.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(event) {
    setActionError('')
    setDeleting(true)
    try {
      await deleteEventRequest(event.id)
      setPendingDelete(null)
      setReloadKey((key) => key + 1)
      onChange?.()
    } catch (error) {
      setActionError(error.message || 'Could not delete the event.')
    } finally {
      setDeleting(false)
    }
  }

  const days = getWeekDays(week)

  return (
    <div className="weekly-schedule">
      <div className="page-header">
        <h2><CalendarDays /> Weekly Schedule</h2>
        {canEdit && !pendingDelete && formTarget === null && (
          <button type="button" className="btn-secondary" onClick={() => {
            setSaveError('')
            setFormTarget('new')
          }}>
            <Plus size={16} /> Add event
          </button>
        )}
      </div>

      <div className="schedule-toolbar">
        <p className="week-range" aria-live="polite">{formatWeekRange(week)}</p>
        <WeekNav week={week} onChange={setWeek} />
      </div>

      {canEdit && formTarget !== null && (
        <EventForm
          key={formTarget === 'new' ? 'new' : formTarget.id}
          initialEvent={formTarget === 'new' ? null : formTarget}
          defaultDate={days.includes(today) ? today : week}
          submitting={saving}
          serverError={saveError}
          onSubmit={handleSave}
          onCancel={() => setFormTarget(null)}
        />
      )}

      {actionError && (
        <p className="alert-error" role="alert">
          {actionError}
        </p>
      )}

      {loading ? (
        <p className="card-text">Loading schedule...</p>
      ) : loadError ? (
        <p className="alert-error" role="alert">
          {loadError}
        </p>
      ) : (
        <>
          <div className="week-grid">
            {days.map((day) => {
              const dayEvents = events.filter((event) => event.startTime.startsWith(day))
              const due = tasks.filter(task => task.dueDate === day)
              return (
                <section key={day} className="week-day" aria-label={formatDayLabel(day)}
                  aria-current={today === day ? 'date' : undefined}>
                  <h3 className="week-day-title">
                    <span>{formatDayLabel(day).slice(0, 3)}</span>
                    <strong>{Number(day.slice(-2))}</strong>
                  </h3>
                  {due.length > 0 && (
                    <a className="day-tasks" href={`#task-${due[0].id}`}>{due.length} due</a>
                  )}
                  {dayEvents.length === 0 ? (
                    <p className="week-day-empty"><span className="visually-hidden">No events</span><span aria-hidden="true">–</span></p>
                  ) : (
                    <ul className="event-list">
                      {dayEvents.map((event) => {
                        const isOwn = canEdit && event.createdBy === currentUserId
                        return (
                          <li key={event.id} id={`event-${event.id}`} className="event-item">
                            <span className="event-time">
                              {event.startTime.slice(11, 16)}–{event.endTime.slice(11, 16)}
                            </span>
                            <span className="event-title">{event.title}</span>
                            {isOwn && !formTarget && !pendingDelete && (
                              <span className="event-actions">
                                <button
                                  type="button"
                                  className="link-button"
                                  onClick={() => {
                                    setSaveError('')
                                    setFormTarget(event)
                                  }}
                                >
                                  Edit
                                </button>
                                <button type="button" className="link-button" onClick={() => setPendingDelete(event)}>
                                  Delete
                                </button>
                              </span>
                            )}
                            {isOwn && pendingDelete?.id === event.id && (
                              <span className="event-actions">
                                <span>Delete this event?</span>
                                <button type="button" className="link-button" disabled={deleting} onClick={() => handleDelete(event)}>
                                  Yes, delete
                                </button>
                                <button type="button" className="link-button" disabled={deleting} onClick={() => setPendingDelete(null)}>
                                  Cancel
                                </button>
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
          {!events.length && <p className="calendar-empty">No events scheduled this week.</p>}
        </>
      )}
    </div>
  )
}

export default WeeklySchedule

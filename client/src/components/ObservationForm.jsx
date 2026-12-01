import { useState } from 'react'
import { toDateString } from '../utils/week.js'

// Same limit as MAX_BODY_LENGTH in server/src/services/observationService.js
export const MAX_OBSERVATION_LENGTH = 2000

/**
 * Form for adding or editing an observation (FR-M5-01, FR-M5-03).
 * `initialObservation` fills the form when editing; `onSubmit` receives { body, observedOn }.
 */
function ObservationForm({ initialObservation = null, submitting = false, serverError = '', onSubmit, onCancel }) {
  const [body, setBody] = useState(initialObservation?.body ?? '')
  // A new observation starts with today's date; the initializer runs only on the first render
  const [observedOn, setObservedOn] = useState(() => initialObservation?.observedOn ?? toDateString(new Date()))
  const [formError, setFormError] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    if (!body.trim()) {
      setFormError('Observation text is required.')
      return
    }
    if (body.trim().length > MAX_OBSERVATION_LENGTH) {
      setFormError(`Observation text must be at most ${MAX_OBSERVATION_LENGTH} characters.`)
      return
    }
    if (!observedOn) {
      setFormError('Date is required.')
      return
    }
    setFormError('')
    onSubmit({ body: body.trim(), observedOn })
  }

  const error = formError || serverError
  const idPrefix = initialObservation ? `observation-${initialObservation.id}` : 'observation-new'

  return (
    <form className="event-form" onSubmit={handleSubmit} noValidate>
      <h3>{initialObservation ? 'Edit observation' : 'Add observation'}</h3>

      <div className="form-field">
        <label htmlFor={`${idPrefix}-date`}>Date</label>
        <input
          id={`${idPrefix}-date`}
          type="date"
          value={observedOn}
          onChange={(e) => setObservedOn(e.target.value)}
        />
      </div>

      <div className="form-field">
        <label htmlFor={`${idPrefix}-body`}>Observation</label>
        <textarea
          id={`${idPrefix}-body`}
          rows={4}
          maxLength={MAX_OBSERVATION_LENGTH}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>

      {error && (
        <p className="alert-error" role="alert">
          {error}
        </p>
      )}

      <div className="event-form-actions">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  )
}

export default ObservationForm

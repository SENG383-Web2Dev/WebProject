import { useEffect, useState } from 'react'
import { createAiSummaryRequest, fetchAiSummaryRequest } from '../api/client.js'
import { addDays, formatDayLabel, formatWeekRange, getWeekStart } from '../utils/week.js'

// Each type links to its row on the page: TaskList, WeeklySchedule and ObservationList give the rows these ids
const SOURCE_TYPE_LABELS = { task: 'Task', event: 'Event', observation: 'Observation' }

// Task dates are "YYYY-MM-DD", event dates "YYYY-MM-DDTHH:MM"
function formatSourceDate(date) {
  if (!date) {
    return ''
  }
  const day = formatDayLabel(date.slice(0, 10))
  return date.length > 10 ? `${day}, ${date.slice(11, 16)}` : day
}

// SQLite gives "YYYY-MM-DD HH:MM:SS" in UTC
function formatCreatedAt(createdAt) {
  const date = new Date(`${createdAt.replace(' ', 'T')}Z`)
  if (Number.isNaN(date.getTime())) {
    return createdAt
  }
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/**
 * AI summary of a child's week for the parent and linked specialists (FR-M8-01 to FR-M8-08).
 * Shows the stored summary of the selected week, or lets the user request one. The server picks
 * the prompt by the user's role. Every summary is labelled "AI-generated" and lists the records it is
 * based on, linked to their rows on the page. If the AI is unavailable, only this card shows an error.
 */
function AiSummaryCard({ childId, initialWeek }) {
  const [week, setWeek] = useState(() => initialWeek || getWeekStart())
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!childId) {
      return
    }
    let ignore = false

    async function loadSummary() {
      setLoading(true)
      setError('')
      try {
        const data = await fetchAiSummaryRequest(childId, week)
        if (!ignore) {
          setSummary(data)
        }
      } catch (loadError) {
        if (!ignore) {
          setSummary(null)
          // 404 only means that no summary has been requested for this week yet
          if (loadError.status === 403) {
            setError('You do not have access to this child\'s AI summary.')
          } else if (loadError.status !== 404) {
            setError(loadError.message || 'Could not load the AI summary.')
          }
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadSummary()
    return () => {
      ignore = true
    }
  }, [childId, week])

  async function handleGenerate() {
    setGenerating(true)
    setError('')
    try {
      const data = await createAiSummaryRequest(childId, week)
      setSummary(data)
    } catch (generateError) {
      // A 503 comes with "AI summary is not available right now…" (FR-M8-08); the old summary stays
      setError(generateError.message || 'Could not get the AI summary.')
    } finally {
      setGenerating(false)
    }
  }

  function renderSummary() {
    if (loading) {
      return <p className="card-text">Loading summary...</p>
    }
    if (!summary) {
      return <p className="card-text">No AI summary for this week yet.</p>
    }
    return (
      <article className="ai-summary-body" aria-label="AI summary">
        <span className="ai-label">{summary.label}</span>
        <p className="ai-summary-text">{summary.summary}</p>

        <h3 className="ai-sources-title">Based on these records</h3>
        <ul className="ai-sources">
          {summary.sources.map((source) => {
            const typeLabel = SOURCE_TYPE_LABELS[source.type] ?? source.type
            return (
              <li key={`${source.type}-${source.id}`}>
                {source.title === null ? (
                  <span className="card-text">{typeLabel} (deleted)</span>
                ) : (
                  <a href={`#${source.type}-${source.id}`}>
                    {typeLabel}: {source.title}
                  </a>
                )}
                {source.date && <span className="ai-source-date">{formatSourceDate(source.date)}</span>}
              </li>
            )
          })}
        </ul>

        <p className="ai-summary-meta">
          {summary.requestedBy ? `Requested by ${summary.requestedBy.name}` : 'Requested'} on{' '}
          {formatCreatedAt(summary.createdAt)}. AI can make mistakes, so check the records above.
        </p>
      </article>
    )
  }

  return (
    <div className="ai-summary">
      <div className="page-header">
        <h2>AI Summary</h2>
        <div className="week-nav">
          <button type="button" className="btn-secondary" onClick={() => setWeek(addDays(week, -7))}>
            Previous
          </button>
          <button type="button" className="btn-secondary" onClick={() => setWeek(getWeekStart())}>
            This week
          </button>
          <button type="button" className="btn-secondary" onClick={() => setWeek(addDays(week, 7))}>
            Next
          </button>
        </div>
      </div>

      <p className="week-range" aria-live="polite">
        {formatWeekRange(week)}
      </p>

      {renderSummary()}

      {error && (
        <p className="alert-error" role="alert">
          {error}
        </p>
      )}

      {!loading && (
        <button type="button" className="btn-secondary" onClick={handleGenerate} disabled={generating}>
          {generating ? 'Generating summary...' : summary ? 'Get a new summary' : 'Get AI summary'}
        </button>
      )}
    </div>
  )
}

export default AiSummaryCard

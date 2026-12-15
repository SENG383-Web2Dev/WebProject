import { useEffect, useState } from 'react'
import { createAiSummaryRequest, fetchAiSummaryRequest } from '../api/client.js'
import { CalendarDays, Sparkles, WandSparkles } from 'lucide-react'
import WeekNav from './WeekNav.jsx'
import { formatDayLabel, formatWeekRange, getWeekStart, parseDateString } from '../utils/week.js'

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
function AiSummaryCard({ childId, initialWeek, week: selectedWeek, onWeekChange }) {
  const [localWeek, setLocalWeek] = useState(() => initialWeek || getWeekStart())
  const week = selectedWeek ?? localWeek
  const changeWeek = onWeekChange ?? setLocalWeek

  return (
    <div className="ai-summary">
      <div className="page-header">
        <h2><Sparkles /> AI Summary</h2>
        <WeekNav week={week} onChange={changeWeek} />
      </div>
      <p className="week-range" aria-live="polite">{formatWeekRange(week)}</p>
      {/* A slow generation can only update the child and week it started on. */}
      <SummaryContent key={`${childId}-${week}`} childId={childId} week={week} changeWeek={changeWeek} />
    </div>
  )
}

function SummaryContent({ childId, week, changeWeek }) {
  const [overview, setOverview] = useState(null)
  const { summary, recordCount, latestDate, demo } = overview ?? {}
  const latestWeek = latestDate && getWeekStart(parseDateString(latestDate))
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
          setOverview(data)
        }
      } catch (loadError) {
        if (!ignore) {
          if (loadError.status === 403) {
            setError('You do not have access to this child\'s AI summary.')
          } else {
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
      setOverview(current => ({ ...current, summary: data }))
    } catch (generateError) {
      if (generateError.status === 403) {
        setOverview(null)
      }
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
    if (!overview) return null
    if (!summary && recordCount === 0) {
      return <p className="card-text">No tasks, events or observations to summarize this week.</p>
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
    <>
      {renderSummary()}

      {error && (
        <p className="alert-error" role="alert">
          {error}
        </p>
      )}

      {recordCount === 0 && latestWeek && (
        <button type="button" className="btn-ai" onClick={() => changeWeek(latestWeek)}>
          <CalendarDays size={17} /> View week of {formatDayLabel(latestWeek)}
        </button>
      )}
      {recordCount > 0 && (
        <>
          {!summary && (
            <p className="ai-summary-meta">
              {demo && 'Demo mode · '}{recordCount} {recordCount === 1 ? 'record' : 'records'} available
            </p>
          )}
          <button type="button" className="btn-ai" onClick={handleGenerate} disabled={generating}>
            <WandSparkles size={17} />
            {generating ? 'Generating summary...' : summary ? 'Get a new summary' : 'Get AI summary'}
          </button>
        </>
      )}
    </>
  )
}

export default AiSummaryCard

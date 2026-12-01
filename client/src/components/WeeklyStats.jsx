import { useEffect, useState } from 'react'
import { fetchChildStatsRequest } from '../api/client.js'
import { addDays, formatWeekRange, getWeekStart } from '../utils/week.js'

// 0.25 -> "25%"
function formatRate(rate) {
  return `${Math.round(rate * 100)}%`
}

/**
 * Weekly task statistics of one child for the parent and linked specialists (FR-M7-01 to FR-M7-04).
 * Shows the completion rate of the tasks due in the selected week, in total and by development area.
 * `refreshKey` lets the page reload the numbers, for example after a new task is assigned.
 */
function WeeklyStats({ childId, initialWeek, refreshKey = 0 }) {
  const [week, setWeek] = useState(() => initialWeek || getWeekStart())
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (!childId) {
      return
    }
    let ignore = false

    async function loadStats() {
      setLoading(true)
      setLoadError('')
      try {
        const data = await fetchChildStatsRequest(childId, week)
        if (!ignore) {
          setStats(data)
        }
      } catch (error) {
        if (!ignore) {
          setStats(null)
          setLoadError(
            error.status === 403
              ? 'You do not have access to this child\'s statistics.'
              : error.message || 'Could not load the statistics.'
          )
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadStats()
    return () => {
      ignore = true
    }
  }, [childId, week, refreshKey])

  function renderStats() {
    if (loading) {
      return <p className="card-text">Loading statistics...</p>
    }
    if (loadError) {
      return (
        <p className="alert-error" role="alert">
          {loadError}
        </p>
      )
    }
    // The API gives a null rate when no tasks are due in the week (FR-M7-04)
    if (!stats || stats.total.rate === null) {
      return <p className="card-text">No tasks this week</p>
    }

    return (
      <>
        <p className="stats-total">
          <span className="stats-total-rate">{formatRate(stats.total.rate)}</span>
          <span className="card-text">
            of the tasks due this week are done ({stats.total.done} of {stats.total.due})
          </span>
        </p>

        <div className="table-wrapper">
          <table className="specialists-table stats-table" aria-label="Completion rate by development area">
            <thead>
              <tr>
                <th scope="col">Development area</th>
                <th scope="col">Done</th>
                <th scope="col">Completion rate</th>
              </tr>
            </thead>
            <tbody>
              {stats.byArea.map((area) => (
                <tr key={area.developmentArea}>
                  <td>{area.developmentArea}</td>
                  <td className="task-nowrap">
                    {area.done} of {area.due}
                  </td>
                  <td>
                    <div className="stats-bar-cell">
                      <span className="stats-bar" aria-hidden="true">
                        <span className="stats-bar-fill" style={{ width: `${area.rate * 100}%` }} />
                      </span>
                      <span className="stats-rate">{formatRate(area.rate)}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )
  }

  return (
    <div className="weekly-stats">
      <div className="page-header">
        <h2>Weekly Statistics</h2>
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

      {renderStats()}
    </div>
  )
}

export default WeeklyStats

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { TOKEN_STORAGE_KEY } from '../api/client.js'
import { getWeekStart } from '../utils/week.js'
import WeeklyStats from './WeeklyStats.jsx'

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  })
}

// Same shape as GET /api/children/:childId/stats (WEB-58)
const STATS = {
  week: '2026-11-16',
  total: { due: 4, done: 1, rate: 0.25 },
  byArea: [
    { developmentArea: 'Language', due: 1, done: 0, rate: 0 },
    { developmentArea: 'Cognitive', due: 2, done: 1, rate: 0.5 },
    { developmentArea: 'Self-care', due: 1, done: 0, rate: 0 },
  ],
}

const EMPTY_WEEK = { week: '2026-11-23', total: { due: 0, done: 0, rate: null }, byArea: [] }

beforeEach(() => {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'test-jwt')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('WeeklyStats (M7)', () => {
  it('shows the completion rate of the week in total and by development area (FR-M7-01, FR-M7-02)', async () => {
    const fetchMock = vi.fn(() => jsonResponse(STATS))
    vi.stubGlobal('fetch', fetchMock)

    render(<WeeklyStats childId={1} initialWeek="2026-11-16" />)

    expect(await screen.findByText('25%')).toBeInTheDocument()
    expect(screen.getByText('of the tasks due this week are done (1 of 4)')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/children/1/stats?week=2026-11-16')

    const rows = within(screen.getByRole('table', { name: 'Completion rate by development area' })).getAllByRole('row')
    // Header row + one row per area that has tasks due
    expect(rows).toHaveLength(4)
    expect(rows[1]).toHaveTextContent('Language0 of 10%')
    expect(rows[2]).toHaveTextContent('Cognitive1 of 250%')
    expect(rows[3]).toHaveTextContent('Self-care0 of 10%')
  })

  it('shows "No tasks this week" instead of a rate when nothing is due (FR-M7-04)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse(EMPTY_WEEK)))

    render(<WeeklyStats childId={1} initialWeek="2026-11-23" />)

    expect(await screen.findByText('No tasks this week')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
  })

  it('starts on the current week and moves between weeks', async () => {
    const fetchMock = vi.fn((url) => jsonResponse(url.endsWith('2026-11-16') ? STATS : EMPTY_WEEK))
    vi.stubGlobal('fetch', fetchMock)

    render(<WeeklyStats childId={1} />)
    await screen.findByText('No tasks this week')
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/children/1/stats?week=${getWeekStart()}`)

    cleanup()
    fetchMock.mockClear()
    render(<WeeklyStats childId={1} initialWeek="2026-11-23" />)
    await screen.findByText('No tasks this week')

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('25%')).toBeInTheDocument()
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/children/1/stats?week=2026-11-16')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('No tasks this week')).toBeInTheDocument()
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/children/1/stats?week=2026-11-23')
  })

  it('loads the numbers again when the page changes refreshKey, keeping the selected week', async () => {
    let stats = EMPTY_WEEK
    const fetchMock = vi.fn(() => jsonResponse(stats))
    vi.stubGlobal('fetch', fetchMock)

    const { rerender } = render(<WeeklyStats childId={1} initialWeek="2026-11-16" refreshKey={0} />)
    await screen.findByText('No tasks this week')

    stats = STATS
    rerender(<WeeklyStats childId={1} initialWeek="2026-11-16" refreshKey={1} />)

    expect(await screen.findByText('25%')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/children/1/stats?week=2026-11-16')
  })

  it('shows a clear message when the user may not see the statistics (FR-M7-03)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Forbidden: insufficient permissions.' }, 403)))

    render(<WeeklyStats childId={1} initialWeek="2026-11-16" />)

    expect(await screen.findByRole('alert')).toHaveTextContent("You do not have access to this child's statistics.")
  })

  it('shows the server message when loading fails', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Internal server error' }, 500)))

    render(<WeeklyStats childId={1} initialWeek="2026-11-16" />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error')
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { TOKEN_STORAGE_KEY } from '../api/client.js'
import AiSummaryCard from './AiSummaryCard.jsx'

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  })
}

const OVERVIEW = { summary: null, recordCount: 4, latestDate: '2026-11-18', demo: false }

// Same shape as GET and POST /api/children/:childId/ai-summaries (WEB-62)
const SUMMARY = {
  id: 7,
  childId: 1,
  week: '2026-11-16',
  role: 'parent',
  label: 'AI-generated',
  summary: 'Deniz finished the puzzle.\nThree tasks are still open.',
  sources: [
    { type: 'task', id: 1, title: 'Finish a 24-piece puzzle', date: '2026-11-17' },
    { type: 'event', id: 5, title: 'Swimming lesson', date: '2026-11-18T16:00' },
    { type: 'event', id: 6, title: null, date: null },
    { type: 'observation', id: 4, title: 'Deniz named every animal.', date: '2026-11-17' },
  ],
  requestedBy: { id: 10, name: 'Ayşe Demir' },
  createdAt: '2026-12-01 18:16:00',
}

beforeEach(() => {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'test-jwt')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('AiSummaryCard (M8)', () => {
  it('opens an available week without submitting an empty or automatic AI request', async () => {
    const fetchMock = vi.fn(url => jsonResponse(url.endsWith('2026-11-16') ? OVERVIEW
      : { ...OVERVIEW, recordCount: 0 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<AiSummaryCard childId={1} initialWeek="2026-12-14" />)
    fireEvent.click(await screen.findByRole('button', { name: 'View week of Mon 16 Nov' }))
    expect(await screen.findByRole('button', { name: 'Get AI summary' })).toBeEnabled()
    expect(fetchMock.mock.calls.every(([, options]) => !options.method)).toBe(true)
  })

  it('ignores an answer that arrives after changing weeks', async () => {
    const pending = Promise.withResolvers()
    vi.stubGlobal('fetch', vi.fn((url, options) => options.method === 'POST'
      ? pending.promise : jsonResponse(OVERVIEW)))

    render(<AiSummaryCard childId={1} initialWeek="2026-11-16" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Get AI summary' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('button', { name: 'Get AI summary' })).toBeEnabled()
    await act(async () => pending.resolve(await jsonResponse(SUMMARY, 201)))
    expect(screen.queryByText('AI-generated')).not.toBeInTheDocument()
    expect(screen.getByText('No AI summary for this week yet.')).toBeInTheDocument()
  })

  it('shows the stored summary with the AI-generated label and links to its sources (FR-M8-04, FR-M8-05)', async () => {
    const fetchMock = vi.fn(() => jsonResponse({ ...OVERVIEW, summary: SUMMARY }))
    vi.stubGlobal('fetch', fetchMock)

    render(<AiSummaryCard childId={1} initialWeek="2026-11-16" />)

    const article = await screen.findByRole('article', { name: 'AI summary' })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/children/1/ai-summaries?overview=1&week=2026-11-16')
    expect(within(article).getByText('AI-generated')).toBeInTheDocument()
    expect(within(article).getByText(/Deniz finished the puzzle\./)).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Task: Finish a 24-piece puzzle' })).toHaveAttribute('href', '#task-1')
    expect(screen.getByRole('link', { name: 'Event: Swimming lesson' })).toHaveAttribute('href', '#event-5')
    expect(screen.getByText('Event (deleted)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Observation: Deniz named every animal.' })).toHaveAttribute(
      'href',
      '#observation-4'
    )
    expect(screen.getByText(/Requested by Ayşe Demir on/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Get a new summary' })).toBeInTheDocument()
  })

  it('requests a summary for the selected week when none is stored yet (FR-M8-01)', async () => {
    const fetchMock = vi.fn((url, options = {}) =>
      options.method === 'POST' ? jsonResponse(SUMMARY, 201) : jsonResponse(OVERVIEW)
    )
    vi.stubGlobal('fetch', fetchMock)

    render(<AiSummaryCard childId={1} initialWeek="2026-11-16" />)
    expect(await screen.findByText('No AI summary for this week yet.')).toBeInTheDocument()
    // A missing summary is not an error
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Get AI summary' }))

    expect(await screen.findByText('AI-generated')).toBeInTheDocument()
    const postCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
    expect(postCall[0]).toBe('/api/children/1/ai-summaries')
    expect(JSON.parse(postCall[1].body)).toEqual({ week: '2026-11-16' })
  })

  it('shows the server message in the card when the AI service is unavailable (FR-M8-08)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url, options = {}) =>
        options.method === 'POST'
          ? jsonResponse({ error: 'AI summary is not available right now. Please try again later.' }, 503)
          : jsonResponse(OVERVIEW)
      )
    )

    render(<AiSummaryCard childId={1} initialWeek="2026-11-16" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Get AI summary' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'AI summary is not available right now. Please try again later.'
    )
    // The user can try again
    expect(screen.getByRole('button', { name: 'Get AI summary' })).toBeEnabled()
  })

  it('keeps the stored summary when a new request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url, options = {}) =>
        options.method === 'POST'
          ? jsonResponse({ error: 'AI summary is not available right now. Please try again later.' }, 503)
          : jsonResponse({ ...OVERVIEW, summary: SUMMARY })
      )
    )

    render(<AiSummaryCard childId={1} initialWeek="2026-11-16" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Get a new summary' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/Deniz finished the puzzle\./)).toBeInTheDocument()
  })

  it('shows the message for a week without records', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url, options = {}) =>
        options.method === 'POST'
          ? jsonResponse({ error: 'There are no tasks, events or observations in this week to summarize.' }, 400)
          : jsonResponse(OVERVIEW)
      )
    )

    render(<AiSummaryCard childId={1} initialWeek="2026-11-30" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Get AI summary' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'There are no tasks, events or observations in this week to summarize.'
    )
  })

  it('loads the summary of another week from the week buttons', async () => {
    const fetchMock = vi.fn((url) => (url.endsWith('2026-11-16') ? jsonResponse({ ...OVERVIEW, summary: SUMMARY }) : jsonResponse(OVERVIEW)))
    vi.stubGlobal('fetch', fetchMock)

    render(<AiSummaryCard childId={1} initialWeek="2026-11-23" />)
    await screen.findByText('No AI summary for this week yet.')

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))

    expect(await screen.findByText('AI-generated')).toBeInTheDocument()
    expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/children/1/ai-summaries?overview=1&week=2026-11-16')
  })

  it('shows the server message when the stored summary cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Internal server error' }, 500)))
    render(<AiSummaryCard childId={1} initialWeek="2026-11-16" />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error')
  })

  it('shows a clear message when the user may not see the summary', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Forbidden: insufficient permissions.' }, 403)))

    render(<AiSummaryCard childId={1} initialWeek="2026-11-16" />)

    expect(await screen.findByRole('alert')).toHaveTextContent("You do not have access to this child's AI summary.")
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { TOKEN_STORAGE_KEY } from '../api/client.js'
import ObservationList from './ObservationList.jsx'
import ObservationForm, { MAX_OBSERVATION_LENGTH } from './ObservationForm.jsx'

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  })
}

// Same shape as GET /api/children/:childId/observations (WEB-52), newest first
const OBSERVATIONS = [
  {
    id: 2,
    childId: 1,
    authorId: 20,
    authorName: 'Mehmet Kaya',
    body: 'Counted to twenty without help.',
    observedOn: '2026-11-30',
    edited: true,
    createdAt: '2026-11-30 10:00:00',
    updatedAt: '2026-12-01 09:00:00',
  },
  {
    id: 1,
    childId: 1,
    authorId: 30,
    authorName: 'Zeynep Arslan',
    body: 'Shared toys with a friend.',
    observedOn: '2026-11-25',
    edited: false,
    createdAt: '2026-11-25 10:00:00',
    updatedAt: '2026-11-25 10:00:00',
  },
]

beforeEach(() => {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'test-jwt')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('ObservationList (M5)', () => {
  it('shows the observations newest first with author and date (FR-M5-02)', async () => {
    const fetchMock = vi.fn(() => jsonResponse(OBSERVATIONS))
    vi.stubGlobal('fetch', fetchMock)
    render(<ObservationList childId={1} />)

    await screen.findByText('Counted to twenty without help.')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/children/1/observations')
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Mehmet Kaya')).toBeTruthy()
    expect(within(items[1]).getByText('Shared toys with a friend.')).toBeTruthy()
  })

  it('marks an edited observation as "edited" (FR-M5-04)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse(OBSERVATIONS)))
    render(<ObservationList childId={1} />)

    const items = await screen.findAllByRole('listitem')
    expect(within(items[0]).getByText('edited')).toBeTruthy()
    expect(within(items[1]).queryByText('edited')).toBeNull()
  })

  it('shows the list read-only for the parent', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse(OBSERVATIONS)))
    render(<ObservationList childId={1} currentUserId={10} />)

    await screen.findByText('Counted to twenty without help.')
    expect(screen.queryByRole('button', { name: 'Add observation' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  })

  it('lets a specialist edit only their own observation (FR-M5-03)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse(OBSERVATIONS)))
    render(<ObservationList childId={1} currentUserId={20} canWrite />)

    const items = await screen.findAllByRole('listitem')
    expect(within(items[0]).getByRole('button', { name: 'Edit' })).toBeTruthy()
    expect(within(items[1]).queryByRole('button', { name: 'Edit' })).toBeNull()
  })

  it('shows a message when there are no observations', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse([])))
    render(<ObservationList childId={1} />)
    expect(await screen.findByText('No observations yet.')).toBeTruthy()
  })

  it('shows an access message for 403', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Forbidden' }, 403)))
    render(<ObservationList childId={1} />)
    expect((await screen.findByRole('alert')).textContent).toBe("You do not have access to this child's observations.")
  })

  it('adds an observation with POST and reloads the list (FR-M5-01)', async () => {
    const fetchMock = vi.fn((url, options = {}) =>
      options.method === 'POST' ? jsonResponse({ id: 3 }, 201) : jsonResponse([])
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<ObservationList childId={1} currentUserId={20} canWrite />)

    await screen.findByText('No observations yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Add observation' }))
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('Observation'), { target: { value: '  Read a story aloud.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByRole('button', { name: 'Add observation' })
    const post = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
    expect(post[0]).toBe('/api/children/1/observations')
    expect(JSON.parse(post[1].body)).toEqual({ body: 'Read a story aloud.', observedOn: '2026-12-01' })
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([, options]) => !options?.method).length).toBeGreaterThanOrEqual(2)
    )
  })

  it('edits an own observation with PUT', async () => {
    const fetchMock = vi.fn((url, options = {}) =>
      options.method === 'PUT' ? jsonResponse({ ...OBSERVATIONS[0], body: 'Counted to thirty.' }) : jsonResponse(OBSERVATIONS)
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<ObservationList childId={1} currentUserId={20} canWrite />)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const textarea = screen.getByLabelText('Observation')
    expect(textarea.value).toBe('Counted to twenty without help.')
    fireEvent.change(textarea, { target: { value: 'Counted to thirty.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(true))
    const put = fetchMock.mock.calls.find(([, options]) => options?.method === 'PUT')
    expect(put[0]).toBe('/api/observations/2')
    expect(JSON.parse(put[1].body)).toEqual({ body: 'Counted to thirty.', observedOn: '2026-11-30' })
  })

  it('shows the server error when saving fails', async () => {
    const fetchMock = vi.fn((url, options = {}) =>
      options.method === 'POST'
        ? jsonResponse({ error: 'Date must be in the format YYYY-MM-DD' }, 400)
        : jsonResponse([])
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<ObservationList childId={1} currentUserId={20} canWrite />)

    await screen.findByText('No observations yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Add observation' }))
    fireEvent.change(screen.getByLabelText('Observation'), { target: { value: 'Note' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Date must be in the format YYYY-MM-DD')
  })
})

describe('ObservationForm (M5)', () => {
  it('requires the observation text', () => {
    const onSubmit = vi.fn()
    render(<ObservationForm onSubmit={onSubmit} onCancel={() => {}} />)
    fireEvent.change(screen.getByLabelText('Observation'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert').textContent).toBe('Observation text is required.')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('requires a date', () => {
    const onSubmit = vi.fn()
    render(<ObservationForm onSubmit={onSubmit} onCancel={() => {}} />)
    fireEvent.change(screen.getByLabelText('Observation'), { target: { value: 'Note' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert').textContent).toBe('Date is required.')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('limits the text to the same length as the server', () => {
    render(<ObservationForm onSubmit={() => {}} onCancel={() => {}} />)
    expect(screen.getByLabelText('Observation').getAttribute('maxLength')).toBe(String(MAX_OBSERVATION_LENGTH))
  })

  it("starts with today's date for a new observation", () => {
    render(<ObservationForm onSubmit={() => {}} onCancel={() => {}} />)
    expect(screen.getByLabelText('Date').value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

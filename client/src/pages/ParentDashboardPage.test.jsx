import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../auth/useAuth.js'
import { TOKEN_STORAGE_KEY } from '../api/client.js'
import ParentDashboardPage from './ParentDashboardPage.jsx'

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  })
}

const PARENT_USER = { id: 1, name: 'Ayşe Demir', email: 'ayse.demir@example.com', role: 'parent' }
const DENIZ = { id: 1, parentId: 1, childAccountId: 5, name: 'Deniz Demir', birthDate: '2018-05-14' }
const EFE = { id: 2, parentId: 1, childAccountId: null, name: 'Efe Demir', birthDate: '2020-02-20' }

function taskOf(childId, title) {
  return {
    id: childId * 10,
    childId,
    assignedBy: { id: 2, name: 'Mehmet Kaya' },
    title,
    description: null,
    developmentArea: 'Language',
    dueDate: '2026-11-18',
    status: 'pending',
    doneAt: null,
    createdAt: '2026-11-14 10:00:00',
  }
}

// Answers the calls of the cards on the dashboard for both children
function mockApi(children) {
  const fetchMock = vi.fn((url, options = {}) => {
    if (url === '/api/children') {
      return jsonResponse(children)
    }
    const [, childId, resource] = url.match(/^\/api\/children\/(\d+)\/([a-z-]+)/) ?? []
    if (resource === 'tasks') {
      return options.method === 'POST'
        ? jsonResponse(taskOf(Number(childId), 'New task'), 201)
        : jsonResponse([taskOf(Number(childId), childId === '1' ? 'Read a picture book aloud' : 'Stack ten blocks')])
    }
    if (resource === 'stats') {
      return jsonResponse({ week: '2026-11-16', total: { due: 0, done: 0, rate: null }, byArea: [] })
    }
    if (resource === 'events' || resource === 'observations') {
      return jsonResponse([])
    }
    return jsonResponse({ error: 'Not found.' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user: PARENT_USER, loading: false, login: vi.fn(), logout: vi.fn() }}>
        <ParentDashboardPage />
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'parent-jwt')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('ParentDashboardPage', () => {
  it("shows the schedule, tasks, statistics, observations and AI summary of the parent's child", async () => {
    mockApi([DENIZ])
    renderPage()

    expect(await screen.findByText('Read a picture book aloud')).toBeInTheDocument()
    expect(screen.getByText('Welcome back, Ayşe Demir.')).toBeInTheDocument()
    for (const name of ['Weekly Schedule', 'Tasks', 'Weekly Statistics', 'Observations', 'AI Summary']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    // The parent reads the observations but does not write them (FR-M5-01)
    expect(screen.queryByRole('button', { name: 'Add observation' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Child')).not.toBeInTheDocument()
  })

  it('loads every card for the other child when the parent switches children', async () => {
    const fetchMock = mockApi([DENIZ, EFE])
    renderPage()
    expect(await screen.findByText('Read a picture book aloud')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Child'), { target: { value: '2' } })

    expect(await screen.findByText('Stack ten blocks')).toBeInTheDocument()
    expect(screen.queryByText('Read a picture book aloud')).not.toBeInTheDocument()
    const urls = fetchMock.mock.calls.map(([url]) => url)
    for (const resource of ['events', 'tasks', 'stats', 'observations', 'ai-summaries']) {
      expect(urls.some((url) => url.startsWith(`/api/children/2/${resource}`))).toBe(true)
    }
  })

  it('loads the statistics again after the parent assigns a task', async () => {
    const fetchMock = mockApi([DENIZ])
    const statsCalls = () => fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/children/1/stats')).length
    renderPage()
    await screen.findByText('Read a picture book aloud')
    await screen.findByText('No tasks this week')
    const before = statsCalls()

    fireEvent.click(screen.getByRole('button', { name: 'Assign task' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New task' } })
    fireEvent.change(screen.getByLabelText('Development area'), { target: { value: 'Language' } })
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-11-18' } })
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }))

    await waitFor(() => expect(statsCalls()).toBe(before + 1))
  })

  it('shows a message and no cards when no child profile is linked to the account', async () => {
    mockApi([])
    renderPage()

    expect(await screen.findByText('No child profile is linked to your account yet.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Tasks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'AI Summary' })).not.toBeInTheDocument()
  })

  it('shows the server message when the children cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Internal server error' }, 500)))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error')
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { TOKEN_STORAGE_KEY } from '../api/client.js'
import DocumentsPage from './DocumentsPage.jsx'

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  })
}

const DENIZ = { id: 1, parentId: 1, childAccountId: 5, name: 'Deniz Demir', birthDate: '2018-05-14' }
const EFE = { id: 2, parentId: 1, childAccountId: null, name: 'Efe Demir', birthDate: '2020-02-20' }

function documentOf(childId, fileName) {
  return {
    id: childId * 10,
    childId,
    fileName,
    fileType: 'PDF',
    size: 2048,
    uploadedBy: { id: 1, name: 'Ayşe Demir' },
    uploadedAt: '2026-11-05 09:30:00',
  }
}

// Answers the calls of the page: the parent's children and the documents of each child
function mockApi(children) {
  const fetchMock = vi.fn((url) => {
    if (url === '/api/children') {
      return jsonResponse(children)
    }
    if (url === '/api/children/1/documents') {
      return jsonResponse([documentOf(1, 'deniz-report.pdf')])
    }
    if (url === '/api/children/2/documents') {
      return jsonResponse([documentOf(2, 'efe-report.pdf')])
    }
    return jsonResponse({ error: 'Not found.' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'parent-jwt')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('DocumentsPage (M6)', () => {
  it("shows the documents of the parent's child (FR-M6-03)", async () => {
    mockApi([DENIZ])
    render(<DocumentsPage />)

    expect(screen.getByText('Loading...')).toBeInTheDocument()
    expect(await screen.findByText('deniz-report.pdf')).toBeInTheDocument()
    expect(screen.getByText('Documents of Deniz Demir')).toBeInTheDocument()
    // With one child there is nothing to choose
    expect(screen.queryByLabelText('Child')).not.toBeInTheDocument()
  })

  it('lets a parent with more than one child switch between their documents', async () => {
    mockApi([DENIZ, EFE])
    render(<DocumentsPage />)
    expect(await screen.findByText('deniz-report.pdf')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Child'), { target: { value: '2' } })

    expect(await screen.findByText('efe-report.pdf')).toBeInTheDocument()
    expect(screen.getByText('Documents of Efe Demir')).toBeInTheDocument()
    expect(screen.queryByText('deniz-report.pdf')).not.toBeInTheDocument()
  })

  it('shows a message and no upload form when no child profile is linked to the account', async () => {
    mockApi([])
    render(<DocumentsPage />)

    expect(await screen.findByText('No child profile is linked to your account yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument()
  })

  it('shows the server message when the children cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Internal server error' }, 500)))
    render(<DocumentsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error')
  })
})

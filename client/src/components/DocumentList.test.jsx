import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { TOKEN_STORAGE_KEY } from '../api/client.js'
import DocumentList from './DocumentList.jsx'
import { checkFile } from '../utils/documents.js'

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  })
}

// Same shape as GET /api/children/:childId/documents (WEB-55), newest first
const DOCUMENTS = [
  {
    id: 2,
    childId: 1,
    fileName: 'school-report-nov.pdf',
    fileType: 'PDF',
    size: 2048,
    uploadedBy: { id: 20, name: 'Mehmet Kaya' },
    uploadedAt: '2026-11-05 09:30:00',
  },
  {
    id: 1,
    childId: 1,
    fileName: 'drawing-scan.jpg',
    fileType: 'JPG',
    size: 4096,
    uploadedBy: { id: 10, name: 'Ayşe Demir' },
    uploadedAt: '2026-11-02 18:00:00',
  },
]

const pdfFile = () => new File(['%PDF-1.7'], 'report.pdf', { type: 'application/pdf' })

beforeEach(() => {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'test-jwt')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('DocumentList (M6)', () => {
  it('lists the documents with name, type, uploader and date (FR-M6-03)', async () => {
    const fetchMock = vi.fn(() => jsonResponse(DOCUMENTS))
    vi.stubGlobal('fetch', fetchMock)
    render(<DocumentList childId={1} />)

    await screen.findByText('school-report-nov.pdf')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/children/1/documents')
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('PDF')).toBeTruthy()
    expect(within(rows[0]).getByText('Mehmet Kaya')).toBeTruthy()
    expect(within(rows[0]).getByText('5 Nov 2026')).toBeTruthy()
    expect(within(rows[1]).getByText('drawing-scan.jpg')).toBeTruthy()
    expect(within(rows[0]).getByRole('button', { name: 'View school-report-nov.pdf' })).toBeTruthy()
    expect(within(rows[0]).getByRole('button', { name: 'Download school-report-nov.pdf' })).toBeTruthy()
  })

  it('shows a message when there are no documents', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse([])))
    render(<DocumentList childId={1} />)
    expect(await screen.findByText('No documents uploaded yet.')).toBeTruthy()
  })

  it('shows an access message for 403', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ error: 'Forbidden' }, 403)))
    render(<DocumentList childId={1} />)
    expect((await screen.findByRole('alert')).textContent).toBe("You do not have access to this child's documents.")
  })

  it('uploads the chosen file as form data and reloads the list (FR-M6-01)', async () => {
    const fetchMock = vi.fn((url, options = {}) =>
      options.method === 'POST' ? jsonResponse({ id: 3 }, 201) : jsonResponse([])
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<DocumentList childId={1} />)

    await screen.findByText('No documents uploaded yet.')
    expect(screen.getByRole('button', { name: 'Upload' }).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('File'), { target: { files: [pdfFile()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(true))
    const post = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
    expect(post[0]).toBe('/api/children/1/documents')
    expect(post[1].body).toBeInstanceOf(FormData)
    expect(post[1].body.get('file').name).toBe('report.pdf')
    expect(post[1].headers.Authorization).toBe('Bearer test-jwt')
    await waitFor(() => expect(fetchMock.mock.calls.filter(([, options]) => !options?.method).length).toBeGreaterThanOrEqual(2))
  })

  it('rejects a file of another type before uploading (FR-M6-02)', async () => {
    const fetchMock = vi.fn(() => jsonResponse([]))
    vi.stubGlobal('fetch', fetchMock)
    render(<DocumentList childId={1} />)

    await screen.findByText('No documents uploaded yet.')
    const docx = new File(['PK'], 'notes.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    fireEvent.change(screen.getByLabelText('File'), { target: { files: [docx] } })
    expect(screen.getByRole('alert').textContent).toBe('notes.docx: this file type is not allowed.')
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }))
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  it('shows the server error when the upload is rejected', async () => {
    const fetchMock = vi.fn((url, options = {}) =>
      options.method === 'POST'
        ? jsonResponse({ error: 'Only PDF, JPG and PNG files are allowed.' }, 400)
        : jsonResponse([])
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<DocumentList childId={1} />)

    await screen.findByText('No documents uploaded yet.')
    fireEvent.change(screen.getByLabelText('File'), { target: { files: [pdfFile()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Only PDF, JPG and PNG files are allowed.')
  })

  it('downloads a document with the token (FR-M6-04)', async () => {
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
    const fetchMock = vi.fn((url) =>
      url.startsWith('/api/documents/')
        ? Promise.resolve({ ok: true, status: 200, blob: async () => blob })
        : jsonResponse(DOCUMENTS)
    )
    vi.stubGlobal('fetch', fetchMock)
    URL.createObjectURL = vi.fn(() => 'blob:report')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<DocumentList childId={1} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Download school-report-nov.pdf' }))

    await waitFor(() => expect(click).toHaveBeenCalled())
    const call = fetchMock.mock.calls.find(([url]) => url.startsWith('/api/documents/'))
    expect(call[0]).toBe('/api/documents/2?download=1')
    expect(call[1].headers.Authorization).toBe('Bearer test-jwt')
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
  })

  it('explains a blocked preview without downloading the file instead', async () => {
    const fetchMock = vi.fn(() => jsonResponse(DOCUMENTS))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(window, 'open').mockReturnValue(null)
    render(<DocumentList childId={1} />)
    fireEvent.click(await screen.findByRole('button', { name: 'View school-report-nov.pdf' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/blocked the preview/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('opens a document in a new tab to view it (FR-M6-04)', async () => {
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
    const fetchMock = vi.fn((url) =>
      url.startsWith('/api/documents/')
        ? Promise.resolve({ ok: true, status: 200, blob: async () => blob })
        : jsonResponse(DOCUMENTS)
    )
    vi.stubGlobal('fetch', fetchMock)
    URL.createObjectURL = vi.fn(() => 'blob:report')
    URL.revokeObjectURL = vi.fn()
    const viewer = { location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(viewer)
    render(<DocumentList childId={1} />)

    fireEvent.click(await screen.findByRole('button', { name: 'View school-report-nov.pdf' }))

    await waitFor(() => expect(viewer.location.href).toBe('blob:report'))
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/documents/2')).toBe(true)
  })

  it('closes the new tab and shows the server message when a document cannot be opened', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url) =>
        url.startsWith('/api/documents/')
          ? jsonResponse({ error: 'The file of this document is missing' }, 404)
          : jsonResponse(DOCUMENTS)
      )
    )
    const viewer = { location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(viewer)
    render(<DocumentList childId={1} />)

    fireEvent.click(await screen.findByRole('button', { name: 'View school-report-nov.pdf' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The file of this document is missing')
    expect(viewer.close).toHaveBeenCalled()
  })
})

describe('checkFile (M6)', () => {
  it('accepts PDF, JPG and PNG files up to 10 MB', () => {
    expect(checkFile(pdfFile())).toBe('')
    expect(checkFile(new File(['x'], 'a.png', { type: 'image/png' }))).toBe('')
    expect(checkFile(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBe('')
  })

  it('rejects a missing file and files larger than 10 MB (FR-M6-02)', () => {
    expect(checkFile(null)).toBe('Choose a file to upload.')
    const big = { name: 'big.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 + 1 }
    expect(checkFile(big)).toBe('big.pdf: the file must be at most 10 MB.')
  })
})

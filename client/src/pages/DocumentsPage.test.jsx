import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import DocumentsPage from './DocumentsPage.jsx'

function response(body, status = 200) {
  return Promise.resolve({ ok: status === 200, status, json: async () => body })
}

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

it('switches documents and keeps the selection when the page reopens', async () => {
  const children = [{ id: 1, name: 'Deniz' }, { id: 2, name: 'Ege' }]
  const fetchMock = vi.fn(url => response(url === '/api/children' ? children : []))
  vi.stubGlobal('fetch', fetchMock)
  const first = render(<DocumentsPage />)

  await screen.findByText('No documents uploaded yet.')
  fireEvent.change(screen.getByLabelText('Child'), { target: { value: '2' } })
  expect(await screen.findByText('Reports and files for Ege')).toBeInTheDocument()
  expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/children/2/documents')
  first.unmount()
  render(<DocumentsPage />)
  expect(await screen.findByLabelText('Child')).toHaveValue('2')
  expect(fetchMock.mock.calls.at(-1)[0]).toBe('/api/children/2/documents')
})

it('does not request documents for a remembered child who is no longer listed', async () => {
  sessionStorage.setItem('parent_child', '2')
  const fetchMock = vi.fn(() => response([]))
  vi.stubGlobal('fetch', fetchMock)
  render(<DocumentsPage />)
  expect(await screen.findByText(/No child profile/)).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('distinguishes a failed child request from an empty account', async () => {
  vi.stubGlobal('fetch', vi.fn(() => response({ error: 'Try again.' }, 500)))
  render(<DocumentsPage />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again.')
  expect(screen.queryByText(/No child profile/)).toBeNull()
})

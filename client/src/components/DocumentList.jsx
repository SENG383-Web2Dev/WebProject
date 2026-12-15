import { useEffect, useRef, useState } from 'react'
import {
  fetchChildDocumentsRequest,
  fetchDocumentFileRequest,
  uploadDocumentRequest,
} from '../api/client.js'
import { CloudUpload, Files, Download, Eye } from 'lucide-react'
import { checkFile, formatUploadDate } from '../utils/documents.js'

// The object URL of a viewed or downloaded file is freed after a minute
const URL_LIFETIME_MS = 60 * 1000

/**
 * Documents of one child (FR-M6-01 to FR-M6-04): an upload form and the list of documents
 * with name, type, uploader and date, each with View and Download.
 * Used on the parent's Documents page and on the specialist's child workspace; the child never sees it (FR-M6-05).
 */
function DocumentList({ childId, title = 'Documents' }) {
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const fileInputRef = useRef(null)

  const [openingId, setOpeningId] = useState(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    if (!childId) {
      return
    }
    let ignore = false

    async function loadDocuments() {
      setLoading(true)
      setLoadError('')
      try {
        const data = await fetchChildDocumentsRequest(childId)
        if (!ignore) {
          setDocuments(data)
        }
      } catch (error) {
        if (!ignore) {
          setDocuments([])
          setLoadError(
            error.status === 403
              ? "You do not have access to this child's documents."
              : error.message || 'Could not load the documents.'
          )
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadDocuments()
    return () => {
      ignore = true
    }
  }, [childId, reloadKey])

  function handleFileChange(event) {
    const chosen = event.target.files?.[0] ?? null
    setFile(chosen)
    setUploadError(chosen ? checkFile(chosen) : '')
  }

  async function handleUpload(event) {
    event.preventDefault()
    const message = checkFile(file)
    if (message) {
      setUploadError(message)
      return
    }
    setUploading(true)
    setUploadError('')
    try {
      await uploadDocumentRequest(childId, file)
      setFile(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      setReloadKey((key) => key + 1)
    } catch (error) {
      setUploadError(error.message || 'Could not upload the document.')
    } finally {
      setUploading(false)
    }
  }

  async function openDocument(document, download) {
    setOpeningId(document.id)
    setActionError('')
    // The tab is opened before the file is fetched, so the browser does not block it as a pop-up
    let viewer
    try {
      if (!download) {
        viewer = window.open('', '_blank')
        if (!viewer) {
          setActionError('Your browser blocked the preview. Allow pop-ups or use Download.')
          return
        }
        viewer.opener = null
      }
      const blob = await fetchDocumentFileRequest(document.id, { download })
      const url = URL.createObjectURL(blob)
      if (viewer) {
        viewer.location.href = url
      } else {
        const link = window.document.createElement('a')
        link.href = url
        link.download = document.fileName
        window.document.body.appendChild(link)
        link.click()
        link.remove()
      }
      setTimeout(() => URL.revokeObjectURL(url), URL_LIFETIME_MS)
    } catch (error) {
      viewer?.close()
      setActionError(error.message || 'Could not open the document.')
    } finally {
      setOpeningId(null)
    }
  }

  function renderDocuments() {
    if (loading) {
      return <p className="card-text">Loading documents...</p>
    }
    if (loadError) {
      return (
        <p className="alert-error" role="alert">
          {loadError}
        </p>
      )
    }
    if (documents.length === 0) {
      return <p className="card-text">No documents uploaded yet.</p>
    }

    return (
      <div className="table-wrapper">
        <table className="specialists-table document-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Uploaded by</th>
              <th scope="col">Date</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {documents.map((document) => (
              <tr key={document.id} id={`document-${document.id}`}>
                <td className="document-name">{document.fileName}</td>
                <td>{document.fileType}</td>
                <td>{document.uploadedBy?.name ?? 'Unknown'}</td>
                <td className="task-nowrap">{formatUploadDate(document.uploadedAt)}</td>
                <td className="document-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openDocument(document, false)}
                    disabled={openingId !== null}
                    aria-label={`View ${document.fileName}`}
                  >
                    <Eye size={15} /> View
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openDocument(document, true)}
                    disabled={openingId !== null}
                    aria-label={`Download ${document.fileName}`}
                  >
                    <Download size={15} /> Download
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="document-section">
      <h2><Files /> {title}</h2>

      <form className="event-form document-upload" onSubmit={handleUpload} noValidate>
        <h3><CloudUpload size={23} /> Upload a document</h3>
        <div className="form-field">
          <label htmlFor={`document-file-${childId}`}>File</label>
          <input
            id={`document-file-${childId}`}
            disabled={uploading}
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={handleFileChange}
          />
        </div>
        <p className="form-hint">PDF, JPG or PNG, up to 10 MB.</p>
        {uploadError && (
          <p className="alert-error" role="alert">
            {uploadError}
          </p>
        )}
        <div className="event-form-actions">
          <button type="submit" className="btn-primary" disabled={uploading || !file || Boolean(checkFile(file))}>
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </form>

      {actionError && (
        <p className="alert-error" role="alert">
          {actionError}
        </p>
      )}

      {renderDocuments()}
    </div>
  )
}

export default DocumentList

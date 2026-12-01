import { useEffect, useState } from 'react'
import { fetchParentChildrenRequest } from '../api/client.js'
import DocumentList from '../components/DocumentList.jsx'

/**
 * Parent's Documents page (M6): upload, list, view and download the documents of the selected child
 * (FR-M6-01 to FR-M6-04). Specialists use the same list on their child workspace.
 */
function DocumentsPage() {
  const [children, setChildren] = useState([])
  const [selectedChildId, setSelectedChildId] = useState(null)
  const [loadingChildren, setLoadingChildren] = useState(true)
  const [childrenError, setChildrenError] = useState('')

  useEffect(() => {
    let ignore = false

    async function loadChildren() {
      setLoadingChildren(true)
      setChildrenError('')
      try {
        const data = await fetchParentChildrenRequest()
        if (!ignore) {
          setChildren(data)
          setSelectedChildId(data[0]?.id ?? null)
        }
      } catch (error) {
        if (!ignore) {
          setChildrenError(error.message || 'Could not load children.')
        }
      } finally {
        if (!ignore) {
          setLoadingChildren(false)
        }
      }
    }

    loadChildren()
    return () => {
      ignore = true
    }
  }, [])

  const selectedChild = children.find((child) => child.id === selectedChildId)

  return (
    <section className="page-container">
      <div className="page-header">
        <div>
          <h1>Documents</h1>
          <p className="page-subtitle">
            {selectedChild ? `Documents of ${selectedChild.name}` : "Your child's reports and files"}
          </p>
        </div>
      </div>

      {childrenError && (
        <p className="alert-error" role="alert">
          {childrenError}
        </p>
      )}

      {children.length > 1 && (
        <div className="child-switcher">
          <label htmlFor="documents-child-select">Child</label>
          <select
            id="documents-child-select"
            value={selectedChildId ?? ''}
            onChange={(event) => setSelectedChildId(Number(event.target.value))}
          >
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="page-card">
        {loadingChildren ? (
          <p className="card-text">Loading...</p>
        ) : selectedChildId ? (
          <DocumentList key={selectedChildId} childId={selectedChildId} />
        ) : (
          <>
            <h2>Documents</h2>
            <p className="card-text">No child profile is linked to your account yet.</p>
          </>
        )}
      </div>
    </section>
  )
}

export default DocumentsPage

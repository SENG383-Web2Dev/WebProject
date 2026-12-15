import DocumentList from '../components/DocumentList.jsx'
import useParentChildren from './useParentChildren.js'

export default function DocumentsPage() {
  const { children, activeChild, setSelectedChildId, loadingChildren, childrenError } = useParentChildren()

  return (
    <section className="page-container">
      <header className="page-hero">
        <h1>Documents</h1>
        <p>{activeChild ? `Reports and files for ${activeChild.name}` : "Your child's reports and files"}</p>
        {children.length > 1 && (
          <select aria-label="Child" value={activeChild.id}
            onChange={event => setSelectedChildId(Number(event.target.value))}>
            {children.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        )}
      </header>
      <div className="page-card">
        {childrenError ? <p className="alert-error" role="alert">{childrenError}</p>
          : activeChild ? <DocumentList key={activeChild.id} childId={activeChild.id} title="Shared files" />
          : <p className="card-text">{loadingChildren ? 'Loading...' : 'No child profile is linked to your account yet.'}</p>}
      </div>
    </section>
  )
}

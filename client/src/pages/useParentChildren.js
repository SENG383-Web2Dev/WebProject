import { useEffect, useState } from 'react'
import { fetchParentChildrenRequest } from '../api/client.js'

// Keep the same child when moving between Dashboard, Specialists and Documents.
// Only use the remembered selection if the API still lists it for this parent.
export default function useParentChildren() {
  const [children, setChildren] = useState([])
  const [loadingChildren, setLoading] = useState(true)
  const [childrenError, setError] = useState('')
  const [selection, setSelection] = useState(() => Number(sessionStorage.getItem('parent_child')))

  useEffect(() => {
    let ignore = false
    fetchParentChildrenRequest()
      .then(data => { if (!ignore) setChildren(data) })
      .catch(error => { if (!ignore) setError(error.message || 'Could not load children.') })
      .finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [])

  function setSelectedChildId(id) {
    sessionStorage.setItem('parent_child', String(id))
    setSelection(id)
  }

  const activeChild = children.find(child => child.id === selection) ?? children[0]
  return {
    children, loadingChildren, childrenError, activeChild,
    selectedChildId: activeChild?.id, setSelectedChildId,
  }
}

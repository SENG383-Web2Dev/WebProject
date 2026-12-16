export const SESSION_EXPIRED = 'session-expired'
export const TOKEN_STORAGE_KEY = 'auth_token'

export const SPECIALIST_TYPES = [
  'Teacher',
  'Psychologist',
  'Doctor',
  'Special education teacher',
  'Coach',
]

/**
 * Custom error carrying an HTTP status code from API responses.
 */
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY)
  sessionStorage.removeItem('parent_child')
}

async function sendRequest(path, options) {
  let response
  try {
    response = await fetch(path, options)
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.')
  }

  const token = getStoredToken()
  if (response.status === 401 && token && options.headers.Authorization === `Bearer ${token}`) {
    window.dispatchEvent(new Event(SESSION_EXPIRED))
  }
  return response
}

/**
 * Fetch wrapper that attaches the stored JWT and parses JSON responses.
 * Throws ApiError for non-2xx responses.
 */
export async function apiFetch(path, options = {}) {
  const { skipAuth = false, headers: customHeaders = {}, body, ...rest } = options
  const headers = { ...customHeaders }

  if (!skipAuth) {
    const token = getStoredToken()
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
  }

  let preparedBody = body
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData && typeof body !== 'string') {
    preparedBody = JSON.stringify(body)
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json'
    }
  } else if (typeof body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await sendRequest(path, {
    ...rest,
    headers,
    body: preparedBody,
  })

  if (response.status === 204) {
    return null
  }

  let data = null
  const contentType = response.headers?.get?.('content-type') || ''
  if (typeof response.json === 'function' && (!contentType || contentType.includes('application/json'))) {
    try {
      data = await response.json()
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const message = data?.error || `Request failed with status ${response.status}`
    throw new ApiError(response.status, message)
  }

  return data
}

export function loginRequest(email, password) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email, password },
    skipAuth: true,
  })
}

export function fetchMeRequest() {
  return apiFetch('/api/auth/me')
}

export function logoutRequest() {
  return apiFetch('/api/auth/logout', { method: 'POST' })
}

export function fetchParentChildrenRequest() {
  return apiFetch('/api/children')
}

export function fetchChildProfileRequest(childId) {
  return apiFetch(`/api/children/${childId}`)
}

export function fetchChildSpecialistsRequest(childId) {
  return apiFetch(`/api/children/${childId}/specialists`)
}

export function linkSpecialistRequest(childId, { email, specialistType }) {
  return apiFetch(`/api/children/${childId}/specialists`, {
    method: 'POST',
    body: { email, specialistType },
  })
}

export function unlinkSpecialistRequest(childId, specialistId) {
  return apiFetch(`/api/children/${childId}/specialists/${specialistId}`, {
    method: 'DELETE',
  })
}

export function fetchSpecialistChildrenRequest() {
  return apiFetch('/api/specialist/children')
}

// M3 Weekly schedule (WEB-45)
export function fetchChildEventsRequest(childId, week) {
  return apiFetch(`/api/children/${childId}/events?week=${encodeURIComponent(week)}`)
}

export function createEventRequest(childId, { title, startTime, endTime }) {
  return apiFetch(`/api/children/${childId}/events`, {
    method: 'POST',
    body: { title, startTime, endTime },
  })
}

export function updateEventRequest(eventId, { title, startTime, endTime }) {
  return apiFetch(`/api/events/${eventId}`, {
    method: 'PUT',
    body: { title, startTime, endTime },
  })
}

export function deleteEventRequest(eventId) {
  return apiFetch(`/api/events/${eventId}`, { method: 'DELETE' })
}

// M4 Tasks (WEB-48). Same fixed list as DEVELOPMENT_AREAS in server/src/services/taskService.js (FR-M4-06)
export const DEVELOPMENT_AREAS = ['Language', 'Motor', 'Social-emotional', 'Cognitive', 'Self-care']

export function fetchChildTasksRequest(childId) {
  return apiFetch(`/api/children/${childId}/tasks`)
}

export function createTaskRequest(childId, { title, description, developmentArea, dueDate }) {
  return apiFetch(`/api/children/${childId}/tasks`, {
    method: 'POST',
    body: { title, description, developmentArea, dueDate },
  })
}

export function markTaskDoneRequest(taskId) {
  return apiFetch(`/api/tasks/${taskId}/done`, { method: 'PATCH' })
}

// M7 Weekly statistics (WEB-59)
export function fetchChildStatsRequest(childId, week) {
  return apiFetch(`/api/children/${childId}/stats?week=${encodeURIComponent(week)}`)
}

// M8 AI summary (WEB-63)
export function fetchAiSummaryRequest(childId, week) {
  return apiFetch(`/api/children/${childId}/ai-summaries?overview=1&week=${encodeURIComponent(week)}`)
}

export function createAiSummaryRequest(childId, week) {
  return apiFetch(`/api/children/${childId}/ai-summaries`, { method: 'POST', body: { week } })
}

// M5 Specialist entries (WEB-53)
export function fetchChildObservationsRequest(childId) {
  return apiFetch(`/api/children/${childId}/observations`)
}

export function createObservationRequest(childId, { body, observedOn }) {
  return apiFetch(`/api/children/${childId}/observations`, {
    method: 'POST',
    body: { body, observedOn },
  })
}

export function updateObservationRequest(observationId, { body, observedOn }) {
  return apiFetch(`/api/observations/${observationId}`, {
    method: 'PUT',
    body: { body, observedOn },
  })
}

// M6 Documents (WEB-56). Same rules as server/src/services/documentService.js (FR-M6-01, FR-M6-02)
export const DOCUMENT_TYPES = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
}
export const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024

export function fetchChildDocumentsRequest(childId) {
  return apiFetch(`/api/children/${childId}/documents`)
}

export function uploadDocumentRequest(childId, file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiFetch(`/api/children/${childId}/documents`, { method: 'POST', body: formData })
}

/**
 * Fetches the file of a document as a Blob. A plain link cannot send the JWT, so the client
 * downloads the file with the token and opens or saves it from memory (FR-M6-04).
 */
export async function fetchDocumentFileRequest(documentId, { download = false } = {}) {
  const headers = {}
  const token = getStoredToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  const response = await sendRequest(`/api/documents/${documentId}${download ? '?download=1' : ''}`, { headers })
  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    try {
      message = (await response.json())?.error || message
    } catch {
      // the error body was not JSON
    }
    throw new ApiError(response.status, message)
  }
  return response.blob()
}

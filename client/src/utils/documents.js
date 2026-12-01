import { DOCUMENT_TYPES, MAX_DOCUMENT_SIZE } from '../api/client.js'

// M6 Documents (WEB-56): helpers for the document list

export function formatUploadDate(uploadedAt) {
  // uploaded_at is stored by SQLite in UTC as "YYYY-MM-DD HH:MM:SS"
  const date = new Date(`${uploadedAt.replace(' ', 'T')}Z`)
  if (Number.isNaN(date.getTime())) {
    return uploadedAt
  }
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Checks the chosen file before it is sent; the server checks it again (FR-M6-02)
export function checkFile(file) {
  if (!file) {
    return 'Choose a file to upload.'
  }
  if (!DOCUMENT_TYPES[file.type]) {
    return `${file.name}: this file type is not allowed.`
  }
  if (file.size > MAX_DOCUMENT_SIZE) {
    return `${file.name}: the file must be at most 10 MB.`
  }
  return ''
}

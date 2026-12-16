import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { USERS, apiStatuses, login, loginInNewSession, ownChildProfileId } from './helpers.js'

// M6 Documents (FR-M6-01 to FR-M6-05). The seed has no documents. Uploaded files are saved in
// server/uploads/e2e, which scripts/start-api.js empties before each run.

// A real PNG image of 1 x 1 pixel
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)

test.describe('Documents', () => {
  test('the parent uploads a document, the specialist downloads it, and the child has no access', async ({
    page,
    browser,
    baseURL,
  }) => {
    const section = page.locator('.document-section')
    const fileInput = section.getByLabel('File')
    const uploadButton = section.getByRole('button', { name: 'Upload' })

    await login(page, USERS.parent)
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Documents' }).click()
    await expect(page.getByText('Reports and files for Deniz Demir')).toBeVisible()
    await expect(section).toContainText('No documents uploaded yet.')

    // Error case: another file type is rejected before the upload (FR-M6-02)
    await fileInput.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Notes') })
    await expect(section.getByRole('alert')).toHaveText('notes.txt: this file type is not allowed.')

    // Error case: a text file renamed to .png passes the check in the browser, but the server checks its content
    await fileInput.setInputFiles({ name: 'renamed.png', mimeType: 'image/png', buffer: Buffer.from('Notes') })
    await expect(section.getByRole('alert')).toHaveCount(0)
    await uploadButton.click()
    await expect(section.getByRole('alert')).toHaveText('Only PDF, JPG and PNG files are allowed.')
    await expect(section).toContainText('No documents uploaded yet.')

    // A real image is uploaded and listed with its name, type, uploader and date (FR-M6-01, FR-M6-03)
    await fileInput.setInputFiles({ name: 'çizim-aralık.png', mimeType: 'image/png', buffer: PNG })
    await uploadButton.click()
    const row = section.getByRole('row').filter({ hasText: 'çizim-aralık.png' })
    await expect(row.getByRole('cell').nth(1)).toHaveText('PNG')
    await expect(row.getByRole('cell').nth(2)).toHaveText('Ayşe Demir')
    await expect(row.getByRole('cell').nth(3)).toHaveText(/^\d{1,2} \w+ \d{4}$/)

    // View opens the document in a new tab (FR-M6-04)
    const viewerPromise = page.waitForEvent('popup')
    await row.getByRole('button', { name: 'View çizim-aralık.png' }).click()
    const viewer = await viewerPromise
    await expect(viewer).toHaveURL(/^blob:/)
    await viewer.close()

    // The linked specialist sees the same document and downloads the same file (FR-M6-04)
    const specialistPage = await loginInNewSession(browser, baseURL, USERS.specialist)
    const downloadPromise = specialistPage.waitForEvent('download')
    await specialistPage.getByRole('button', { name: 'Download çizim-aralık.png' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('çizim-aralık.png')
    expect((await readFile(await download.path())).equals(PNG)).toBe(true)

    // The child cannot open the Documents page, and the API rejects the list and the file (FR-M6-05)
    const documentId = (await row.getAttribute('id')).replace('document-', '')
    const childPage = await loginInNewSession(browser, baseURL, USERS.child)
    const childId = await ownChildProfileId(childPage)
    expect(
      await apiStatuses(childPage, [`/api/children/${childId}/documents`, `/api/documents/${documentId}`])
    ).toEqual([403, 403])
    await childPage.goto('/parent/documents')
    await expect(childPage).toHaveURL(USERS.child.home)

    await specialistPage.context().close()
    await childPage.context().close()
  })
})

import { test, expect } from '@playwright/test'
import { UNLINKED_SPECIALIST, USERS, apiStatuses, login } from './helpers.js'

// Critical Flow 2 (SRS Section 4, SDD Section 5): the parent links and unlinks a specialist.
// FR-M2-01, FR-M2-02, FR-M2-04, FR-M2-05, FR-M2-06. Selin Öz is registered but not linked in the seed.
test.describe('Flow 2: the parent links and unlinks a specialist', () => {
  test('a linked specialist sees the child, and after the unlink every request about the child gets 403', async ({
    page,
    browser,
    baseURL,
  }) => {
    const selin = UNLINKED_SPECIALIST

    await login(page, USERS.parent)
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Specialists' }).click()
    await expect(page.getByRole('heading', { name: 'Specialists of Deniz Demir' })).toBeVisible()
    const emailInput = page.getByLabel("Specialist's email")
    const linkButton = page.getByRole('button', { name: 'Link', exact: true })

    // Error case: no registered specialist with this email (FR-M2-02)
    await emailInput.fill('nobody@example.com')
    await linkButton.click()
    await expect(page.getByRole('alert')).toHaveText('No registered specialist with this email.')

    // The parent links Selin by email (FR-M2-01)
    await emailInput.fill(selin.email)
    await page.getByLabel('Type').selectOption('Coach')
    await linkButton.click()
    await expect(page.getByRole('status')).toHaveText('Selin Öz linked as Coach.')
    await expect(page.getByRole('row').filter({ hasText: selin.email })).toContainText('Coach')

    // Selin now has Deniz in her list of children (FR-M2-05)
    const selinContext = await browser.newContext({ baseURL })
    const selinPage = await selinContext.newPage()
    await login(selinPage, selin)
    await expect(selinPage.getByRole('button', { name: /Deniz Demir/ })).toContainText('Coach · Parent: Ayşe Demir')
    await expect(selinPage.getByRole('heading', { name: 'Deniz Demir', level: 2 })).toBeVisible()

    const childId = await selinPage.evaluate(async () => {
      const response = await fetch('/api/specialist/children', {
        headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
      })
      const children = await response.json()
      return children[0].id
    })
    // A request about the child for each module the specialist can use
    const childPaths = [
      `/api/children/${childId}`,
      `/api/children/${childId}/events?week=2026-11-16`,
      `/api/children/${childId}/tasks`,
      `/api/children/${childId}/stats?week=2026-11-16`,
      `/api/children/${childId}/observations`,
      `/api/children/${childId}/documents`,
    ]
    expect(await apiStatuses(selinPage, childPaths)).toEqual([200, 200, 200, 200, 200, 200])

    // The parent unlinks Selin and confirms (FR-M2-04)
    await page.getByRole('button', { name: 'Unlink Selin Öz' }).click()
    const dialog = page.getByRole('dialog', { name: 'Unlink Selin Öz?' })
    await dialog.getByRole('button', { name: 'Unlink', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('row').filter({ hasText: selin.email })).toHaveCount(0)

    // Selin's token is still valid, but every request about the child is now rejected with 403 (FR-M2-06)
    expect(await apiStatuses(selinPage, childPaths)).toEqual([403, 403, 403, 403, 403, 403])
    await selinPage.reload()
    await expect(selinPage.getByText('No children are currently linked to your account.')).toBeVisible()
    await selinContext.close()
  })
})

import { test, expect } from '@playwright/test'
import { USERS, login } from './helpers.js'

// Critical Flow 1 (SRS Section 4, SDD Section 5): a specialist assigns a task and the child completes it.
// FR-M1-01, FR-M4-01 to FR-M4-05. The specialist and the child are logged in at the same time in two
// browser contexts, like two people on two computers.
test.describe('Flow 1: a specialist assigns a task and the child completes it', () => {
  test('the child gets the task and marks it as done, and the specialist sees it as done', async ({
    page,
    browser,
    baseURL,
  }) => {
    // The specialist assigns "Read for 20 minutes" to Deniz
    await login(page, USERS.specialist)
    await expect(page.getByRole('heading', { name: 'Deniz Demir', level: 2 })).toBeVisible()
    await page.getByRole('button', { name: 'Assign task' }).click()

    const form = page.locator('form', { has: page.getByRole('heading', { name: 'Assign task' }) })
    // Error case: the title is missing, so the task is not assigned (FR-M4-05)
    await form.getByLabel('Development area').selectOption('Language')
    await form.getByRole('button', { name: 'Assign', exact: true }).click()
    await expect(form.getByRole('alert')).toHaveText('Title is required.')

    await form.getByLabel('Title').fill('Read for 20 minutes')
    // Due in the week after the seed tasks, so the AI summary of the seed week (Flow 3) does not change
    await form.getByLabel('Due date').fill('2026-11-25')
    await form.getByRole('button', { name: 'Assign', exact: true }).click()
    await expect(form).toHaveCount(0)

    const specialistRow = page.getByRole('row').filter({ hasText: 'Read for 20 minutes' })
    await expect(specialistRow).toContainText('Language')
    await expect(specialistRow).toContainText('Mehmet Kaya')
    await expect(specialistRow).toContainText('Pending')

    // The child sees the new task in "My Tasks" and marks it as done (FR-M4-02, FR-M4-03)
    const childContext = await browser.newContext({ baseURL })
    const childPage = await childContext.newPage()
    await login(childPage, USERS.child)
    const childTask = childPage.locator('.task-list').getByRole('listitem').filter({ hasText: 'Read for 20 minutes' })
    await expect(childTask).toContainText('Due Wed 25 Nov · Language')
    await childTask.getByRole('button', { name: 'Mark as done' }).click()
    await expect(childTask).toContainText('✓ Done')
    await childContext.close()

    // The specialist opens the task list again and sees the status "Done" (FR-M4-04)
    await page.reload()
    await expect(page.getByRole('row').filter({ hasText: 'Read for 20 minutes' })).toContainText('Done')
  })
})

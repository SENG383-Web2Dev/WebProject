import { test, expect } from '@playwright/test'
import { USERS, login } from './helpers.js'

// M4 Tasks: the task list for the child and the status list for the parent (FR-M4-02, FR-M4-03, FR-M4-04).
// Seed data: Deniz has four tasks; "Finish a 24-piece puzzle" is already done.
// The spec files share one database and Flow 1 adds a task, so these tests check the seed tasks by title
// instead of counting all tasks.
const SEED_TASK_TITLES = [
  'Finish a 24-piece puzzle',
  'Read a picture book aloud',
  'Button up your own shirt',
  'Play a turn-taking board game',
]

test.describe('Task list', () => {
  test('the child sees their tasks and marks one as done', async ({ page }) => {
    await login(page, USERS.child)

    await expect(page.getByRole('heading', { name: 'My Tasks' })).toBeVisible()
    const tasks = page.locator('.task-list').getByRole('listitem')
    for (const title of SEED_TASK_TITLES) {
      await expect(tasks.filter({ hasText: title })).toHaveCount(1)
    }
    await expect(tasks.filter({ hasText: 'Finish a 24-piece puzzle' })).toContainText('✓ Done')

    const readTask = tasks.filter({ hasText: 'Read a picture book aloud' })
    await expect(readTask).toContainText('Due Wed 18 Nov · Language')
    await readTask.getByRole('button', { name: 'Mark as done' }).click()
    await expect(readTask).toContainText('✓ Done')
    await expect(readTask.getByRole('button', { name: 'Mark as done' })).toHaveCount(0)

    // The change is saved on the server, so it is still done after a reload
    await page.reload()
    await expect(page.locator('.task-list').getByRole('listitem').filter({ hasText: 'Read a picture book aloud' }))
      .toContainText('✓ Done')
  })

  test("the parent sees the status of all of the child's tasks", async ({ page }) => {
    await login(page, USERS.parent)

    await expect(page.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible()
    const rows = page.getByRole('row')
    for (const title of SEED_TASK_TITLES) {
      await expect(rows.filter({ hasText: title })).toHaveCount(1)
    }

    const puzzle = rows.filter({ hasText: 'Finish a 24-piece puzzle' })
    await expect(puzzle).toContainText('Cognitive')
    await expect(puzzle).toContainText('Mehmet Kaya')
    await expect(puzzle).toContainText('Done')

    await expect(rows.filter({ hasText: 'Button up your own shirt' })).toContainText('Pending')
    // The parent can assign tasks but cannot mark them as done
    await expect(page.getByRole('button', { name: 'Assign task' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mark as done' })).toHaveCount(0)
  })
})

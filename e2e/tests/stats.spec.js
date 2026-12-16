import { test, expect } from '@playwright/test'
import { USERS, apiStatuses, login, loginInNewSession, ownChildProfileId } from './helpers.js'

// M7 Weekly statistics (FR-M7-01 to FR-M7-04). The test adds its own tasks in a week without any,
// so the numbers do not depend on the tasks of the seed or of the other tests.
const WEEK = '2026-12-07'
const NOW = new Date('2026-12-09T10:00:00')

async function assignTask(page, { title, area, dueDate }) {
  await page.getByRole('button', { name: 'Assign task' }).click()
  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Assign task' }) })
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Development area').selectOption(area)
  await form.getByLabel('Due date').fill(dueDate)
  await form.getByRole('button', { name: 'Assign', exact: true }).click()
  await expect(form).toHaveCount(0)
}

test.describe('Weekly statistics', () => {
  test('the completion rate follows the tasks of the week, in total and by development area', async ({
    page,
    browser,
    baseURL,
  }) => {
    await page.clock.setFixedTime(NOW)
    await login(page, USERS.specialist)
    const stats = page.locator('.weekly-stats')
    await expect(stats.locator('.week-range')).toHaveText('7 Dec 2026 – 13 Dec 2026')
    // No tasks are due in this week yet, so there is a message instead of a rate (FR-M7-04)
    await expect(stats).toContainText('No tasks this week')

    // The specialist assigns two tasks, and the statistics on the same page are updated
    await assignTask(page, { title: 'Tell a story about a picture', area: 'Language', dueDate: '2026-12-09' })
    await expect(stats).toContainText('(0 of 1)')
    await assignTask(page, { title: 'Cut out a paper circle', area: 'Motor', dueDate: '2026-12-10' })
    await expect(stats).toContainText('(0 of 2)')
    await expect(stats.locator('.stats-total-rate')).toHaveText('0%')

    // The child finishes one of them; the child has no statistics (FR-M7-03)
    const childPage = await loginInNewSession(browser, baseURL, USERS.child, { now: NOW })
    const storyTask = childPage.locator('.task-list').getByRole('listitem').filter({ hasText: 'Tell a story about a picture' })
    await storyTask.getByRole('button', { name: 'Mark as done' }).click()
    await expect(storyTask).toContainText('✓ Done')
    await expect(childPage.getByRole('heading', { name: 'Weekly Statistics' })).toHaveCount(0)
    const childId = await ownChildProfileId(childPage)
    expect(await apiStatuses(childPage, [`/api/children/${childId}/stats?week=${WEEK}`])).toEqual([403])

    // The parent sees 1 of 2 tasks done, and the rate of each area (FR-M7-01, FR-M7-02, FR-M7-03)
    const parentPage = await loginInNewSession(browser, baseURL, USERS.parent, { now: NOW })
    const parentStats = parentPage.locator('.weekly-stats')
    await expect(parentStats.locator('.stats-total-rate')).toHaveText('50%')
    await expect(parentStats).toContainText('(1 of 2)')
    const areaRow = (area) => parentStats.getByRole('row').filter({ hasText: area })
    await expect(areaRow('Language')).toContainText('1 of 1')
    await expect(areaRow('Language')).toContainText('100%')
    await expect(areaRow('Motor')).toContainText('0 of 1')
    await expect(areaRow('Motor')).toContainText('0%')

    // The next week has no tasks (FR-M7-04). The statistics follow the week chosen in the schedule.
    await parentPage.locator('.weekly-schedule').getByRole('button', { name: 'Next' }).click()
    await expect(parentStats.locator('.week-range')).toHaveText('14 Dec 2026 – 20 Dec 2026')
    await expect(parentStats).toContainText('No tasks this week')

    await childPage.context().close()
    await parentPage.context().close()
  })
})

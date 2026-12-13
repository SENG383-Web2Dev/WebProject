import { test, expect } from '@playwright/test'
import { USERS, login, loginInNewSession } from './helpers.js'

// M3 Weekly schedule (FR-M3-01 to FR-M3-05).
// The events are in a week without seed records, so the AI summary of the seed week (Flow 3) does not change.
const NOW = new Date('2026-12-02T10:00:00')

test.describe('Weekly schedule', () => {
  test('the parent adds, edits and deletes an event, and the child and the specialist see it read-only', async ({
    page,
    browser,
    baseURL,
  }) => {
    const thursday = (userPage) => userPage.locator('.weekly-schedule').getByRole('region', { name: 'Thu 3 Dec' })

    await page.clock.setFixedTime(NOW)
    await login(page, USERS.parent)
    const schedule = page.locator('.weekly-schedule')
    await expect(schedule.locator('.week-range')).toHaveText('30 Nov 2026 – 6 Dec 2026')
    await expect(thursday(page)).toContainText('No events')

    // Error case: the end time is before the start time, so the event is not added (FR-M3-04)
    await schedule.getByRole('button', { name: 'Add event' }).click()
    await schedule.getByLabel('Title').fill('Speech therapy')
    await schedule.getByLabel('Date').fill('2026-12-03')
    await schedule.getByLabel('Start time').fill('14:00')
    await schedule.getByLabel('End time').fill('13:00')
    await schedule.getByRole('button', { name: 'Save' }).click()
    await expect(schedule.getByRole('alert')).toHaveText('End time must be after start time.')

    // The corrected event is shown under its day (FR-M3-01, FR-M3-02)
    await schedule.getByLabel('End time').fill('15:00')
    await schedule.getByRole('button', { name: 'Save' }).click()
    await expect(thursday(page)).toContainText('Speech therapy')
    await expect(thursday(page)).toContainText('14:00–15:00')

    // The child sees it in "My Week" but cannot change the schedule (FR-M3-03)
    const childPage = await loginInNewSession(browser, baseURL, USERS.child, { now: NOW })
    await expect(thursday(childPage)).toContainText('Speech therapy')
    await expect(childPage.getByRole('button', { name: 'Add event' })).toHaveCount(0)
    await expect(thursday(childPage).getByRole('button')).toHaveCount(0)

    // The linked specialist can add events, but cannot edit or delete the parent's event (FR-M3-05)
    const specialistPage = await loginInNewSession(browser, baseURL, USERS.specialist, { now: NOW })
    await expect(thursday(specialistPage)).toContainText('Speech therapy')
    await expect(specialistPage.getByRole('button', { name: 'Add event' })).toBeVisible()
    await expect(thursday(specialistPage).getByRole('button')).toHaveCount(0)

    // The parent moves the event to a later time, and the child sees the change (FR-M3-05)
    await thursday(page).getByRole('button', { name: 'Edit' }).click()
    await schedule.getByLabel('Start time').fill('15:30')
    await schedule.getByLabel('End time').fill('16:30')
    await schedule.getByRole('button', { name: 'Save' }).click()
    await expect(thursday(page)).toContainText('15:30–16:30')
    await childPage.reload()
    await expect(thursday(childPage)).toContainText('15:30–16:30')

    // The parent deletes it after a confirmation, and it is gone for the child too
    await thursday(page).getByRole('button', { name: 'Delete' }).click()
    await thursday(page).getByRole('button', { name: 'Yes, delete' }).click()
    await expect(thursday(page)).toContainText('No events')
    await childPage.reload()
    await expect(thursday(childPage)).toContainText('No events')

    await childPage.context().close()
    await specialistPage.context().close()
  })
})

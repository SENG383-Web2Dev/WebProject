import { test, expect } from '@playwright/test'
import { SEED_WEEK_DAY, USERS, login } from './helpers.js'

test('a specialist can change the shared week, generate a summary and open its sources', async ({ page }) => {
  await page.clock.setFixedTime(SEED_WEEK_DAY)
  await login(page, USERS.specialist)
  const schedule = page.locator('.weekly-schedule')
  const summary = page.locator('.ai-summary')
  await schedule.getByRole('button', { name: 'Next' }).click()
  await expect(summary.locator('.week-range')).toHaveText('23 Nov 2026 – 29 Nov 2026')
  await summary.getByRole('button', { name: 'Previous' }).click()
  await expect(schedule.locator('.week-range')).toHaveText('16 Nov 2026 – 22 Nov 2026')
  await expect(page.locator('.weekly-stats .week-range')).toHaveText('16 Nov 2026 – 22 Nov 2026')
  await summary.getByRole('button', { name: 'Get AI summary' }).click()
  await expect(summary).toContainText('Requested by Mehmet Kaya')
  await expect(summary).toContainText('Demo mode')
  await summary.getByRole('link', { name: /Task: Finish a 24-piece puzzle/ }).click()
  await expect(page.locator(':target')).toContainText('Finish a 24-piece puzzle')
})

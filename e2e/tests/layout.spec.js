import { test, expect } from '@playwright/test'
import { SEED_WEEK_DAY, USERS, login } from './helpers.js'

test('navigation, pages and seed tables fit mobile, tablet and desktop widths', async ({ page }) => {
  test.setTimeout(60_000)
  await page.clock.setFixedTime(SEED_WEEK_DAY)

  async function checkLayout(name) {
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready)
      const overflow = await page.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll('.table-wrapper')]
          .map(el => el.scrollWidth - el.clientWidth)
      )
      expect.soft(Math.max(...overflow), `${name} at ${width}px`).toBeLessThanOrEqual(1)
      if (process.env.SAVE_LAYOUTS && [1440, 1024, 390].includes(width)) {
        await page.screenshot({ path: `coverage/${name}-${width}.png`, fullPage: true })
      }
    }
  }

  await page.goto('/login')
  await expect(page.getByLabel('Email')).toBeVisible()
  await checkLayout('login')
  for (const [role, user] of Object.entries(USERS)) {
    await login(page, user)
    await expect(page.locator('.task-section')).toContainText('Finish a 24-piece puzzle')
    await checkLayout(role)
    if (role === 'parent') {
      await page.emulateMedia({ colorScheme: 'dark' })
      await checkLayout('dark')
      await page.emulateMedia({ colorScheme: 'light' })
      await page.goto('/parent/documents')
      // documents.spec.js may already have uploaded a file to the shared E2E database, so wait until
      // the list has loaded, empty or not
      await expect(page.locator('.document-section')).toContainText(/No documents uploaded yet\.|Download/)
      await checkLayout('documents')
      await page.goto('/parent/specialists')
      await expect(page.getByText('Mehmet Kaya')).toBeVisible()
      await checkLayout('specialists')
    }
    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page).toHaveURL('/login')
  }
})

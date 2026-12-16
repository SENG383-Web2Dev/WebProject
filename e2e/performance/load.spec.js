import { expect, test } from '@playwright/test'
import { SEED_PASSWORD, SEED_WEEK_DAY, USERS } from '../tests/helpers.js'

const pages = [
  ['/login', null, 'input[type=password]'],
  ['/parent', USERS.parent, '.task-table tbody tr'],
  ['/parent/specialists', USERS.parent, '.specialists-table tbody tr'],
  ['/parent/documents', USERS.parent, '.document-section .card-text'],
  ['/specialist', USERS.specialist, '.task-table tbody tr'],
  ['/child', USERS.child, '.task-list .task'],
]

for (const [path, user, readySelector] of pages) {
  test(`NFR-04 ${path} loads with seed data in under 2 seconds`, async ({ page }) => {
    // A fresh browser context per page. Exclude entering credentials, include session restoration.
    if (user) {
      const response = await page.request.post('/api/auth/login', {
        data: { email: user.email, password: SEED_PASSWORD },
      })
      expect(response.ok()).toBe(true)
      const { token } = await response.json()
      await page.addInitScript(jwt => localStorage.setItem('auth_token', jwt), token)
    }
    await page.clock.setFixedTime(SEED_WEEK_DAY)
    await page.goto(path)
    await page.waitForFunction(selector =>
      document.querySelector(selector) && !document.body.innerText.includes('Loading'),
    readySelector)
    const elapsed = await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map(image => image.decode()))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return Math.round(performance.now())
    })
    await expect(page.getByRole('alert')).toHaveCount(0)
    if (path === '/parent' || path === '/specialist') {
      await expect(page.locator('.stats-total-rate')).toHaveText('25%')
      await expect(page.locator('.observation')).toHaveCount(2)
    }
    console.log(`${path} loaded in ${elapsed} ms`)
    expect(elapsed).toBeLessThan(2000)
  })
}

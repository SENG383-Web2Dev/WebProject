import { test, expect } from '@playwright/test'
import { SEED_WEEK_DAY, USERS, login } from './helpers.js'

// Critical Flow 3 (SRS Section 4, SDD Section 5): the parent gets the AI summary of the week.
// FR-M8-01, FR-M8-03, FR-M8-04, FR-M8-05, FR-M8-07. The E2E API runs with AI_MOCK=true
// (scripts/start-api.js), so Gemini is never called. The seed has 4 tasks and 2 observations in that week.
test.describe('Flow 3: the parent gets the AI summary of the week', () => {
  test('the summary is labelled AI-generated and links to records the parent can see', async ({ page }) => {
    // The cards open on the current week, so the browser's clock is set to the seed week
    await page.clock.setFixedTime(SEED_WEEK_DAY)
    await login(page, USERS.parent)

    const card = page.locator('.ai-summary')
    await expect(card.locator('.week-range')).toHaveText('16 Nov 2026 – 22 Nov 2026')
    await expect(card).toContainText('No AI summary for this week yet.')
    await card.getByRole('button', { name: 'Get AI summary' }).click()

    const summary = card.getByRole('article', { name: 'AI summary' })
    await expect(summary.locator('.ai-label')).toHaveText('AI-generated')
    await expect(summary).toContainText('Requested by Ayşe Demir')

    // The summary is based on the tasks and observations of the week (FR-M8-03, FR-M8-05)
    const sources = summary.getByRole('link')
    await expect(sources).toHaveCount(6)
    for (const title of [
      'Task: Finish a 24-piece puzzle',
      'Task: Read a picture book aloud',
      'Task: Button up your own shirt',
      'Task: Play a turn-taking board game',
    ]) {
      await expect(sources.filter({ hasText: title })).toHaveCount(1)
    }
    await expect(sources.filter({ hasText: 'Observation:' })).toHaveCount(2)

    // Only records the parent may see: each source link points at a record on the parent's own page
    const targets = await sources.evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    for (const target of targets) {
      await expect(page.locator(target)).toHaveCount(1)
    }

    // A source link goes to its record
    await sources.filter({ hasText: 'Finish a 24-piece puzzle' }).click()
    await expect(page).toHaveURL(/#task-\d+$/)
    await expect(page.locator(':target')).toContainText('Finish a 24-piece puzzle')

    // The summary is saved, so it is still shown after a reload
    await page.reload()
    await expect(page.locator('.ai-summary').getByRole('article', { name: 'AI summary' })).toContainText('AI-generated')
  })
})

import { test, expect } from '@playwright/test'
import { USERS, apiStatuses, login, loginInNewSession, ownChildProfileId } from './helpers.js'

// M5 Specialist entries (FR-M5-01 to FR-M5-05). The seed has one observation by Mehmet (17 Nov) and one by
// Zeynep (19 Nov). The new one is dated later, outside the week of the AI summary test (Flow 3).
test.describe('Observations', () => {
  test('a specialist adds and edits an observation, the parent reads it, and the child has no access', async ({
    page,
    browser,
    baseURL,
  }) => {
    const observations = (userPage) => userPage.locator('.observation-list > li')

    await login(page, USERS.specialist)
    const section = page.locator('.observation-section')
    // Only the author can edit an observation: Mehmet can edit his own, not Zeynep's (FR-M5-03)
    await expect(observations(page).filter({ hasText: 'Mehmet Kaya' }).getByRole('button', { name: 'Edit' })).toBeVisible()
    await expect(observations(page).filter({ hasText: 'Zeynep Arslan' }).getByRole('button', { name: 'Edit' })).toHaveCount(0)

    // Error case: the text is missing
    await section.getByRole('button', { name: 'Add observation' }).click()
    await section.getByLabel('Date').fill('2026-12-03')
    await section.getByRole('button', { name: 'Save' }).click()
    await expect(section.getByRole('alert')).toHaveText('Observation text is required.')

    // The new observation is first in the list and is not marked as edited (FR-M5-01, FR-M5-02)
    await section.getByRole('textbox', { name: 'Observation' }).fill('Deniz told the class about the weekend.')
    await section.getByRole('button', { name: 'Save' }).click()
    const newest = observations(page).first()
    await expect(newest).toContainText('Deniz told the class about the weekend.')
    await expect(newest).toContainText('Thu 3 Dec')
    await expect(newest).toContainText('Mehmet Kaya')
    await expect(newest.locator('.observation-edited')).toHaveCount(0)

    // After an edit it is marked as "edited" (FR-M5-03, FR-M5-04)
    await newest.getByRole('button', { name: 'Edit' }).click()
    await section.getByRole('textbox', { name: 'Observation' }).fill('Deniz told the class about the weekend in full sentences.')
    await section.getByRole('button', { name: 'Save' }).click()
    await expect(newest).toContainText('in full sentences.')
    await expect(newest.locator('.observation-edited')).toHaveText('edited')

    // The parent sees the observations newest first and read-only (FR-M5-02)
    const parentPage = await loginInNewSession(browser, baseURL, USERS.parent)
    await expect(observations(parentPage).locator('.observation-date')).toHaveText(['Thu 3 Dec', 'Thu 19 Nov', 'Tue 17 Nov'])
    await expect(observations(parentPage).first()).toContainText('in full sentences.')
    await expect(observations(parentPage).first().locator('.observation-edited')).toHaveText('edited')
    await expect(parentPage.locator('.observation-section').getByRole('button')).toHaveCount(0)

    // The child has no observations on the page, and the API rejects the request (FR-M5-05)
    const childPage = await loginInNewSession(browser, baseURL, USERS.child)
    await expect(childPage.getByRole('heading', { name: 'My Tasks' })).toBeVisible()
    await expect(childPage.getByRole('heading', { name: 'Observations' })).toHaveCount(0)
    const childId = await ownChildProfileId(childPage)
    expect(await apiStatuses(childPage, [`/api/children/${childId}/observations`])).toEqual([403])

    await parentPage.context().close()
    await childPage.context().close()
  })
})

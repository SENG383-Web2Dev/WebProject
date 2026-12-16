import { expect } from '@playwright/test'

// Synthetic seed accounts from server/src/seed.js; they all use the seed password
export const SEED_PASSWORD = 'password123'

export const USERS = {
  parent: { email: 'ayse.demir@example.com', name: 'Ayşe Demir', role: 'Parent', home: '/parent', heading: 'Parent Dashboard' },
  specialist: { email: 'mehmet.kaya@example.com', name: 'Mehmet Kaya', role: 'Specialist', home: '/specialist', heading: 'My Children' },
  child: { email: 'deniz.demir@example.com', name: 'Deniz Demir', role: 'Child', home: '/child', heading: 'My Week' },
}

// Registered but not linked to Deniz in the seed, so the parent can link her (Flow 2).
// Kept out of USERS, which login.spec.js runs one test for each role with.
export const UNLINKED_SPECIALIST = {
  email: 'selin.oz@example.com',
  name: 'Selin Öz',
  role: 'Specialist',
  home: '/specialist',
  heading: 'My Children',
}

// The seed tasks and observations are in this week, so tests that need them fix the browser's clock in it
export const SEED_WEEK_DAY = new Date('2026-11-18T10:00:00')

// Sends a GET request for each path from the browser with the user's own token (the client keeps it in
// localStorage), the same way the app calls the API. Returns the HTTP statuses in the same order.
export async function apiStatuses(page, paths) {
  return page.evaluate(async (urls) => {
    const headers = { Authorization: `Bearer ${localStorage.getItem('auth_token')}` }
    const statuses = []
    for (const url of urls) {
      const response = await fetch(url, { headers })
      statuses.push(response.status)
    }
    return statuses
  }, paths)
}

// The id of the logged-in child's own profile, for API requests about that child
export async function ownChildProfileId(page) {
  return page.evaluate(async () => {
    const response = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
    })
    return (await response.json()).childProfileId
  })
}

// Opens a second browser session (like another person on another computer) and logs in there
export async function loginInNewSession(browser, baseURL, user, { now } = {}) {
  const context = await browser.newContext({ baseURL })
  const page = await context.newPage()
  if (now) {
    await page.clock.setFixedTime(now)
  }
  await login(page, user)
  return page
}

// Logs in through the login page and waits for the role's home page
export async function login(page, user, password = SEED_PASSWORD) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(user.home)
}

// E2E-LIC-008 · Platform admin finds and extends a subscription
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/03_License_Subscription.md
// Runs in the admin-chromium project (admin origin).
import { expect, test } from '../../src/fixtures/index.js'
import { AdminSubscriptionsPage } from '../../src/pages/admin/AdminPages.js'

test('E2E-LIC-008 platform admin finds and extends a subscription', async ({ page, freshOwner, signIn, adminSession }) => {
  await signIn(adminSession, undefined)

  // Create an owner with trial (it starts with the first garage)
  const owner = await freshOwner('lic008-owner')
  await owner.api.createGarage({ name: 'QA Gara LIC008' })
  const subBefore = await owner.api.getMySubscription()
  const trialEnd = subBefore.currentPeriodEnd ?? ''
  const remainingTrialMs = new Date(trialEnd).getTime() - Date.now()
  expect(remainingTrialMs).toBeGreaterThan(59.5 * 24 * 60 * 60 * 1000)
  expect(remainingTrialMs).toBeLessThan(60.5 * 24 * 60 * 60 * 1000)

  const subsPage = new AdminSubscriptionsPage(page)
  await subsPage.goto()

  // Search by owner email
  await subsPage.search(owner.email)
  await expect(subsPage.row(owner.email)).toBeVisible()
  await expect(subsPage.row(owner.email).getByText('Free trial')).toBeVisible()
  await expect(subsPage.row(owner.email).getByText('Trial', { exact: true })).toBeVisible()

  // Filter by Trial status
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Trial')
  await expect(subsPage.row(owner.email)).toBeVisible()

  // Extend subscription by 30 days (the Days field validates 1-366
  // natively, so only the happy path is exercised here)
  await subsPage.row(owner.email).getByRole('button', { name: 'Extend' }).click()
  await page.getByLabel('Days').fill('30')
  await page.getByRole('dialog').getByRole('button', { name: 'Extend', exact: true }).click()
  await expect(page.getByText('Subscription extended.')).toBeVisible()

  // Verify owner sees extended trial
  const subAfter = await owner.api.getMySubscription()
  const newTrialEnd = new Date(subAfter.currentPeriodEnd ?? '')
  const oldTrialEnd = new Date(trialEnd)
  expect(newTrialEnd.getTime() - oldTrialEnd.getTime()).toBeGreaterThan(29 * 24 * 60 * 60 * 1000)
})

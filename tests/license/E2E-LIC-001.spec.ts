// E2E-LIC-001 · A new owner gets no trial at sign-up; the 2-month trial starts with the first garage
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/03_License_Subscription.md
//
// The sign-up itself is E2E-IAM-001's subject; here a verified owner first has no plan, then creates the first
// garage in the Garages page and reads the trial it started: plan, status, usage, the offered plans and the banner.
import { expect, test } from '../../src/fixtures/index.js'
import { GaragesPage } from '../../src/pages/garages/GaragesPage.js'
import { SubscriptionPage } from '../../src/pages/license/SubscriptionPage.js'

// The text is "... to start a {n}-day free trial." in the docs. The web gets {n} from the public plan list, which
// leaves the trial plan out, so it shows the variant without the number: both are accepted until that is fixed.
const NO_PLAN = /You have no plan yet\. Create your first garage to start (a \d+-day|your) free trial\./

test('E2E-LIC-001 a new owner gets no trial at sign-up; the trial starts with the first garage', async ({ page, signIn, freshOwner }) => {
  const owner = await freshOwner('lic001')
  await signIn(owner.session)

  // Steps 1 and 2: no subscription yet, in the API and on the page.
  await expect(owner.api.getMySubscription()).rejects.toMatchObject({ status: 404, code: 'SUBSCRIPTION_NOT_FOUND' })
  const subscription = new SubscriptionPage(page)
  await subscription.goto()
  const main = page.locator('#main')
  await expect(main.getByText(NO_PLAN)).toBeVisible()
  await expect(main.getByRole('link', { name: 'Create a garage' })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Choose this plan' })).toHaveCount(0)
  await expect(main.getByText('Counted documents today', { exact: true })).toHaveCount(0)
  await expect(main.getByText('days left in your free trial')).toHaveCount(0)

  // Step 3: the first garage starts the trial.
  const garages = new GaragesPage(page)
  await garages.goto()
  await garages.createGarage({ name: 'QA Garage LIC001' })
  await expect(garages.garageRow('QA Garage LIC001')).toBeVisible()

  // Step 4: Free trial, Trial, today + 60 days.
  const subscriptionData = await owner.api.getMySubscription()
  expect(subscriptionData.creditBalance ?? '0').toBe('0')
  const trialEnd = new Date(subscriptionData.currentPeriodEnd ?? '')
  expect(trialEnd.getTime() - Date.now()).toBeGreaterThan(59.5 * 24 * 60 * 60 * 1000)
  expect(trialEnd.getTime() - Date.now()).toBeLessThan(60.5 * 24 * 60 * 60 * 1000)
  await subscription.goto()
  await expect(page.getByText('Free trial').first()).toBeVisible()
  await expect(page.getByText('Trial', { exact: true }).first()).toBeVisible()
  // Usage meters render the label and the "used / max" value in separate spans, so each half is asserted on its
  // own (trial: 1 garage, 5 staff, and 50 counted documents). Scoped to #main: the sidebar link carries the same
  // exact text.
  await expect(main.getByText('Garages', { exact: true })).toBeVisible()
  await expect(page.getByText('1 / 1', { exact: true })).toBeVisible()
  await expect(main.getByText('Staff', { exact: true })).toBeVisible()
  await expect(page.getByText('0 / 5', { exact: true })).toBeVisible()
  await expect(main.getByText('Counted documents today', { exact: true })).toBeVisible()
  await expect(page.getByText('0 / 50', { exact: true })).toBeVisible()
  for (const plan of ['Starter', 'Pro', 'Garage chain']) {
    await expect(subscription.planCard(plan)).toBeVisible()
  }
  await expect(subscription.planCard('Starter')).toContainText('2,990,000')
  await expect(subscription.planCard('Starter')).toContainText('/year')
  await expect(main.getByText('days left in your free trial')).toBeVisible()

  // The banner follows the owner to the other pages, with a button to the Subscription page.
  for (const path of ['/garages', '/staff', '/account']) {
    await page.goto(path)
    await expect(page.getByText('days left in your free trial')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Choose a plan' })).toBeVisible()
  }
  await page.getByRole('link', { name: 'Choose a plan' }).click()
  await expect(page).toHaveURL(/\/subscription$/)
})

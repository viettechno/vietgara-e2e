// E2E-LIC-031 · Browser: an excluded feature shows a lock badge and the upgrade hint
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/03_License_Subscription.md
//
// The plan (Reports left out) and the garage are set up over the API; the owner and an Accountant staff member
// then see the lock badge, the hint on the menu entry and on a direct visit of /reports.
import { expect, test } from '../../src/fixtures/index.js'
import { joinWith } from '../../src/fixtures/members.js'

const HINT = 'This feature is not included in your plan.'

test('E2E-LIC-031 an excluded feature shows a lock badge and the upgrade hint', async ({ page, signIn, freshOwner, adminApi }) => {
  const plan = await adminApi.createPlan({
    code: `qa-features-${Date.now()}`,
    name: 'QA Features',
    price: '2990000',
    billingCycle: 'BILLING_CYCLE_YEARLY',
    maxGarages: 1,
    maxStaff: 5,
    maxTransactionsPerDay: 50,
    excludedFeatures: ['FEATURE_REPORTS'],
    isPublic: true,
    isActive: true,
  })
  const owner = await freshOwner('lic031')
  const garage = await owner.api.createGarage({ name: 'QA Garage 031' }) // starts the trial
  await owner.api.changeMyPlan(plan.id ?? '', adminApi)
  const gid = garage.id ?? ''
  const accountant = await joinWith(owner, gid, await freshOwner('lic031acc'), 'Accountant', ['PERMISSION_REPORT_READ'])

  // Step 1: the menu entry carries the lock badge, the others do not, and the dashboard has no revenue cards.
  await signIn(owner.session, gid)
  await page.goto('/dashboard')
  const menu = page.getByRole('navigation', { name: 'Navigation' })
  await expect(menu.getByRole('link', { name: 'Reports (not in your plan)' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Repair orders', exact: true })).toBeVisible()
  await expect(menu.getByRole('link', { name: /\(not in your plan\)/ })).toHaveCount(1)
  await expect(page.getByText('Orders in progress', { exact: true })).toBeVisible()
  await expect(page.getByText('Monthly revenue', { exact: true })).toHaveCount(0)

  // Step 2: the entry opens the hint with a Change plan button for the owner, and no report data.
  await menu.getByRole('link', { name: 'Reports (not in your plan)' }).click()
  await expect(page).toHaveURL(/\/reports$/)
  await expect(page.getByText(HINT)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change plan' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Profit' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Change plan' }).click()
  await expect(page).toHaveURL(/\/subscription$/)

  // Step 3: a direct visit in a new tab shows the same hint, not an error page.
  const tab = await page.context().newPage()
  await tab.goto('/reports')
  await expect(tab.getByText(HINT)).toBeVisible()
  await expect(tab.getByRole('tab', { name: 'Profit' })).toHaveCount(0)
  await tab.close()

  // Step 4: the Accountant is told to ask the owner and gets no button.
  await signIn(accountant.session, gid)
  await page.goto('/reports')
  await expect(page.getByText(HINT)).toBeVisible()
  await expect(page.getByText('Ask the garage owner to change the plan.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change plan' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Change plan' })).toHaveCount(0)
})

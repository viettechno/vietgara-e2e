// E2E-LIC-026 · A new plan includes every feature; the admin unticks one
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/03_License_Subscription.md
// The admin plan form; the API half (excludedFeatures saved) is in the blackbox suite.
// Runs in the admin-chromium project (admin origin).
import { expect, test } from '../../src/fixtures/index.js'
import { AdminPlansPage } from '../../src/pages/admin/AdminPages.js'

test('E2E-LIC-026 a new plan includes every feature; the admin unticks one', async ({ page, adminSession, signIn }) => {
  await signIn(adminSession, undefined)
  const plansPage = new AdminPlansPage(page)
  await plansPage.goto()

  const code = `qa-features-${Date.now()}`
  const feature = (name: string) => page.getByRole('checkbox', { name, exact: true })

  // Step 1: every catalogue feature is ticked on a new plan; core features are not listed.
  await plansPage.newPlanButton.click()
  await expect(feature('Inventory')).toBeChecked()
  await expect(feature('Receivables and payables')).toBeChecked()
  await expect(feature('Reports')).toBeChecked()
  await expect(feature('Customers')).toHaveCount(0)

  // Step 2: saved with every feature; the list reads "All".
  await page.getByLabel('Code').fill(code)
  await page.getByLabel('Name').fill('QA Features')
  await page.getByLabel('Price').fill('2990000')
  await page.getByLabel('Billing cycle').selectOption('BILLING_CYCLE_YEARLY')
  await page.getByLabel('Max garages').fill('1')
  await page.getByLabel('Max staff').fill('5')
  await page.getByLabel('Max transactions per day').fill('50')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Changes saved.').first()).toBeVisible()
  await expect(plansPage.row(code)).toContainText('All')
  await expect(plansPage.row(code)).not.toContainText('All except')

  // Step 3: nobody uses the plan, so unticking Reports is saved and the list says what is left out.
  await plansPage.row(code).getByRole('button', { name: 'Edit' }).click()
  await expect(feature('Reports')).toBeChecked()
  await feature('Reports').uncheck()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Changes saved.').first()).toBeVisible()
  await expect(plansPage.row(code)).toContainText('All except Reports')

  // The saved exclusion comes back unticked when the form is opened again.
  await plansPage.row(code).getByRole('button', { name: 'Edit' }).click()
  await expect(feature('Reports')).not.toBeChecked()
  await expect(feature('Inventory')).toBeChecked()
  await page.getByRole('button', { name: 'Cancel' }).click()

  // Step 4: the trial plan shows every feature ticked and disabled.
  await plansPage.row('trial').getByRole('button', { name: 'Edit' }).click()
  for (const name of ['Inventory', 'Receivables and payables', 'Reports']) {
    await expect(feature(name)).toBeChecked()
    await expect(feature(name)).toBeDisabled()
  }
  await expect(page.getByText('The trial includes every feature.')).toBeVisible()
})

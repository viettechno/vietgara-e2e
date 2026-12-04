// E2E-BKG-008 · A customer e-mail is unique per garage on the customer form and the API
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The two customers are set up over the API; the customer form refuses the taken address (compared without regard
// to case) on a new and on an existing customer. The owner is moved to a plan with two garages first, so that
// the rule can be shown to be per garage.
import { env, expect, test } from '../../src/fixtures/index.js'
import { CustomersPage } from '../../src/pages/customers/CustomersPage.js'

const TAKEN = 'Another customer of this garage already uses this e-mail address.'

test('E2E-BKG-008 a customer e-mail is unique per garage on the customer form and the API', async ({
  page,
  signIn,
  freshOwner,
  adminApi,
}) => {
  const plan = await adminApi.createPlan({
    code: `qa-two-garages-${Date.now()}`,
    name: 'QA Two Garages',
    price: '2990000',
    billingCycle: 'BILLING_CYCLE_YEARLY',
    maxGarages: 2,
    maxStaff: 5,
    maxTransactionsPerDay: 50,
    isPublic: true,
    isActive: true,
  })
  const owner = await freshOwner('bkg008')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-8' }) // starts the trial
  await owner.api.changeMyPlan(plan.id ?? '', adminApi)
  const gid = garage.id ?? ''
  const anEmail = `customer.an.bkg008@${env.testEmailDomain}`
  const binhEmail = `customer.binh.bkg008@${env.testEmailDomain}`
  await owner.api.createCustomer(gid, { fullName: 'QA An Nguyen', phone: '0911000001', email: anEmail })
  await owner.api.createCustomer(gid, { fullName: 'QA Binh Tran', phone: '0911000002', email: binhEmail })
  await signIn(owner.session, gid)

  // Step 1: a new customer with An's address in other letters is refused, with the message at the form; nothing is saved.
  const customers = new CustomersPage(page)
  await customers.goto()
  await customers.createCustomer({ fullName: 'QA New Customer', phone: '0911000099', email: anEmail.toUpperCase() })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(TAKEN).first()).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.reload()
  await expect(customers.row('QA Binh Tran')).toBeVisible()
  await expect(customers.row('QA New Customer')).toHaveCount(0)

  // Step 2: Binh Tran's address changed to An's is refused the same way, and she keeps her old one.
  await customers.row('QA Binh Tran').getByRole('button', { name: 'Edit: QA Binh Tran' }).click()
  await dialog.getByLabel('Email').fill(anEmail)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog.getByText(TAKEN).first()).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.reload()
  await customers.row('QA Binh Tran').getByRole('button', { name: 'Edit: QA Binh Tran' }).click()
  await expect(dialog.getByLabel('Email')).toHaveValue(binhEmail)

  // Step 3: the rule is per garage: the same address is accepted in another garage of the owner.
  const second = await owner.api.createGarage({ name: 'QA Gara BKG-8 Second' })
  const copy = await owner.api.createCustomer(second.id ?? '', { fullName: 'QA An Nguyen', phone: '0911000001', email: anEmail })
  expect(copy.email).toBe(anEmail)
})

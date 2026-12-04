// E2E-LIC-033 · Staff see the garage's plan read-only; only the owner can change it
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/03_License_Subscription.md
//
// The scenario's own garage on Pro with a Service Advisor, set up over the API: the baseline owner1 / gara1-1 /
// advisor1-1 are not changed by a browser test (a member would have to be added to the baseline garage).
import { expect, test } from '../../src/fixtures/index.js'
import { SubscriptionPage } from '../../src/pages/license/SubscriptionPage.js'

test("E2E-LIC-033 staff see the garage's plan read-only; only the owner can change it", async ({ page, signIn, freshOwner, adminApi }) => {
  const owner = await freshOwner('lic033')
  const garage = await owner.api.createGarage({ name: 'QA Gara LIC033' })
  const gid = garage.id ?? ''
  const pro = ((await owner.api.listPlans()).data ?? []).find((plan) => plan.name === 'Pro')
  await owner.api.changeMyPlan(pro?.id ?? '', adminApi)
  const advisor = await freshOwner('lic033adv')
  const advisorGroup = ((await owner.api.listStaffGroups(gid)).data ?? []).find((group) => group.name === 'Service Advisor')
  const candidate = await owner.api.lookupStaffCandidate(gid, advisor.email)
  await owner.api.inviteStaff(gid, candidate.userId ?? '', [advisorGroup?.id ?? ''])
  const invitation = ((await advisor.api.listMyInvitations()).data ?? []).find((item) => item.id)
  await advisor.api.acceptInvitation(invitation?.id ?? '')

  // Step 1: the advisor reads the plan, usage and features, and finds nothing to change.
  await signIn(advisor.session, gid)
  const subscription = new SubscriptionPage(page)
  await subscription.goto()
  const main = page.locator('#main')
  await expect(main.getByText('Only the garage owner can change the plan.')).toBeVisible()
  await expect(main.getByText('Pro', { exact: true })).toBeVisible()
  await expect(main.getByText('Active', { exact: true })).toBeVisible()
  await expect(main.getByText('Valid until', { exact: true })).toBeVisible()
  await expect(main.getByText('Garages', { exact: true })).toBeVisible()
  await expect(main.getByText('Staff', { exact: true })).toBeVisible()
  await expect(main.getByText('Counted documents today', { exact: true })).toBeVisible()
  await expect(main.getByRole('listitem').filter({ hasText: 'Inventory' })).toBeVisible()
  await expect(main.getByText('You have no plan yet', { exact: false })).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Choose this plan' })).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Renew' })).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Declare payment' })).toHaveCount(0)
  await expect(main.getByText('Account credit', { exact: true })).toHaveCount(0)
  await expect(main.locator('article')).toHaveCount(0)

  // Step 2: the same plan through the entitlements call, without payment details, and the owner's account is not
  // the advisor's own.
  const view = await advisor.api.getEntitlements(gid)
  expect(view).toMatchObject({ planName: 'Pro', canChangePlan: false })
  expect(view.limits).toMatchObject({
    maxGarages: pro?.limits?.maxGarages,
    maxStaff: pro?.limits?.maxStaff,
    maxTransactionsPerDay: pro?.limits?.maxTransactionsPerDay,
  })
  expect(view.limits?.maxTransactionsPerDay).toBeGreaterThan(0)
  expect(view.usage).toMatchObject({ garages: 1, staff: 1, transactionsToday: 0 })
  expect(view.trialEndAt).toBeUndefined()
  expect(Object.keys(view)).not.toContain('creditBalance')
  await expect(advisor.api.getMySubscription()).rejects.toMatchObject({ status: 404, code: 'SUBSCRIPTION_NOT_FOUND' })

  // Step 3: the owner sees the same plan with the change actions.
  await signIn(owner.session, gid)
  await subscription.goto()
  await expect(subscription.planCard('Pro').getByRole('button', { name: 'Renew' })).toBeVisible()
  await expect(subscription.planCard('Starter').getByRole('button', { name: 'Choose this plan' })).toBeVisible()
  await expect(page.getByText('Only the garage owner can change the plan.')).toHaveCount(0)

  // Step 4: the owner's call says the plan can be changed.
  expect((await owner.api.getEntitlements(gid)).canChangePlan).toBe(true)
})

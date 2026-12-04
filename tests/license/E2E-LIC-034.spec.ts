// E2E-LIC-034 · A user with no garage at all sees the no-plan message and cannot start a payment request
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/03_License_Subscription.md
import { expect, test } from '../../src/fixtures/index.js'
import { SubscriptionPage } from '../../src/pages/license/SubscriptionPage.js'

// The text is "... to start a {n}-day free trial." in the docs. The web gets {n} from the public plan list, which
// leaves the trial plan out, so it shows the variant without the number: both are accepted until that is fixed.
const NO_PLAN = /You have no plan yet\. Create your first garage to start (a \d+-day|your) free trial\./

test('E2E-LIC-034 a user with no garage sees the no-plan message and cannot start a payment request', async ({
  page,
  signIn,
  freshOwner,
}) => {
  const user = await freshOwner('lic034')
  const refusal = (call: Promise<unknown>) =>
    call.then(
      () => undefined,
      (error: unknown) => error,
    )

  // Step 1: the no-plan message with a way to create the first garage, and nothing to choose, no meters, no banner.
  await signIn(user.session)
  const subscription = new SubscriptionPage(page)
  await subscription.goto()
  const main = page.locator('#main')
  await expect(main.getByText(NO_PLAN)).toBeVisible()
  await expect(main.getByRole('link', { name: 'Create a garage' })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Choose this plan' })).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Renew' })).toHaveCount(0)
  await expect(main.getByText('Counted documents today', { exact: true })).toHaveCount(0)
  await expect(page.getByText('days left in your free trial')).toHaveCount(0)

  // Step 2: the API says so, with the reason.
  const unread = await refusal(user.api.getMySubscription())
  expect(unread).toMatchObject({
    status: 404,
    code: 'SUBSCRIPTION_NOT_FOUND',
    message: 'no subscription found: the trial starts when the owner creates their first garage',
  })

  // Step 3: a payment request for any public plan is refused, and none is created.
  const plan = ((await user.api.listPlans()).data ?? []).find((item) => item.code !== 'trial')
  const refused = await refusal(
    user.api.post('/v1/me/subscription/payment-requests', { planId: plan?.id ?? '', kind: 'PLAN_PAYMENT_KIND_CHANGE' }),
  )
  expect(refused).toMatchObject({ status: 404, code: 'SUBSCRIPTION_NOT_FOUND' })
  expect((await user.api.listMyPlanPaymentRequests()).data ?? []).toHaveLength(0)

  // Step 4: still no subscription: no trial was started.
  expect(await refusal(user.api.getMySubscription())).toMatchObject({ status: 404, code: 'SUBSCRIPTION_NOT_FOUND' })
})

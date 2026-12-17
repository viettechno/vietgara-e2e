// E2E-BKG-030 · A garage whose plan excludes booking gets no reminder and no booking e-mail; its manage links answer 404
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The owner is a scenario-owned one: a plan change to "QA No Booking" is approved by the platform admin over the API,
// as the baseline does (B5). REM-A is confirmed and moved while the plan has booking; the reminder is made due only
// after the plan change (a reschedule within 24 hours of the start would otherwise take the reminder away, D13), CAN-B
// is the visitor who tries to cancel. BH2 and BH4 need DATABASE_URL.
import { at, bookingPlan, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { confirmedVisitorBooking, countSubjects, logOf, makeReminderDue, manageLink, newShop } from '../../src/fixtures/lifecycle.js'
import { bookingStartsInMinutes, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { SUBJECT } from '../../src/fixtures/visitor.js'
import { ManageBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

const INVALID = 'Đường dẫn này không mở được lịch đặt nào. Hãy mở đường dẫn trong e-mail đặt lịch của bạn.'
const HINT = 'This feature is not included in your plan.'

test('E2E-BKG-030 a plan without booking: no reminder, no booking e-mail, manage links answer 404', async ({
  page,
  signIn,
  freshOwner,
  adminApi,
  mailpit,
  visitorPage,
}) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to move the bookings in time (BH2, BH4)')

  const withoutBooking = await bookingPlan(adminApi, 'no-booking-030', { maxGarages: 1, booking: false })
  const withBooking = await bookingPlan(adminApi, 'with-booking-030', { maxGarages: 1, booking: true })
  const owner = await freshOwner('bkg030')
  const shop = await newShop(owner, 'bkg030', '0933000300')
  const remA = await confirmedVisitorBooking(owner, mailpit, shop, 'bkg030a', at(workingDay(), '10:00'))
  const canB = await confirmedVisitorBooking(owner, mailpit, shop, 'bkg030b', at(workingDay(), '11:00'))
  await bookingStartsInMinutes(canB.id, 5 * 60)

  // Step 1: while the plan has booking, staff move REM-A: the reschedule e-mail reaches the customer.
  await owner.api.rescheduleBooking(shop.gid, remA.id, at(workingDay(1), '14:30'))
  await mailpit.waitForMessage(remA.visitor.email, { subjectContains: SUBJECT.moved })

  // Step 2: the plan changes to one without booking; the calls are refused once the entitlement is read again.
  await owner.api.changeMyPlan(withoutBooking.id ?? '', adminApi)
  await expect
    .poll(() =>
      owner.api.getBooking(shop.gid, remA.id).then(
        () => 200,
        (error: { status?: number }) => error.status ?? 0,
      ),
    )
    .toBe(402)

  // Step 3: REM-A is due now (it was confirmed two days ago and starts in 22 hours), but the garage has no booking:
  // no reminder, the log says skipped for "disabled", and the booking stays confirmed.
  await makeReminderDue(remA.id, 22 * 60)
  await expect
    .poll(async () => (await logOf(owner.api, shop.gid, remA.id)).filter((row) => row.type === 'NOTIFICATION_TYPE_BOOKING_REMINDER'))
    .toMatchObject([{ status: 'NOTIFICATION_STATUS_SKIPPED', reason: 'NOTIFICATION_SKIP_REASON_DISABLED' }])
  expect(await countSubjects(mailpit, remA.visitor.email, SUBJECT.reminder)).toBe(0)

  // Step 4: the manage link of CAN-B answers as an unknown link does: 404, and the page offers nothing.
  const visit = await visitorPage()
  await new ManageBookingPage(visit).goto(manageLink(canB.manageToken))
  await expect(visit.getByText(INVALID)).toBeVisible()
  await expect(visit.getByRole('button', { name: /Huỷ|Đổi giờ/ })).toHaveCount(0)
  await expect(owner.api.getPublicBooking(canB.manageToken)).rejects.toMatchObject({ status: 404, code: 'BOOKING_PAGE_NOT_FOUND' })
  await expect(owner.api.cancelPublicBooking(canB.manageToken, 'Change of plans')).rejects.toMatchObject({
    status: 404,
    code: 'BOOKING_PAGE_NOT_FOUND',
  })

  // Step 5: the owner's calendar shows the upgrade hint, and the call is refused with the feature named.
  await signIn(owner.session, shop.gid)
  await page.goto('/bookings')
  await expect(page.getByText(HINT)).toBeVisible()
  const refused = await owner.api.confirmBooking(shop.gid, remA.id).catch((error: unknown) => error)
  expect(refused).toMatchObject({ status: 402, code: 'FEATURE_NOT_IN_PLAN', details: [{ field: 'feature', issue: 'booking' }] })

  // The bookings are kept: after an upgrade CAN-B is still confirmed, and its visitor got no cancellation e-mail.
  await owner.api.changeMyPlan(withBooking.id ?? '', adminApi)
  await expect.poll(async () => (await owner.api.getBooking(shop.gid, canB.id)).status).toBe('BOOKING_STATUS_CONFIRMED')
  expect(await countSubjects(mailpit, canB.visitor.email, SUBJECT.cancelled)).toBe(0)
  expect((await owner.api.getBooking(shop.gid, remA.id)).status).toBe('BOOKING_STATUS_CONFIRMED')
})

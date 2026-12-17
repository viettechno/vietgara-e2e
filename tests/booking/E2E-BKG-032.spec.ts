// E2E-BKG-032 · The customer's cancel window: allowed before it, refused after it with the garage's phone
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// S1 has a window of 120 minutes. CANCEL-EARLY starts in 5 hours; CANCEL-LATE is opened while it is still 5 hours away
// (the page offers the buttons), then moved to start in 90 minutes (BH2), so the server's refusal is what the visitor
// sees. A page opened inside the window offers no button and shows the garage's phone. Staff can always cancel.
import { at, garageDay, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { confirmedVisitorBooking, countSubjects, manageLink, newShop } from '../../src/fixtures/lifecycle.js'
import { bookingStartsInMinutes, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { mailTo, STAFF_SUBJECT, SUBJECT } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { MANAGE, ManageBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test("E2E-BKG-032 the customer's cancel window: allowed before it, refused after it with the garage's phone", async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to move the bookings in time (BH2)')

  const owner = await freshOwner('bkg032')
  const shop = await newShop(owner, 'bkg032', '0933000320')
  const early = await confirmedVisitorBooking(owner, mailpit, shop, 'bkg032e', at(workingDay(), '10:00'))
  const late = await confirmedVisitorBooking(owner, mailpit, shop, 'bkg032l', at(workingDay(), '11:00'))
  await bookingStartsInMinutes(early.id, 5 * 60)
  await bookingStartsInMinutes(late.id, 5 * 60)

  // Step 1: CANCEL-EARLY is cancelled with a reason; the page says so, the visitor and the garage get an e-mail.
  const visit = await visitorPage()
  const manage = new ManageBookingPage(visit)
  await manage.goto(manageLink(early.manageToken))
  await expect(manage.cancelButton).toBeVisible()
  expect(await manage.cancel('Change of plans')).toBe(200)
  await expect(visit.getByText(MANAGE.cancelled)).toBeVisible()
  await expect(visit.getByText(MANAGE.status.cancelled, { exact: true })).toBeVisible()
  await expect(manage.cancelButton).toHaveCount(0)
  await mailTo(mailpit, early.visitor.email, SUBJECT.cancelled)
  await mailTo(mailpit, owner.email, STAFF_SUBJECT.cancelled)
  const cancelled = await owner.api.getBooking(shop.gid, early.id)
  expect(cancelled).toMatchObject({ status: 'BOOKING_STATUS_CANCELLED', cancelledBy: 'customer', statusReason: 'Change of plans' })

  // Step 2: CANCEL-LATE is on screen with its buttons when the window closes; the cancel is refused with the phone.
  await manage.goto(manageLink(late.manageToken))
  await expect(manage.cancelButton).toBeVisible()
  await bookingStartsInMinutes(late.id, 90)
  expect(await manage.cancel('Change of plans')).toBe(409)
  await expect(visit.getByText(MANAGE.windowClosed(shop.phone))).toBeVisible()
  // The page was read again: nothing to press, and the phone line instead.
  await expect(manage.cancelButton).toHaveCount(0)
  await expect(manage.rescheduleButton).toHaveCount(0)
  await expect(visit.getByText(MANAGE.callLine)).toBeVisible()
  await expect(visit.getByRole('link', { name: shop.phone, exact: true })).toBeVisible()
  await expect(owner.api.cancelPublicBooking(late.manageToken)).rejects.toMatchObject({
    status: 409,
    code: 'BOOKING_CANCEL_WINDOW_CLOSED',
    details: [{ field: 'garagePhone', issue: shop.phone }],
  })
  expect((await owner.api.getBooking(shop.gid, late.id)).status).toBe('BOOKING_STATUS_CONFIRMED')

  // Step 3: staff cancel it from the calendar with a reason; the visitor is told, and no staff e-mail follows.
  await signIn(owner.session, shop.gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', garageDay((await owner.api.getBooking(shop.gid, late.id)).startsAt ?? ''))
  await bookings.open(late.visitor.name)
  await bookings.action('Cancel booking').click()
  const dialog = page.getByRole('dialog', { name: 'Cancel this booking?' })
  await dialog.getByLabel('Reason (optional)').fill('Workshop closed')
  await dialog.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(bookings.detail.getByText('Cancelled', { exact: true })).toBeVisible()
  await expect(bookings.detail).toContainText('Workshop closed')
  await expect(bookings.detail).toContainText('cancelled by staff')
  const told = await mailTo(mailpit, late.visitor.email, SUBJECT.cancelled)
  expect(told.Text).toContain('đã huỷ lịch hẹn của bạn')
  expect(await countSubjects(mailpit, owner.email, STAFF_SUBJECT.cancelled)).toBe(1)
})

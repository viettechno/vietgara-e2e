// E2E-BKG-033 · No-show only after the start; two no-shows make the next booking wait for manual confirmation
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The calendar part of the scenario (the API part is in the backend's blackbox suite). The visitor has two confirmed
// bookings; BH3 puts each in the past in turn (needs DATABASE_URL). The visitor's new booking is made on the public
// page, with the same e-mail.
import { at, garageDay, shopSettings, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { newShop } from '../../src/fixtures/lifecycle.js'
import { bookingStartedAgo, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { bookAsVisitor, codeFor, newVisitor } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-033 no-show only after the start; two no-shows make the next booking wait for manual confirmation', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to put the bookings in the past (BH3)')

  const owner = await freshOwner('bkg033')
  const shop = await newShop(owner, 'bkg033', '0933000330')
  await owner.api.saveBookingSettings(shop.gid, shopSettings(shop.slug, { autoConfirm: true, manualAfterNoShows: true }))
  const visitor = newVisitor('bkg033')
  const first = await bookAsVisitor(owner.api, mailpit, shop.slug, shop.jobId, visitor, at(workingDay(), '10:00'))
  const second = await bookAsVisitor(owner.api, mailpit, shop.slug, shop.jobId, visitor, at(workingDay(), '11:00'))
  expect([first.status, second.status]).toEqual(['BOOKING_STATUS_CONFIRMED', 'BOOKING_STATUS_CONFIRMED'])
  await signIn(owner.session, shop.gid)
  const bookings = new BookingsPage(page)

  // Step 1: before the start the button waits, with its reason; a direct call is refused too.
  await bookings.openBooking(first.id, workingDay())
  await expect(bookings.action('Mark no-show')).toBeDisabled()
  await expect(bookings.action('Mark no-show')).toHaveAttribute('title', 'Available after the booking’s start time.')
  await expect(owner.api.markBookingNoShow(shop.gid, first.id)).rejects.toMatchObject({ status: 409, code: 'BOOKING_INVALID_TRANSITION' })

  // Steps 2 and 3: once the start has passed (BH3) the button works, for each booking in turn.
  for (const booking of [first, second]) {
    await bookingStartedAgo(booking.id)
    await bookings.openBooking(booking.id, garageDay((await owner.api.getBooking(shop.gid, booking.id)).startsAt ?? ''))
    await expect(bookings.action('Mark no-show')).toBeEnabled()
    await bookings.action('Mark no-show').click()
    await expect(bookings.detail.getByText('No-show', { exact: true })).toBeVisible()
    await expect(bookings.action('Mark no-show')).toHaveCount(0)
    expect((await owner.api.getBooking(shop.gid, booking.id)).status).toBe('BOOKING_STATUS_NO_SHOW')
  }

  // Step 4: the visitor books again on the public page and verifies the code: the garage confirms by itself, but not
  // for a contact with two no-shows, so the booking waits for staff.
  const visit = await visitorPage()
  const pub = new PublicBookingPage(visit)
  await pub.goto(shop.slug)
  const before = await mailpit.messageIds(visitor.email)
  const created = await pub.book({ job: 'QA Wheel alignment', day: workingDay(1), time: '10:00', visitor })
  expect(created.id).not.toBe('')
  expect(await pub.verify(await codeFor(mailpit, visitor.email, before))).toBe(200)
  await expect(visit.getByRole('heading', { name: 'Đã nhận lịch đặt' })).toBeVisible()
  expect((await owner.api.getBooking(shop.gid, created.id)).status).toBe('BOOKING_STATUS_REQUESTED')
  await bookings.goto('day', workingDay(1))
  await expect(bookings.entry(new RegExp(visitor.name))).toContainText('Requested')
})

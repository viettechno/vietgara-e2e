// E2E-BKG-014 · Two visitors book the same garage: two walk-in customers on the calendar
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The garage confirms by itself (auto-confirm). The first visitor books in a browser (and so sees "Lịch đặt đã được
// xác nhận"), the second over the public API, which is what the second browser would send. Staff read the calendar
// and the customers.
import { addDays, at, openShop, shopSettings, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor, codeFor, newVisitor, shownPhone } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { CustomersPage } from '../../src/pages/customers/CustomersPage.js'
import { PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-014 two visitors book the same garage: two walk-in customers on the calendar', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg014')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-14' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg014')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  await owner.api.saveBookingSettings(gid, shopSettings(slug, { autoConfirm: true }))
  const dayA = workingDay()
  const dayB = workingDay(1)
  const lan = newVisitor('bkg014a', 'QA Visitor Lan')
  const minh = newVisitor('bkg014b', 'QA Visitor Minh')

  // Step 1: both visitors book different free starts and verify their codes.
  const visit = await visitorPage()
  const pub = new PublicBookingPage(visit)
  await pub.goto(slug)
  await pub.book({ job: 'QA Wheel alignment', day: dayA, time: '09:00', visitor: lan })
  await pub.verify(await codeFor(mailpit, lan.email))
  await expect(visit.getByRole('heading', { name: 'Lịch đặt đã được xác nhận' })).toBeVisible()
  expect((await bookAsVisitor(owner.api, mailpit, slug, jobId, minh, at(dayB, '14:30'))).status).toBe('BOOKING_STATUS_CONFIRMED')

  // Step 2: both are confirmed on the calendar, with the details the visitors typed.
  await signIn(owner.session, gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', dayA)
  await expect(bookings.entry(/QA Visitor Lan/)).toContainText('Confirmed')
  await bookings.open('QA Visitor Lan')
  await expect(bookings.detail).toContainText(lan.email)
  await expect(bookings.detail).toContainText(shownPhone(lan.phone))
  await expect(bookings.detail).toContainText(lan.plate)
  await bookings.goto('day', dayB)
  await expect(bookings.entry(/QA Visitor Minh/)).toContainText('Confirmed')

  // Step 3: each booking is linked to a walk-in customer of its own, with the e-mail and phone from the page.
  const customers = new CustomersPage(page)
  await customers.goto()
  await customers.search('QA Visitor')
  await expect(customers.row('QA Visitor Lan')).toBeVisible()
  await expect(customers.row('QA Visitor Lan')).toContainText(lan.email)
  await expect(customers.row('QA Visitor Minh')).toContainText(shownPhone(minh.phone))
  const [lanCustomer] = await owner.api.findCustomers(gid, lan.email)
  const [minhCustomer] = await owner.api.findCustomers(gid, minh.email)
  expect(lanCustomer?.id).not.toBe(minhCustomer?.id)
  const linked = (await owner.api.listBookings(gid, dayA, addDays(dayB, 1))).map((b) => [b.contactName, b.customerId])
  expect(linked).toEqual(
    expect.arrayContaining([
      ['QA Visitor Lan', lanCustomer?.id],
      ['QA Visitor Minh', minhCustomer?.id],
    ]),
  )
})

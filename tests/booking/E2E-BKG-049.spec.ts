// E2E-BKG-049 · Reference prices: the switch decides whether a labor price shows on the public page, with the quote sentence
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// Staff turn the switch on in the settings screen and off again at the end; the visitor's browser reads the public
// page each time and books once with the price shown.
import { addDays, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { codeFor, mailTo, newVisitor, SUBJECT } from '../../src/fixtures/visitor.js'
import { BookingSettingsPage } from '../../src/pages/bookings/BookingSettingsPage.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { PUBLIC, PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

const PRICE = /từ 150\.000\s*₫ — giá công, chưa gồm phụ tùng/

test('E2E-BKG-049 reference prices: the switch decides whether a labor price shows on the public page, with the quote sentence', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg049')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-49' })
  const gid = garage.id ?? ''
  await openShop(owner.api, gid, 'bkg049')
  // The job of the scenario: a labor price of 150,000 VND and 60 minutes (the shop's own job has another price).
  await owner.api.createJob(gid, { name: 'QA Brake check', laborPrice: 150000, durationMinutes: 60 })
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const day = workingDay()
  const visitor = newVisitor('bkg049', 'QA Visitor 049')
  await signIn(owner.session, gid)

  // Step 1: switch off: the job shows its name and duration and no price.
  const pub = new PublicBookingPage(await visitorPage())
  await pub.goto(slug)
  await expect(pub.job('QA Brake check')).toBeVisible()
  await expect(pub.page.getByText('60 phút').first()).toBeVisible()
  await expect(pub.page.getByText(PRICE)).toHaveCount(0)

  // Step 2: staff turn the switch on and save.
  const settings = new BookingSettingsPage(page)
  await settings.goto()
  await settings.card('Reference prices').getByLabel('Show reference prices on the booking page').check()
  await settings.save('Reference prices')
  expect((await owner.api.getBookingSettings(gid)).showReferencePrices).toBe(true)

  // Step 3: the job step shows "from 150,000 VND - labor only", the quote sentence and the zone label on the times.
  await pub.goto(slug)
  await expect(pub.page.getByText(PRICE)).toBeVisible()
  await expect(pub.page.getByText(PUBLIC.priceNote)).toBeVisible()
  await expect(pub.times).toContainText(`(${PUBLIC.zone})`)

  // Step 4: a visitor books the job; the e-mail says the same about the final price and the approval, with no parts estimate.
  await pub.job('QA Brake check').check()
  await pub.chooseSlot(day, '10:00')
  await pub.fillContact(visitor)
  await pub.submit()
  await pub.verify(await codeFor(mailpit, visitor.email))
  await expect(pub.page.getByRole('heading', { name: 'Đã nhận lịch đặt' })).toBeVisible()
  const received = await mailTo(mailpit, visitor.email, SUBJECT.received)
  expect(received.Text).toContain(
    'Giá cuối cùng theo báo giá do gara lập sau khi kiểm tra xe. Bạn duyệt báo giá trước khi gara bắt đầu làm việc.',
  )
  expect(received.Text).not.toMatch(/ước tính|phụ tùng:|₫|VND/i)

  // Step 5: clean-up: the switch off again (the public page shows no price), and the booking cancelled with a reason.
  await settings.goto()
  await settings.card('Reference prices').getByLabel('Show reference prices on the booking page').uncheck()
  await settings.save('Reference prices')
  await pub.goto(slug)
  await expect(pub.job('QA Brake check')).toBeVisible()
  await expect(pub.page.getByText(PRICE)).toHaveCount(0)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await bookings.open('QA Visitor 049')
  await bookings.action('Cancel booking').click()
  const dialog = page.getByRole('dialog', { name: 'Cancel this booking?' })
  await dialog.getByLabel('Reason (optional)').fill('Test clean-up')
  await dialog.getByRole('button', { name: 'Cancel booking', exact: true }).click()
  await expect(bookings.detail.getByText('Cancelled', { exact: true })).toBeVisible()
  expect((await owner.api.listBookings(gid, day, addDays(day, 1))).map((b) => b.status)).toEqual(['BOOKING_STATUS_CANCELLED'])
})

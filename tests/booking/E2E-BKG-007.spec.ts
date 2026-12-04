// E2E-BKG-007 · Calendar day, week and month views, status filter and the 62-day limit
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The bookings sit on a Monday (three, in three statuses, made in a different order from their times), the Tuesday
// after it, and a day five weeks later. The 62-day limit has no control on the screen (a month is at most 31
// days), so it is read from the API.
import { expect, test } from '../../src/fixtures/index.js'
import { addDays, at, bookFor, nextMonday, openShop } from '../../src/fixtures/booking.js'
import { bookingRequested, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-007 calendar day, week and month views, status filter and the 62-day limit', async ({ page, signIn, freshOwner }) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to make the requested bookings')

  const owner = await freshOwner('bkg007')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-7' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg007')
  const monday = nextMonday()
  const tuesday = addDays(monday, 1)
  const later = addDays(monday, 35)
  const make = (name: string, day: string, time: string, plate: string) => bookFor(owner.api, gid, jobId, { name, plate }, at(day, time))

  // Made out of time order on purpose: the calendar sorts them.
  const nine = await make('QA Cal Nine', monday, '09:00', '51A-007.01')
  const ten = await make('QA Cal Ten', monday, '10:00', '51A-007.02')
  await make('QA Cal Eight', monday, '08:00', '51A-007.03')
  await make('QA Cal Tuesday', tuesday, '09:00', '51A-007.04')
  await make('QA Cal Later', later, '09:00', '51A-007.05')
  await bookingRequested(nine.id ?? '')
  await owner.api.cancelBooking(gid, ten.id ?? '', 'QA changed plans')
  await signIn(owner.session, gid)

  const bookings = new BookingsPage(page)
  const cal = (name: string) => bookings.entry(new RegExp(`QA Cal ${name}`))
  const all = bookings.entry(/QA Cal /)

  // Step 1: Day view lists the Monday's bookings in time order, in the garage's time zone, with their status chips.
  await bookings.goto('day', monday)
  await expect(all).toHaveText([/QA Cal Eight/, /QA Cal Nine/, /QA Cal Ten/])
  await expect(cal('Eight')).toContainText('08:00–09:00')
  await expect(cal('Eight')).toContainText('Confirmed')
  await expect(cal('Nine')).toContainText('Requested')
  await expect(cal('Ten')).toContainText('Cancelled')
  await page.getByRole('button', { name: 'Next period' }).click()
  await expect(all).toHaveText([/QA Cal Tuesday/])
  await page.getByRole('button', { name: 'Previous period' }).click()
  await expect(cal('Eight')).toBeVisible()

  // Week view: the Monday and the Tuesday, not the booking five weeks later.
  await page.getByRole('tab', { name: 'Week' }).click()
  await expect(all).toHaveText([/QA Cal Eight/, /QA Cal Nine/, /QA Cal Ten/, /QA Cal Tuesday/])

  // Month view: the Monday's bookings are there, the booking of another month is not; that month shows it.
  await page.getByRole('tab', { name: 'Month' }).click()
  await expect(cal('Eight')).toBeVisible()
  await expect(cal('Later')).toHaveCount(0)
  await bookings.goto('month', later)
  await expect(all).toHaveText([/QA Cal Later/])

  // Step 2: the status filter keeps only the requested booking, shows its chip, and the chip clears it.
  await bookings.goto('week', monday)
  await expect(all).toHaveCount(4)
  await bookings.statusFilter.selectOption({ label: 'Requested' })
  await expect(page).toHaveURL(/status=BOOKING_STATUS_REQUESTED/)
  await expect(all).toHaveText([/QA Cal Nine/])
  await page.getByRole('button', { name: /^Status: Requested/ }).click()
  await expect(all).toHaveCount(4)
  await expect(bookings.statusFilter).toHaveValue('')

  // Step 3: a range of 63 days is refused by the API, 62 days is accepted.
  await expect(owner.api.listBookings(gid, monday, addDays(monday, 63))).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR' })
  await expect(owner.api.listBookings(gid, monday, addDays(monday, 62))).resolves.toHaveLength(5)
})

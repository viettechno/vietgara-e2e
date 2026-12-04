// E2E-BKG-004 · Changing the settings keeps existing bookings and marks those outside the new hours
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// Settings S1 and a confirmed booking at 16:30 (inside S1) are set up over the API; the owner shortens that
// weekday on the settings screen and reads the calendar.
import { expect, test } from '../../src/fixtures/index.js'
import { at, bookFor, openShop, weekdayName, workingDay } from '../../src/fixtures/booking.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { BookingSettingsPage } from '../../src/pages/bookings/BookingSettingsPage.js'

test('E2E-BKG-004 changing the settings keeps existing bookings and marks those outside the new hours', async ({
  page,
  signIn,
  freshOwner,
}) => {
  const owner = await freshOwner('bkg004')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-4' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg004')
  const day = workingDay()
  const booking = await bookFor(owner.api, gid, jobId, { name: 'QA Late Visitor', plate: '51A-004.04' }, at(day, '16:30'))
  expect(booking.outsideWorkingHours).toBeFalsy()
  await signIn(owner.session, gid)

  // Step 1: that weekday now closes at 16:00 (its second range ends there) and the card is saved.
  const settings = new BookingSettingsPage(page)
  await settings.goto()
  await settings.closes(weekdayName(day)).fill('16:00')
  await settings.save('Working hours')
  const saved = await owner.api.getBookingSettings(gid)
  const hours = saved.workingHours?.find((d) => d.ranges?.some((r) => r.end === '16:00'))
  expect(hours?.ranges?.at(-1)).toMatchObject({ start: '13:30', end: '16:00' })

  // Step 2: the booking is still on the calendar, still confirmed, with the warning badge; it was not moved.
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  const entry = bookings.entry(/QA Late Visitor/)
  await expect(entry).toBeVisible()
  await expect(entry).toContainText('16:30–17:30')
  await expect(entry).toContainText('Confirmed')
  await expect(entry).toContainText('Outside working hours')
  await expect.poll(async () => (await owner.api.getBooking(gid, booking.id ?? '')).status).toBe('BOOKING_STATUS_CONFIRMED')
})

// E2E-BKG-006 · Confirm, reject and mark arrived on the calendar; invalid transitions are refused
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// Staff bookings start confirmed and the public page that makes requested ones ships in Release 14.1, so the
// requested bookings are a setup step: a staff booking whose status the database helper turns into requested.
import { expect, test } from '../../src/fixtures/index.js'
import { at, bookFor, openShop, workingDay } from '../../src/fixtures/booking.js'
import { bookingRequested, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-006 confirm, reject and mark arrived on the calendar; invalid transitions are refused', async ({
  page,
  signIn,
  freshOwner,
}) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to make the requested bookings')

  const owner = await freshOwner('bkg006')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-6' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg006')
  const day = workingDay()
  const make = (name: string, time: string, plate: string) => bookFor(owner.api, gid, jobId, { name, plate }, at(day, time))
  const reqA = await make('QA Req Alpha', '08:00', '51A-006.01')
  const reqB = await make('QA Req Bravo', '09:00', '51A-006.02')
  const confC = await make('QA Conf Charlie', '10:00', '51A-006.03')
  const reqD = await make('QA Req Delta', '11:00', '51A-006.04')
  for (const requested of [reqA, reqB, reqD]) await bookingRequested(requested.id ?? '')
  await signIn(owner.session, gid)

  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await expect(bookings.entry(/QA Req Alpha/)).toContainText('Requested')

  // Step 1: Confirm on REQ-A.
  await bookings.open('QA Req Alpha')
  await expect(bookings.detail.getByText('Requested', { exact: true })).toBeVisible()
  await bookings.action('Confirm').click()
  await expect(bookings.detail.getByText('Confirmed', { exact: true })).toBeVisible()
  await expect(bookings.action('Confirm')).toHaveCount(0)
  await expect(bookings.action('Mark arrived')).toBeVisible()
  await bookings.detail.getByRole('button', { name: 'Close' }).click()
  await expect(bookings.entry(/QA Req Alpha/)).toContainText('Confirmed')

  // Step 2: Reject on REQ-B needs a reason; with it the booking shows Rejected and the reason.
  await bookings.open('QA Req Bravo')
  await bookings.action('Reject').click()
  const reject = page.getByRole('dialog', { name: 'Reject this booking?' })
  await reject.getByRole('button', { name: 'Reject', exact: true }).click()
  await expect(reject.getByText('Enter a reason.')).toBeVisible()
  await reject.getByLabel('Reason').fill('No technician that day')
  await reject.getByRole('button', { name: 'Reject', exact: true }).click()
  await expect(reject).toBeHidden()
  await expect(bookings.detail.getByText('Rejected', { exact: true })).toBeVisible()
  await expect(bookings.detail).toContainText('No technician that day')
  await bookings.detail.getByRole('button', { name: 'Close' }).click()

  // Step 3: Mark arrived on CONF-C shows Arrived and the arrival time.
  await bookings.open('QA Conf Charlie')
  await bookings.action('Mark arrived').click()
  await expect(bookings.detail.getByText('Arrived', { exact: true })).toBeVisible()
  await expect(bookings.detail.getByText('Arrived at')).toBeVisible()
  await bookings.detail.getByRole('button', { name: 'Close' }).click()

  // Step 4: a rejected booking offers no action, so Mark arrived cannot even be pressed on REQ-B ...
  await bookings.open('QA Req Bravo')
  await expect(bookings.detail.getByText('Rejected', { exact: true })).toBeVisible()
  await expect(bookings.action('Mark arrived')).toHaveCount(0)
  await expect(bookings.detail.getByRole('group', { name: 'Actions' })).toHaveCount(0)
  await bookings.detail.getByRole('button', { name: 'Close' }).click()

  // ... and an action on a booking that changed behind the screen's back is refused: the screen says so, reloads the
  // booking and shows the status it really has (REQ-D was confirmed over the API while its panel was open).
  await bookings.open('QA Req Delta')
  await expect(bookings.action('Confirm')).toBeVisible()
  await owner.api.confirmBooking(gid, reqD.id ?? '')
  await bookings.action('Confirm').click()
  await expect(page.getByText('The booking is not in a status that allows this action. It was reloaded.')).toBeVisible()
  await expect(bookings.detail.getByText('Confirmed', { exact: true })).toBeVisible()
  await expect(bookings.action('Confirm')).toHaveCount(0)

  // What the screen showed is what the API holds.
  const status = async (id: string | undefined) => (await owner.api.getBooking(gid, id ?? '')).status
  expect([await status(reqA.id), await status(reqB.id), await status(confC.id), await status(reqD.id)]).toEqual([
    'BOOKING_STATUS_CONFIRMED',
    'BOOKING_STATUS_REJECTED',
    'BOOKING_STATUS_ARRIVED',
    'BOOKING_STATUS_CONFIRMED',
  ])
})

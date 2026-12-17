// E2E-BKG-037 · The visit status on the booking and the "From booking" link on the document
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The Kanban board's columns are derived from the progress of the repair order's lines (E2E-REP-004), so the order
// "moves" when its line does: the lines are set over the API, the booking card and the order are read in the browser.
import { at, workingDay } from '../../src/fixtures/booking.js'
import { bookingOf, conversionShop, DESCRIPTION } from '../../src/fixtures/conversion.js'
import { expect, test } from '../../src/fixtures/index.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-037 the visit status on the booking and the "From booking" link on the document', async ({ page, signIn, freshOwner }) => {
  const owner = await freshOwner('bkg037')
  const shop = await conversionShop(owner, 'bkg037', '0933000370')
  const day = workingDay()
  const booking = await bookingOf(owner.api, shop, [shop.paintId], at(day, '10:00'))
  const id = booking.id ?? ''
  const converted = await owner.api.convertBooking(shop.gid, id, 'BOOKING_DOCUMENT_TYPE_REPAIR_ORDER')
  const orderId = converted.convertedToId ?? ''
  const order = await owner.api.getRepairOrder(shop.gid, orderId)
  const lineId = order.lines?.[0]?.id ?? ''
  await signIn(owner.session, shop.gid)

  // Step 1: the open order shows as "Waiting" on the calendar row and in the booking's panel.
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await expect(bookings.entry(/QA Customer/)).toContainText('Waiting')
  await bookings.openBooking(id, day)
  await expect(bookings.detail.getByText('Visit status')).toBeVisible()
  await expect(bookings.detail.getByText('Waiting', { exact: true })).toBeVisible()

  // Step 2: the line in progress, then completed: "In service", then "Done".
  const setLine = (status: 'REPAIR_ORDER_LINE_STATUS_IN_PROGRESS' | 'REPAIR_ORDER_LINE_STATUS_COMPLETED') =>
    owner.api.updateRepairOrderLine(shop.gid, orderId, lineId, { status, assignedTechnicianIds: [] })
  await setLine('REPAIR_ORDER_LINE_STATUS_IN_PROGRESS')
  await bookings.goto('day', day)
  await expect(bookings.entry(/QA Customer/)).toContainText('In service')
  await bookings.openBooking(id, day)
  await expect(bookings.detail.getByText('In service', { exact: true })).toBeVisible()
  await setLine('REPAIR_ORDER_LINE_STATUS_COMPLETED')
  await bookings.goto('day', day)
  await expect(bookings.entry(/QA Customer/)).toContainText('Done')
  await bookings.openBooking(id, day)
  await expect(bookings.detail.getByText('Done', { exact: true })).toBeVisible()

  // Step 3: the repair order shows where it came from, and the link leads back to the booking.
  await page.goto(`/repair-orders/${orderId}`)
  const from = page.getByRole('link', { name: /^From booking \d{2}\/\d{2}\/\d{4} 10:00$/ })
  await expect(from).toBeVisible()
  await from.click()
  await expect(bookings.detail).toBeVisible()
  await expect(bookings.detail).toContainText(DESCRIPTION)
  await expect(page).toHaveURL(new RegExp(`booking=${id}`))
  // The link is the API's by-document answer.
  expect((await owner.api.getBookingByDocument(shop.gid, 'BOOKING_DOCUMENT_TYPE_REPAIR_ORDER', orderId)).id).toBe(id)
})

// E2E-BKG-035 · Convert an arrived booking to a repair order; a second convert is refused
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The booking is a visitor's, so the customer and the vehicle are the ones the public booking made. The second tab
// is opened before the first converts: it still shows the buttons, and what it presses is refused.
import { at, workingDay } from '../../src/fixtures/booking.js'
import { ALIGNMENT, conversionShop, OIL } from '../../src/fixtures/conversion.js'
import { expect, test } from '../../src/fixtures/index.js'
import { signInOn } from '../../src/fixtures/lifecycle.js'
import { bookAsVisitor, newVisitor } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-035 convert an arrived booking to a repair order; a second convert is refused', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
}) => {
  const owner = await freshOwner('bkg035')
  const shop = await conversionShop(owner, 'bkg035', '0933000350')
  const day = workingDay()
  const visitor = newVisitor('bkg035', 'QA Visitor Hoa')
  const booked = await bookAsVisitor(owner.api, mailpit, shop.slug, shop.alignmentId, visitor, at(day, '10:00'))
  await owner.api.confirmBooking(shop.gid, booked.id)
  await owner.api.markBookingArrived(shop.gid, booked.id)
  await signIn(owner.session, shop.gid)

  // Step 1: the booking is open in two tabs, each with both Create buttons; the first tab makes the repair order.
  const first = new BookingsPage(page)
  await first.openBooking(booked.id, day)
  const tab = await page.context().newPage()
  await signInOn(tab, owner.session, shop.gid)
  const second = new BookingsPage(tab)
  await second.openBooking(booked.id, day)
  await expect(second.action('Create quote')).toBeVisible()
  await first.action('Create repair order').click()
  await expect(page).toHaveURL(/\/repair-orders\/(?!new)[^/]+$/)
  const orderId = page.url().split('/').pop() ?? ''

  // The repair order is the visitor's, for the vehicle, with the job's labor line and its suggested part; the
  // description stays on the booking, so the repair order has no note.
  await expect(page.getByText(visitor.name).first()).toBeVisible()
  await expect(page.getByText(visitor.plate).first()).toBeVisible()
  const order = await owner.api.getRepairOrder(shop.gid, orderId)
  expect(order.lines?.map((line) => line.description)).toEqual([ALIGNMENT.name, OIL.name])
  const converted = await owner.api.getBooking(shop.gid, booked.id)
  expect(converted).toMatchObject({ status: 'BOOKING_STATUS_CONVERTED', convertedToType: 'repair_order', convertedToId: orderId })
  await first.openBooking(booked.id, day)
  await expect(first.detail.getByText('Converted', { exact: true })).toBeVisible()
  await expect(first.detail.getByRole('link', { name: 'Open repair order' })).toHaveAttribute('href', `/repair-orders/${orderId}`)

  // Step 2: the second tab still shows its buttons; Create quote is refused, the panel reloads and says why.
  await second.action('Create quote').click()
  await expect(tab.getByText('This booking was already converted to a quote or repair order. It was reloaded.')).toBeVisible()
  await expect(second.detail.getByText('Converted', { exact: true })).toBeVisible()
  await expect(second.action('Create quote')).toHaveCount(0)
  await expect(owner.api.convertBooking(shop.gid, booked.id, 'BOOKING_DOCUMENT_TYPE_QUOTE')).rejects.toMatchObject({
    status: 409,
    code: 'BOOKING_ALREADY_CONVERTED',
  })
  expect((await owner.api.listQuotes(shop.gid)).data ?? []).toHaveLength(0)
  expect((await owner.api.listRepairOrders(shop.gid)).data ?? []).toHaveLength(1)
})

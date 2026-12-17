// E2E-BKG-036 · A conversion refused by the daily limit leaves the booking unchanged
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The owner's plan allows one repair order a day; one is made by hand over the API, so the limit is reached.
import { at, bookingPlan, workingDay } from '../../src/fixtures/booking.js'
import { ALIGNMENT, bookingOf, conversionShop } from '../../src/fixtures/conversion.js'
import { expect, test } from '../../src/fixtures/index.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-036 a conversion refused by the daily limit leaves the booking unchanged', async ({ page, signIn, freshOwner, adminApi }) => {
  const plan = await bookingPlan(adminApi, 'one-a-day-036', { maxGarages: 1, booking: true, maxTransactionsPerDay: 1 })
  const owner = await freshOwner('bkg036')
  const shop = await conversionShop(owner, 'bkg036', '0933000360')
  await owner.api.changeMyPlan(plan.id ?? '', adminApi)
  const day = workingDay()
  const booking = await bookingOf(owner.api, shop, [shop.alignmentId], at(day, '10:00'))
  await owner.api.markBookingArrived(shop.gid, booking.id ?? '')
  await owner.api.createRepairOrder(shop.gid, {
    vehicleId: shop.vehicle.id,
    lines: [{ itemType: 'REPAIR_ORDER_ITEM_TYPE_LABOR', description: ALIGNMENT.name, quantity: '1', unitPrice: '1000' }],
  })
  await expect.poll(async () => (await owner.api.getEntitlements(shop.gid)).usage?.transactionsToday).toBe(1)
  await signIn(owner.session, shop.gid)

  // Step 1: Create repair order is refused with the plan limit message, and the panel stays as it was.
  const bookings = new BookingsPage(page)
  await bookings.openBooking(booking.id ?? '', day)
  await bookings.action('Create repair order').click()
  await expect(
    bookings.detail.getByText(
      'Your plan limit is reached. Upgrade to add more, or contact support if you are already on the largest plan.',
    ),
  ).toBeVisible()
  await expect(bookings.detail.getByText('Arrived', { exact: true })).toBeVisible()
  await expect(bookings.detail.getByText('Converted to')).toHaveCount(0)
  await expect(page).toHaveURL(/\/bookings\?/)

  // The booking holds no link, no converted values and no visit; only the one order that used the limit exists.
  const unchanged = await owner.api.getBooking(shop.gid, booking.id ?? '')
  expect(unchanged).toMatchObject({ status: 'BOOKING_STATUS_ARRIVED' })
  expect(unchanged.convertedToId).toBeFalsy()
  expect(unchanged.convertedToType).toBeFalsy()
  expect(unchanged.visit).toBeUndefined()
  expect((await owner.api.listRepairOrders(shop.gid)).data ?? []).toHaveLength(1)
})

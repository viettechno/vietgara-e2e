// E2E-BKG-034 · Convert a confirmed booking to a quote with its jobs and parts
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
import { at, bookingPlan, workingDay } from '../../src/fixtures/booking.js'
import { ALIGNMENT, bookingOf, conversionShop, DESCRIPTION, OIL, PAINT } from '../../src/fixtures/conversion.js'
import { expect, test } from '../../src/fixtures/index.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-034 convert a confirmed booking to a quote with its jobs and parts', async ({ page, signIn, freshOwner, adminApi }) => {
  // The plan decides which documents count against the daily limit: this one counts quotes and repair orders.
  const plan = await bookingPlan(adminApi, 'counts-quotes-034', {
    maxGarages: 1,
    booking: true,
    counted: ['TRANSACTION_KIND_QUOTE', 'TRANSACTION_KIND_REPAIR_ORDER'],
  })
  const owner = await freshOwner('bkg034')
  const shop = await conversionShop(owner, 'bkg034', '0933000340')
  await owner.api.changeMyPlan(plan.id ?? '', adminApi)
  const day = workingDay()
  const booking = await bookingOf(owner.api, shop, [shop.alignmentId, shop.paintId], at(day, '10:00'))
  expect(booking.arrivedAt).toBeUndefined()
  expect((await owner.api.getEntitlements(shop.gid)).usage?.transactionsToday).toBe(0)
  await signIn(owner.session, shop.gid)

  // Step 1: Create quote on the confirmed booking; the new quote opens.
  const bookings = new BookingsPage(page)
  await bookings.openBooking(booking.id ?? '', day)
  await bookings.action('Create quote').click()
  await expect(page).toHaveURL(/\/quotes\/(?!new)[^/]+$/)

  // Step 2: the quote is for the customer and the vehicle, with a labor line a job at the catalogue price, the suggested
  // part at its current price, and the description as the note.
  await expect(page.getByRole('button', { name: `Change: ${shop.customer.name}` })).toBeVisible()
  await expect(page.getByRole('button', { name: `Change: ${shop.vehicle.plate}` })).toBeVisible()
  await expect(page.locator('table tbody tr')).toHaveCount(3)
  await expect(page.getByLabel('Description 1', { exact: true })).toHaveValue(ALIGNMENT.name)
  await expect(page.getByLabel('Description 2', { exact: true })).toHaveValue(OIL.name)
  await expect(page.getByLabel('Description 3', { exact: true })).toHaveValue(PAINT.name)
  await expect(page.getByLabel('Unit price 2', { exact: true })).toHaveValue(String(OIL.price))
  await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue(DESCRIPTION)
  const quoteId = page.url().split('/').pop() ?? ''
  const quote = await owner.api.getQuote(shop.gid, quoteId)
  expect(quote).toMatchObject({
    customerId: shop.customer.id,
    vehicleId: shop.vehicle.id,
    notes: DESCRIPTION,
    status: 'QUOTE_STATUS_DRAFT',
  })
  expect(quote.lines?.map((line) => Number(line.unitPrice))).toEqual([ALIGNMENT.laborPrice, OIL.price, PAINT.laborPrice])
  expect(Number(quote.totalAmount)).toBe(ALIGNMENT.laborPrice + PAINT.laborPrice + OIL.quantity * OIL.price)

  // Step 3: the booking is converted, with the link, the quote's own status and the arrival; the quote counts against
  // the plan's daily limit and the booking does not.
  await bookings.openBooking(booking.id ?? '', day)
  await expect(bookings.detail.getByText('Converted', { exact: true })).toBeVisible()
  await expect(bookings.detail.getByRole('link', { name: 'Open quote' })).toHaveAttribute('href', `/quotes/${quoteId}`)
  await expect(bookings.detail.getByText('Quote draft', { exact: true })).toBeVisible()
  await expect(bookings.detail.getByText('Arrived at')).toBeVisible()
  expect(await owner.api.getBooking(shop.gid, booking.id ?? '')).toMatchObject({ convertedToType: 'quote', convertedToId: quoteId })
  await expect.poll(async () => (await owner.api.getEntitlements(shop.gid)).usage?.transactionsToday).toBe(1)
})

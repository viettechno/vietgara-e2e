// E2E-BKG-044 · A verified e-mail that matches a deactivated customer stays requested under auto-confirm, and is not reactivated
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The customer is deactivated the way staff do it: Delete on a customer that a booking refers to (here an earlier staff
// booking, instead of a live quote). The visitor books over the public API into a garage that confirms by itself.
import { addDays, at, openShop, shopSettings, workingDay } from '../../src/fixtures/booking.js'
import { env, expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-044 a verified e-mail that matches a deactivated customer stays requested under auto-confirm, and is not reactivated', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
}) => {
  const owner = await freshOwner('bkg044')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-44' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg044')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  await owner.api.saveBookingSettings(gid, shopSettings(slug, { autoConfirm: true }))
  const email = `customer.deact.bkg044.${Date.now().toString(36)}@${env.testEmailDomain}`
  const day = workingDay()

  // Precondition: QA Customer Deact has a booking of her own, so deleting her deactivates her.
  const customer = await owner.api.createCustomer(gid, { fullName: 'QA Customer Deact', phone: '0911000044', email })
  const vehicle = await owner.api.createVehicle(gid, { customerId: customer.id ?? '', licensePlate: '31G-044.44' })
  await owner.api.createBooking(gid, { customerId: customer.id, vehicleId: vehicle.id, jobIds: [jobId], startsAt: at(day, '08:00') })
  await owner.api.deleteCustomer(gid, customer.id ?? '')
  expect((await owner.api.getCustomer(gid, customer.id ?? '')).isActive).toBe(false)

  // Step 1: the visitor books with her e-mail and verifies; auto-confirm is skipped.
  const booked = await bookAsVisitor(
    owner.api,
    mailpit,
    slug,
    jobId,
    { name: 'QA Customer Deact', email, phone: '0911000044', plate: '31G-044.44' },
    at(day, '10:00'),
  )
  expect(booked.status).toBe('BOOKING_STATUS_REQUESTED')

  // Step 2: staff open the booking: requested, with the flag; no new customer with that e-mail was made.
  await signIn(owner.session, gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await bookings.entry(/QA Customer Deact.*10:00|10:00.*QA Customer Deact/).click()
  await expect(bookings.detail).toBeVisible()
  await expect(bookings.detail.getByText('Requested', { exact: true })).toBeVisible()
  await expect(bookings.detail.getByText('The customer is deactivated')).toBeVisible()
  expect(await owner.api.findCustomers(gid, email)).toHaveLength(1)

  // Step 3: Confirm does not complete; the screen asks to reactivate first, and the booking stays requested.
  await bookings.action('Confirm').click()
  await expect(page.getByText('The customer of this booking is deactivated. Reactivate the customer first.')).toBeVisible()
  await expect(bookings.detail.getByText('Requested', { exact: true })).toBeVisible()
  const statuses = (await owner.api.listBookings(gid, day, addDays(day, 1))).map((b) => b.status)
  expect(statuses).toEqual(expect.arrayContaining(['BOOKING_STATUS_CONFIRMED', 'BOOKING_STATUS_REQUESTED']))

  // Step 4: the customer stays deactivated until staff reactivate her.
  expect((await owner.api.getCustomer(gid, customer.id ?? '')).isActive).toBe(false)

  // Step 5: reactivate her from the booking, then confirm: the booking becomes confirmed.
  await bookings.detail.getByRole('button', { name: 'Reactivate the customer' }).click()
  await expect(page.getByText('Customer reactivated')).toBeVisible()
  await expect(bookings.detail.getByText('The customer is deactivated')).toHaveCount(0)
  await bookings.action('Confirm').click()
  await expect(bookings.detail.getByText('Confirmed', { exact: true })).toBeVisible()
  expect((await owner.api.getCustomer(gid, customer.id ?? '')).isActive).toBe(true)
})

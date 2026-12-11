// E2E-BKG-020 · A verified e-mail of an existing customer reuses that customer
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// An Nguyen and her vehicle are set up over the API, the visitor books with her e-mail over the public API (the
// page's own request), and staff read the booking and the customer in the console.
import { addDays, at, openShop, workingDay } from '../../src/fixtures/booking.js'
import { env, expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor, shownPhone } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-020 a verified e-mail of an existing customer reuses that customer', async ({ page, signIn, freshOwner, mailpit }) => {
  const owner = await freshOwner('bkg020')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-20' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg020')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const unique = Date.now().toString(36)
  const email = `customer.an.bkg020.${unique}@${env.testEmailDomain}`
  const an = await owner.api.createCustomer(gid, { fullName: 'An Nguyen', phone: '0911000020', email })
  const plate = `51A-${unique.slice(-3)}.20`
  const vehicle = await owner.api.createVehicle(gid, { customerId: an.id ?? '', licensePlate: plate })
  const day = workingDay()

  // Step 1: the visitor types An's e-mail, name, phone and plate, and verifies the code.
  const booked = await bookAsVisitor(
    owner.api,
    mailpit,
    slug,
    jobId,
    { name: 'An Nguyen', email, phone: '0911000020', plate },
    at(day, '10:00'),
  )
  expect(booked.status).toBe('BOOKING_STATUS_REQUESTED')

  // Step 2: staff open the booking: it is linked to An and to her vehicle, and the link leads to her profile.
  await signIn(owner.session, gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await bookings.open('An Nguyen')
  await expect(bookings.detail.getByText(plate)).toBeVisible()
  await bookings.detail.getByRole('link', { name: 'Open the customer' }).click()
  await expect(page).toHaveURL(new RegExp(`/customers/${an.id}$`))
  await expect(page.getByText(plate)).toBeVisible()

  // No new customer was made, and her record is unchanged.
  const found = await owner.api.findCustomers(gid, 'An Nguyen')
  expect(found.map((c) => c.id)).toEqual([an.id])
  expect(found[0]).toMatchObject({ fullName: 'An Nguyen', email, phone: shownPhone('0911000020') })
  const [stored] = await owner.api.listBookings(gid, day, addDays(day, 1))
  expect(stored).toMatchObject({ customerId: an.id, vehicleId: vehicle.id })
})

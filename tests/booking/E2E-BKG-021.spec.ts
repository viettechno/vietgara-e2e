// E2E-BKG-021 · A typed phone that belongs to another customer is not attached; the booking is flagged
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
import { addDays, at, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor, newVisitor } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-021 a typed phone that belongs to another customer is not attached; the booking is flagged', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
}) => {
  const owner = await freshOwner('bkg021')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-21' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg021')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const visitor = newVisitor('bkg021', 'QA Visitor Tu')
  const an = await owner.api.createCustomer(gid, { fullName: 'An Nguyen', phone: visitor.phone })
  const day = workingDay()

  // Step 1: the visitor types An's phone with an e-mail and name of their own, and verifies the code.
  await bookAsVisitor(owner.api, mailpit, slug, jobId, visitor, at(day, '10:00'))

  // Step 2: the booking shows the flag with a link to An; the link opens her profile.
  await signIn(owner.session, gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await bookings.open('QA Visitor Tu')
  await expect(bookings.detail.getByText('The phone belongs to another customer')).toBeVisible()
  await bookings.detail.getByRole('link', { name: 'Open that customer' }).click()
  await expect(page).toHaveURL(new RegExp(`/customers/${an.id}$`))
  await expect(page.getByRole('heading', { name: 'An Nguyen' })).toBeVisible()

  // A new walk-in customer has the visitor's e-mail and no phone; An keeps her phone and gets no booking.
  const [walkIn] = await owner.api.findCustomers(gid, visitor.email)
  expect(walkIn).toMatchObject({ fullName: visitor.name, email: visitor.email })
  expect(walkIn?.phone ?? '').toBe('')
  expect((await owner.api.getCustomer(gid, an.id ?? '')).phone).toBeTruthy()
  const [stored] = await owner.api.listBookings(gid, day, addDays(day, 1))
  expect(stored).toMatchObject({ customerId: walkIn?.id, phoneConflictCustomerId: an.id })
})

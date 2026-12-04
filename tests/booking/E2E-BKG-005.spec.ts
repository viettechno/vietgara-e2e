// E2E-BKG-005 · Manual booking: over capacity only with an explicit overbooking
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// Settings S1, the customer with her vehicle and two bookings at 14:30 (the slot is full) are set up over the API.
// The form is used as the scenario says: refused at first with the next free starts, then saved with overbooking.
import { env, expect, test } from '../../src/fixtures/index.js'
import { at, bookFor, openShop, workingDay } from '../../src/fixtures/booking.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-005 manual booking: over capacity only with an explicit overbooking', async ({ page, signIn, freshOwner }) => {
  const owner = await freshOwner('bkg005')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-5' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg005')
  const customer = await owner.api.createCustomer(gid, {
    fullName: 'QA An Nguyen',
    phone: '0911000001',
    email: `customer.an.bkg005@${env.testEmailDomain}`,
  })
  await owner.api.createVehicle(gid, {
    customerId: customer.id ?? '',
    licensePlate: '51A-111.11',
    make: 'Toyota',
    model: 'Vios',
    year: 2020,
  })
  const day = workingDay()
  await bookFor(owner.api, gid, jobId, { name: 'QA Visitor One', plate: '51A-005.01' }, at(day, '14:30'))
  await bookFor(owner.api, gid, jobId, { name: 'QA Visitor Two', plate: '51A-005.02' }, at(day, '14:30'))
  await signIn(owner.session, gid)

  // Step 1: An Nguyen, her vehicle, the job and 14:30, overbooking off: refused, the next free starts are offered.
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await bookings.newBookingButton.click()
  const form = bookings.form
  await form.chooseCustomer('An Nguyen', 'QA An Nguyen')
  await expect(form.dialog.getByRole('combobox', { name: 'Vehicle' })).toContainText('51A-111.11')
  await form.chooseJob('QA Wheel alignment')
  await expect(form.slot('14:30', 'Full')).toBeVisible()
  await form.chooseSlot('14:30')
  await expect(form.overbook).not.toBeChecked()
  await form.save.click()
  await expect(form.dialog.getByText('This slot is full.')).toBeVisible()
  await expect(form.dialog.getByText('Choose one of the next free times, or allow overbooking.')).toBeVisible()
  // The offered starts are free ones: 15:30, the next start after the full 14:30, is among them; 14:30 is not.
  await expect(form.dialog.getByRole('button', { name: /15:30$/ })).toBeVisible()
  await expect(form.dialog.getByRole('button', { name: /14:30$/ })).toHaveCount(0)

  // Step 2: overbooking on, with its notice; the booking is saved confirmed and the panel opens on it.
  await form.overbook.check()
  await expect(form.dialog.getByText('The calendar will show this slot as overbooked.')).toBeVisible()
  const created = page.waitForResponse((r) => r.url().endsWith(`/garages/${gid}/bookings`) && r.request().method() === 'POST')
  await form.save.click()
  expect((await created).ok()).toBe(true)
  await expect(form.dialog).toBeHidden()
  await expect(bookings.detail).toBeVisible()
  await expect(bookings.detail.getByText('Confirmed', { exact: true })).toBeVisible()
  await expect(bookings.detail.getByText('Overbooked 3/2')).toBeVisible()
  await expect(bookings.detail).toContainText('QA An Nguyen')

  // The calendar marks the slot: three bookings at 14:30 against capacity 2, all three marked.
  await bookings.detail.getByRole('button', { name: 'Close' }).click()
  await expect(bookings.detail).toBeHidden()
  const at1430 = bookings.entry(/14:30–15:30/)
  await expect(at1430).toHaveCount(3)
  await expect(at1430.filter({ hasText: 'Overbooked 3/2' })).toHaveCount(3)
})

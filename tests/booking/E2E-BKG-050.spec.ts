// E2E-BKG-050 · A staff user without `quote.read` creates a booking, and the jobs list loads
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The desk user is made over the API (a role with booking.read and booking.write only, a group, an accepted
// invitation) in the scenario's own garage; the booking form is what is under test.
import { env, expect, test } from '../../src/fixtures/index.js'
import { openShop, workingDay } from '../../src/fixtures/booking.js'
import { joinWith } from '../../src/fixtures/members.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-050 a staff user without quote.read creates a booking, and the jobs list loads', async ({ page, signIn, freshOwner }) => {
  const owner = await freshOwner('bkg050')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-50' })
  const gid = garage.id ?? ''
  await openShop(owner.api, gid, 'bkg050')
  const desk = await joinWith(owner, gid, await freshOwner('bkg050desk'), 'Booking Desk', [
    'PERMISSION_BOOKING_READ',
    'PERMISSION_BOOKING_WRITE',
  ])
  const day = workingDay()
  await signIn(desk.session, gid)

  // Steps 1 and 2: the picker lists the active jobs with name and duration and no price, and shows no permission error.
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  // An empty day shows a second "New booking" button in its empty state; the first is the page's own.
  await bookings.newBookingButton.first().click()
  const form = bookings.form
  await form.dialog.getByRole('radio', { name: 'New contact' }).check()
  const job = form.dialog.getByRole('checkbox', { name: /QA Wheel alignment/ })
  await expect(job).toBeVisible()
  await expect(form.dialog.getByText('60 minutes')).toBeVisible()
  await expect(form.dialog).not.toContainText(/200[.,]000|₫|VND/)

  // Step 3: a booking for a walk-in contact is created confirmed.
  const unique = Date.now().toString(36)
  await form.dialog.getByLabel('Name').fill('QA Walk-in 050')
  await form.dialog.getByLabel('Phone').fill('0911000050')
  await form.dialog.getByLabel('Email').fill(`visitor.bkg050.${unique}@${env.testEmailDomain}`)
  await form.dialog.getByLabel('Vehicle plate').fill(`51C-050.${unique.slice(-2)}`)
  await job.check()
  await form.chooseSlot('10:00')
  const created = page.waitForResponse((r) => r.url().endsWith(`/garages/${gid}/bookings`) && r.request().method() === 'POST')
  await form.save.click()
  expect((await created).ok()).toBe(true)
  await expect(bookings.detail.getByText('Confirmed', { exact: true })).toBeVisible()
  await expect(bookings.detail).toContainText('QA Walk-in 050')

  // The user still has no access to quotes: no menu entry, and the list call is refused.
  await expect(page.getByRole('navigation', { name: 'Navigation' }).getByRole('link', { name: /Quotes/ })).toHaveCount(0)
  await expect(desk.api.listQuotes(gid)).rejects.toMatchObject({ status: 403 })
})

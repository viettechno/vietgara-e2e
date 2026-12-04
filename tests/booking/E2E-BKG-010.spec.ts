// E2E-BKG-010 · A plan without booking refuses the staff calls; its bookings come back on upgrade
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The two plans (without and with booking) are made over the API as E2E-LIC-031 makes its plan, and the confirmed
// booking is made while the garage is still on the trial, which includes booking. Then the owner and a staff
// member with booking.read see the lock badge and the hint where the Bookings menu entry leads, and the booking
// comes back after the owner is moved to the plan that includes booking.
import { expect, test } from '../../src/fixtures/index.js'
import { addDays, at, bookFor, openShop, shopSettings, workingDay } from '../../src/fixtures/booking.js'
import { joinWith } from '../../src/fixtures/members.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

const HINT = 'This feature is not included in your plan.'

test('E2E-BKG-010 a plan without booking refuses the staff calls; its bookings come back on upgrade', async ({
  page,
  signIn,
  freshOwner,
  adminApi,
}) => {
  const plan = (code: string, name: string, excludedFeatures: string[]) =>
    adminApi.createPlan({
      code: `${code}-${Date.now()}`,
      name,
      price: '2990000',
      billingCycle: 'BILLING_CYCLE_YEARLY',
      maxGarages: 1,
      maxStaff: 5,
      maxTransactionsPerDay: 50,
      excludedFeatures,
      isPublic: true,
      isActive: true,
    })
  const withoutBooking = await plan('qa-no-booking', 'QA No Booking', ['FEATURE_BOOKING'])
  const withBooking = await plan('qa-with-booking', 'QA With Booking', [])

  const owner = await freshOwner('bkg010')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-10' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg010')
  const day = workingDay()
  const booking = await bookFor(owner.api, gid, jobId, { name: 'QA Held Visitor', plate: '51A-010.10' }, at(day, '10:00'))
  const reader = await joinWith(owner, gid, await freshOwner('bkg010reader'), 'Booking Reader', ['PERMISSION_BOOKING_READ'])
  await owner.api.changeMyPlan(withoutBooking.id ?? '', adminApi)
  await signIn(owner.session, gid)

  // Step 1: only the Bookings entry carries the lock badge; it opens the hint, with Change plan for the owner.
  await page.goto('/dashboard')
  const menu = page.getByRole('navigation', { name: 'Navigation' })
  await expect(menu.getByRole('link', { name: 'Bookings (not in your plan)' })).toBeVisible()
  await expect(menu.getByRole('link', { name: /\(not in your plan\)/ })).toHaveCount(1)
  await expect(menu.getByRole('link', { name: 'Repair orders', exact: true })).toBeVisible()
  await menu.getByRole('link', { name: 'Bookings (not in your plan)' }).click()
  await expect(page).toHaveURL(/\/bookings$/)
  await expect(page.getByText(HINT)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change plan' })).toBeVisible()
  // Step 2: the calls are refused with 402 FEATURE_NOT_IN_PLAN, and nothing is saved.
  const refused = (call: Promise<unknown>) => expect(call).rejects.toMatchObject({ status: 402, code: 'FEATURE_NOT_IN_PLAN' })
  await refused(owner.api.confirmBooking(gid, booking.id ?? ''))
  await refused(owner.api.saveBookingSettings(gid, shopSettings('qa-bkg010-refused', { capacityPerSlot: 9 })))
  await refused(owner.api.listBookings(gid, day, addDays(day, 1)))

  // Step 3: the booking is hidden (not deleted), and so are the calendar's controls.
  await expect(page.getByText('QA Held Visitor')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'New booking' })).toHaveCount(0)
  await page.goto('/bookings/settings')
  await expect(page.getByText(HINT)).toBeVisible()
  await expect(page.getByRole('form', { name: 'Slots and capacity' })).toHaveCount(0)

  // A staff member sees the same hint and is told to ask the owner, with no button.
  await signIn(reader.session, gid)
  await page.goto('/bookings')
  await expect(page.getByText(HINT)).toBeVisible()
  await expect(page.getByText('Ask the garage owner to change the plan.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change plan' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Change plan' })).toHaveCount(0)

  // Step 4: on a plan that includes booking again the booking is back, still confirmed, and the badge is gone.
  await owner.api.changeMyPlan(withBooking.id ?? '', adminApi)
  await signIn(owner.session, gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await expect(bookings.entry(/QA Held Visitor/)).toContainText('Confirmed')
  await expect(page.getByText(HINT)).toHaveCount(0)
  expect(await owner.api.getBookingSettings(gid)).toMatchObject({ capacityPerSlot: 2 })
  await expect(page.getByRole('navigation', { name: 'Navigation' }).getByRole('link', { name: 'Bookings', exact: true })).toBeVisible()
})

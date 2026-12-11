// E2E-BKG-001 · Working hours, capacity and slot length; the slot list shows exactly the free places
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The owner sets the booking page, the hours and capacity 2 on the settings screen (Monday to Saturday with the
// screen's own range 08:00-17:00, as the screen is the thing under test); the bookings behind the slot picker
// are made over the API, as the scenario says they only need to fit the capacity.
import type { ApiError } from '../../src/api/http.js'
import { expect, test } from '../../src/fixtures/index.js'
import { at, bookFor, JOB_NAME, openingHours, workingDay } from '../../src/fixtures/booking.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { BookingSettingsPage } from '../../src/pages/bookings/BookingSettingsPage.js'

test('E2E-BKG-001 working hours, capacity and slot length; the slot list shows exactly the free places', async ({
  page,
  signIn,
  freshOwner,
}) => {
  const owner = await freshOwner('bkg001')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-1' })
  const gid = garage.id ?? ''
  // The screen starts the hours from the garage's Opening hours (D47, E2E-BKG-047): Monday to Saturday 08:00-17:00.
  await owner.api.updateGarage(gid, { operatingHours: openingHours('08:00', '17:00', 6) })
  const job = await owner.api.createJob(gid, { name: JOB_NAME, laborPrice: 200000, durationMinutes: 60 })
  const slug = `qa-bkg001-${Date.now().toString(36)}`
  await signIn(owner.session, gid)

  // Step 1: the booking page, the hours Monday to Saturday, slot 60 minutes, capacity 2. Each card saves on its own.
  const settings = new BookingSettingsPage(page)
  await settings.goto()
  const pageCard = settings.card('Booking page')
  await pageCard.getByLabel('Take bookings on the public booking page').check()
  await pageCard.getByLabel('Page link name').fill(slug)
  await settings.save('Booking page')
  // Since Release 14.1 the link and its QR code sit in a card of their own below the form (E2E-BKG-027).
  await expect(page.getByTestId('booking-link')).toHaveText(new RegExp(`/b/${slug}$`))

  await expect(settings.card('Working hours').getByLabel('Saturday: opens')).toHaveValue('08:00')
  await expect(settings.card('Working hours').getByLabel('Sunday: opens')).toHaveCount(0)
  await settings.save('Working hours')

  const slots = settings.card('Slots and capacity')
  await slots.getByLabel('Slot length (minutes)').fill('60')
  await slots.getByLabel('Capacity per slot').fill('2')
  await settings.save('Slots and capacity')

  // The settings are what the screen shows after a reload, and what the API holds.
  await page.reload()
  await expect(settings.card('Booking page').getByLabel('Page link name')).toHaveValue(slug)
  await expect(settings.card('Booking page').getByLabel('Take bookings on the public booking page')).toBeChecked()
  await expect(settings.card('Slots and capacity').getByLabel('Capacity per slot')).toHaveValue('2')
  await expect(settings.card('Working hours').getByLabel('Monday: opens')).toHaveValue('08:00')
  await expect(settings.card('Working hours').getByLabel('Sunday: opens')).toHaveCount(0)
  const saved = await owner.api.getBookingSettings(gid)
  expect(saved).toMatchObject({ enabled: true, slug, slotMinutes: 60, capacityPerSlot: 2 })
  expect(saved.workingHours).toHaveLength(6)

  // Step 2: two bookings at 10:00 on a working day fit capacity 2; a third at 11:00 leaves one place there.
  const day = workingDay()
  await bookFor(owner.api, gid, job.id ?? '', { name: 'QA Visitor One', plate: '51A-001.01' }, at(day, '10:00'))
  await bookFor(owner.api, gid, job.id ?? '', { name: 'QA Visitor Two', plate: '51A-001.02' }, at(day, '10:00'))
  await bookFor(owner.api, gid, job.id ?? '', { name: 'QA Visitor Three', plate: '51A-001.03' }, at(day, '11:00'))

  // Step 3: the slot picker of the manual form for that day: 08:00 to 16:00, only 10:00 without a free place.
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await bookings.newBookingButton.click()
  const form = bookings.form
  await expect(form.dialog).toBeVisible()
  await expect(form.slots.getByRole('radio')).toHaveCount(9)
  await expect(form.slot('10:00', 'Full')).toBeVisible()
  await expect(form.slot('11:00', '1 free')).toBeVisible()
  await expect(form.slots.getByRole('radio', { name: /2 free$/ })).toHaveCount(7)

  // Step 4: a third booking at 10:00 is refused, and the answer lists the next free starts.
  const refused = await bookFor(owner.api, gid, job.id ?? '', { name: 'QA Visitor Four', plate: '51A-001.04' }, at(day, '10:00')).then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(refused).toMatchObject({ status: 409, code: 'BOOKING_SLOT_FULL' })
  expect((refused as ApiError).details.map((d) => d.field)).toContain('nextFreeStarts')
})

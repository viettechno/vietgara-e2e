// E2E-BKG-047 · The booking hours prefill from the garage's opening hours once, then stay independent of them
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The scenario's own garage, with Opening hours set over the API (the garage settings screen is another scenario's
// subject): Monday to Saturday 08:00 to 18:00, Sunday closed. The booking settings screen is the thing under test.
import { openingHours } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { BookingSettingsPage } from '../../src/pages/bookings/BookingSettingsPage.js'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

test('E2E-BKG-047 the booking hours prefill from the garage opening hours once, then stay independent of them', async ({
  page,
  signIn,
  freshOwner,
}) => {
  const owner = await freshOwner('bkg047')
  const garage = await owner.api.createGarage({ name: 'QA Garage BKG047' })
  const gid = garage.id ?? ''
  await owner.api.updateGarage(gid, { operatingHours: openingHours('08:00', '18:00', 6) })
  expect((await owner.api.getBookingSettings(gid)).workingHours ?? []).toHaveLength(0) // never saved
  await signIn(owner.session, gid)

  const settings = new BookingSettingsPage(page)
  const card = settings.card('Working hours')
  const expectHours = async (open: string, close: string, openDays: number): Promise<void> => {
    for (const day of DAYS.slice(0, openDays)) {
      await expect(card.getByLabel(`${day}: opens`)).toHaveValue(open)
      await expect(card.getByLabel(`${day}: closes`)).toHaveValue(close)
    }
    for (const day of DAYS.slice(openDays)) await expect(card.getByLabel(`${day}: opens`)).toHaveCount(0)
  }

  // Step 1: the seven rows start from the Opening hours, and the first save keeps them.
  await settings.goto()
  await expectHours('08:00', '18:00', 6)
  await settings.save('Working hours')
  const saved = (await owner.api.getBookingSettings(gid)).workingHours ?? []
  expect(saved).toHaveLength(6)
  expect(saved[0]?.ranges).toEqual([{ start: '08:00', end: '18:00' }])

  // Step 2: a change of the Opening hours does not reach the saved booking hours.
  await owner.api.updateGarage(gid, { operatingHours: openingHours('09:00', '17:00', 5) })
  await page.reload()
  await expectHours('08:00', '18:00', 6)

  // Step 3: the button asks before it overwrites the hours; declining changes nothing.
  const useOpening = card.getByRole('button', { name: 'Use the garage’s opening hours' })
  await useOpening.click()
  const dialog = page.getByRole('dialog', { name: 'Replace the booking hours?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expectHours('08:00', '18:00', 6)

  // Confirming replaces the rows; nothing is saved until Save, then the saved hours follow the button.
  await useOpening.click()
  await dialog.getByRole('button', { name: 'Replace', exact: true }).click()
  await expectHours('09:00', '17:00', 5)
  expect((await owner.api.getBookingSettings(gid)).workingHours).toHaveLength(6)
  await settings.save('Working hours')
  const replaced = (await owner.api.getBookingSettings(gid)).workingHours ?? []
  expect(replaced).toHaveLength(5)
  expect(replaced[4]?.ranges).toEqual([{ start: '09:00', end: '17:00' }])
})

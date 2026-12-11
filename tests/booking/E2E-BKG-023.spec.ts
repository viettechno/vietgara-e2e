// E2E-BKG-023 · A page that cannot take bookings answers the same way in every case
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// (a) the page switched off, (b) the owner's plan without booking (the settings are saved while the trial still
// includes booking, then the owner is moved to the plan without it), (c) a slug nobody has. The page and the slots
// call must answer alike, and the page must not name the garage or show its phone.
import { ApiError } from '../../src/api/http.js'
import { bookingPlan, openShop, shopSettings } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { PUBLIC } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-023 a page that cannot take bookings answers the same way in every case', async ({
  freshOwner,
  adminApi,
  api,
  visitorPage,
}) => {
  const withoutBooking = await bookingPlan(adminApi, 'bkg023-no-booking', { maxGarages: 1, booking: false })

  // (a) booking switched off on a garage that has a slug.
  const ownerA = await freshOwner('bkg023a')
  const garageA = await ownerA.api.createGarage({ name: 'QA Gara BKG-23A', phone: '0933000230' })
  await openShop(ownerA.api, garageA.id ?? '', 'bkg023a')
  const slugA = (await ownerA.api.getBookingSettings(garageA.id ?? '')).slug ?? ''
  await ownerA.api.saveBookingSettings(garageA.id ?? '', shopSettings(slugA, { enabled: false }))

  // (b) a garage with booking on whose owner is on a plan without booking.
  const ownerB = await freshOwner('bkg023b')
  const garageB = await ownerB.api.createGarage({ name: 'QA Gara BKG-23B', phone: '0933000231' })
  await openShop(ownerB.api, garageB.id ?? '', 'bkg023b')
  const slugB = (await ownerB.api.getBookingSettings(garageB.id ?? '')).slug ?? ''
  await ownerB.api.changeMyPlan(withoutBooking.id ?? '', adminApi)

  // (c) a slug nobody has.
  const slugC = `no-such-garage-${Date.now().toString(36)}`

  const visit = await visitorPage()
  const answers: Array<{ status: number; code: string; message: string; details: unknown }> = []
  for (const [slug, garage] of [
    [slugA, 'QA Gara BKG-23A'],
    [slugB, 'QA Gara BKG-23B'],
    [slugC, ''],
  ] as const) {
    // Step 1: the page shows the one message, with no garage name or phone.
    await visit.goto(`/b/${slug}`)
    await expect(visit.getByText(PUBLIC.notAvailable)).toBeVisible()
    const text = await visit.locator('body').innerText()
    if (garage) expect(text).not.toContain(garage)
    expect(text).not.toMatch(/09330002/)

    // Step 2: the slots call answers 404 BOOKING_PAGE_NOT_FOUND with the same body.
    const refused = await api.listPublicSlots(slug, '2030-01-07', '2030-01-08').then(
      () => undefined,
      (error: unknown) => error,
    )
    expect(refused).toBeInstanceOf(ApiError)
    const error = refused as ApiError
    answers.push({ status: error.status, code: error.code, message: error.message, details: error.details })
  }
  expect(answers[0]).toMatchObject({ status: 404, code: 'BOOKING_PAGE_NOT_FOUND' })
  expect(answers[1]).toEqual(answers[0])
  expect(answers[2]).toEqual(answers[0])
})

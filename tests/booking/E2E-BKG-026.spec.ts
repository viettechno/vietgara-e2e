// E2E-BKG-026 · The owner page lists only the garages that take bookings
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The owner sets the chain page link name in the booking settings (the card is the owner's), the visitor's browser
// opens /b/o/<name>. The garages are made over the API on a plan with two garages and booking; the last step moves
// the owner to a plan without booking.
import { bookingPlan, openShop, shopSettings } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { BookingSettingsPage } from '../../src/pages/bookings/BookingSettingsPage.js'
import { OwnerChainPage, PUBLIC } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-026 the owner page lists only the garages that take bookings', async ({
  page,
  signIn,
  freshOwner,
  adminApi,
  visitorPage,
}) => {
  const withBooking = await bookingPlan(adminApi, 'bkg026-with', { maxGarages: 2, booking: true })
  const without = await bookingPlan(adminApi, 'bkg026-without', { maxGarages: 2, booking: false })
  const owner = await freshOwner('bkg026')
  const first = await owner.api.createGarage({ name: 'QA Gara BKG-26A', address: '26 Đường Một' })
  await owner.api.changeMyPlan(withBooking.id ?? '', adminApi)
  const second = await owner.api.createGarage({ name: 'QA Gara BKG-26B', address: '26 Đường Hai' })
  await openShop(owner.api, first.id ?? '', 'bkg026a')
  const slugA = (await owner.api.getBookingSettings(first.id ?? '')).slug ?? ''
  // The second garage has its own slug and booking off.
  await owner.api.saveBookingSettings(second.id ?? '', shopSettings(`qa-bkg026b-${Date.now().toString(36)}`, { enabled: false }))
  const ownerSlug = `qa-owner-${Date.now().toString(36)}`

  // The owner sets the chain page link name; the card lists the garage that takes bookings.
  await signIn(owner.session, first.id)
  const settings = new BookingSettingsPage(page)
  await settings.goto()
  const card = settings.card('Chain page')
  await card.getByLabel('Chain page link name').fill(ownerSlug)
  const saved = page.waitForResponse((r) => r.url().includes('/me/booking-owner-page') && r.request().method() === 'PUT')
  await card.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await saved).ok()).toBe(true)
  await expect(page.getByText('Garages listed now')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'QA Gara BKG-26A' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'QA Gara BKG-26B' })).toHaveCount(0)

  // Step 1: the public page lists the garage with its name, address and a link to its booking page; the other is not listed.
  const visit = await visitorPage()
  const chain = new OwnerChainPage(visit)
  await chain.goto(ownerSlug)
  await expect(chain.garage('QA Gara BKG-26A')).toContainText('26 Đường Một')
  await expect(chain.garage('QA Gara BKG-26A').getByRole('link', { name: 'Đặt lịch tại QA Gara BKG-26A' })).toHaveAttribute(
    'href',
    `/b/${slugA}`,
  )
  await expect(chain.garage('QA Gara BKG-26B')).toHaveCount(0)

  // Step 2: booking turned on for the second garage: both are listed after a reload.
  const slugB = `qa-bkg026b-${Date.now().toString(36)}`
  await owner.api.saveBookingSettings(second.id ?? '', shopSettings(slugB))
  await visit.reload()
  await expect(chain.garage('QA Gara BKG-26A')).toBeVisible()
  await expect(chain.garage('QA Gara BKG-26B')).toBeVisible()

  // Step 3: on a plan without booking no garage of the owner is listed: the page is the one that cannot be shown.
  await owner.api.changeMyPlan(without.id ?? '', adminApi)
  await visit.reload()
  await expect(visit.getByText(PUBLIC.notAvailable)).toBeVisible()
  await expect(chain.garage('QA Gara BKG-26A')).toHaveCount(0)
  await expect(chain.garage('QA Gara BKG-26B')).toHaveCount(0)
})

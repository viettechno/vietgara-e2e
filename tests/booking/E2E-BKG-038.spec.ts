// E2E-BKG-038 · Booking e-mails: a type can be switched off, the code e-mail cannot, and the marketing opt-out does not stop them
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// An opts out of the garage's non-essential e-mails through the link of the "vehicle ready" e-mail (the only link a
// garage's e-mail carries besides the payment ones). The switches are used in the garage settings screen, the
// confirmations are made in the calendar.
import { at, workingDay } from '../../src/fixtures/booking.js'
import { conversionShop } from '../../src/fixtures/conversion.js'
import { expect, test } from '../../src/fixtures/index.js'
import { logOf } from '../../src/fixtures/lifecycle.js'
import { bookAsVisitor, newVisitor, SUBJECT } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'

test('E2E-BKG-038 a booking e-mail type can be switched off, the code e-mail cannot, and the marketing opt-out does not stop them', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
}) => {
  const owner = await freshOwner('bkg038')
  const shop = await conversionShop(owner, 'bkg038', '0933000380')
  const day = workingDay()
  const bookings = new BookingsPage(page)

  // Setup: An opts out. A repair order of hers is completed, her "vehicle ready" e-mail carries the opt-out link.
  const order = await owner.api.createRepairOrder(shop.gid, {
    vehicleId: shop.vehicle.id,
    lines: [{ itemType: 'REPAIR_ORDER_ITEM_TYPE_LABOR', description: 'Oil change', quantity: '1', unitPrice: '100000' }],
  })
  await owner.api.updateRepairOrderLine(shop.gid, order.id ?? '', order.lines?.[0]?.id ?? '', {
    status: 'REPAIR_ORDER_LINE_STATUS_COMPLETED',
    assignedTechnicianIds: [],
  })
  const ready = await mailpit.waitForMessage(shop.customer.email)
  const optOut = /https?:\/\/[^\s"<>]*email-opt-out\/[^\s"<>]+/.exec(ready.Text)?.[0]
  expect(optOut).toBeTruthy()
  await page.goto(optOut ?? '')
  await page.getByRole('button', { name: /Unsubscribe/ }).click()
  await expect(page.getByRole('heading', { name: /Unsubscribed/ })).toBeVisible()

  // Step 1: An books on the public page and staff confirm it; the confirmation reaches her although she opted out.
  const an = { ...newVisitor('bkg038', shop.customer.name), email: shop.customer.email }
  const first = await bookAsVisitor(owner.api, mailpit, shop.slug, shop.alignmentId, an, at(day, '10:00'))
  expect(first.status).toBe('BOOKING_STATUS_REQUESTED')
  await signIn(owner.session, shop.gid)
  await bookings.openBooking(first.id, day)
  await bookings.action('Confirm').click()
  await expect(bookings.detail.getByText('Confirmed', { exact: true })).toBeVisible()
  await mailpit.waitForMessage(an.email, { subjectContains: SUBJECT.confirmed })

  // Step 2: in the garage settings the "Booking confirmed" type is switched off; the next confirmation sends nothing and
  // the log says the garage switched it off.
  await page.goto(`/garages/${shop.gid}/settings`)
  const confirmed = page.getByRole('switch', { name: 'Booking confirmed' })
  await expect(confirmed).toBeChecked()
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/notification-settings') && r.ok())
  await confirmed.click()
  await saved
  await page.reload()
  await expect(page.getByRole('switch', { name: 'Booking confirmed' })).not.toBeChecked()
  const other = newVisitor('bkg038o')
  const second = await bookAsVisitor(owner.api, mailpit, shop.slug, shop.alignmentId, other, at(day, '11:00'))
  await owner.api.confirmBooking(shop.gid, second.id)
  await expect
    .poll(async () => (await logOf(owner.api, shop.gid, second.id)).filter((row) => row.type === 'NOTIFICATION_TYPE_BOOKING_CONFIRMED'))
    .toMatchObject([{ status: 'NOTIFICATION_STATUS_SKIPPED', reason: 'NOTIFICATION_SKIP_REASON_DISABLED', recipient: other.email }])
  expect((await mailpit.subjects(other.email)).filter((subject) => subject.includes(SUBJECT.confirmed))).toHaveLength(0)
  const row = page.locator('tbody tr', { hasText: other.email }).filter({ hasText: 'Booking confirmed' })
  await expect(async () => {
    await page.reload()
    await expect(row).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await expect(row).toContainText('Not sent')
  await expect(row).toContainText('You switched this e-mail off.')

  // Step 3: the verification code has no switch, and the API does not take it as a setting.
  for (const name of ['Booking moved', 'Booking cancelled', 'Booking reminder', 'Customer cancelled a booking']) {
    await expect(page.getByRole('switch', { name })).toBeChecked()
  }
  await expect(page.getByRole('switch', { name: 'Booking verification code' })).toHaveCount(0)
  expect((await owner.api.getNotificationSettings(shop.gid)).types?.map((entry) => entry.type)).not.toContain(
    'NOTIFICATION_TYPE_BOOKING_CODE',
  )
  await expect(
    owner.api.updateNotificationSettings(shop.gid, { types: [{ type: 'NOTIFICATION_TYPE_BOOKING_CODE', enabled: false }] }),
  ).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR', details: [{ field: 'types' }] })
  // Nothing was saved: "Booking confirmed" is still off.
  const kept = (await owner.api.getNotificationSettings(shop.gid)).types?.find(
    (entry) => entry.type === 'NOTIFICATION_TYPE_BOOKING_CONFIRMED',
  )
  expect(kept?.enabled).toBe(false)

  // Step 4: a visitor starts a booking and gets the code e-mail all the same.
  const third = newVisitor('bkg038t')
  await bookAsVisitor(owner.api, mailpit, shop.slug, shop.alignmentId, third, at(day, '14:30'))
  expect(await mailpit.subjects(third.email)).toContainEqual(expect.stringContaining(SUBJECT.code))
})

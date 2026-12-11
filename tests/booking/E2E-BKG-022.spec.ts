// E2E-BKG-022 · The public page shows free starts only: no names or counts, and no price while reference prices are off
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// Another customer's booking at 10:00 leaves one of the two places free. The page and the slot response are read as the
// visitor's browser gets them. E2E-BKG-049 covers the page with the switch on.
import { at, bookFor, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-022 the public page shows free starts only: no names or counts, and no price while reference prices are off', async ({
  freshOwner,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg022')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-22' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg022')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const day = workingDay()
  await bookFor(owner.api, gid, jobId, { name: 'QA Other Customer', plate: '51A-022.01' }, at(day, '10:00'))

  // Step 1: the slot step of the day; the browser asks for the slots of the first week.
  const visit = await visitorPage()
  const slots = visit.waitForResponse((r) => /\/booking-pages\/[^/]+\/slots\?/.test(r.url()))
  const pub = new PublicBookingPage(visit)
  await pub.goto(slug)
  await pub.chooseDay(day)

  // Step 2: the 10:00 start is listed once, with no count, name or phone; the job shows its name and duration, no price.
  await expect(pub.slot('10:00')).toHaveCount(1)
  await expect(pub.job('QA Wheel alignment')).toBeVisible()
  await expect(visit.getByText('60 phút')).toBeVisible()
  const text = await visit.locator('body').innerText()
  expect(text).not.toContain('QA Other Customer')
  expect(text).not.toContain('51A-022.01')
  expect(text).not.toMatch(/200\.000|₫|\bcòn\s+\d+\s+chỗ|\bfree\b/i)
  await expect(visit.getByText(/giá công, chưa gồm phụ tùng/)).toHaveCount(0)

  // The slot response holds start times only: no taken, capacity or names.
  const body = (await (await slots).json()) as { data?: Array<Record<string, unknown>> } & Record<string, unknown>
  expect(body.data?.length ?? 0).toBeGreaterThan(0)
  for (const slot of body.data ?? []) expect(Object.keys(slot)).toEqual(['startsAt'])
  expect(JSON.stringify(body)).not.toMatch(/taken|capacity|QA Other Customer|contact/i)
})

// E2E-BKG-015 · An unverified booking holds its slot for 15 minutes, then frees it
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The 15 minutes are the timeshift helper BH1 (a database update that ends the hold), so the spec needs
// DATABASE_URL and skips elsewhere. The garage has one place per slot. The second test is the same race seen from
// the form: the start was free when the visitor chose it and was taken before they pressed Continue.
import { addDays, at, openShop, shopSettings, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { holdEnded, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { bookAsVisitor, codeFor, newVisitor } from '../../src/fixtures/visitor.js'
import { PUBLIC, PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-015 an unverified booking holds its slot for 15 minutes, then frees it', async ({ freshOwner, mailpit, visitorPage }) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to end the hold (BH1)')

  const owner = await freshOwner('bkg015')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-15' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg015')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  await owner.api.saveBookingSettings(gid, shopSettings(slug, { capacityPerSlot: 1 }))
  const day = workingDay()
  const a = newVisitor('bkg015a', 'QA Visitor Alpha')
  const b = newVisitor('bkg015b', 'QA Visitor Beta')

  // Step 1: visitor A submits 10:00 and stays on the code step.
  const pageA = new PublicBookingPage(await visitorPage())
  await pageA.goto(slug)
  await pageA.book({ job: 'QA Wheel alignment', day, time: '10:00', visitor: a })
  await expect(pageA.codeStep).toBeVisible()
  const code = await codeFor(mailpit, a.email)

  // Step 2: visitor B's page offers 9:00 and 11:00 of the day but no 10:00, while the hold lasts.
  const pageB = new PublicBookingPage(await visitorPage())
  await pageB.goto(slug)
  await pageB.chooseDay(day)
  await expect(pageB.slot('09:00')).toBeVisible()
  await expect(pageB.slot('11:00')).toBeVisible()
  await expect(pageB.slot('10:00')).toHaveCount(0)

  // Step 3: the hold ends. B reloads the list: 10:00 is free again.
  await holdEnded(gid)
  await pageB.goto(slug)
  await pageB.chooseDay(day)
  await expect(pageB.slot('10:00')).toBeVisible()

  // Step 4: A's code now says the slot was released, the form is back with what A typed, and no customer was made.
  await pageA.verify(code)
  await expect(pageA.page.getByText(PUBLIC.holdReleased)).toBeVisible()
  await expect(pageA.submitButton).toBeVisible()
  await expect(pageA.page.getByLabel('Họ và tên')).toHaveValue(a.name)
  expect(await owner.api.findCustomers(gid, a.email)).toHaveLength(0)
  expect(await owner.api.listBookings(gid, day, addDays(day, 1))).toHaveLength(0)
  // B takes the freed start.
  expect((await bookAsVisitor(owner.api, mailpit, slug, jobId, b, at(day, '10:00'))).status).toBe('BOOKING_STATUS_REQUESTED')
})

test('E2E-BKG-015 a start that was taken while the visitor filled the form offers the next free starts', async ({
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg015f')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-15F' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg015f')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  await owner.api.saveBookingSettings(gid, shopSettings(slug, { capacityPerSlot: 1 }))
  const day = workingDay()
  const early = newVisitor('bkg015fa', 'QA Visitor Early')
  const late = newVisitor('bkg015fb', 'QA Visitor Late')

  // The visitor chooses 10:00 and fills the form, but does not press Continue yet.
  const pub = new PublicBookingPage(await visitorPage())
  await pub.goto(slug)
  await pub.job('QA Wheel alignment').check()
  await pub.chooseSlot(day, '10:00')
  await pub.fillContact(late)

  // Another visitor takes the last place of 10:00 meanwhile.
  await bookAsVisitor(owner.api, mailpit, slug, jobId, early, at(day, '10:00'))

  // The answer says so, offers the next free starts with the time-zone label, and takes the choice back to the form.
  await pub.submit()
  await expect(pub.page.getByText(PUBLIC.slotFull)).toBeVisible()
  const next = pub.page.getByRole('button', { name: new RegExp(`^.*\\d\\d:\\d\\d \\(${PUBLIC.zone}\\)$`) })
  await expect(next.first()).toBeVisible()
  expect((await next.allTextContents()).filter((text) => text.includes(' 10:00 '))).toEqual([])
  await next.first().click()
  await expect(pub.times.getByRole('radio', { checked: true })).toBeVisible()
  await pub.submit()
  await expect(pub.codeStep).toBeVisible()
})

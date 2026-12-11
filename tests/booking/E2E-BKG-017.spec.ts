// E2E-BKG-017 · The third open booking of one e-mail at one garage is refused
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The two open bookings are made over the public API (created and verified, as the page would). The visitor's third
// booking at the same garage is refused on the page at the create step, with nothing pending left behind; a booking
// of the same visitor at the owner's other garage is accepted: the limit is per garage.
import { addDays, at, bookingPlan, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor, codeFor, newVisitor } from '../../src/fixtures/visitor.js'
import { PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-017 the third open booking of one e-mail at one garage is refused', async ({
  freshOwner,
  adminApi,
  mailpit,
  visitorPage,
}) => {
  const plan = await bookingPlan(adminApi, 'bkg017-two-garages', { maxGarages: 2, booking: true })
  const owner = await freshOwner('bkg017')
  const first = await owner.api.createGarage({ name: 'QA Gara BKG-17A' })
  await owner.api.changeMyPlan(plan.id ?? '', adminApi)
  const second = await owner.api.createGarage({ name: 'QA Gara BKG-17B' })
  const [g1, g2] = [first.id ?? '', second.id ?? '']
  const shop1 = await openShop(owner.api, g1, 'bkg017a')
  await openShop(owner.api, g2, 'bkg017b')
  const slug1 = (await owner.api.getBookingSettings(g1)).slug ?? ''
  const slug2 = (await owner.api.getBookingSettings(g2)).slug ?? ''
  const visitor = newVisitor('bkg017')
  const day = workingDay()

  // Two open (verified) bookings of the visitor at the first garage, on two days.
  await bookAsVisitor(owner.api, mailpit, slug1, shop1.jobId, visitor, at(day, '09:00'))
  await bookAsVisitor(owner.api, mailpit, slug1, shop1.jobId, visitor, at(workingDay(1), '09:00'))

  // Step 1: the third is refused when the visitor presses Continue; the form stays and no code is asked for.
  const pub = new PublicBookingPage(await visitorPage())
  await pub.goto(slug1)
  await pub.book({ job: 'QA Wheel alignment', day, time: '11:00', visitor })
  await expect(
    pub.alert('Bạn đã có số lịch đang mở tối đa mà gara này cho phép. Hãy chờ một lịch hoàn tất hoặc gọi cho gara.'),
  ).toBeVisible()
  await expect(pub.codeStep).toHaveCount(0)
  await expect(pub.submitButton).toBeVisible()
  expect((await owner.api.listBookings(g1, day, addDays(day, 14))).map((b) => b.status)).toEqual([
    'BOOKING_STATUS_REQUESTED',
    'BOOKING_STATUS_REQUESTED',
  ])

  // Step 2: the same visitor books at the other garage and is accepted.
  const before = await mailpit.messageIds(visitor.email)
  const other = new PublicBookingPage(await visitorPage())
  await other.goto(slug2)
  await other.book({ job: 'QA Wheel alignment', day, time: '09:00', visitor })
  await expect(other.codeStep).toBeVisible()
  await other.verify(await codeFor(mailpit, visitor.email, before))
  await expect(other.page.getByRole('heading', { name: 'Đã nhận lịch đặt' })).toBeVisible()
})

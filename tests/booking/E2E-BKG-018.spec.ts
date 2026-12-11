// E2E-BKG-018 · The sixth open booking of one e-mail across garages is refused
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// (partial) The five open bookings are made over the public API in three garages of one owner (a plan with four
// garages), the sixth at the fourth garage on the page. The check at verify (a booking created before the fifth was
// open, refused when its code is entered) is left to the blackbox suite.
import { addDays, at, bookingPlan, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor, newVisitor } from '../../src/fixtures/visitor.js'
import { PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-018 the sixth open booking of one e-mail across garages is refused', async ({
  freshOwner,
  adminApi,
  mailpit,
  visitorPage,
}) => {
  const plan = await bookingPlan(adminApi, 'bkg018-four-garages', { maxGarages: 4, booking: true })
  const owner = await freshOwner('bkg018')
  await owner.api.createGarage({ name: 'QA Gara BKG-18A' })
  await owner.api.changeMyPlan(plan.id ?? '', adminApi)
  const garages = [
    ...((await owner.api.listGarages()).data ?? []),
    await owner.api.createGarage({ name: 'QA Gara BKG-18B' }),
    await owner.api.createGarage({ name: 'QA Gara BKG-18C' }),
    await owner.api.createGarage({ name: 'QA Gara BKG-18D' }),
  ]
  const shops: Array<{ id: string; jobId: string; slug: string }> = []
  for (const [index, garage] of garages.entries()) {
    const { jobId } = await openShop(owner.api, garage.id ?? '', `bkg018${index}`)
    shops.push({ id: garage.id ?? '', jobId, slug: (await owner.api.getBookingSettings(garage.id ?? '')).slug ?? '' })
  }
  const [a, b, c, d] = shops
  if (!a || !b || !c || !d) throw new Error('four garages expected')
  const visitor = newVisitor('bkg018')

  // Two open bookings in each of the first two garages and one in the third: five in all.
  const book = (shop: (typeof shops)[number], skip: number) =>
    bookAsVisitor(owner.api, mailpit, shop.slug, shop.jobId, visitor, at(workingDay(skip), '09:00'))
  await book(a, 0)
  await book(a, 1)
  await book(b, 0)
  await book(b, 1)
  await book(c, 0)

  // The sixth, at the fourth garage, is refused at the create step with the platform message; nothing is saved.
  const pub = new PublicBookingPage(await visitorPage())
  await pub.goto(d.slug)
  await pub.book({ job: 'QA Wheel alignment', day: workingDay(), time: '11:00', visitor })
  await expect(pub.alert('Bạn đã có số lịch đang mở tối đa mà VietGara cho phép với một địa chỉ e-mail.')).toBeVisible()
  await expect(pub.codeStep).toHaveCount(0)
  const day = workingDay()
  expect(await owner.api.listBookings(d.id, day, addDays(day, 14))).toHaveLength(0)
})

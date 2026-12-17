// E2E-BKG-031 · A reschedule moves the booking, notifies the garage, and a confirmed one goes back to requested
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The garage confirms by hand (S1) and takes one booking a start, so the old start's place can be seen coming back.
// The visitor works from the link of the booking e-mail in a browser of their own; staff in `page` see the calendar.
import { addDays, at, shopSettings, workingDay } from '../../src/fixtures/booking.js'
import { confirmedVisitorBooking, newShop } from '../../src/fixtures/lifecycle.js'
import { expect, test } from '../../src/fixtures/index.js'
import { mailTo, STAFF_SUBJECT, SUBJECT } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { MANAGE, ManageBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-031 a reschedule moves the booking, notifies the garage, and a confirmed one goes back to requested', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg031')
  const shop = await newShop(owner, 'bkg031', '0933000310')
  await owner.api.saveBookingSettings(shop.gid, shopSettings(shop.slug, { capacityPerSlot: 1 }))
  const day = workingDay(1)
  const booking = await confirmedVisitorBooking(owner, mailpit, shop, 'bkg031', at(day, '10:00'))
  const link = mailpit.extractLink(await mailTo(mailpit, booking.visitor.email, SUBJECT.received))
  const starts = async () => (await owner.api.listPublicSlots(shop.slug, day, addDays(day, 1))).map((start) => Date.parse(start))
  expect(await starts()).not.toContain(Date.parse(at(day, '10:00')))

  // Step 1: the manage link, "Đổi giờ", another free start, send. The dialog says a confirmed booking waits again.
  const visit = await visitorPage()
  const manage = new ManageBookingPage(visit)
  await manage.goto(link)
  await expect(visit.getByText(MANAGE.status.confirmed, { exact: true })).toBeVisible()
  await manage.rescheduleButton.click()
  await expect(manage.rescheduleDialog.getByText(MANAGE.backToWaiting)).toBeVisible()
  await manage.rescheduleDialog.getByRole('button', { name: 'Huỷ' }).click()
  expect(await manage.reschedule(day, '11:00')).toBe(200)

  // The page says so, and shows the new time with the status "waiting for the garage".
  await expect(visit.getByText(MANAGE.movedRequested)).toBeVisible()
  await expect(visit.getByText(MANAGE.status.requested, { exact: true })).toBeVisible()
  await expect(visit.getByText(/11:00–12:00 \(giờ Việt Nam\)/)).toBeVisible()

  // Step 2: the visitor and the garage's owner are told.
  const visitorMail = await mailTo(mailpit, booking.visitor.email, SUBJECT.moved)
  expect(visitorMail.Text).toContain('Gara sẽ xác nhận lịch hẹn mới sớm')
  const staffMail = await mailTo(mailpit, owner.email, STAFF_SUBJECT.moved)
  expect(staffMail.Text).toContain('it is waiting for your confirmation again')

  // Step 3: the calendar shows the new time as requested, and the old start has its place back.
  expect((await owner.api.getBooking(shop.gid, booking.id)).status).toBe('BOOKING_STATUS_REQUESTED')
  expect(await starts()).toContain(Date.parse(at(day, '10:00')))
  expect(await starts()).not.toContain(Date.parse(at(day, '11:00')))
  await signIn(owner.session, shop.gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await expect(bookings.entry(new RegExp(booking.visitor.name))).toContainText('Requested')
  await expect(bookings.entry(new RegExp(booking.visitor.name))).toContainText('11:00')
})

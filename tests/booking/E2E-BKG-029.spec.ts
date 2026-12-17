// E2E-BKG-029 · A booking confirmed less than 24 hours ahead gets no reminder
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The garage confirms by itself (auto-confirm), the visitor books and verifies the code, and the booking is then moved
// to start in 20 hours (BH2: the page itself would not offer a start that near on every hour of the day). It was
// confirmed just now, so it is within 24 hours of its start from the moment it was confirmed: no reminder. The control
// booking that does get one shows that the reminder job went through the garage after the first booking was due.
import { at, shopSettings, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { awaitReminderJob, countSubjects, logOf, newShop } from '../../src/fixtures/lifecycle.js'
import { bookingStartsInMinutes, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { bookAsVisitor, newVisitor, SUBJECT } from '../../src/fixtures/visitor.js'

test('E2E-BKG-029 a booking confirmed less than 24 hours ahead gets no reminder', async ({ freshOwner, mailpit }) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to move the booking in time (BH2)')

  const owner = await freshOwner('bkg029')
  const shop = await newShop(owner, 'bkg029', '0933000290')
  await owner.api.saveBookingSettings(shop.gid, shopSettings(shop.slug, { autoConfirm: true }))
  const visitor = newVisitor('bkg029')
  const booked = await bookAsVisitor(owner.api, mailpit, shop.slug, shop.jobId, visitor, at(workingDay(), '10:00'))
  expect(booked.status).toBe('BOOKING_STATUS_CONFIRMED')
  await bookingStartsInMinutes(booked.id, 20 * 60)

  // Step 1: the visitor got the confirmation, not a reminder.
  await mailpit.waitForMessage(visitor.email, { subjectContains: SUBJECT.confirmed })

  // Step 2: after a run of the job that had the booking in front of it, there is still no reminder and no log row.
  await awaitReminderJob(owner, mailpit, shop, 'bkg029c', at(workingDay(1), '11:00'))
  expect(await countSubjects(mailpit, visitor.email, SUBJECT.reminder)).toBe(0)
  expect(await countSubjects(mailpit, visitor.email, SUBJECT.confirmed)).toBe(1)
  const types = (await logOf(owner.api, shop.gid, booked.id)).map((row) => row.type)
  expect(types).toContain('NOTIFICATION_TYPE_BOOKING_CONFIRMED')
  expect(types).not.toContain('NOTIFICATION_TYPE_BOOKING_REMINDER')
  expect((await owner.api.getBooking(shop.gid, booked.id)).reminderSentAt).toBeUndefined()
})

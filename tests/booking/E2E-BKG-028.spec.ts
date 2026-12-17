// E2E-BKG-028 · A reminder 24 hours before the slot, sent once
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The booking is confirmed two days ago and starts 30 hours from now (BH2, BH4), so it is out of the reminder's
// 24-hour window; then it starts in 20 hours, as if the time had passed (the scenario waits for that). The reminder
// job of the e2e stack runs every two seconds (BOOKING_REMINDER_JOB_INTERVAL). "Sent once" is checked after a second
// booking got its reminder: the job has then gone through the garage again. SQL helpers need DATABASE_URL.
import { at, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { awaitReminderJob, confirmedVisitorBooking, countSubjects, logOf, makeReminderDue, newShop } from '../../src/fixtures/lifecycle.js'
import { timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { SUBJECT } from '../../src/fixtures/visitor.js'

test('E2E-BKG-028 a reminder 24 hours before the slot, sent once', async ({ page, signIn, freshOwner, mailpit }) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to move the booking in time (BH2, BH4)')

  const owner = await freshOwner('bkg028')
  const shop = await newShop(owner, 'bkg028', '0933000280')
  const booking = await confirmedVisitorBooking(owner, mailpit, shop, 'bkg028', at(workingDay(), '10:00'))
  const email = booking.visitor.email

  // Step 1: the start is 30 hours away, then within 24 hours.
  await makeReminderDue(booking.id, 30 * 60)
  expect((await owner.api.getBooking(shop.gid, booking.id)).reminderSentAt).toBeUndefined()
  await makeReminderDue(booking.id, 20 * 60)

  // Step 2: one reminder arrives, in Vietnamese, with the slot, the garage's phone and the manage link.
  const reminder = await mailpit.waitForMessage(email, { subjectContains: SUBJECT.reminder, timeoutMs: 30_000 })
  expect(reminder.Text).toContain('trong vòng 24 giờ tới')
  expect(reminder.Text).toContain('Thời gian:')
  expect(reminder.Text).toContain(shop.phone)
  expect(mailpit.extractLink(reminder)).toContain(`/b/m#${booking.manageToken}`)

  // Step 3: no second one; the booking shows the reminder as sent and the log has one row for it.
  await awaitReminderJob(owner, mailpit, shop, 'bkg028c', at(workingDay(1), '11:00'))
  expect(await countSubjects(mailpit, email, SUBJECT.reminder)).toBe(1)
  expect((await owner.api.getBooking(shop.gid, booking.id)).reminderSentAt).toBeDefined()
  const rows = (await logOf(owner.api, shop.gid, booking.id)).filter((row) => row.type === 'NOTIFICATION_TYPE_BOOKING_REMINDER')
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ recipient: email, status: 'NOTIFICATION_STATUS_SENT' })

  // The garage's e-mail log shows it too.
  await signIn(owner.session, shop.gid)
  await page.goto(`/garages/${shop.gid}/settings`)
  const row = page.locator('tbody tr', { hasText: email }).filter({ hasText: 'Booking reminder' })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Sent')
})

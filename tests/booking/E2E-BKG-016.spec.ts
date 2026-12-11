// E2E-BKG-016 · The code: five wrong attempts lock it, an expired code is refused, resend waits 30 seconds
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// (partial) The code older than 10 minutes (OTP_EXPIRED) is left to the blackbox suite: the code lives in the
// backend's store, and there is no helper to age it. The wait before a new code is 30 seconds in production; the
// stack of ci/compose.yml sets BOOKING_CODE_RESEND_COOLDOWN=3s, so the specs need that stack (DATABASE_URL marks
// it) and skip elsewhere. The second test is the cap of codes per booking (BOOKING_CODE_LIMIT): the first code and
// three new ones, then the page says to start again later.
import { expect, test } from '../../src/fixtures/index.js'
import { addDays, openShop, workingDay } from '../../src/fixtures/booking.js'
import { timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { codeFor, newVisitor } from '../../src/fixtures/visitor.js'
import { PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

test('E2E-BKG-016 the code: five wrong attempts lock it, a new code replaces it, and a resend waits', async ({
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  test.skip(!timeshiftAvailable(), 'needs the stack of ci/compose.yml, whose resend wait is 3 seconds')

  const owner = await freshOwner('bkg016')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-16' })
  const gid = garage.id ?? ''
  await openShop(owner.api, gid, 'bkg016')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const visitor = newVisitor('bkg016')

  const pub = new PublicBookingPage(await visitorPage())
  await pub.goto(slug)
  await pub.job('QA Wheel alignment').check()
  await pub.chooseSlot(workingDay(), '10:00')
  await pub.fillContact(visitor)
  const created = await pub.submit()
  expect(created.id).not.toBe('')

  // A resend straight after the first code is refused with the time to wait, and no second e-mail is sent.
  await expect(owner.api.resendPublicBookingCode(created.id)).rejects.toMatchObject({ status: 429, code: 'OTP_RESEND_TOO_SOON' })
  await expect(pub.codeStep).toBeVisible()
  const first = await codeFor(mailpit, visitor.email)
  expect((await mailpit.messageIds(visitor.email)).size).toBe(1)

  // Attempts 1 to 4 are "wrong code"; attempt 5 locks the code, and then even the right one is refused.
  const wrong = first === '000000' ? '111111' : '000000'
  for (let attempt = 1; attempt <= 4; attempt++) {
    expect(await pub.verify(wrong)).toBe(422)
    await expect(pub.alert('Mã không đúng.')).toBeVisible()
    await expect(pub.codeInput).toHaveValue('')
  }
  expect(await pub.verify(wrong)).toBe(429)
  await expect(pub.alert('Nhập sai quá nhiều lần. Hãy yêu cầu mã mới.')).toBeVisible()
  await expect(pub.codeInput).toHaveValue('')
  expect(await pub.verify(first)).toBe(429)
  await expect(pub.codeStep).toBeVisible()

  // After the wait a new code arrives; it starts again with its attempts, and the old code stops working.
  const before = await mailpit.messageIds(visitor.email)
  await expect(pub.resendButton).toBeEnabled()
  await pub.resendButton.click()
  await expect(pub.alert('Đã gửi mã mới.')).toBeVisible()
  const second = await codeFor(mailpit, visitor.email, before)
  // (A new code that repeats the old one by chance, one in a million, cannot show that the old one stopped working.)
  if (second !== first) expect(await pub.verify(first)).toBe(422)
  expect(await pub.verify(second)).toBe(200)
  await expect(pub.page.getByRole('heading', { name: 'Đã nhận lịch đặt' })).toBeVisible()
  const day = workingDay()
  const made = await owner.api.listBookings(gid, day, addDays(day, 1))
  expect(made.map((b) => [b.contactName, b.status])).toEqual([[visitor.name, 'BOOKING_STATUS_REQUESTED']])
})

test('E2E-BKG-016 a booking gets at most four codes: the fourth new code is refused and the page says to start again', async ({
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  test.skip(!timeshiftAvailable(), 'needs the stack of ci/compose.yml, whose resend wait is 3 seconds')

  const owner = await freshOwner('bkg016c')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-16C' })
  const gid = garage.id ?? ''
  await openShop(owner.api, gid, 'bkg016c')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const visitor = newVisitor('bkg016c')

  const pub = new PublicBookingPage(await visitorPage())
  await pub.goto(slug)
  await pub.job('QA Wheel alignment').check()
  await pub.chooseSlot(workingDay(), '10:00')
  await pub.fillContact(visitor)
  await pub.submit()
  await expect(pub.codeStep).toBeVisible()

  // The first code and three new ones: four e-mails.
  for (let resent = 1; resent <= 3; resent++) {
    await expect(pub.resendButton).toBeEnabled()
    await pub.resendButton.click()
    await expect(pub.alert('Đã gửi mã mới.')).toBeVisible()
    await expect.poll(async () => (await mailpit.messageIds(visitor.email)).size).toBe(resent + 1)
    // The next press waits for the new wait; the notice of this one is gone with the next answer.
    await expect(pub.resendButton).toBeDisabled()
  }

  // The fourth new code is refused: its own warning shows and the button stays off; no fifth e-mail.
  await expect(pub.resendButton).toBeEnabled()
  await pub.resendButton.click()
  await expect(pub.alert('Đã yêu cầu mã quá nhiều lần. Vui lòng bắt đầu lại sau.')).toBeVisible()
  await expect(pub.resendButton).toBeDisabled()
  expect((await mailpit.messageIds(visitor.email)).size).toBe(4)
})

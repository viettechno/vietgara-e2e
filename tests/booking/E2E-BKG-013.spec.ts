// E2E-BKG-013 · A visitor books on the public page, verifies the code, and the garage sees a requested booking
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The visitor works in a browser of their own (Vietnamese, no sign-in); staff in `page`, which this spec switches to
// Vietnamese too so that the status reads "Chờ xác nhận". The garage, its settings (S1, manual confirmation), the job
// and the owner are made over the API. The second test is the garage's other answer: it rejects, and the visitor is told.
import { at, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor, mailTo, newVisitor, SUBJECT } from '../../src/fixtures/visitor.js'
import { MANAGE, ManageBookingPage, PUBLIC, PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

test('E2E-BKG-013 a visitor books on the public page, verifies the code, and the garage sees a requested booking', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg013')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-13', address: '13 Đường Thử Nghiệm', phone: '0933000113' })
  const gid = garage.id ?? ''
  await openShop(owner.api, gid, 'bkg013')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const day = workingDay()
  const visitor = newVisitor('bkg013', 'QA Visitor Hoa')

  // Step 1: the public page shows the garage, the job without a price, and the starts with the zone label.
  const visit = await visitorPage()
  const pub = new PublicBookingPage(visit)
  await pub.goto(slug)
  await expect(visit.getByRole('heading', { name: 'QA Gara BKG-13' })).toBeVisible()
  await expect(visit.getByText('13 Đường Thử Nghiệm')).toBeVisible()
  await expect(pub.job('QA Wheel alignment')).toBeVisible()
  await expect(visit.getByText(/giá công, chưa gồm phụ tùng/)).toHaveCount(0)
  await expect(pub.times).toContainText(PUBLIC.zone)
  await pub.book({ job: 'QA Wheel alignment', day, time: '10:00', visitor, description: 'Xe bị lệch lái' })

  // The code step, with the 15-minute hold counting down.
  await expect(pub.codeStep).toBeVisible()
  await expect(visit.getByText(/Giờ của bạn được giữ thêm 1[45]:\d\d\./)).toBeVisible()

  // Step 2: the code e-mail has six digits, a validity of 10 minutes and is in Vietnamese.
  const codeMail = await mailTo(mailpit, visitor.email, SUBJECT.code)
  expect(codeMail.Text).toContain('Mã có hiệu lực trong 10 phút')
  const code = mailpit.extractOtp(codeMail)
  expect(code).toMatch(/^\d{6}$/)

  // Step 3: the code makes the booking: received, the garage's phone and the manage link.
  await pub.verify(code)
  await expect(visit.getByRole('heading', { name: 'Đã nhận lịch đặt' })).toBeVisible()
  await expect(visit.getByText(/10:00 \(giờ Việt Nam\)/)).toBeVisible()
  await expect(visit.getByRole('link', { name: '0933000113' })).toBeVisible()
  await expect(visit.getByRole('link', { name: 'Xem lịch đặt' })).toBeVisible()

  // The manage page from the link in the e-mail: the token is in the fragment, the page shows the booking, and a
  // photo can be added (the verified booking accepts it).
  const received = await mailTo(mailpit, visitor.email, SUBJECT.received)
  const link = mailpit.extractLink(received)
  expect(link).toMatch(/\/b\/m#.+/)
  await visit.goto(link)
  const manage = new ManageBookingPage(visit)
  await expect(manage.heading).toBeVisible()
  await expect(visit.getByText('Chờ gara xác nhận')).toBeVisible()
  await expect(visit.getByText('QA Wheel alignment')).toBeVisible()
  await expect(visit.getByText(visitor.plate)).toBeVisible()
  await visit.locator('input[type=file]').setInputFiles({ name: 'brake.png', mimeType: 'image/png', buffer: PHOTO })
  await expect(visit.getByText('Đã thêm 1 ảnh')).toBeVisible()

  // Step 4: staff see the booking as "Chờ xác nhận", with the visitor's name, plate, job and photo.
  await page.addInitScript(() => localStorage.setItem('vietgara.language', 'vi'))
  await signIn(owner.session, gid)
  await page.goto(`/bookings?view=day&date=${day}`)
  const entry = page.getByRole('button', { name: /QA Visitor Hoa/ })
  await expect(entry).toContainText('Chờ xác nhận')
  await entry.click()
  const detail = page.getByRole('dialog', { name: 'Lịch đặt', exact: true })
  await expect(detail.getByText('Chờ xác nhận', { exact: true })).toBeVisible()
  await expect(detail).toContainText('QA Visitor Hoa')
  await expect(detail).toContainText(visitor.plate)
  await expect(detail).toContainText('QA Wheel alignment')
  await expect(detail).toContainText('Xe bị lệch lái')
  await expect(detail.getByRole('img', { name: 'Ảnh 1' })).toBeVisible()

  // Confirming sends the visitor the confirmation e-mail, and the manage page shows the new status.
  await detail.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(detail.getByText('Đã xác nhận', { exact: true })).toBeVisible()
  const confirmed = await mailTo(mailpit, visitor.email, 'QA Gara BKG-13 đã được xác nhận')
  expect(confirmed.Text).toContain('đã xác nhận lịch hẹn của bạn')
  await visit.reload()
  await expect(visit.getByText('Đã xác nhận', { exact: true })).toBeVisible()
})

test('E2E-BKG-013 the garage rejects the request: the visitor gets the e-mail with the garage phone', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg013r')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-13R', phone: '0933000114' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg013r')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const day = workingDay()
  const visitor = newVisitor('bkg013r', 'QA Visitor Reject')
  const booking = await bookAsVisitor(owner.api, mailpit, slug, jobId, visitor, at(day, '11:00'))
  expect(booking.status).toBe('BOOKING_STATUS_REQUESTED')

  await page.addInitScript(() => localStorage.setItem('vietgara.language', 'vi'))
  await signIn(owner.session, gid)
  await page.goto(`/bookings?view=day&date=${day}`)
  await page.getByRole('button', { name: /QA Visitor Reject/ }).click()
  const detail = page.getByRole('dialog', { name: 'Lịch đặt', exact: true })
  await detail.getByRole('button', { name: 'Từ chối', exact: true }).click()
  const reject = page.getByRole('dialog', { name: 'Từ chối lịch đặt này?' })
  await reject.getByLabel('Lý do').fill('Hôm đó gara nghỉ')
  await reject.getByRole('button', { name: 'Từ chối', exact: true }).click()
  await expect(detail.getByText('Đã từ chối', { exact: true })).toBeVisible()

  const mail = await mailTo(mailpit, visitor.email, SUBJECT.rejected)
  expect(mail.Text).toContain('QA Gara BKG-13R không thể nhận lịch hẹn của bạn')
  expect(mail.Text).toContain('0933000114')
  const visit = await visitorPage()
  await visit.goto(mailpit.extractLink(mail))
  await expect(visit.getByText('Gara đã từ chối')).toBeVisible()
  // The manage page of a closed booking is read-only: nothing to change or cancel.
  await expect(visit.getByText('Lịch đặt này không thay đổi được nữa.')).toBeVisible()
  await expect(visit.getByText(MANAGE.callLine)).toHaveCount(0)
  await expect(visit.getByRole('button', { name: /Huỷ lịch|Đổi giờ/ })).toHaveCount(0)
})

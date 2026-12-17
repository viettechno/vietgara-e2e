// E2E-BKG-024 · The manage page works from its token and is read-only after the start
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// The visitor's booking is made over the public API; the manage link is the one in the booking e-mail. The browser's
// requests are recorded to show that the token travels in the body of the call and in neither a path nor a query
// string. The second test moves the booking to the past with the timeshift helper BH3 (DATABASE_URL), so it skips elsewhere.
import { at, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { bookingStartedAgo, timeshiftAvailable } from '../../src/fixtures/timeshift.js'
import { bookAsVisitor, mailTo, newVisitor, SUBJECT } from '../../src/fixtures/visitor.js'
import { MANAGE, ManageBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

const INVALID = MANAGE.invalid

test('E2E-BKG-024 the manage page works from its token, which travels in the request body only', async ({
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg024')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-24', phone: '0933000240' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg024')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const visitor = newVisitor('bkg024')
  const other = newVisitor('bkg024o', 'QA Visitor Other')
  await bookAsVisitor(owner.api, mailpit, slug, jobId, visitor, at(workingDay(), '10:00'))
  await bookAsVisitor(owner.api, mailpit, slug, jobId, other, at(workingDay(), '11:00'))
  const link = mailpit.extractLink(await mailTo(mailpit, visitor.email, SUBJECT.received))
  const token = link.split('#')[1] ?? ''
  expect(token).not.toBe('')

  // Step 1: the link from the e-mail shows the booking: status, time, garage, jobs.
  const visit = await visitorPage()
  const requests: Array<{ url: string; body: string }> = []
  visit.on('request', (r) => requests.push({ url: r.url(), body: r.postData() ?? '' }))
  const manage = new ManageBookingPage(visit)
  await manage.goto(link)
  await expect(manage.heading).toBeVisible()
  await expect(visit.getByText('Chờ gara xác nhận')).toBeVisible()
  await expect(visit.getByRole('heading', { name: 'QA Gara BKG-24' })).toBeVisible()
  await expect(visit.getByText('QA Wheel alignment')).toBeVisible()
  await expect(visit.getByText(/10:00–11:00 \(giờ Việt Nam\)/)).toBeVisible()
  // From Release 14.2 the page offers the change and the cancellation itself (before, it showed the garage's phone).
  await expect(manage.rescheduleButton).toBeVisible()
  await expect(manage.cancelButton).toBeVisible()
  // The token was sent in a request body, and appears in no address (path or query string).
  const call = requests.find((r) => r.url.includes('/public/bookings:get'))
  expect(call?.body).toContain(token)
  expect(requests.filter((r) => r.url.includes(token))).toEqual([])

  // Step 2: a token with one character changed finds nothing, and the other visitor's booking is not shown.
  const broken = `${link.split('#')[0]}#${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`
  await manage.goto(broken)
  await visit.reload()
  await expect(visit.getByText(INVALID)).toBeVisible()
  await expect(manage.heading).toHaveCount(0)
  await expect(visit.getByText('QA Visitor Other')).toHaveCount(0)

  // A link without a token says it is incomplete.
  await visit.goto('/b/m')
  await expect(visit.getByText('Đường dẫn chưa đầy đủ. Hãy mở đường dẫn trong e-mail đặt lịch của bạn.')).toBeVisible()
})

test('E2E-BKG-024 after the start the manage page is read-only', async ({ freshOwner, mailpit, visitorPage }) => {
  test.skip(!timeshiftAvailable(), 'needs DATABASE_URL to move the booking into the past (BH3)')

  const owner = await freshOwner('bkg024r')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-24R', phone: '0933000241' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg024r')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const visitor = newVisitor('bkg024r')
  const booked = await bookAsVisitor(owner.api, mailpit, slug, jobId, visitor, at(workingDay(), '10:00'))
  const link = mailpit.extractLink(await mailTo(mailpit, visitor.email, SUBJECT.received))

  const visit = await visitorPage()
  const manage = new ManageBookingPage(visit)
  await manage.goto(link)
  await expect(manage.cancelButton).toBeVisible()

  // Step 3: after the start the booking shows read-only: the notice, and no way to change or cancel.
  await bookingStartedAgo(booked.id)
  await visit.reload()
  await expect(manage.heading).toBeVisible()
  await expect(visit.getByText(MANAGE.readOnly)).toBeVisible()
  await expect(visit.getByText(MANAGE.callLine)).toHaveCount(0)
  await expect(manage.cancelButton).toHaveCount(0)
  await expect(manage.rescheduleButton).toHaveCount(0)
})

// E2E-BKG-025 · Photos are refused before verification and accepted after it, within the limits
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// (partial) The refusal before verification (step 1) is left to the blackbox suite: the manage link only exists
// after the code. On the manage page: an image is accepted, one over 5 MB and a PDF are refused on the page, four
// at once are cut down to the places that are left, and the staff see the accepted photos in the calendar detail.
import { at, openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { bookAsVisitor, mailTo, newVisitor, SUBJECT } from '../../src/fixtures/visitor.js'
import { BookingsPage } from '../../src/pages/bookings/BookingsPage.js'
import { ManageBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'

// A valid 1x1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const image = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG })

test('E2E-BKG-025 photos are accepted after verification, within the limits', async ({
  page,
  signIn,
  freshOwner,
  mailpit,
  visitorPage,
}) => {
  const owner = await freshOwner('bkg025')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-25' })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, 'bkg025')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  const visitor = newVisitor('bkg025', 'QA Visitor Photos')
  const day = workingDay()
  await bookAsVisitor(owner.api, mailpit, slug, jobId, visitor, at(day, '10:00'))
  const link = mailpit.extractLink(await mailTo(mailpit, visitor.email, SUBJECT.received))

  const visit = await visitorPage()
  await new ManageBookingPage(visit).goto(link)
  const files = visit.locator('input[type=file]')
  await expect(visit.getByText('Thêm ảnh').first()).toBeVisible()
  await expect(visit.getByText('Đã thêm 0 ảnh')).toBeVisible()

  // The image is accepted.
  await files.setInputFiles(image('one.png'))
  await expect(visit.getByText('Đã thêm 1 ảnh')).toBeVisible()

  // A file over 5 MB and a PDF are refused, each with its own message, and nothing is added.
  await files.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(6 * 1024 * 1024) })
  await expect(visit.getByText('Có ảnh lớn hơn 5 MB.')).toBeVisible()
  await files.setInputFiles({ name: 'note.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
  await expect(visit.getByText('Hãy dùng ảnh JPEG, PNG hoặc WebP.')).toBeVisible()
  await expect(visit.getByText('Đã thêm 1 ảnh')).toBeVisible()

  // Four at once when two places are left: two are added, and the page says the rest were skipped.
  await files.setInputFiles([image('a.png'), image('b.png'), image('c.png'), image('d.png')])
  await expect(visit.getByText('Chỉ thêm được 2 ảnh nữa: các ảnh còn lại đã bị bỏ qua.')).toBeVisible()
  await expect(visit.getByText('Đã thêm 3 ảnh')).toBeVisible()
  // At the limit of three the page no longer offers the file chooser.
  await expect(files).toHaveCount(0)

  // The staff see the three photos in the calendar detail.
  await signIn(owner.session, gid)
  const bookings = new BookingsPage(page)
  await bookings.goto('day', day)
  await bookings.open('QA Visitor Photos')
  for (const n of [1, 2, 3]) await expect(bookings.detail.getByRole('img', { name: `Photo ${n}` })).toBeVisible()
  await expect(bookings.detail.getByRole('img', { name: 'Photo 4' })).toHaveCount(0)
})

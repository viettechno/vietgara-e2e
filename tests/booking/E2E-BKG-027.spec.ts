// E2E-BKG-027 · The booking link and QR code in the settings
// docs: vietgara-docs/docs/en/05-Testing/E2E_Scenarios/19_Booking.md
//
// (partial) Scanning the downloaded PNG with a phone is a manual check; here the files are downloaded and checked for
// their format, and the link is opened in a browser of its own.
import { readFile } from 'node:fs/promises'
import { openShop } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { BookingSettingsPage } from '../../src/pages/bookings/BookingSettingsPage.js'

test('E2E-BKG-027 the booking link and QR code in the settings', async ({ page, signIn, freshOwner, visitorPage }) => {
  const owner = await freshOwner('bkg027')
  const garage = await owner.api.createGarage({ name: 'QA Gara BKG-27' })
  const gid = garage.id ?? ''
  await signIn(owner.session, gid)
  const settings = new BookingSettingsPage(page)
  await settings.goto()

  // Before booking is on and a link name is saved there is no link and no QR code, only the hint.
  await expect(page.getByText('The link and the QR code appear once booking is on and a link name is saved.')).toBeVisible()
  await expect(page.getByTestId('booking-link')).toHaveCount(0)

  // Step 1: once booking is on and the link name is saved, the link and the QR code appear.
  await openShop(owner.api, gid, 'bkg027')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''
  await page.reload()
  const link = page.getByTestId('booking-link')
  await expect(link).toHaveText(new RegExp(`/b/${slug}$`))
  await expect(page.getByRole('img', { name: `QR code of vietgara-booking-${slug}` })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()

  // Step 3 (before step 2, which leaves the page): both files download.
  const svg = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download SVG' }).click()
  const svgFile = await svg
  expect(svgFile.suggestedFilename()).toBe(`vietgara-booking-${slug}.svg`)
  expect(await readFile(await svgFile.path(), 'utf8')).toContain('<svg')
  const png = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PNG' }).click()
  const pngFile = await png
  expect(pngFile.suggestedFilename()).toBe(`vietgara-booking-${slug}.png`)
  expect((await readFile(await pngFile.path())).subarray(1, 4).toString('latin1')).toBe('PNG')

  // Step 2: the link opens the public page in a private window (a browser with no sign-in).
  const visit = await visitorPage()
  const address = (await link.innerText()).trim()
  expect(address).toMatch(/^https?:\/\//)
  await visit.goto(address)
  await expect(visit.getByRole('heading', { name: 'QA Gara BKG-27' })).toBeVisible()
})

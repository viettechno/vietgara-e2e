// Smoke of the two pages a garage's customers open without signing in, usually on a phone: the public booking page
// (Release 14.1) and the quote approval link (Release 2.0). Each test walks the page to its main step and runs axe on
// it, failing on a serious or critical accessibility violation (WCAG 2.1 A and AA rules).
//
// The specs run in the `chromium` project and again in `webkit-public` (an iPhone profile), because customers open
// these links in Safari far more often than garage staff open the consoles there.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { openShop, workingDay } from '../../src/fixtures/booking.js'
import { expect, test } from '../../src/fixtures/index.js'
import { newVisitor } from '../../src/fixtures/visitor.js'
import { PublicBookingPage } from '../../src/pages/bookings/PublicBookingPage.js'
import { PublicQuotePage } from '../../src/pages/quotes/PublicQuotePage.js'

async function seriousViolations(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

test('public booking page: no serious accessibility violation, and a visitor reaches the code step', async ({
  freshOwner,
  visitorPage,
}) => {
  const owner = await freshOwner('pubbkg')
  const garage = await owner.api.createGarage({ name: 'QA Gara Public Booking' })
  const gid = garage.id ?? ''
  await openShop(owner.api, gid, 'pubbkg')
  const slug = (await owner.api.getBookingSettings(gid)).slug ?? ''

  const pub = new PublicBookingPage(await visitorPage())
  await pub.goto(slug)
  await expect(pub.job('QA Wheel alignment')).toBeVisible()
  expect(await seriousViolations(pub.page)).toEqual([])

  await pub.book({ job: 'QA Wheel alignment', day: workingDay(), time: '10:00', visitor: newVisitor('pubbkg') })
  await expect(pub.codeStep).toBeVisible()
  expect(await seriousViolations(pub.page)).toEqual([])
})

test('quote approval link: no serious accessibility violation, and the customer can decide', async ({ page, freshOwner }) => {
  const owner = await freshOwner('pubquo')
  const garage = await owner.api.createGarage({ name: 'QA Gara Public Quote' })
  const gid = garage.id ?? ''
  const customer = await owner.api.createCustomer(gid, { fullName: 'QA Customer Public Quote', phone: '0911000071' })
  const vehicle = await owner.api.createVehicle(gid, { customerId: customer.id ?? '', licensePlate: '51A-771.71' })
  const quote = await owner.api.createQuote(gid, {
    customerId: customer.id ?? '',
    vehicleId: vehicle.id ?? '',
    approvalMode: 'QUOTE_APPROVAL_MODE_LINK',
    lines: [{ itemType: 'QUOTE_ITEM_TYPE_LABOR', description: 'Oil change service', quantity: '1', unitPrice: '250000' }],
  })
  const sent = await owner.api.sendQuote(gid, quote.id ?? '')
  const token = (sent.publicUrl ?? '').split('/').pop() ?? ''
  expect(token).not.toBe('')

  const link = new PublicQuotePage(page)
  await link.goto(token)
  await expect(page.getByRole('heading', { name: /Quote BG-/ })).toBeVisible()
  expect(await seriousViolations(page)).toEqual([])

  await link.startButton.click()
  await expect(link.submitButton).toBeVisible()
  expect(await seriousViolations(page)).toEqual([])
})

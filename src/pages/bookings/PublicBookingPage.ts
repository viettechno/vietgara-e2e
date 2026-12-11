import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'
import { garageToday } from '../../fixtures/booking.js'
import type { Visitor } from '../../fixtures/visitor.js'

/** The texts of the public pages, in Vietnamese (the page's default language). */
export const PUBLIC = {
  notAvailable: 'Trang đặt lịch này hiện không dùng được.',
  zone: 'giờ Việt Nam',
  slotFull: 'Giờ này vừa có người đặt. Hãy chọn giờ khác.',
  holdReleased: 'Khung giờ của bạn đã được nhả. Hãy chọn lại giờ.',
  priceNote: 'Giá cuối cùng theo báo giá gara lập sau khi kiểm tra xe. Bạn duyệt báo giá trước khi gara bắt đầu làm.',
} as const

/** The public booking page at /b/:slug (E2E-BKG-013 to 025): jobs, a start, the contact details, then the e-mail code. */
export class PublicBookingPage {
  readonly submitButton: Locator
  readonly codeInput: Locator
  readonly confirmButton: Locator
  readonly resendButton: Locator

  constructor(readonly page: Page) {
    this.submitButton = page.getByRole('button', { name: 'Tiếp tục' })
    this.codeInput = page.getByLabel('Mã xác nhận', { exact: true })
    this.confirmButton = page.getByRole('button', { name: 'Xác nhận đặt lịch' })
    this.resendButton = page.getByRole('button', { name: /^Gửi mã mới/ })
  }

  async goto(slug: string): Promise<void> {
    await this.page.goto(`/b/${slug}`)
  }

  job(name: string): Locator {
    return this.page.getByRole('checkbox', { name: new RegExp(name) })
  }

  /** The "Start time (…)" radio group; its label carries the time-zone label. */
  get times(): Locator {
    return this.page.getByRole('radiogroup', { name: /^Giờ bắt đầu/ })
  }

  /** A start of the day strip: the strip begins today, so a day is the button that many days on. */
  async chooseDay(day: string): Promise<void> {
    const offset = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${garageToday()}T00:00:00Z`)) / 86_400_000)
    if (offset < 0 || offset > 6) throw new Error(`${day} is not in the first week of the strip`)
    const button = this.page.getByRole('group', { name: 'Ngày' }).getByRole('button').nth(offset)
    await expect(button).toBeEnabled()
    await button.click()
  }

  slot(time: string): Locator {
    return this.times.getByRole('radio', { name: time, exact: true })
  }

  async chooseSlot(day: string, time: string): Promise<void> {
    await this.chooseDay(day)
    await this.slot(time).check()
  }

  async fillContact(visitor: Visitor, description?: string): Promise<void> {
    await this.page.getByLabel('Họ và tên').fill(visitor.name)
    await this.page.getByLabel('Email').fill(visitor.email)
    await this.page.getByLabel('Số điện thoại').fill(visitor.phone)
    await this.page.getByLabel('Biển số xe').fill(visitor.plate)
    if (description) await this.page.getByLabel('Xe đang gặp vấn đề gì').fill(description)
  }

  /** The whole form up to the code step: the job, the start, the contact; the page shows the code step afterwards. */
  async book(options: { job: string; day: string; time: string; visitor: Visitor; description?: string }): Promise<{ id: string }> {
    await this.job(options.job).check()
    await this.chooseSlot(options.day, options.time)
    await this.fillContact(options.visitor, options.description)
    return this.submit()
  }

  /** Presses "Continue" and reads the id of the booking the create call made ('' when the call was refused). */
  async submit(): Promise<{ id: string }> {
    const created = this.page.waitForResponse(
      (r) => /\/public\/booking-pages\/[^/]+\/bookings$/.test(r.url()) && r.request().method() === 'POST',
    )
    await this.submitButton.click()
    const response = await created
    if (!response.ok()) return { id: '' }
    const body = (await response.json()) as { id?: string }
    return { id: body.id ?? '' }
  }

  /** The code step: a form named after its title. */
  get codeStep(): Locator {
    return this.page.getByRole('form', { name: '4. Xác nhận e-mail' })
  }

  /** Types the code, presses the confirm button and returns the HTTP status the verify call answered. */
  async verify(code: string): Promise<number> {
    await this.codeInput.fill(code)
    await expect(this.confirmButton).toBeEnabled()
    const answered = this.page.waitForResponse((r) => /\/public\/bookings\/[^/]+:verify$/.test(r.url()) && r.request().method() === 'POST')
    await this.confirmButton.click()
    return (await answered).status()
  }

  /** A message of the page: errors and warnings are alerts, a success or an info is a status. */
  alert(text: string | RegExp): Locator {
    return this.page.locator('[role=alert], [role=status]').filter({ hasText: text })
  }
}

/** The manage page at /b/m#<token> (E2E-BKG-013, 024, 025). */
export class ManageBookingPage {
  constructor(readonly page: Page) {}

  async goto(link: string): Promise<void> {
    await this.page.goto(link)
  }

  get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Lịch đặt của bạn' })
  }
}

/** The owner's chain page at /b/o/:ownerSlug (E2E-BKG-026). */
export class OwnerChainPage {
  constructor(readonly page: Page) {}

  async goto(ownerSlug: string): Promise<void> {
    await this.page.goto(`/b/o/${ownerSlug}`)
  }

  /** The card of a garage, found by its name. */
  garage(name: string): Locator {
    return this.page.getByRole('listitem').filter({ has: this.page.getByRole('heading', { name }) })
  }
}

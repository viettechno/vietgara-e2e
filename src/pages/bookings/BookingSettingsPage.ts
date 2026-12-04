import type { Locator, Page } from '@playwright/test'

/** The booking settings at /bookings/settings (E2E-BKG-001, 004): one card per group, each saved on its own. */
export class BookingSettingsPage {
  constructor(readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto('/bookings/settings')
  }

  /** A card is a form named after its title: "Booking page", "Working hours", "Slots and capacity", "Confirmation". */
  card(title: string): Locator {
    return this.page.getByRole('form', { name: title, exact: true })
  }

  /** Presses the card's Save and waits for the API to accept the whole settings. */
  async save(title: string): Promise<void> {
    const saved = this.page.waitForResponse((r) => r.url().includes('/booking-settings') && r.request().method() === 'PUT')
    await this.card(title).getByRole('button', { name: 'Save', exact: true }).click()
    const response = await saved
    if (!response.ok()) throw new Error(`saving "${title}" answered ${response.status()}`)
  }

  /** The hours card: opens a closed day with the screen's own default range (08:00 to 17:00). */
  async openDay(day: string): Promise<void> {
    await this.card('Working hours')
      .getByRole('button', { name: `${day}: Add hours` })
      .click()
  }

  /** The closing time of a day's last range. */
  closes(day: string): Locator {
    return this.card('Working hours').getByLabel(`${day}: closes`).last()
  }
}

import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

/** The booking calendar at /bookings (E2E-BKG-004 to 007, 010): the list, the side panel and the manual booking form. */
export class BookingsPage {
  readonly newBookingButton: Locator
  readonly statusFilter: Locator
  /** The side panel of one booking. */
  readonly detail: Locator
  readonly form: BookingForm

  constructor(readonly page: Page) {
    this.newBookingButton = page.getByRole('button', { name: 'New booking' })
    this.statusFilter = page.getByRole('combobox', { name: 'Status' })
    this.detail = page.getByRole('dialog', { name: 'Booking', exact: true })
    this.form = new BookingForm(page)
  }

  /** The view, the date and the filter live in the address, so a spec opens exactly what it needs. */
  async goto(view: 'day' | 'week' | 'month', date: string, options: { status?: string } = {}): Promise<void> {
    const params = new URLSearchParams({ view, date })
    if (options.status) params.set('status', options.status)
    await this.page.goto(`/bookings?${params.toString()}`)
  }

  /** The side panel of one booking by its id, on the day view of its day (the address keeps the id: `?booking=`). */
  async openBooking(id: string, date: string): Promise<void> {
    await this.page.goto(`/bookings?${new URLSearchParams({ view: 'day', date, booking: id }).toString()}`)
    await expect(this.detail).toBeVisible()
  }

  /** One calendar entry, found by the contact's name. */
  entry(name: string | RegExp): Locator {
    return this.page.getByRole('button', { name })
  }

  async open(name: string): Promise<void> {
    await this.entry(name).click()
    await expect(this.detail).toBeVisible()
  }

  /** An action of the side panel; the panel reads the status back, so callers assert on the badge. */
  action(name: string): Locator {
    return this.detail.getByRole('button', { name, exact: true })
  }
}

/** The New booking modal: a customer or a typed contact, the jobs, the day and the slot. */
export class BookingForm {
  readonly dialog: Locator
  /** The starts of the chosen day: the "Time" radio group (the customer type above it is a radio group too). */
  readonly slots: Locator
  readonly overbook: Locator
  readonly save: Locator

  constructor(readonly page: Page) {
    this.dialog = page.getByRole('dialog', { name: 'New booking', exact: true })
    this.slots = this.dialog.getByRole('radiogroup', { name: 'Time' })
    this.overbook = this.dialog.getByRole('checkbox', { name: /Allow overbooking/ })
    this.save = this.dialog.getByRole('button', { name: 'Save booking', exact: true })
  }

  /** Types in the customer picker and presses the row's "Use this profile". */
  async chooseCustomer(query: string, name: string): Promise<void> {
    // By name: the dialog also has the Technician select (Release 14.3), another combobox.
    await this.dialog.getByRole('combobox', { name: /Search by name/ }).fill(query)
    await this.dialog.locator('li', { hasText: name }).first().getByRole('button', { name: 'Use this profile' }).click()
  }

  async chooseJob(name: string): Promise<void> {
    await this.dialog.getByRole('checkbox', { name: new RegExp(name) }).check()
  }

  /** The radio of a start; `state` is the text next to the time: "Full", "1 free", "2 free". */
  slot(time: string, state?: string): Locator {
    return this.slots.getByRole('radio', { name: state ? new RegExp(`^${time}\\s+${state}$`) : new RegExp(`^${time}\\b`) })
  }

  async chooseSlot(time: string): Promise<void> {
    await this.slot(time).check()
  }
}

// Setup for the booking specs (E2E-BKG-*): the garage's own calendar days, the booking settings S1 of
// 19_Booking.md and a job to book. Everything here runs over the API; the specs use the screens only for what a
// scenario is about.
import type { ApiClient, BookingInput } from '../api/client.js'
import type { Booking, BookingSettings, Garage } from '../api/types.js'

/** The time zone of every garage this suite creates. */
const ZONE = 'Asia/Ho_Chi_Minh'
const OFFSET = '+07:00'

const WEEKDAYS = [
  'WEEKDAY_MONDAY',
  'WEEKDAY_TUESDAY',
  'WEEKDAY_WEDNESDAY',
  'WEEKDAY_THURSDAY',
  'WEEKDAY_FRIDAY',
  'WEEKDAY_SATURDAY',
] as const

/**
 * Garage Opening hours: one range a day for the first `openDays` days of the week (Monday first), the rest closed.
 * The booking settings screen starts from them while the garage has no booking hours of its own (D47).
 */
export function openingHours(open: string, close: string, openDays: number): NonNullable<Garage['operatingHours']> {
  return (['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const).map((day, index) =>
    index < openDays ? { day, open, close } : { day, closed: true },
  )
}

/** The English names the settings screen gives the days Monday to Saturday, in the same order. */
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

/** A local date as YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Today in the garage's time zone, not the runner's. */
export function garageToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

/** The garage's calendar day (YYYY-MM-DD) of an instant. */
export function garageDay(instant: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant))
}

/** 0 for Sunday to 6 for Saturday. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

/** The first day from tomorrow on, plus `skip` further ones, that is not a Sunday (which S1 leaves closed). */
export function workingDay(skip = 0): string {
  let day = addDays(garageToday(), 1)
  for (let left = skip; ; day = addDays(day, 1)) {
    if (weekdayOf(day) === 0) continue
    if (left === 0) return day
    left--
  }
}

/** The first Monday from tomorrow on: it and the days after it up to Saturday are in one calendar week. */
export function nextMonday(): string {
  let day = addDays(garageToday(), 1)
  while (weekdayOf(day) !== 1) day = addDays(day, 1)
  return day
}

/** The English weekday name of a Monday-to-Saturday date, as the settings screen writes it. */
export function weekdayName(date: string): string {
  const name = WEEKDAY_NAMES[weekdayOf(date) - 1]
  if (!name) throw new Error(`${date} is a Sunday: the shop is closed`)
  return name
}

/** A clock time on a local day as an instant (RFC 3339). */
export function at(day: string, time: string): string {
  return `${day}T${time}:00${OFFSET}`
}

/**
 * Booking settings S1 of 19_Booking.md: Monday to Saturday 08:00-12:00 and 13:30-17:30, slots of 60 minutes, two
 * places each, lead time 120 minutes, 30 days ahead, cancellation window 120 minutes, no auto-confirm.
 */
export function shopSettings(slug: string, overrides: Partial<BookingSettings> = {}): Omit<BookingSettings, 'timezone'> {
  return {
    enabled: true,
    slug,
    workingHours: WEEKDAYS.map((weekday) => ({
      weekday,
      ranges: [
        { start: '08:00', end: '12:00' },
        { start: '13:30', end: '17:30' },
      ],
    })),
    slotMinutes: 60,
    capacityPerSlot: 2,
    minLeadMinutes: 120,
    maxAdvanceDays: 30,
    cancelWindowMinutes: 120,
    autoConfirm: false,
    manualAfterNoShows: false,
    ...overrides,
  }
}

export const JOB_NAME = 'QA Wheel alignment'

/** Turns booking on with S1 (a slug of its own) and adds the job the bookings name. */
export async function openShop(api: ApiClient, garageId: string, tag: string): Promise<{ jobId: string }> {
  await api.saveBookingSettings(garageId, shopSettings(`qa-${tag}-${Date.now().toString(36)}`))
  const job = await api.createJob(garageId, { name: JOB_NAME, laborPrice: 200000, durationMinutes: 60 })
  return { jobId: job.id ?? '' }
}

/** A staff booking for a contact typed in with the plate; it starts confirmed. */
export function bookFor(
  api: ApiClient,
  garageId: string,
  jobId: string,
  who: { name: string; plate: string },
  startsAt: string,
  overbook = false,
): Promise<Booking> {
  return api.createBooking(garageId, {
    contact: { name: who.name },
    vehiclePlate: who.plate,
    jobIds: [jobId],
    startsAt,
    overbook,
  } satisfies BookingInput)
}

/** A plan for the booking scenarios made over the API: with or without the booking feature, with room for garages. */
export function bookingPlan(
  adminApi: ApiClient,
  label: string,
  options: {
    maxGarages: number
    booking: boolean
    maxTransactionsPerDay?: number
    /** The documents that count against the daily limit; a plan counts repair orders only unless it says more. */
    counted?: Array<'TRANSACTION_KIND_REPAIR_ORDER' | 'TRANSACTION_KIND_QUOTE' | 'TRANSACTION_KIND_SETTLEMENT'>
  },
): Promise<{ id?: string }> {
  return adminApi.createPlan({
    code: `qa-${label}-${Date.now().toString(36)}`,
    name: `QA ${label}`,
    price: '2990000',
    billingCycle: 'BILLING_CYCLE_YEARLY',
    maxGarages: options.maxGarages,
    maxStaff: 5,
    maxTransactionsPerDay: options.maxTransactionsPerDay ?? 50,
    ...(options.counted ? { countedTransactionKinds: options.counted } : {}),
    excludedFeatures: options.booking ? [] : ['FEATURE_BOOKING'],
    isPublic: true,
    isActive: true,
  })
}

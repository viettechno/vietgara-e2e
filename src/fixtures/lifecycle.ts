// Setup for the booking lifecycle specs (E2E-BKG-028 to 038, Release 14.2): a garage that takes bookings, a visitor's
// confirmed booking, and the reminder job's rhythm. Everything here runs over the API and the SQL helpers.
import type { Page } from '@playwright/test'
import type { ApiClient } from '../api/client.js'
import type { MailpitClient } from '../api/mailpit.js'
import type { NotificationLogEntry, Session } from '../api/types.js'
import { openShop } from './booking.js'
import type { RegisteredOwner } from './register.js'
import { bookingConfirmedDaysAgo, bookingStartsInMinutes } from './timeshift.js'
import { bookAsVisitor, newVisitor, SUBJECT, type Visitor } from './visitor.js'

export type Shop = { gid: string; slug: string; jobId: string; phone: string }

/** A garage of the owner with booking settings S1 and one job; `phone` is shown on the public pages and e-mails. */
export async function newShop(owner: RegisteredOwner, tag: string, phone: string): Promise<Shop> {
  const garage = await owner.api.createGarage({ name: `QA Gara BKG-${tag.toUpperCase()}`, phone })
  const gid = garage.id ?? ''
  const { jobId } = await openShop(owner.api, gid, tag)
  return { gid, slug: (await owner.api.getBookingSettings(gid)).slug ?? '', jobId, phone }
}

export type VisitorBooking = { id: string; manageToken: string; visitor: Visitor }

/**
 * A visitor's booking that the garage has confirmed: the visitor books and verifies the code, then staff confirm it
 * (a garage with auto-confirm gets there by itself). The manage page opens at `/b/m#<manageToken>`, the link of the
 * booking e-mails.
 */
export async function confirmedVisitorBooking(
  owner: RegisteredOwner,
  mailpit: MailpitClient,
  shop: Shop,
  label: string,
  startsAt: string,
): Promise<VisitorBooking> {
  const visitor = newVisitor(label)
  const booked = await bookAsVisitor(owner.api, mailpit, shop.slug, shop.jobId, visitor, startsAt)
  if (booked.status !== 'BOOKING_STATUS_CONFIRMED') await owner.api.confirmBooking(shop.gid, booked.id)
  return { id: booked.id, manageToken: booked.manageToken, visitor }
}

/** The manage link of a booking: the token is in the fragment, which no request carries. */
export function manageLink(token: string): string {
  return `/b/m#${token}`
}

/**
 * Makes the reminder due: the booking was confirmed two days ago and starts in `minutes` (20 hours unless said
 * otherwise), within the 24 hours the reminder job looks at. The job of the e2e stack runs every two seconds
 * (BOOKING_REMINDER_JOB_INTERVAL in ci/compose.yml).
 */
export async function makeReminderDue(bookingId: string, minutes = 20 * 60): Promise<void> {
  await bookingConfirmedDaysAgo(bookingId, 2)
  await bookingStartsInMinutes(bookingId, minutes)
}

/** The notification log rows of one booking, newest first. */
export async function logOf(api: ApiClient, gid: string, bookingId: string): Promise<NotificationLogEntry[]> {
  return (await api.listNotificationLog(gid)).filter((entry) => entry.entityType === 'booking' && entry.entityId === bookingId)
}

/** How many e-mails with this subject fragment the address has. */
export async function countSubjects(mailpit: MailpitClient, email: string, fragment: string): Promise<number> {
  return (await mailpit.subjects(email)).filter((subject) => subject.includes(fragment)).length
}

/**
 * Makes another booking due and waits for its reminder, which proves that the reminder job has gone through the
 * garage after whatever the caller did before. A later check that something else got no reminder is a check after
 * at least one whole run, with no fixed wait.
 */
export async function awaitReminderJob(
  owner: RegisteredOwner,
  mailpit: MailpitClient,
  shop: Shop,
  label: string,
  startsAt: string,
): Promise<VisitorBooking> {
  const control = await confirmedVisitorBooking(owner, mailpit, shop, label, startsAt)
  await makeReminderDue(control.id)
  await mailpit.waitForMessage(control.visitor.email, { subjectContains: SUBJECT.reminder, timeoutMs: 30_000 })
  return control
}

/** Signs another page in as the session, in the garage, the way the `signIn` fixture does for `page` (a second tab). */
export async function signInOn(page: Page, session: Session, garageId: string): Promise<void> {
  await page.addInitScript(
    ({ session, garageId }: { session: Session; garageId: string }) => {
      localStorage.setItem('vietgara.accessToken', session.accessToken ?? '')
      localStorage.setItem('vietgara.refreshToken', session.refreshToken ?? '')
      if (session.user) localStorage.setItem('vietgara.user', JSON.stringify(session.user))
      localStorage.setItem('vietgara.garageId', garageId)
      localStorage.setItem('vietgara.language', 'en')
    },
    { session, garageId },
  )
}

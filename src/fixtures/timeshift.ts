// Moves stored dates so that time-dependent rules can be checked without
// waiting days: the documented SQL helpers and subscription credit setup.
// They are setup only; every expected result is still read in the
// browser or in Mailpit. They need direct database access, which only the
// stack from ci/compose.yml publishes (DATABASE_URL), so a spec that uses
// them skips elsewhere.
import pg from 'pg'
import { env } from './env.js'

export function timeshiftAvailable(): boolean {
  return env.databaseUrl !== ''
}

async function run(sql: string, values: Array<string | number>): Promise<void> {
  const client = new pg.Client({ connectionString: env.databaseUrl })
  await client.connect()
  try {
    const result = await client.query(sql, values)
    if (result.rowCount === 0) throw new Error(`time shift for ${values[0]} matched no row`)
  } finally {
    await client.end()
  }
}

/** H1: the current period (trial or paid) ended one minute ago; the expiry job then makes the subscription past due. */
export function endPeriod(ownerEmail: string): Promise<void> {
  return run(
    `UPDATE subscriptions SET current_period_end = now() - interval '1 minute'
     WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
    [ownerEmail],
  )
}

/** H2: the grace period ended one minute ago; the expiry job then suspends the subscription. */
export function endGrace(ownerEmail: string): Promise<void> {
  return run(
    `UPDATE subscriptions SET grace_period_end = now() - interval '1 minute'
     WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
    [ownerEmail],
  )
}

/** Ages one named credit lot so its earned date and one-year expiry can be tested without waiting. */
export function ageCreditEntry(ownerEmail: string, note: string, monthsOld: number): Promise<void> {
  return run(
    `UPDATE credit_ledger
     SET created_at = now() - make_interval(months => $3::int),
         expires_at = now() - make_interval(months => $3::int) + interval '1 year'
     WHERE user_id = (SELECT id FROM users WHERE email = $1)
       AND kind = 'adjustment' AND note = $2 AND remaining > 0`,
    [ownerEmail, note, monthsOld],
  )
}

/** Expires one named credit lot; the expiry job writes the corresponding ledger entry. */
export function expireCreditEntry(ownerEmail: string, note: string): Promise<void> {
  return run(
    `UPDATE credit_ledger
     SET expires_at = now() - interval '1 minute'
     WHERE user_id = (SELECT id FROM users WHERE email = $1)
       AND kind = 'adjustment' AND note = $2 AND remaining > 0`,
    [ownerEmail, note],
  )
}

/**
 * Turns a staff booking (which starts confirmed) into one that waits for staff, as the public page makes them from
 * Release 14.1 (E2E-BKG-006/007); the same setup as the blackbox suite's BookingRequested.
 */
export function bookingRequested(bookingId: string): Promise<void> {
  return run(`UPDATE bookings SET status = 'requested', confirmed_at = NULL WHERE id = $1::uuid`, [bookingId])
}

/** BH1: the hold of every unverified booking of the garage ended a minute ago, so none of them holds its slot. */
export function holdEnded(garageId: string): Promise<void> {
  return run(
    `UPDATE bookings SET hold_expires_at = now() - interval '1 minute'
     WHERE garage_id = $1::uuid AND status = 'pending_verification'`,
    [garageId],
  )
}

/** BH3: the booking started two hours ago and ended one hour ago, so it is read-only for the visitor. */
export function bookingStartedAgo(bookingId: string): Promise<void> {
  return run(`UPDATE bookings SET starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' WHERE id = $1::uuid`, [
    bookingId,
  ])
}

/**
 * BH2: the booking starts `minutes` from now and lasts an hour. Minutes, not hours, so the cancellation window
 * (120 minutes) can be tested on both sides of its edge.
 */
export function bookingStartsInMinutes(bookingId: string, minutes: number): Promise<void> {
  return run(
    `UPDATE bookings SET starts_at = now() + make_interval(mins => $2::int),
       ends_at = now() + make_interval(mins => $2::int) + interval '1 hour' WHERE id = $1::uuid`,
    [bookingId, minutes],
  )
}

/**
 * BH2 and BH4 in one statement: the booking was confirmed two days ago (a move counts like a confirmation, so it is
 * dated two days ago too) and starts in `minutes`. One statement, so the reminder job, which runs every two seconds,
 * never sees the booking half way.
 */
export function bookingReminderDue(bookingId: string, minutes: number): Promise<void> {
  return run(
    `UPDATE bookings SET confirmed_at = now() - interval '2 days',
       rescheduled_at = CASE WHEN rescheduled_at IS NULL THEN NULL ELSE now() - interval '2 days' END,
       starts_at = now() + make_interval(mins => $2::int),
       ends_at = now() + make_interval(mins => $2::int) + interval '1 hour'
     WHERE id = $1::uuid`,
    [bookingId, minutes],
  )
}

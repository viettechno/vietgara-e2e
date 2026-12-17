// The person who books on the public page (no user, no sign-in): a name, an address Mailpit catches, a phone and a
// plate that no other scenario uses, and the e-mails the booking sends them.
import type { ApiClient } from '../api/client.js'
import type { MailpitClient } from '../api/mailpit.js'
import { env } from './env.js'

export type Visitor = { name: string; email: string; phone: string; plate: string }

let counter = 0

/** `visitor.<label>.<unique>@vietgara.test` and a phone and plate that differ on every call. */
export function newVisitor(label: string, name = `QA Visitor ${label.toUpperCase()}`): Visitor {
  counter += 1
  const unique = `${Date.now().toString(36)}${counter}${Math.floor(Math.random() * 1296).toString(36)}`
  const digits = `${Date.now()}${counter}`.slice(-8)
  return {
    name,
    email: `visitor.${label}.${unique}@${env.testEmailDomain}`,
    phone: `09${digits}`,
    plate: `30F-${digits.slice(0, 3)}.${digits.slice(3, 5)}`,
  }
}

/** The phone as the console shows it: the garage stores Vietnamese numbers in international form (0905… is +84905…). */
export function shownPhone(phone: string): string {
  return phone.startsWith('0') ? `+84${phone.slice(1)}` : phone
}

/** The subjects of the e-mails of the public flow, in Vietnamese (the page's default language). */
export const SUBJECT = {
  code: 'Mã xác nhận lịch hẹn',
  received: 'Đã nhận yêu cầu đặt lịch tại',
  confirmed: 'đã được xác nhận',
  rejected: 'không thể nhận lịch hẹn của bạn',
  // Release 14.2
  reminder: 'Nhắc lịch hẹn tại',
  moved: 'đã được đổi giờ',
  cancelled: 'đã được huỷ',
} as const

/** The subjects of the e-mails to the garage's owner (the test owners use English). */
export const STAFF_SUBJECT = {
  moved: 'Booking moved by the customer',
  cancelled: 'A customer cancelled a booking',
} as const

/** The newest e-mail to the visitor with this fragment in its subject, apart from the ones in `ignore`. */
export function mailTo(mailpit: MailpitClient, email: string, subjectContains: string, ignore?: ReadonlySet<string>) {
  return mailpit.waitForMessage(email, { subjectContains, ignore })
}

/** The six-digit code of the newest code e-mail to the visitor. */
export async function codeFor(mailpit: MailpitClient, email: string, ignore?: ReadonlySet<string>): Promise<string> {
  return mailpit.extractOtp(await mailTo(mailpit, email, SUBJECT.code, ignore))
}

/** A visitor's booking over the public API: created and verified, so it is open. Returns the booking and its token. */
export async function bookAsVisitor(
  api: ApiClient,
  mailpit: MailpitClient,
  slug: string,
  jobId: string,
  visitor: Visitor,
  startsAt: string,
): Promise<{ id: string; manageToken: string; status: string }> {
  // The visitor may have booked before: only the code e-mail of this booking counts.
  const before = await mailpit.messageIds(visitor.email)
  const created = await api.createPublicBooking(slug, {
    contact: { name: visitor.name, email: visitor.email, phone: visitor.phone },
    vehiclePlate: visitor.plate,
    jobIds: [jobId],
    startsAt,
    locale: 'vi',
  })
  const id = created.id ?? ''
  const verified = await api.verifyPublicBooking(id, await codeFor(mailpit, visitor.email, before))
  return { id, manageToken: verified.manageToken ?? '', status: verified.status ?? '' }
}

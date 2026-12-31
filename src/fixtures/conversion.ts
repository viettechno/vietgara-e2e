// Setup for the conversion specs (E2E-BKG-034 to 038, Release 14.2): a garage with booking on, two jobs in its
// catalogue (the first suggests a part), a customer with a vehicle, and confirmed staff bookings for them.
import type { ApiClient } from '../api/client.js'
import type { Booking } from '../api/types.js'
import { shopSettings } from './booking.js'
import type { RegisteredOwner } from './register.js'
import { env } from './env.js'

export const ALIGNMENT = { name: 'QA Wheel alignment', laborPrice: 200_000 } as const
export const PAINT = { name: 'QA Spray paint', laborPrice: 350_000 } as const
export const OIL = { name: 'QA Engine oil', price: 90_000, quantity: 2 } as const
export const DESCRIPTION = 'Pulls to the left'

export type ConversionShop = {
  gid: string
  slug: string
  alignmentId: string
  paintId: string
  customer: { id: string; name: string; email: string }
  vehicle: { id: string; plate: string }
}

/** A garage with booking settings S1, the two jobs (the alignment suggests two litres of oil) and the customer An. */
export async function conversionShop(owner: RegisteredOwner, tag: string, phone: string): Promise<ConversionShop> {
  const api = owner.api
  const gid = (await api.createGarage({ name: `QA Gara BKG-${tag.toUpperCase()}`, phone })).id ?? ''
  const slug = `qa-${tag}-${Date.now().toString(36)}`
  await api.saveBookingSettings(gid, shopSettings(slug))
  const litre = await api.createUnit(gid, 'Litre', 'l')
  const oil = await api.createPart(gid, {
    sku: `OIL-${tag.toUpperCase()}`,
    name: OIL.name,
    baseUnitId: litre.id ?? '',
    salePrice: OIL.price,
  })
  const alignment = await api.createJob(gid, {
    name: ALIGNMENT.name,
    laborPrice: ALIGNMENT.laborPrice,
    durationMinutes: 60,
    parts: [{ partId: oil.id ?? '', quantity: String(OIL.quantity) }],
  })
  const paint = await api.createJob(gid, { name: PAINT.name, laborPrice: PAINT.laborPrice, durationMinutes: 60 })
  const email = `customer.${tag}.${Date.now().toString(36)}@${env.testEmailDomain}`
  const customer = await api.createCustomer(gid, { fullName: `QA Customer ${tag.toUpperCase()}`, phone: '0911000341', email })
  const vehicle = await api.createVehicle(gid, {
    customerId: customer.id ?? '',
    licensePlate: '51A-111.11',
    make: 'Toyota',
    model: 'Vios',
    year: 2020,
  })
  return {
    gid,
    slug,
    alignmentId: alignment.id ?? '',
    paintId: paint.id ?? '',
    customer: { id: customer.id ?? '', name: customer.fullName ?? '', email },
    vehicle: { id: vehicle.id ?? '', plate: vehicle.licensePlate ?? '' },
  }
}

/** A confirmed staff booking of the customer and vehicle for the given jobs, with the description of the scenarios. */
export function bookingOf(api: ApiClient, shop: ConversionShop, jobIds: string[], startsAt: string): Promise<Booking> {
  return api.createBooking(shop.gid, {
    customerId: shop.customer.id,
    vehicleId: shop.vehicle.id,
    jobIds,
    startsAt,
    description: DESCRIPTION,
  })
}

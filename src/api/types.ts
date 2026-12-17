// Types of the VietGara REST API, generated from vietgara-proto's OpenAPI
// document (`npm run generate:api`). Only aliases live here -- mirrors the
// same pattern as vietgara-owner-web/src/api/types.ts so the two stay easy
// to cross-reference.
import type { components } from './schema.js'

type Schemas = components['schemas']

export type User = Schemas['v1User']
export type Session = Schemas['v1Session']
export type OtpChallenge = Schemas['v1OtpChallenge']
export type MfaStatus = Schemas['v1GetMfaStatusResponse']
export type MfaEnrollment = Schemas['v1EnrollMfaResponse']
export type Garage = Schemas['v1Garage']
export type GarageStatus = Schemas['v1GarageStatus']
export type Staff = Schemas['v1Staff']
export type StaffStatus = Schemas['v1StaffStatus']
export type Invitation = Schemas['v1Invitation']
export type InvitationStatus = Schemas['v1InvitationStatus']
export type Role = Schemas['v1Role']
export type StaffGroup = Schemas['v1StaffGroup']
export type Permission = Schemas['v1Permission']
export type Plan = Schemas['v1Plan']
export type ListPlansResponse = Schemas['v1ListPlansResponse']
export type Subscription = Schemas['v1Subscription']
export type PlanPaymentRequest = Schemas['v1PlanPaymentRequest']
export type CreditLedgerEntry = {
  kind?: string
  amount?: string
  balanceAfter?: string
  remaining?: string
  createdAt?: string
  expiresAt?: string
  note?: string
}
export type SubscriptionSummary = Schemas['v1SubscriptionSummary']
export type SubscriptionStatus = Schemas['v1SubscriptionStatus']
export type Entitlements = Schemas['v1Entitlements']
export type Customer = Schemas['v1Customer']
export type Vehicle = Schemas['v1Vehicle']
export type Supplier = Schemas['v1Supplier']
export type VehicleHistoryEntry = Schemas['v1VehicleHistoryEntry']
export type Quote = Schemas['v1Quote']
export type PublicQuote = Schemas['v1PublicQuote']
export type QuoteLine = Schemas['v1QuoteLine']
export type QuoteStatus = Schemas['v1QuoteStatus']
export type QuoteApprovalMode = Schemas['v1QuoteApprovalMode']
export type QuoteItemType = Schemas['v1QuoteItemType']
export type QuoteLineDecisionInput = Schemas['v1QuoteLineDecisionInput']
export type ConvertQuoteResponse = Schemas['v1ConvertQuoteResponse']
export type RepairOrder = Schemas['v1RepairOrder']
export type RepairOrderLine = Schemas['v1RepairOrderLine']
export type RepairOrderStatus = Schemas['v1RepairOrderStatus']
export type RepairOrderItemType = Schemas['v1RepairOrderItemType']
export type RepairOrderLineStatus = Schemas['v1RepairOrderLineStatus']
export type Job = Schemas['v1Job']
export type JobPart = Schemas['v1JobPart']
export type Part = Schemas['v1Part']
export type Unit = Schemas['v1Unit']
export type PartCategory = Schemas['v1PartCategory']
export type PackagingUnit = Schemas['v1PackagingUnit']
export type GoodsReceipt = Schemas['v1GoodsReceipt']
export type GoodsReceiptStatus = Schemas['v1GoodsReceiptStatus']
export type StockIssue = Schemas['v1StockIssue']
export type StockLevel = Schemas['v1StockLevel']
export type UploadedFile = Schemas['v1File']
export type StockTransaction = Schemas['v1StockTransaction']
export type StockCount = Schemas['v1StockCount']
export type StockCountLine = Schemas['v1StockCountLine']
export type StockCountStatus = Schemas['v1StockCountStatus']
export type WriteOff = Schemas['v1WriteOff']
export type WriteOffReason = Schemas['v1WriteOffReason']
export type SupplierReturn = Schemas['v1SupplierReturn']
export type RepairOrderPartReturn = Schemas['v1RepairOrderPartReturn']
export type StockTransactionRefType = Schemas['v1StockTransactionRefType']
export type StockTransactionType = Schemas['v1StockTransactionType']
export type Settlement = Schemas['v1Settlement']
export type SettlementPayment = Schemas['v1SettlementPayment']
export type SettlementStatus = Schemas['v1SettlementStatus']
export type PaymentMethod = Schemas['vietgaraBillingV1PaymentMethod']
export type Pagination = Schemas['v1Pagination']
export type ApiErrorBody = Schemas['v1ErrorResponse']

/** A list answer: {data, pagination}. */
export type ListResponse<T> = { data?: T[]; pagination?: Pagination }

// Phase 11: receivables, payables, purchase orders, reports, data requests.
export type Receivable = Schemas['v1Receivable']
export type ReceivableSettings = Schemas['v1ReceivableSettings']
export type PaymentOutVoucher = Schemas['v1PaymentOutVoucher']
export type SupplierPayable = Schemas['v1SupplierPayable']
export type PurchaseOrder = Schemas['v1PurchaseOrder']
export type DataRequest = Schemas['v1DataRequest']

// Release 14.0: booking.
export type Booking = Schemas['v1Booking']
export type BookingStatus = Schemas['v1BookingStatus']
export type BookingSettings = Schemas['v1BookingSettings']
export type BookingSlot = Schemas['v1BookingSlot']
export type BlockedPeriod = Schemas['v1BlockedPeriod']

// Release 14.2: booking lifecycle.
export type PublicBooking = Schemas['v1PublicBooking']
export type BookingDocumentType = Schemas['v1BookingDocumentType']
export type NotificationSettings = Schemas['v1NotificationSettings']
export type NotificationLogEntry = Schemas['v1NotificationLogEntry']

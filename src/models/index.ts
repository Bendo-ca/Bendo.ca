export { default as User } from "./User";
export {
  EMAIL_UNIQUE_INDEX_NAME,
  LEGACY_EMAIL_UNIQUE_INDEX_NAME,
} from "./User";
export { default as Property } from "./Property";
// Note: Unit model removed - units are now embedded in Property documents
export { default as Tenant } from "./Tenant";
export { default as Lease, ensureLeaseIndexes } from "./Lease";
export { default as Invoice, ensureInvoiceIndexes } from "./Invoice";
export { default as Payment, ensurePaymentIndexes } from "./Payment";
export { default as PaymentNotification } from "./PaymentNotification";
export { default as PaymentReceipt } from "./PaymentReceipt";
export { default as RecurringPayment } from "./RecurringPayment";
export { default as MaintenanceRequest } from "./MaintenanceRequest";
export { default as WorkOrder } from "./WorkOrder";
export { default as Document } from "./Document";
export { default as Media } from "./Media";
export { default as Application } from "./Application";
export { default as Inspection } from "./Inspection";
export { default as Message } from "./Message";
export { default as Conversation } from "./Conversation";
export { default as MessageStatus } from "./MessageStatus";
export { default as PushSubscription } from "./PushSubscription";
export { default as Role } from "./Role";
export { default as Ticket } from "./Ticket";
export { default as ContactInquiry } from "./ContactInquiry";
export { default as CareerJob } from "./CareerJob";
export { default as CareerApplication } from "./CareerApplication";
export { default as Neighbourhood } from "./Neighbourhood";
export { default as NeighbourhoodMarketSnapshot } from "./NeighbourhoodMarketSnapshot";
export { default as MarketDataSource } from "./MarketDataSource";
export { default as ExternalMarketObservation } from "./ExternalMarketObservation";
export { default as LeasingAgency } from "./LeasingAgency";
export { default as LeasingAgentProfile } from "./LeasingAgentProfile";
export { default as LeasingAssignment } from "./LeasingAssignment";
export { default as LeasingInvitation } from "./LeasingInvitation";
export { default as ApplicantWorkflow } from "./ApplicantWorkflow";
export { default as LeasingDocumentRequest } from "./LeasingDocumentRequest";
export { default as LeasePreparation } from "./LeasePreparation";
export { default as LeasingAgentKyc } from "./LeasingAgentKyc";
export { default as Organization } from "./Organization";
export { default as OrganizationMember } from "./OrganizationMember";
export { default as ModuleEntitlement } from "./ModuleEntitlement";

export { default as Event } from "./Event";
export { default as Announcement } from "./Announcement";

// Calendar-specific models
export { CalendarSettings } from "./CalendarSettings";
export { EventInvitation } from "./EventInvitation";
export { EventReminder } from "./EventReminder";

// Legacy Settings/SystemSettings/SettingsHistory models were retired — the
// canonical stores are SystemSettingsNew (system/org config) and the
// per-category user models below. Do not reintroduce imports of the old
// unified/key-value settings collections.
export { default as UserSettingsHistory } from "./UserSettingsHistory";

// New separate settings models
export { default as ProfileSettings } from "./ProfileSettings";
export { default as NotificationSettings } from "./NotificationSettings";
export { default as TenantNotificationSettings } from "./TenantNotificationSettings";
export { default as SecuritySettings } from "./SecuritySettings";
export { default as DisplaySettings } from "./DisplaySettings";
export { default as PrivacySettings } from "./PrivacySettings";
export { default as SystemSettingsNew } from "./SystemSettingsNew";
export { default as AuditLog } from "./AuditLog";
export { default as DocumentTemplate } from "./DocumentTemplate";
export { default as InvitationToken } from "./InvitationToken";
export { default as Notification } from "./Notification";
export {
  default as CommunicationLog,
  ensureCommunicationLogIndexes,
} from "./CommunicationLog";
export { default as UserSession } from "./UserSession";

// Accounting models
export { default as Expense } from "./Expense";
export { default as FinancialCategory } from "./FinancialCategory";
export { default as FinancialEntry } from "./FinancialEntry";
export { default as Mortgage } from "./Mortgage";
export { default as MortgagePayment } from "./MortgagePayment";
export { default as CapitalProject } from "./CapitalProject";
export { default as FinancialBudget } from "./FinancialBudget";
export { default as FinancialSettings } from "./FinancialSettings";
export { default as RecurringFinancialEntry } from "./RecurringFinancialEntry";
export { default as UnitFinancialPeriod } from "./UnitFinancialPeriod";
export { default as CashAccount } from "./CashAccount";
export { default as BankConnection } from "./BankConnection";
export { default as BankTransaction } from "./BankTransaction";
export { default as ExchangeRate } from "./ExchangeRate";
export { default as Vendor } from "./Vendor";
export { default as FinancialAutomationState } from "./FinancialAutomationState";
export { default as SecurityDeposit } from "./SecurityDeposit";
export { default as PropertyValuationRun } from "./PropertyValuationRun";
export {
  default as QuebecFinancialProfile,
  ensureQuebecFinancialProfileIndexes,
} from "./QuebecFinancialProfile";
export { default as ModelAssistantUsage } from "./ModelAssistantUsage";
export { default as ModelAssistantTrainingTurn } from "./ModelAssistantTrainingTurn";

// Sector engine (organization-scoped, additive)
export { default as SectorProperty } from "./SectorProperty";
export { default as SectorSpace } from "./SectorSpace";
export { default as SectorParty } from "./SectorParty";
export { default as SectorAgreement } from "./SectorAgreement";
export { default as SectorCharge } from "./SectorCharge";
export { default as SectorRecord } from "./SectorRecord";

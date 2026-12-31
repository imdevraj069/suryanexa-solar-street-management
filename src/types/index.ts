export type TraderRole = "trader";
export type VendorRole = "vendor";
export type StaffRole = "admin" | "poc" | "viewer";
export type AppRole = TraderRole | VendorRole | StaffRole;

export interface User {
  id: string;
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string; // Normalized 10-digit Indian mobile starting 6-9
  gstin?: string;
  yardCity?: string;
  yardAddress?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  userId: string;
  email: string;
  issuedAt: string;
  role?: AppRole;
  token?: string;
  name?: string;
}

export interface StaffUser {
  id: string;
  sangamId: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  designation: string;
  active: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffSession {
  userId: string;
  sangamId: string;
  email: string;
  name: string;
  role: StaffRole;
  issuedAt: string;
  token: string;
}

export type ProductCategory =
  | "Solar Panel"
  | "Battery"
  | "LED Luminaire"
  | "Pole"
  | "Controller"
  | "Wiring/Accessories"
  | "Other";

export interface Product {
  id: string;
  traderId: string;
  name: string;
  category: ProductCategory;
  brand: string;
  modelSpec: string;
  unit: string;
  defaultQuantity: number;
  hsnCode?: string;
  warrantyMonths: number;
  serialTracking: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ConsignmentStatus =
  | "DRAFT"
  | "LOADED"
  | "LOADED_PENDING_VERIFICATION"
  | "RESUBMISSION_REQUESTED"
  | "REJECTED"
  | "DISPATCH_APPROVED"
  | "IN_TRANSIT"
  | "ARRIVED"
  | "UNLOADED"
  | "DELIVERY_VERIFIED"
  | "DELIVERED" // Backward-compatible alias treated equivalently to DELIVERY_VERIFIED
  | "DISCREPANCY_RAISED"
  | "DISCREPANCY_RESOLVED"
  | "COMPLETED";

export interface ConsignmentItem {
  productId: string;
  productName: string;
  category: ProductCategory;
  brand: string;
  modelSpec: string;
  unit: string;
  serialTracking: boolean;
  plannedQuantity: number;
  serialNumbers: string[];
  loadedQuantity?: number;
  mismatchRemark?: string;
  receivedQuantity?: number;
  damagedQuantity?: number;
  serialsMatched?: string[];
  serialsMissing?: string[];
}

export interface EWayBill {
  ewayBillNumber: string;
  validityDate: string; // ISO date or datetime string
  fromState: string;
  toState: string;
  invoiceValue: number;
  fileAssetId: string;
  fileName: string;
  fileMimeType: string;
  fileSize: number;
}

export interface Driver {
  name: string;
  phone: string; // Normalized 10-digit Indian mobile
  licenceNumber: string;
  licenceExpiryDate: string; // YYYY-MM-DD
  photoAssetId?: string;
  photoFileName?: string;
}

export type VehicleType =
  | "Tractor-Trolley"
  | "Mini Truck"
  | "Open Truck"
  | "Closed Container"
  | "Other";

export interface Vehicle {
  registrationNumber: string;
  vehicleType: VehicleType;
  capacityTons?: number;
  photoAssetId: string;
  photoFileName: string;
}

export type MediaAssetKind =
  | "eway_bill"
  | "driver_photo"
  | "vehicle_photo"
  | "loading_video"
  | "unloading_video"
  | "discrepancy_evidence"
  | "installation_photo"
  | "installation_video"
  | "handover_doc";

export interface MediaAsset {
  id: string;
  kind: MediaAssetKind;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  durationSeconds?: number;
  capturedAt: string;
  latitude?: number;
  longitude?: number;
  locationMissing?: boolean;
  isSimulated?: boolean;
  createdAt: string;
}

export interface LoadingProof {
  videoAssetId: string;
  durationSeconds: number;
  recordedAt: string;
  latitude?: number;
  longitude?: number;
  locationMissing: boolean;
  isSimulated?: boolean;
}

export interface ConsignmentTimelineEvent {
  status: ConsignmentStatus;
  timestamp: string;
  actor: string;
  actorRole?: AppRole;
  actorId?: string;
  note?: string;
}

export interface ConsignmentShipment {
  id: string; // e.g. "SHP-1"
  label: string; // e.g. "Shipment 1"
  items: ConsignmentItem[];
  ewayBill?: Partial<EWayBill>;
  sameEwayBillAs?: string; // shipment id whose E-Way Bill is reused
  driver?: Partial<Driver>;
  sameDriverAs?: string; // shipment id whose driver is reused
  vehicle?: Partial<Vehicle>;
  sameVehicleAs?: string; // shipment id whose vehicle is reused
  loadingProof?: LoadingProof;
  status?: ConsignmentStatus;
  submittedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Consignment {
  id: string;
  traderId: string;
  vendorId?: string;
  poId?: string;
  consignmentLabel?: string;
  traderBusinessName?: string;
  poNumber?: string;
  projectId?: string;
  siteId?: string;
  siteName?: string;
  district?: string;
  status: ConsignmentStatus;
  currentStep: number; // 1..6 (6 = Review)
  items: ConsignmentItem[];
  ewayBill?: Partial<EWayBill>;
  driver?: Partial<Driver>;
  vehicle?: Partial<Vehicle>;
  loadingProof?: LoadingProof;
  isSplitShipment?: boolean;
  shipments?: ConsignmentShipment[];
  declarationAccepted: boolean;
  rejectionReason?: string;
  resubmissionReason?: string;
  resubmissionRequestedFields?: string[];
  tripId?: string;
  approvedAt?: string;
  approvedBy?: string;
  arrivalRecordedAt?: string;
  deliveryVerifiedAt?: string;
  completedAt?: string;
  timeline: ConsignmentTimelineEvent[];
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
}

export interface ConsignmentDraft {
  id: string; // Temporary draft id like DRAFT-xxxxx
  traderId: string;
  currentStep: number; // 1..6
  maxReachedStep: number; // 1..6
  items: ConsignmentItem[];
  ewayBill?: Partial<EWayBill>;
  driver?: Partial<Driver>;
  vehicle?: Partial<Vehicle>;
  loadingProof?: LoadingProof;
  isSplitShipment?: boolean;
  shipments?: ConsignmentShipment[];
  declarationAccepted: boolean;
  resubmissionReason?: string;
  resubmissionRequestedFields?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  draftCount: number;
  loadedCount: number;
  pendingApprovalCount: number;
  approvedOrTransitCount: number;
  recentConsignments: Consignment[];
}

export type ProjectStatus = "ACTIVE" | "COMPLETED" | "ON_HOLD" | "ARCHIVED";

export interface Project {
  id: string;
  code: string;
  name: string;
  clientName: string;
  state: string;
  districts: string[];
  totalSitesTarget: number;
  status: ProjectStatus;
  startDate: string;
  targetDate: string;
  createdAt: string;
  updatedAt: string;
}

export type InstallationStageKey =
  | "SITE_MARKING"
  | "EXCAVATION"
  | "FOUNDATION_CONCRETE"
  | "POLE_ERECTION"
  | "EQUIPMENT_WIRING"
  | "DUSK_DAWN_TESTING"
  | "HANDOVER_COMPLETE";

export interface Site {
  id: string;
  projectId: string;
  code: string;
  name: string;
  block: string;
  district: string;
  state: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  installerId?: string;
  installerName?: string;
  stage: InstallationStageKey;
  progressPercent: number;
  plannedPoles: number;
  installedPoles: number;
  qcApproved: boolean;
  handoverComplete: boolean;
  handoverDate?: string;
  assignedConsignmentIds: string[];
  lastUpdatedAt: string;
}

export interface VendorPartner {
  id: string;
  traderUserId?: string;
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  gstin?: string;
  city: string;
  state: string;
  active: boolean;
  rating: number;
  empanelledAt: string;
}

export interface Installer {
  id: string;
  companyName: string;
  supervisorName: string;
  phone: string;
  email: string;
  district: string;
  state: string;
  active: boolean;
  teamSize: number;
  rating: number;
}

export interface Warehouse {
  id: string;
  name: string;
  city: string;
  district: string;
  state: string;
  capacityUnits: number;
  managerName: string;
  phone: string;
  active: boolean;
}

export interface TransporterRate {
  id: string;
  routeFrom: string;
  routeTo: string;
  vehicleType: VehicleType;
  baseRateInr: number;
  perKmInr: number;
  estimatedTatHours: number;
}

export type TripHealth = "ON_TIME" | "DELAYED" | "ALERT";
export type TripStatus =
  | "PLANNED"
  | "ACTIVE"
  | "HALTED"
  | "ARRIVED_PENDING"
  | "COMPLETED";

export interface TrackingPoint {
  lat: number;
  lng: number;
  timestamp: string;
  speedKmph: number;
  headingDeg?: number;
}

export interface Checkpoint {
  id: string;
  name: string;
  district: string;
  kmFromOrigin: number;
  lat: number;
  lng: number;
  status: "PENDING" | "REACHED";
  reachedAt?: string;
  etaIso?: string;
}

export interface Trip {
  id: string;
  consignmentId: string;
  originCity: string;
  originLat: number;
  originLng: number;
  destinationSiteId: string;
  destinationSiteName: string;
  destinationLat: number;
  destinationLng: number;
  geofenceRadiusMeters: number;
  totalDistanceKm: number;
  etaIso: string;
  startedAt: string;
  completedAt?: string;
  lastPingAt: string;
  currentLat: number;
  currentLng: number;
  currentSpeedKmph: number;
  health: TripHealth;
  status: TripStatus;
  plannedRoute: Array<[number, number]>;
  trail: TrackingPoint[];
  checkpoints: Checkpoint[];
  arrivalInsideGeofence?: boolean;
  arrivalDistanceMeters?: number;
  arrivalOtp?: string;
  arrivalOtpVerified?: boolean;
  haltSimulatedSince?: string;
  deviationKm?: number;
  gpsLostSimulated?: boolean;
}

export type AlertType =
  | "LONG_HALT"
  | "ROUTE_DEVIATION"
  | "GPS_LOST"
  | "DELAY_TAT"
  | "EWAY_EXPIRING"
  | "OVERDUE_VERIFICATION"
  | "DISCREPANCY";

export type AlertSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type AlertStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";

export interface Alert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  status: AlertStatus;
  title: string;
  message: string;
  entityType: "CONSIGNMENT" | "TRIP" | "DISCREPANCY" | "SITE";
  entityId: string;
  createdAt: string;
  updatedAt: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  note?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface VerificationChecklistItem {
  key: string;
  label: string;
  mandatory: boolean;
  checked: boolean;
  note?: string;
}

export interface VerificationNote {
  id: string;
  authorName: string;
  authorRole: AppRole;
  text: string;
  createdAt: string;
}

export interface VerificationReview {
  id: string;
  consignmentId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: StaffRole;
  checklist: VerificationChecklistItem[];
  outcome: "PENDING" | "APPROVED" | "RESUBMISSION_REQUESTED" | "REJECTED";
  reason?: string;
  requestedFixes?: string[];
  notes: VerificationNote[];
  reviewedAt: string;
}

export interface ReceiptLineItem {
  productId: string;
  productName: string;
  unit: string;
  serialTracking: boolean;
  loadedQuantity: number;
  receivedQuantity: number;
  damagedQuantity: number;
  serialsMatched: string[];
  serialsMissing: string[];
  notes?: string;
}

export interface ReceiptRecord {
  id: string;
  consignmentId: string;
  siteId: string;
  siteName: string;
  installerId: string;
  installerName: string;
  submittedAt: string;
  arrivalTime: string;
  distanceFromGeofenceMeters: number;
  insideGeofence: boolean;
  otpCode: string;
  otpVerified: boolean;
  unloadingVideoAssetId?: string;
  items: ReceiptLineItem[];
  allMatched: boolean;
}

export type DiscrepancyType = "SHORTAGE" | "DAMAGE" | "WRONG_ITEM";
export type DiscrepancyStatus =
  | "OPEN"
  | "VENDOR_EXPLANATION_REQUESTED"
  | "RESOLVED";

export interface DiscrepancyThreadMessage {
  id: string;
  authorName: string;
  authorRole: AppRole | "installer";
  message: string;
  attachmentAssetIds?: string[];
  createdAt: string;
}

export interface Discrepancy {
  id: string;
  consignmentId: string;
  receiptId: string;
  projectId?: string;
  siteId: string;
  siteName: string;
  vendorName: string;
  type: DiscrepancyType;
  severity: "MEDIUM" | "HIGH" | "CRITICAL";
  status: DiscrepancyStatus;
  affectedItems: Array<{
    productId: string;
    productName: string;
    expectedQty: number;
    receivedQty: number;
    damagedQty: number;
    varianceQty: number;
  }>;
  evidenceAssetIds: string[];
  thread: DiscrepancyThreadMessage[];
  resolutionType?:
    | "ACCEPTED_ADJUSTED"
    | "REPLACEMENT_ORDERED"
    | "RESOLVED_WITH_NOTES";
  replacementConsignmentId?: string;
  resolutionNotes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StageChecklistItem {
  key: string;
  label: string;
  checked: boolean;
}

export interface StageMediaItem {
  assetId: string;
  kind: "photo" | "video";
  caption?: string;
  capturedAt: string;
  latitude?: number;
  longitude?: number;
  distanceFromSiteMeters?: number;
  isSimulated?: boolean;
}

export interface StageReport {
  id: string;
  siteId: string;
  projectId: string;
  stage: InstallationStageKey;
  installerId: string;
  installerName: string;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  reportDate: string; // YYYY-MM-DD
  summary: string;
  workersCount: number;
  polesCompletedToday: number;
  checklist: StageChecklistItem[];
  mediaAssets: StageMediaItem[];
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface QcChecklistResult {
  siteId: string;
  foundationOk: boolean;
  poleAlignmentOk: boolean;
  luminaireWorkingOk: boolean;
  finalPhotosVerified: boolean;
  serialWarrantyComplete: boolean;
  remarks?: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface WarrantyRecord {
  id: string;
  serialNumber: string;
  consignmentId: string;
  productId: string;
  productName: string;
  category: ProductCategory;
  brand: string;
  siteId?: string;
  siteName?: string;
  projectId?: string;
  warrantyMonths: number;
  dispatchDate: string;
  expiryDate: string;
  documentStatus: "VERIFIED" | "PENDING_SERIAL" | "PENDING_DOC";
}

export type PaymentMilestoneStatus = "LOCKED" | "ELIGIBLE" | "RELEASED";

export interface PaymentMilestone {
  id: string;
  consignmentId: string;
  projectId?: string;
  vendorName: string;
  amountInr: number;
  status: PaymentMilestoneStatus;
  eligibilityReason: string;
  referenceNumber?: string;
  releasedBy?: string;
  releasedAt?: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: AppRole | "system";
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  audience: "TRADER" | "MANAGEMENT";
  targetUserId?: string;
  severity: "info" | "warning" | "error" | "success";
  title: string;
  message: string;
  linkHref?: string;
  read: boolean;
  createdAt: string;
}

export interface SlaConfig {
  verificationAmberHours: number;
  verificationRoseHours: number;
  defaultRouteTatHours: number;
  haltThresholdMinutes: number;
  routeDeviationKm: number;
  gpsLostMinutes: number;
  checkpointIntervalKm: number;
  defaultGeofenceMeters: number;
  ewayExpiringWarningHours?: number;
  vendorResponseWindowHours?: number;
  vendorUpdateIntervalHours?: number;
  warrantyDocDueDays?: number;
}

export interface RouteTatOverride {
  id: string;
  origin: string;
  destination: string;
  tatHours: number;
  updatedAt: string;
}

export type NotificationChannel = "inApp" | "email" | "sms" | "whatsapp";

export type AlertTypeKey =
  | "LONG_HALT"
  | "ROUTE_DEVIATION"
  | "GPS_LOST"
  | "DELAY_TAT"
  | "EWAY_EXPIRING"
  | "OVERDUE_VERIFICATION"
  | "DISCREPANCY";

export interface UserNotificationPrefs {
  channels: Record<AlertTypeKey, Record<NotificationChannel, boolean>>;
  minSeverity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  quietHoursEnabled: boolean;
  quietStartIst: string;
  quietEndIst: string;
  dailyDigestEnabled: boolean;
}

export type DefaultLandingRoute =
  | "/management/dashboard"
  | "/management/analytics"
  | "/management/verification"
  | "/management/consignments"
  | "/management/tracking"
  | "/management/surveys"
  | "/management/agents"
  | "/management/driver"
  | "/management/clusters";

export interface UserDisplayPrefs {
  defaultLandingPage: DefaultLandingRoute;
  tableDensity: "comfortable" | "compact";
  clockFormat: "12h" | "24h";
  dateFormat: "DD MMM YYYY" | "YYYY-MM-DD" | "DD/MM/YYYY";
  reducedMotion: "system" | "always";
}

export interface UserSettingsPrefs {
  userId: string;
  notifications: UserNotificationPrefs;
  display: UserDisplayPrefs;
  updatedAt: string;
}

export interface SecurityPolicyConfig {
  sessionTimeoutMinutes: number;
  requireStrongPasswords: boolean;
  updatedAt: string;
}

export interface MockStaffSessionRecord {
  id: string;
  deviceLabel: string;
  location: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface SettingsBundleExport {
  schemaVersion: number;
  exportedAt: string;
  sla: SlaConfig;
  routeOverrides: RouteTatOverride[];
  displayDefaults: UserDisplayPrefs;
}

export interface CsvSitePreviewRow {
  rowNumber: number;
  status: "VALID" | "DUPLICATE" | "INVALID";
  code: string;
  name: string;
  block: string;
  district: string;
  lat: number | null;
  lng: number | null;
  plannedPoles: number | null;
  errors: string[];
  warnings: string[];
}

export interface CsvSiteValidationPreview {
  projectId: string;
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
  warningCount: number;
  rows: CsvSitePreviewRow[];
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  status: number;
  fieldErrors?: Record<string, string>;
  requestId?: string;
  details?: Record<string, unknown>;
}

// =====================================================================
// VENDOR PORTAL & PURCHASE ORDER DOMAIN MODEL
// =====================================================================

export type VendorStatus = "ACTIVE" | "SUSPENDED";
export type VendorDocStatus = "PENDING" | "SUBMITTED" | "VERIFIED" | "REJECTED";

export interface VendorDocumentItem {
  kind: "GST_CERT" | "PAN_CARD";
  assetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: VendorDocStatus;
  rejectionReason?: string;
  uploadedAt: string;
}

export interface VendorAccount {
  id: string;
  vendorCode: string; // e.g. VND-001
  company: string;
  contact: string;
  email: string;
  phone: string;
  gstin: string;
  categoriesSupplied: ProductCategory[];
  regions: string[];
  status: VendorStatus;
  onboardedAt: string;
  mustChangePassword: boolean;
  yardAddress?: string;
  yardCity?: string;
  bankAccountName?: string;
  bankAccountNumber?: string; // stored raw in mock, masked in UI
  bankIfsc?: string;
  bankName?: string;
  documents: VendorDocumentItem[];
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VendorSession {
  userId: string;
  vendorId: string;
  vendorCode: string;
  email: string;
  name: string;
  company: string;
  role: VendorRole;
  issuedAt: string;
  token: string;
  mustChangePassword?: boolean;
}

export type PurchaseOrderStatus =
  | "ISSUED"
  | "ACCEPTED"
  | "DECLINED"
  | "CHANGE_REQUESTED"
  | "AGREEMENT_PENDING"
  | "AGREEMENT_SIGNED"
  | "IN_PRODUCTION"
  | "PARTIALLY_READY"
  | "READY_FOR_DISPATCH"
  | "DISPATCHED"
  | "PARTIALLY_DELIVERED"
  | "CLOSED"
  | "CANCELLED";

export interface PurchaseOrderLine {
  lineId: string;
  productId: string;
  productName: string;
  category: ProductCategory;
  spec: string;
  brand: string;
  quantity: number;
  unit: string;
  unitPriceInr: number;
  deliverySiteId?: string;
  deliverySiteName: string;
  consignmentLabel: string; // e.g. "A", "B", "C"
  readyQuantity: number;
  dispatchedQuantity: number;
  deliveredQuantity: number;
  serialTracking?: boolean;
  warrantyMonths?: number;
}

export interface PurchaseOrderTimelineEntry {
  status: PurchaseOrderStatus;
  timestamp: string;
  actor: string;
  actorRole: AppRole | "system";
  note?: string;
}

export interface PurchaseOrder {
  id: string; // NX-PO-000001
  projectId: string;
  projectName: string;
  vendorId: string;
  vendorCompany: string;
  lines: PurchaseOrderLine[];
  subtotalInr: number;
  gstInr: number;
  totalInr: number;
  issueDate: string; // ISO UTC
  requiredByDate: string; // ISO UTC
  standardTermsTemplateId: string;
  standardTermsVersion: number;
  status: PurchaseOrderStatus;
  declineReason?: string;
  cancelReason?: string;
  signedAgreementId?: string;
  lastProcurementUpdateAt?: string;
  timeline: PurchaseOrderTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

export type PoChangeRequestStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export interface PoChangeRequest {
  id: string;
  poId: string;
  vendorId: string;
  vendorCompany: string;
  proposedChanges: Array<{
    lineId?: string;
    field: "quantity" | "unitPriceInr" | "requiredByDate";
    label: string;
    oldValue: string;
    newValue: string;
  }>;
  reason: string;
  status: PoChangeRequestStatus;
  managementReply?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface AgreementTemplate {
  id: string;
  version: number;
  title: string;
  bodyText: string;
  effectiveFrom: string;
  createdBy: string;
  createdAt: string;
}

export interface SignedAgreement {
  id: string;
  poId: string;
  vendorId: string;
  vendorCompany: string;
  templateId: string;
  templateVersion: number;
  typedSignatureName: string;
  acceptedAt: string;
  acceptedFromIp: string;
  createdAt: string;
}

export type ProcurementStage =
  | "MATERIALS_SOURCED"
  | "IN_MANUFACTURING"
  | "QC_AT_FACTORY"
  | "READY";

export interface ProcurementUpdate {
  id: string;
  poId: string;
  vendorId: string;
  lineId?: string;
  stage: ProcurementStage;
  percentComplete: number;
  expectedReadyDate: string;
  note: string;
  photoAssetIds: string[];
  createdAt: string;
  createdBy: string;
}

export interface DispatchLink {
  id: string;
  poId: string;
  vendorId: string;
  consignmentId: string;
  lines: Array<{
    lineId: string;
    productId: string;
    productName: string;
    dispatchedQty: number;
  }>;
  createdAt: string;
}

export type WarrantyHandoverStatus =
  | "PENDING"
  | "SUBMITTED"
  | "ACCEPTED"
  | "REJECTED";

export interface WarrantyHandoverDoc {
  kind: "WARRANTY_CARD" | "TEST_REPORT" | "DATASHEET";
  assetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface WarrantyHandover {
  id: string;
  poId?: string;
  consignmentId: string;
  vendorId: string;
  productId: string;
  productName: string;
  quantity: number;
  serialNumbers: string[];
  warrantyMonths: number;
  documents: WarrantyHandoverDoc[];
  status: WarrantyHandoverStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VendorNotification {
  id: string;
  vendorId: string;
  severity: "info" | "warning" | "error" | "success";
  title: string;
  message: string;
  linkHref?: string;
  read: boolean;
  createdAt: string;
}

/* =========================================================================
 * Field Operations (Agents, Drivers, Surveys) — Frontend-Only Mock Types
 * ========================================================================= */

export type FieldAgentStatus = "active" | "inactive";

export interface AgentProjectAssignment {
  projectId: string;
  projectName: string;
  projectCode: string;
  assignedLatitude?: number | null;
  assignedLongitude?: number | null;
  geofenceRadiusKm?: number | null;
  assignedAt: string;
  status: "active" | "inactive";
}

export interface FieldAgent {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  status: FieldAgentStatus;
  activeAssignment?: AgentProjectAssignment | null;
  surveysSubmitted: number;
  createdAt: string;
  updatedAt: string;
}

export type DriverCheckpointType = "origin" | "checkpoint" | "destination";

export interface DriverCheckpoint {
  id: string;
  driverId: string;
  name: string;
  type: DriverCheckpointType;
  latitude: number;
  longitude: number;
  sequenceOrder: number;
  isCrossed: boolean;
  createdAt: string;
}

export interface TruckDriver {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  vehicleNumber?: string;
  trackingToken: string;
  isActive: boolean;
  tempPassword?: string;
  lastLatitude?: number | null;
  lastLongitude?: number | null;
  lastUpdatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SurveyReviewStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "shifting_requested";

export interface SiteSurvey {
  id: string;
  poleId: string;
  siteName?: string;
  projectId: string;
  projectName: string;
  villageName: string;
  agentId: string;
  agentName: string;
  latitude: number;
  longitude: number;
  recommendedWattage?: string;
  shadingStatus?: string;
  remarks?: string;
  reviewStatus: SurveyReviewStatus;
  reviewReason?: string;
  suggestedLatitude?: number | null;
  suggestedLongitude?: number | null;
  photoLabel?: string;
  hasPhoto: boolean;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

/* =========================================================================
 * Partner Organizations, Members & Supply Packages — Mock Types
 * ========================================================================= */

export type PartnerOrgType = "trader" | "vendor";
export type PartnerOrgRole = "owner" | "manager" | "staff";

export interface PartnerOrganization {
  id: string;
  name: string;
  type: PartnerOrgType;
  gstNumber?: string;
  status: "active" | "inactive";
  createdAt: string;
}

export interface PartnerOrgMember {
  id: string;
  organizationId: string;
  fullName: string;
  email: string;
  phone?: string;
  orgRole: PartnerOrgRole;
  status: "active" | "inactive";
  createdAt: string;
}

export interface PartnerProjectLink {
  id: string;
  projectId: string;
  organizationId: string;
  role: PartnerOrgType;
  assignedAt: string;
}

export interface SupplyPackageLink {
  id: string;
  projectId: string;
  traderOrgId: string;
  vendorOrgId: string;
  status: "active" | "archived";
  createdAt: string;
}

/* =========================================================================
 * Location Clusters & Agent Detail Telemetry — Mock Types
 * ========================================================================= */

export type ClusterStatus = "draft" | "finalized";

export interface LocationCluster {
  id: string;
  projectId: string;
  name: string;
  code?: string;
  status: ClusterStatus;
  heatmapColor: string;
  warehouseName?: string;
  dropLocationName?: string;
  dropLatitude?: number | null;
  dropLongitude?: number | null;
  surveyIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AgentGpsPoint {
  lat: number;
  lng: number;
  accuracyM?: number | null;
  speedMps?: number | null;
  recordedAt: string;
}

export interface AgentShiftRecord {
  id: string;
  agentId: string;
  status: "active" | "completed";
  startedAt: string;
  endedAt?: string | null;
  totalDistanceKm: number;
}

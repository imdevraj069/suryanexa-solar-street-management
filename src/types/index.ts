export type TraderRole = "trader";
export type StaffRole = "admin" | "poc" | "viewer";
export type VendorRole = "vendor";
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
  orgType?: "trader" | "vendor";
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
  | "IN_PROGRESS"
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

export interface ShipmentItemAllocation {
  consignmentItemId: string;
  itemName?: string;
  unit?: string;
  requestedQty?: number;
  allocatedQty: number;
  loadedQty?: number;
  receivedQty?: number;
}

export interface ConsignmentShipment {
  id?: string;
  shipmentNumber: number;
  vehicleLabel?: string;
  vehicleNumber: string;
  vehicleType?: VehicleType;
  capacityTons?: number;
  vehiclePhotoDriveId?: string;
  externalTrackingProvider?: string;
  externalTrackingUrl?: string;
  driverId?: string | null;
  driverName?: string;
  driverPhone?: string;
  driverEmail?: string;
  driverDlNo?: string;
  driverDlExpiry?: string;
  driverDlPhotoDriveId?: string;
  loadingVideoDriveId?: string;
  loadingRemarks?: string;
  status?: string;
  allocations: ShipmentItemAllocation[];
}

export interface Vehicle {
  registrationNumber: string;
  vehicleType: VehicleType;
  capacityTons?: number;
  photoAssetId: string;
  photoFileName: string;
  externalTrackingProvider?: string;
  externalTrackingUrl?: string;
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

export interface Consignment {
  id: string;
  traderId: string;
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
  projectId?: string;
  supplyPackageId?: string;
  projectManagerId?: string;
  currentStep: number; // 1..6
  maxReachedStep: number; // 1..6
  items: ConsignmentItem[];
  ewayBill?: Partial<EWayBill>;
  driver?: Partial<Driver>;
  vehicle?: Partial<Vehicle>;
  loadingProof?: LoadingProof;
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
  | "/management/verification"
  | "/management/consignments"
  | "/management/tracking";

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
  details?: Record<string, unknown>;
}

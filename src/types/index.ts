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
  | "DISPATCH_APPROVED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "REJECTED";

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
  | "loading_video";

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
  note?: string;
}

export interface Consignment {
  id: string;
  traderId: string;
  status: ConsignmentStatus;
  currentStep: number; // 1..6 (6 = Review)
  items: ConsignmentItem[];
  ewayBill?: Partial<EWayBill>;
  driver?: Partial<Driver>;
  vehicle?: Partial<Vehicle>;
  loadingProof?: LoadingProof;
  declarationAccepted: boolean;
  rejectionReason?: string;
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
  declarationAccepted: boolean;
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

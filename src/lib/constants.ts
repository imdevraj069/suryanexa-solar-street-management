import type {
  ConsignmentStatus,
  InstallationStageKey,
  ProductCategory,
  VehicleType,
} from "@/types";

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const MOTION_DURATION = {
  modalIn: 0.22,
  modalOut: 0.176, // 20% shorter asymmetric exit
  dropdownIn: 0.18,
  dropdownOut: 0.144, // 20% shorter asymmetric exit
  drawerIn: 0.25,
  drawerOut: 0.2,
  pageIn: 0.24,
} as const;

export const Z_INDEX = {
  mapBase: 0,
  stickySubbar: 20,
  header: 30,
  dropdown: 50,
  dock: 55,
  noiseOverlay: 60,
  toast: 80,
  modal: 999999,
} as const;

export const SESSION_COOKIE_NAME = "suryanexa_trader_session";

export const SESSION_COOKIE_NAMES = {
  TRADER: "suryanexa_trader_session",
  MANAGEMENT: "suryanexa_mgmt_session",
} as const;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const VIDEO_MIN_SECONDS = 60;
export const VIDEO_MAX_SECONDS = 180;

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  "Solar Panel",
  "Battery",
  "LED Luminaire",
  "Pole",
  "Controller",
  "Wiring/Accessories",
  "Other",
];

export const PRODUCT_UNITS: string[] = [
  "Nos",
  "Sets",
  "Pcs",
  "Mtrs",
  "Rolls",
  "Boxes",
  "Kits",
];

export const VEHICLE_TYPES: VehicleType[] = [
  "Tractor-Trolley",
  "Mini Truck",
  "Open Truck",
  "Closed Container",
  "Other",
];

export const INDIAN_STATES: string[] = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

export const CONSIGNMENT_STATUS_META: Record<
  ConsignmentStatus,
  {
    label: string;
    shortLabel: string;
    badgeVariant: "zinc" | "slate" | "amber" | "green" | "red" | "emerald";
  }
> = {
  DRAFT: {
    label: "Draft",
    shortLabel: "Draft",
    badgeVariant: "zinc",
  },
  IN_PROGRESS: {
    label: "In Progress",
    shortLabel: "In Progress",
    badgeVariant: "amber",
  },
  LOADED: {
    label: "Loaded",
    shortLabel: "Loaded",
    badgeVariant: "slate",
  },
  LOADED_PENDING_VERIFICATION: {
    label: "Loaded · Pending Verification",
    shortLabel: "Pending Approval",
    badgeVariant: "amber",
  },
  RESUBMISSION_REQUESTED: {
    label: "Resubmission Requested",
    shortLabel: "Resubmit",
    badgeVariant: "amber",
  },
  REJECTED: {
    label: "Verification Rejected",
    shortLabel: "Rejected",
    badgeVariant: "red",
  },
  DISPATCH_APPROVED: {
    label: "Dispatch Approved",
    shortLabel: "Approved",
    badgeVariant: "green",
  },
  IN_TRANSIT: {
    label: "In Transit",
    shortLabel: "In Transit",
    badgeVariant: "green",
  },
  ARRIVED: {
    label: "Arrived at Site",
    shortLabel: "Arrived",
    badgeVariant: "slate",
  },
  UNLOADED: {
    label: "Unloaded · Pending QC",
    shortLabel: "Unloaded",
    badgeVariant: "slate",
  },
  DELIVERY_VERIFIED: {
    label: "Delivery Verified",
    shortLabel: "Delivered",
    badgeVariant: "green",
  },
  DELIVERED: {
    label: "Delivery Verified",
    shortLabel: "Delivered",
    badgeVariant: "green",
  },
  DISCREPANCY_RAISED: {
    label: "Discrepancy Raised",
    shortLabel: "Discrepancy",
    badgeVariant: "red",
  },
  DISCREPANCY_RESOLVED: {
    label: "Discrepancy Resolved",
    shortLabel: "Resolved",
    badgeVariant: "emerald",
  },
  COMPLETED: {
    label: "Completed",
    shortLabel: "Completed",
    badgeVariant: "green",
  },
};

export const WIZARD_STEPS = [
  { step: 1, title: "Products", shortTitle: "Products" },
  { step: 2, title: "E-Way Bill", shortTitle: "E-Way Bill" },
  { step: 3, title: "Driver", shortTitle: "Driver" },
  { step: 4, title: "Vehicle", shortTitle: "Vehicle" },
  { step: 5, title: "Loading Proof", shortTitle: "Video & Load" },
  { step: 6, title: "Review", shortTitle: "Review" },
] as const;

export const INSTALLATION_STAGES: Array<{
  key: InstallationStageKey;
  order: number;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: "SITE_MARKING",
    order: 1,
    label: "Site Marking",
    shortLabel: "Marking",
    description: "Survey pegging, Panchayat/ULB clearance, and lux spacing check",
  },
  {
    key: "EXCAVATION",
    order: 2,
    label: "Excavation",
    shortLabel: "Excavation",
    description: "Pit depth 1.2m–1.5m verified and utility clearance confirmed",
  },
  {
    key: "FOUNDATION_CONCRETE",
    order: 3,
    label: "Foundation Concrete",
    shortLabel: "Foundation",
    description: "M20 concrete footing, anchor bolts J-plate alignment, curing log",
  },
  {
    key: "POLE_ERECTION",
    order: 4,
    label: "Pole Erection",
    shortLabel: "Erection",
    description: "Hot-dip GI pole plumbed vertical, arm & battery box mounted",
  },
  {
    key: "EQUIPMENT_WIRING",
    order: 5,
    label: "Solar / Battery / LED / Wiring",
    shortLabel: "Solar & Wiring",
    description: "PV module south-tilt, LiFePO4 battery, MPPT controller & IP66 luminaire",
  },
  {
    key: "DUSK_DAWN_TESTING",
    order: 6,
    label: "Testing (Dusk + Dawn)",
    shortLabel: "Dusk/Dawn Test",
    description: "Auto dusk turn-on, dawn cutoff, dimming & autonomy verification",
  },
  {
    key: "HANDOVER_COMPLETE",
    order: 7,
    label: "Handover Complete",
    shortLabel: "Handover",
    description: "QC signed off and handover PDF pack generated",
  },
];

export const STAGE_INDEX_MAP: Record<InstallationStageKey, number> = {
  SITE_MARKING: 0,
  EXCAVATION: 1,
  FOUNDATION_CONCRETE: 2,
  POLE_ERECTION: 3,
  EQUIPMENT_WIRING: 4,
  DUSK_DAWN_TESTING: 5,
  HANDOVER_COMPLETE: 6,
};

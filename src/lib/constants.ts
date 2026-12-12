import type { ConsignmentStatus, ProductCategory, VehicleType } from "@/types";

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

export const SESSION_COOKIE_NAME = "suryanexa_trader_session";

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
    badgeVariant: "zinc" | "slate" | "amber" | "green" | "red";
  }
> = {
  DRAFT: {
    label: "Draft",
    shortLabel: "Draft",
    badgeVariant: "zinc",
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
  DELIVERED: {
    label: "Delivered (Verified)",
    shortLabel: "Delivered",
    badgeVariant: "green",
  },
  REJECTED: {
    label: "Verification Rejected",
    shortLabel: "Rejected",
    badgeVariant: "red",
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

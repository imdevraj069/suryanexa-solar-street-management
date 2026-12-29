import { z } from "zod";
import {
  INDIAN_STATES,
  PRODUCT_CATEGORIES,
  VEHICLE_TYPES,
} from "./constants";
import {
  detectIdentifierType,
  normalizeIndianPhone,
  normalizeVehiclePlate,
} from "./formatters";

export const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const EWAY_BILL_REGEX = /^\d{12}$/;
export const INDIAN_DL_REGEX =
  /^[A-Z]{2}[-\s]?\d{2}[-\s]?(?:[A-Z0-9]{2,4}[-\s]?)?\d{4,11}$/i;
export const VEHICLE_PLATE_REGEX =
  /^(?:[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/;
export const SANGAM_ID_REGEX = /^SS-[A-Z]{2,6}-\d{3,5}$/;

export const staffLoginSchema = z.object({
  sangamId: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => val.length > 0, "Enter your Surya Sangam ID")
    .refine(
      (val) =>
        SANGAM_ID_REGEX.test(val) ||
        val.includes("@") ||
        /^[6-9]\d{9}$/.test(normalizeIndianPhone(val)),
      "Enter a valid Surya Sangam ID (e.g. SS-ADM-001)"
    ),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters"),
});

export type StaffLoginFormValues = z.infer<typeof staffLoginSchema>;

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your email or +91 mobile number")
    .superRefine((val, ctx) => {
      const kind = detectIdentifierType(val);
      if (kind === "email") {
        const emailCheck = z.string().email().safeParse(val);
        if (!emailCheck.success) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Enter a valid email address",
          });
        }
      } else if (kind === "phone") {
        const normalized = normalizeIndianPhone(val);
        if (!INDIAN_PHONE_REGEX.test(normalized)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Enter a valid 10-digit mobile number starting with 6–9",
          });
        }
      } else {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid email address or 10-digit +91 mobile number",
        });
      }
    }),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    businessName: z
      .string()
      .trim()
      .min(2, "Business name must be at least 2 characters")
      .max(100, "Business name is too long"),
    contactPerson: z
      .string()
      .trim()
      .min(2, "Contact person name must be at least 2 characters")
      .max(80, "Name is too long"),
    email: z.string().trim().email("Enter a valid business email address"),
    phone: z
      .string()
      .trim()
      .transform((val) => normalizeIndianPhone(val))
      .refine((val) => INDIAN_PHONE_REGEX.test(val), {
        message: "Enter a valid 10-digit Indian mobile number starting with 6–9",
      }),
    gstin: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => val === "" || GSTIN_REGEX.test(val), {
        message: "GSTIN must be a valid 15-character format (e.g. 27AABCU9603R1ZM)",
      }),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .refine((val) => /[A-Z]/.test(val), "Include at least one uppercase letter")
      .refine((val) => /[0-9]/.test(val), "Include at least one number"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export type SignupFormValues = z.infer<typeof signupSchema>;

export const profileSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, "Business name must be at least 2 characters"),
  contactPerson: z
    .string()
    .trim()
    .min(2, "Contact person name must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .transform((val) => normalizeIndianPhone(val))
    .refine((val) => INDIAN_PHONE_REGEX.test(val), {
      message: "Enter a valid 10-digit Indian mobile number starting with 6–9",
    }),
  gstin: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => val === "" || GSTIN_REGEX.test(val), {
      message: "GSTIN must be a valid 15-character format",
    }),
  yardCity: z.string().trim().max(60),
  yardAddress: z.string().trim().max(200),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

export const productSchema = z.object({
  name: z.string().trim().min(2, "Product name is required").max(120),
  category: z.enum(PRODUCT_CATEGORIES as [string, ...string[]]),
  brand: z.string().trim().min(1, "Brand is required").max(80),
  modelSpec: z.string().trim().min(1, "Model / spec is required").max(120),
  unit: z.string().trim().min(1, "Unit is required").max(20),
  defaultQuantity: z.coerce
    .number({ invalid_type_error: "Enter a valid quantity" })
    .int("Quantity must be a whole number")
    .min(1, "Minimum default quantity is 1")
    .max(100000),
  hsnCode: z
    .string()
    .trim()
    .refine((val) => val === "" || /^\d{4,8}$/.test(val), {
      message: "HSN code should be 4–8 digits",
    }),
  warrantyMonths: z.coerce
    .number({ invalid_type_error: "Enter valid warranty months" })
    .int("Must be whole months")
    .min(0, "Cannot be negative")
    .max(360, "Max 360 months"),
  serialTracking: z.boolean(),
});

export type ProductFormValues = z.infer<typeof productSchema>;

export function getEwayValidityStatus(validityDate: string): {
  isExpired: boolean;
  isExpiringSoon: boolean;
  hoursRemaining: number | null;
} {
  if (!validityDate) {
    return { isExpired: false, isExpiringSoon: false, hoursRemaining: null };
  }
  const target = new Date(validityDate);
  if (Number.isNaN(target.getTime())) {
    return { isExpired: false, isExpiringSoon: false, hoursRemaining: null };
  }
  // If user selected YYYY-MM-DD (no time), treat end of that day 23:59:59 as expiry
  if (/^\d{4}-\d{2}-\d{2}$/.test(validityDate)) {
    target.setHours(23, 59, 59, 999);
  }
  const diffMs = target.getTime() - Date.now();
  const hours = diffMs / (1000 * 60 * 60);
  return {
    isExpired: diffMs <= 0,
    isExpiringSoon: diffMs > 0 && hours <= 24,
    hoursRemaining: hours,
  };
}

export const ewayBillSchema = z.object({
  ewayBillNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ""))
    .refine((v) => EWAY_BILL_REGEX.test(v), {
      message: "E-Way Bill number must be exactly 12 digits",
    }),
  validityDate: z
    .string()
    .min(1, "Validity date is required")
    .refine((v) => !getEwayValidityStatus(v).isExpired, {
      message: "E-Way Bill is expired. Upload an active E-Way Bill.",
    }),
  fromState: z
    .string()
    .min(1, "Select origin state")
    .refine((v) => INDIAN_STATES.includes(v), "Invalid state"),
  toState: z
    .string()
    .min(1, "Select destination state")
    .refine((v) => INDIAN_STATES.includes(v), "Invalid state"),
  invoiceValue: z.coerce
    .number({ invalid_type_error: "Enter invoice value in INR" })
    .positive("Invoice value must be greater than 0"),
  fileAssetId: z.string().min(1, "Upload the E-Way Bill PDF or image"),
});

export function isDateExpired(dateStr: string): boolean {
  if (!dateStr) return false;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    target.setHours(23, 59, 59, 999);
  }
  return target.getTime() <= Date.now();
}

export const driverSchema = z.object({
  name: z.string().trim().min(2, "Driver name must be at least 2 characters"),
  phone: z
    .string()
    .trim()
    .transform((val) => normalizeIndianPhone(val))
    .refine((val) => INDIAN_PHONE_REGEX.test(val), {
      message: "Enter a valid 10-digit Indian mobile number starting with 6–9",
    }),
  licenceNumber: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => INDIAN_DL_REGEX.test(v), {
      message:
        "Enter a valid Indian DL number (e.g. UP14 20110012345 or DL-0420110149646)",
    }),
  licenceExpiryDate: z
    .string()
    .min(1, "Licence expiry date is required")
    .refine((v) => !isDateExpired(v), {
      message: "Driver's licence has expired. Assign a driver with a valid licence.",
    }),
  photoAssetId: z.string().min(1, "Driver photo is required"),
});

export const vehicleSchema = z.object({
  registrationNumber: z
    .string()
    .trim()
    .transform((v) => normalizeVehiclePlate(v))
    .refine((v) => VEHICLE_PLATE_REGEX.test(v), {
      message:
        "Enter a valid Indian plate (e.g. UP14AB1234, DL1CAB1234, or 22BH1234AB)",
    }),
  vehicleType: z.enum(VEHICLE_TYPES as [string, ...string[]]),
  capacityTons: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z
      .number({ invalid_type_error: "Enter a valid capacity in tons" })
      .positive("Capacity must be positive")
      .max(200, "Enter a realistic capacity")
      .optional()
  ),
  photoAssetId: z
    .string()
    .min(1, "Vehicle photo showing the number plate is required"),
  externalTrackingProvider: z.string().trim().optional(),
  externalTrackingUrl: z
    .string()
    .trim()
    .refine(
      (v) => !v || /^https:\/\//i.test(v),
      "External tracking URL must start with https://"
    )
    .optional(),
});

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    numberOrSymbol: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    numberOrSymbol: /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password),
  };

  if (!password) {
    return { score: 0, label: "Too short", checks };
  }

  const passed = Object.values(checks).filter(Boolean).length;
  const score = Math.min(4, passed) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<PasswordStrength["score"], PasswordStrength["label"]> = {
    0: "Too short",
    1: "Weak",
    2: "Fair",
    3: "Good",
    4: "Strong",
  };
  return { score, label: labels[score], checks };
}

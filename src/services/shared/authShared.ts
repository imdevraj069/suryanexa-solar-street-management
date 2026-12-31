import type {
  AppRole,
  AuthSession,
  StaffRole,
  StaffSession,
  StaffUser,
  User,
  VendorSession,
} from "@/types";
import { detectIdentifierType, normalizeIndianPhone } from "@/lib/formatters";
import { can, isStaffRole, type PermissionAction } from "@/lib/permissions";
import { ApiClientError } from "./apiClient";
import {
  clearMgmtSessionCookie,
  clearTraderSessionCookie,
  clearVendorSessionCookie,
  isBrowser,
  readJsonStorage,
  setMgmtSessionCookie,
  setTraderSessionCookie,
  setVendorSessionCookie,
  STORAGE_KEYS,
  writeJsonStorage,
} from "./localStore";

export class UnauthorizedError extends ApiClientError {
  constructor(message = "Authentication required. Please sign in.", requestId?: string) {
    super({ code: "UNAUTHORIZED", message, status: 401, requestId });
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends ApiClientError {
  constructor(
    message = "You do not have permission to perform this action.",
    requestId?: string
  ) {
    super({ code: "FORBIDDEN", message, status: 403, requestId });
    this.name = "ForbiddenError";
  }
}

export class ValidationError extends ApiClientError {
  constructor(
    message: string,
    fieldErrors?: Record<string, string>,
    requestId?: string
  ) {
    super({ code: "VALIDATION_ERROR", message, status: 400, fieldErrors, requestId });
    this.name = "ValidationError";
  }
}

export class ConflictError extends ApiClientError {
  constructor(
    message = "This record was modified by someone else. Please reload and try again.",
    requestId?: string
  ) {
    super({ code: "CONFLICT", message, status: 409, requestId });
    this.name = "ConflictError";
  }
}

const LOGOUT_CHANNEL = "suryanexa-auth-sync";
const LOGOUT_STORAGE_KEY = "suryanexa_logout_signal";

export function broadcastLogout(portal: "trader" | "management" | "vendor"): void {
  if (!isBrowser()) return;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(LOGOUT_CHANNEL);
      ch.postMessage({ type: "LOGOUT", portal, at: Date.now() });
      ch.close();
    }
  } catch {
    // fallback below
  }
  try {
    window.localStorage.setItem(
      LOGOUT_STORAGE_KEY,
      JSON.stringify({ portal, at: Date.now() })
    );
  } catch {
    // ignore
  }
}

export function subscribeCrossTabLogout(
  portal: "trader" | "management" | "vendor",
  onLogout: () => void
): () => void {
  if (!isBrowser()) return () => {};
  let ch: BroadcastChannel | null = null;

  try {
    if (typeof BroadcastChannel !== "undefined") {
      ch = new BroadcastChannel(LOGOUT_CHANNEL);
      ch.onmessage = (evt: MessageEvent<{ type?: string; portal?: string }>) => {
        if (evt.data?.type === "LOGOUT" && evt.data.portal === portal) {
          onLogout();
        }
      };
    }
  } catch {
    ch = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key !== LOGOUT_STORAGE_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue) as { portal?: string };
      if (parsed.portal === portal) onLogout();
    } catch {
      // ignore
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    ch?.close();
    window.removeEventListener("storage", onStorage);
  };
}

export interface StoredTraderRecord extends User {
  password: string;
}

export interface StoredStaffRecord extends StaffUser {
  password: string;
}

export const DEMO_TRADER_USER_ID = "trader-demo-001";

export const DEMO_TRADER_CREDENTIALS = {
  email: "trader@suryanexa.com",
  phone: "+91 9876543210",
  password: "Password@123",
  businessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
} as const;

export const SEEDED_TRADERS: StoredTraderRecord[] = [
  {
    id: DEMO_TRADER_USER_ID,
    businessName: DEMO_TRADER_CREDENTIALS.businessName,
    contactPerson: "Rajeshwar Verma",
    email: DEMO_TRADER_CREDENTIALS.email,
    phone: "9876543210",
    gstin: "09AABCS1429B1ZS",
    yardCity: "Prayagraj, Uttar Pradesh",
    yardAddress: "Plot 18, Naini Industrial Area, Prayagraj 211008",
    password: DEMO_TRADER_CREDENTIALS.password,
    createdAt: "2026-11-15T09:00:00.000Z",
    updatedAt: "2026-11-15T09:00:00.000Z",
  },
];

export const SEED_STAFF_ACCOUNTS: StoredStaffRecord[] = [
  {
    id: "staff-admin-001",
    sangamId: "SS-ADM-001",
    name: "Vikramaditya Joshi",
    email: "admin@suryanexa.com",
    phone: "9839100001",
    role: "admin",
    designation: "Program Director · Surya Sangam",
    active: true,
    password: "Admin@123",
    createdAt: "2026-10-01T08:00:00.000Z",
    updatedAt: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "staff-poc-001",
    sangamId: "SS-POC-001",
    name: "Ananya Tripathi",
    email: "poc@suryanexa.com",
    phone: "9839100002",
    role: "poc",
    designation: "Lead Verification POC · UP East",
    active: true,
    password: "Poc@12345",
    createdAt: "2026-10-01T08:00:00.000Z",
    updatedAt: "2026-10-01T08:00:00.000Z",
  },
  {
    id: "staff-viewer-001",
    sangamId: "SS-VWR-001",
    name: "Prakash Kulkarni",
    email: "viewer@suryanexa.com",
    phone: "9839100003",
    role: "viewer",
    designation: "Compliance Observer",
    active: true,
    password: "View@12345",
    createdAt: "2026-10-01T08:00:00.000Z",
    updatedAt: "2026-10-01T08:00:00.000Z",
  },
];

export function ensureSeededTraders(): StoredTraderRecord[] {
  if (!isBrowser()) return SEEDED_TRADERS;
  const existing = readJsonStorage<StoredTraderRecord[]>(
    STORAGE_KEYS.USERS,
    []
  );
  if (existing.length > 0) {
    let migrated = false;
    const updated = existing.map((u) => {
      if (
        u.id === DEMO_TRADER_USER_ID &&
        u.yardCity === "Noida, Uttar Pradesh"
      ) {
        migrated = true;
        return {
          ...u,
          yardCity: "Prayagraj, Uttar Pradesh",
          yardAddress:
            u.yardAddress === "Plot 18, Sector 63 Logistics Yard, Noida 201301"
              ? "Plot 18, Naini Industrial Area, Prayagraj 211008"
              : u.yardAddress,
        };
      }
      return u;
    });
    if (migrated) {
      writeJsonStorage(STORAGE_KEYS.USERS, updated);
    }
    return updated;
  }
  writeJsonStorage(STORAGE_KEYS.USERS, SEEDED_TRADERS);
  return SEEDED_TRADERS;
}

const ROLE_SANGAM_PREFIX: Record<StaffRole, string> = {
  admin: "ADM",
  poc: "POC",
  viewer: "VWR",
};

export function generateNextSangamId(
  role: StaffRole,
  existing: Array<{ sangamId?: string }>
): string {
  const prefix = ROLE_SANGAM_PREFIX[role];
  let seq = 1;
  const used = new Set(
    existing
      .map((u) => (u.sangamId || "").trim().toUpperCase())
      .filter(Boolean)
  );
  while (used.has(`SS-${prefix}-${String(seq).padStart(3, "0")}`)) {
    seq += 1;
  }
  return `SS-${prefix}-${String(seq).padStart(3, "0")}`;
}

export function ensureSeededStaff(): StoredStaffRecord[] {
  if (!isBrowser()) return SEED_STAFF_ACCOUNTS;
  const existing = readJsonStorage<StoredStaffRecord[]>(
    STORAGE_KEYS.STAFF_USERS,
    []
  );
  if (existing.length > 0) {
    let needsMigration = false;
    const migrated = existing.map((u) => {
      if (u.sangamId) return u;
      needsMigration = true;
      const seeded = SEED_STAFF_ACCOUNTS.find((s) => s.id === u.id);
      return {
        ...u,
        sangamId: seeded
          ? seeded.sangamId
          : generateNextSangamId(u.role, existing),
      };
    });
    if (needsMigration) {
      writeJsonStorage(STORAGE_KEYS.STAFF_USERS, migrated);
    }
    return migrated;
  }
  writeJsonStorage(STORAGE_KEYS.STAFF_USERS, SEED_STAFF_ACCOUNTS);
  return SEED_STAFF_ACCOUNTS;
}

export function matchesSangamId(
  record: { sangamId?: string },
  rawId: string
): boolean {
  const normalized = rawId.trim().toUpperCase();
  if (!normalized || !record.sangamId) return false;
  return record.sangamId.trim().toUpperCase() === normalized;
}

export function matchesIdentifier(
  record: { email: string; phone: string },
  identifier: string
): boolean {
  const trimmed = identifier.trim();
  const kind = detectIdentifierType(trimmed);
  if (kind === "email") {
    return record.email.toLowerCase() === trimmed.toLowerCase();
  }
  if (kind === "phone") {
    return record.phone === normalizeIndianPhone(trimmed);
  }
  return false;
}

export function isStaffAccountIdentifier(identifier: string): boolean {
  const staff = ensureSeededStaff();
  return staff.some(
    (s) => matchesSangamId(s, identifier) || matchesIdentifier(s, identifier)
  );
}

export function isTraderAccountIdentifier(identifier: string): boolean {
  const traders = ensureSeededTraders();
  return traders.some((t) => matchesIdentifier(t, identifier));
}

const KNOWN_SEEDED_VENDOR_EMAILS = new Set([
  "vendor1@suryanexa-demo.com",
  "vendor2@suryanexa-demo.com",
  "vendor3@suryanexa-demo.com",
]);
const KNOWN_SEEDED_VENDOR_PHONES = new Set([
  "9839200001",
  "9839200002",
  "9839200003",
]);

export function isVendorAccountIdentifier(identifier: string): boolean {
  if (!isBrowser()) return false;
  const trimmed = identifier.trim();
  const kind = detectIdentifierType(trimmed);
  const vendors = readJsonStorage<Array<{ email: string; phone: string }>>(
    STORAGE_KEYS.VENDOR_ACCOUNTS,
    []
  );
  if (vendors.length > 0) {
    return vendors.some((v) => matchesIdentifier(v, trimmed));
  }
  if (kind === "email") {
    return KNOWN_SEEDED_VENDOR_EMAILS.has(trimmed.toLowerCase());
  }
  if (kind === "phone") {
    return KNOWN_SEEDED_VENDOR_PHONES.has(normalizeIndianPhone(trimmed));
  }
  return false;
}

export function readVendorSessionSync(): VendorSession | null {
  if (!isBrowser()) return null;
  const session = readJsonStorage<VendorSession | null>(
    STORAGE_KEYS.VENDOR_SESSION,
    null
  );
  if (!session || session.role !== "vendor") {
    clearVendorSessionCookie();
    return null;
  }
  const vendors = readJsonStorage<
    Array<{
      id: string;
      status: "ACTIVE" | "SUSPENDED";
      company: string;
      contact: string;
      mustChangePassword?: boolean;
    }>
  >(STORAGE_KEYS.VENDOR_ACCOUNTS, []);
  const matched = vendors.find(
    (v) => v.id === session.vendorId && v.status === "ACTIVE"
  );
  if (!matched) {
    clearVendorSessionCookie();
    return null;
  }
  return {
    ...session,
    role: "vendor",
    company: matched.company,
    name: matched.contact,
    mustChangePassword: Boolean(matched.mustChangePassword),
  };
}

export function requireVendorSession(): VendorSession {
  const session = readVendorSessionSync();
  assertRole(session, ["vendor"]);
  setVendorSessionCookie(session.vendorId);
  return session;
}

export function readTraderSessionSync(): AuthSession | null {
  if (!isBrowser()) return null;
  const session = readJsonStorage<AuthSession | null>(
    STORAGE_KEYS.SESSION,
    null
  );
  if (!session) return null;
  const role: AppRole = session.role || "trader";
  if (role !== "trader") {
    clearTraderSessionCookie();
    return null;
  }
  const traders = ensureSeededTraders();
  const matched = traders.find((u) => u.id === session.userId);
  if (!matched) {
    clearTraderSessionCookie();
    return null;
  }
  return {
    ...session,
    role: "trader",
    name: matched.contactPerson,
  };
}

export function readStaffSessionSync(): StaffSession | null {
  if (!isBrowser()) return null;
  const session = readJsonStorage<StaffSession | null>(
    STORAGE_KEYS.MGMT_SESSION,
    null
  );
  if (!session || !isStaffRole(session.role)) {
    clearMgmtSessionCookie();
    return null;
  }
  const staff = ensureSeededStaff();
  const matched = staff.find((u) => u.id === session.userId && u.active);
  if (!matched) {
    clearMgmtSessionCookie();
    return null;
  }
  return {
    ...session,
    sangamId: session.sangamId || matched.sangamId,
    role: matched.role,
    name: matched.name,
  };
}

export function assertRole<R extends AppRole>(
  session: { role?: AppRole; userId: string } | null | undefined,
  allowedRoles: readonly R[]
): asserts session is { role: R; userId: string } {
  if (!session || !session.role) {
    throw new UnauthorizedError("Session missing or expired.");
  }
  if (!allowedRoles.includes(session.role as R)) {
    throw new ForbiddenError(
      `Role "${session.role}" is not permitted for this operation.`
    );
  }
}

export function requireTraderSession(): AuthSession & { role: "trader" } {
  const session = readTraderSessionSync();
  assertRole(session, ["trader"]);
  setTraderSessionCookie(session.userId);
  return session as AuthSession & { role: "trader" };
}

export function requireStaffSession(
  allowedRoles: readonly StaffRole[] = ["admin", "poc", "viewer"]
): StaffSession {
  const session = readStaffSessionSync();
  assertRole(session, allowedRoles);
  setMgmtSessionCookie(session.userId, session.role);
  return session;
}

export function requireStaffPermission(action: PermissionAction): StaffSession {
  const session = requireStaffSession();
  if (!can(session.role, action)) {
    throw new ForbiddenError(
      `Action "${action}" requires higher privileges (current role: ${session.role}).`
    );
  }
  return session;
}

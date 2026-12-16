import type { StaffSession, StaffUser } from "@/types";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import { detectIdentifierType } from "@/lib/formatters";
import {
  clearMgmtSessionCookie,
  isBrowser,
  removeStorageKey,
  setMgmtSessionCookie,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import {
  ensureSeededStaff,
  isTraderAccountIdentifier,
  matchesSangamId,
  readStaffSessionSync,
  requireStaffSession,
  SEED_STAFF_ACCOUNTS,
  type StoredStaffRecord,
} from "../shared/authShared";
import { appendAuditEntry } from "../shared/consignmentCore";
import { ensureManagementSeeded } from "./seedData";

export const DEMO_STAFF_LOGINS = SEED_STAFF_ACCOUNTS.map((s) => ({
  id: s.id,
  sangamId: s.sangamId,
  name: s.name,
  email: s.email,
  phone: s.phone,
  role: s.role,
  designation: s.designation,
  password: s.password,
}));

function toPublicStaff(record: StoredStaffRecord): StaffUser {
  const { password: _password, ...staff } = record;
  return staff;
}

export interface StaffLoginPayload {
  sangamId: string;
  password: string;
}

export const staffAuthService = {
  async login(payload: StaffLoginPayload): Promise<StaffUser> {
    await simulateLatency(350, 620);
    if (!isBrowser()) {
      throw new Error("Staff authentication is only available in browser.");
    }

    const trimmed = payload.sangamId.trim();
    if (trimmed.includes("@")) {
      const supabase = createSupabaseClient();
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: trimmed,
        password: payload.password,
      });
      if (authError || !authData.user) {
        throw new Error(authError?.message ?? "Invalid email or password.");
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, email, phone, role")
        .eq("id", authData.user.id)
        .maybeSingle();

      const staffUser: StaffUser = {
        id: authData.user.id,
        sangamId: trimmed,
        name: profile?.full_name ?? trimmed,
        email: profile?.email ?? trimmed,
        phone: profile?.phone ?? "",
        role: (profile?.role === "super_admin" ? "super_admin" : "admin") as StaffUser["role"],
        designation: profile?.role ?? "Staff",
        active: true,
        createdAt: authData.user.created_at,
        updatedAt: new Date().toISOString(),
      };
      const session: StaffSession = {
        userId: staffUser.id,
        sangamId: staffUser.sangamId,
        name: staffUser.name,
        email: staffUser.email,
        role: staffUser.role,
        token: authData.session?.access_token ?? "",
        issuedAt: new Date().toISOString(),
      };
      writeJsonStorage(STORAGE_KEYS.MGMT_SESSION, session);
      setMgmtSessionCookie(staffUser.id, staffUser.role);
      return staffUser;
    }

    if (isTraderAccountIdentifier(trimmed)) {
      throw new Error("Use the trader login");
    }

    if (detectIdentifierType(trimmed) === "phone" || trimmed.includes("@")) {
      throw new Error(
        "Staff sign in requires an issued Surya Sangam ID (e.g. SS-ADM-001)."
      );
    }

    const staff = ensureSeededStaff();
    const matched = staff.find((u) => matchesSangamId(u, trimmed));

    if (!matched) {
      throw new Error(
        "Invalid Surya Sangam ID. Use an issued ID like SS-ADM-001."
      );
    }

    if (!matched.active) {
      throw new Error("This staff account has been disabled by an Admin.");
    }

    if (matched.password !== payload.password) {
      throw new Error(
        "Invalid Surya Sangam ID or password. Try the demo accounts below."
      );
    }

    const now = new Date().toISOString();
    const updatedStaffList = staff.map((s) =>
      s.id === matched.id ? { ...s, lastLoginAt: now } : s
    );
    writeJsonStorage(STORAGE_KEYS.STAFF_USERS, updatedStaffList);

    const session: StaffSession = {
      userId: matched.id,
      sangamId: matched.sangamId,
      email: matched.email,
      name: matched.name,
      role: matched.role,
      issuedAt: now,
      token: `mgmt-tok-${Date.now().toString(36)}`,
    };
    writeJsonStorage(STORAGE_KEYS.MGMT_SESSION, session);
    setMgmtSessionCookie(matched.id, matched.role);

    ensureManagementSeeded();

    appendAuditEntry({
      actorId: matched.id,
      actorName: matched.name,
      actorRole: matched.role,
      action: "STAFF_LOGIN",
      entityType: "STAFF_USER",
      entityId: matched.id,
      summary: `${matched.name} [${matched.sangamId}] (${matched.role}) signed in to Surya Sangam Console`,
    });

    return toPublicStaff({ ...matched, lastLoginAt: now });
  },

  async logout(): Promise<void> {
    await simulateLatency(220, 380);
    const current = readStaffSessionSync();
    if (current) {
      appendAuditEntry({
        actorId: current.userId,
        actorName: current.name,
        actorRole: current.role,
        action: "STAFF_LOGOUT",
        entityType: "STAFF_USER",
        entityId: current.userId,
        summary: `${current.name} [${current.sangamId}] signed out`,
      });
    }
    removeStorageKey(STORAGE_KEYS.MGMT_SESSION);
    clearMgmtSessionCookie();
  },

  async getCurrentStaff(): Promise<StaffUser | null> {
    await simulateLatency(160, 280);
    if (!isBrowser()) return null;

    const session = readStaffSessionSync();
    if (!session) {
      return null;
    }

    const staffList = ensureSeededStaff();
    const matched = staffList.find((u) => u.id === session.userId && u.active);
    if (!matched) {
      removeStorageKey(STORAGE_KEYS.MGMT_SESSION);
      clearMgmtSessionCookie();
      return null;
    }

    ensureManagementSeeded();
    setMgmtSessionCookie(matched.id, matched.role);
    return toPublicStaff(matched);
  },

  async getCurrentSession(): Promise<StaffSession | null> {
    if (!isBrowser()) return null;
    return requireStaffSession();
  },
};

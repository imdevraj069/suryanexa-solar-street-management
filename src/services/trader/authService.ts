import type { AuthSession, User } from "@/types";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import { normalizeIndianPhone } from "@/lib/formatters";
import {
  clearTraderSessionCookie,
  isBrowser,
  readJsonStorage,
  removeStorageKey,
  setTraderSessionCookie,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import {
  assertRole,
  DEMO_TRADER_CREDENTIALS,
  DEMO_TRADER_USER_ID,
  ensureSeededTraders,
  isStaffAccountIdentifier,
  matchesIdentifier,
  type StoredTraderRecord,
} from "../shared/authShared";

export { DEMO_TRADER_USER_ID };
export const DEMO_CREDENTIALS = DEMO_TRADER_CREDENTIALS;

function toPublicUser(record: StoredTraderRecord): User {
  const { password: _password, ...user } = record;
  return user;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface SignupPayload {
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  gstin?: string;
  password: string;
}

export interface UpdateProfilePayload {
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  gstin?: string;
  yardCity?: string;
  yardAddress?: string;
}

export const authService = {
  async login(payload: LoginPayload): Promise<User> {
    await simulateLatency(380, 650);
    if (!isBrowser()) {
      throw new Error("Authentication is only available in browser.");
    }

    const trimmed = payload.identifier.trim();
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
      .select("full_name, email, phone, role, status")
      .eq("id", authData.user.id)
      .maybeSingle();

    const { data: membership } = await supabase
      .from("organization_members")
      .select("org_role, organizations(id, name, type, gst_number)")
      .eq("user_id", authData.user.id)
      .eq("status", "active")
      .maybeSingle();

    const org = (membership?.organizations as unknown as {
      id: string;
      name: string;
      type: string;
      gst_number: string | null;
    } | null);

    const user: User = {
      id: authData.user.id,
      businessName: org?.name ?? "Solar Partner",
      contactPerson: profile?.full_name ?? authData.user.email ?? "Partner",
      email: profile?.email ?? authData.user.email ?? trimmed,
      phone: profile?.phone ?? "",
      gstin: org?.gst_number ?? undefined,
      orgType: (org?.type === "vendor" || profile?.role === "vendor") ? "vendor" : "trader",
      createdAt: authData.user.created_at,
      updatedAt: new Date().toISOString(),
    };

    const session: AuthSession = {
      userId: user.id,
      email: user.email,
      name: user.contactPerson,
      role: (org?.type === "vendor" || profile?.role === "vendor") ? "vendor" : "trader",
      issuedAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.SESSION, session);
    setTraderSessionCookie(user.id);

    return user;
  },

  async signup(payload: SignupPayload): Promise<User> {
    await simulateLatency(420, 750);
    if (!isBrowser()) {
      throw new Error("Registration is only available in browser.");
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const normalizedPhone = normalizeIndianPhone(payload.phone);

    if (
      isStaffAccountIdentifier(normalizedEmail) ||
      isStaffAccountIdentifier(normalizedPhone)
    ) {
      throw new Error("Use the staff login");
    }

    const users = ensureSeededTraders();
    const emailExists = users.some(
      (u) => u.email.toLowerCase() === normalizedEmail
    );
    if (emailExists) {
      throw new Error("An account with this email already exists.");
    }

    const phoneExists = users.some((u) => u.phone === normalizedPhone);
    if (phoneExists) {
      throw new Error("An account with this mobile number already exists.");
    }

    const now = new Date().toISOString();
    const newRecord: StoredTraderRecord = {
      id: `trader-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      businessName: payload.businessName.trim(),
      contactPerson: payload.contactPerson.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      gstin: payload.gstin?.trim().toUpperCase() || undefined,
      createdAt: now,
      updatedAt: now,
      password: payload.password,
    };

    const nextUsers = [...users, newRecord];
    writeJsonStorage(STORAGE_KEYS.USERS, nextUsers);

    const session: AuthSession = {
      userId: newRecord.id,
      email: newRecord.email,
      name: newRecord.contactPerson,
      role: "trader",
      issuedAt: now,
    };
    writeJsonStorage(STORAGE_KEYS.SESSION, session);
    setTraderSessionCookie(newRecord.id);

    return toPublicUser(newRecord);
  },

  async logout(): Promise<void> {
    const supabase = createSupabaseClient();
    await supabase.auth.signOut().catch(() => {});
    removeStorageKey(STORAGE_KEYS.SESSION);
    clearTraderSessionCookie();
  },

  async getCurrentUser(): Promise<User | null> {
    if (!isBrowser()) return null;
    const supabase = createSupabaseClient();
    const { data: { user: authUser }, error } = await supabase.auth.getUser();
    if (error || !authUser) {
      removeStorageKey(STORAGE_KEYS.SESSION);
      clearTraderSessionCookie();
      return null;
    }

    const [{ data: profile }, { data: membership }] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, email, phone, role, status")
        .eq("id", authUser.id)
        .maybeSingle(),
      supabase
        .from("organization_members")
        .select("org_role, organizations(id, name, type, gst_number)")
        .eq("user_id", authUser.id)
        .eq("status", "active")
        .maybeSingle(),
    ]);

    const org = membership?.organizations as unknown as {
      id: string;
      name: string;
      type: string;
      gst_number: string | null;
    } | null;

    const user: User = {
      id: authUser.id,
      businessName: org?.name ?? "Solar Partner",
      contactPerson: profile?.full_name ?? authUser.email ?? "Partner",
      email: profile?.email ?? authUser.email ?? "",
      phone: profile?.phone ?? "",
      gstin: org?.gst_number ?? undefined,
      orgType: (org?.type === "vendor" || profile?.role === "vendor") ? "vendor" : "trader",
      createdAt: authUser.created_at,
      updatedAt: new Date().toISOString(),
    };

    writeJsonStorage(STORAGE_KEYS.SESSION, {
      userId: user.id,
      email: user.email,
      name: user.contactPerson,
      role: (org?.type === "vendor" || profile?.role === "vendor") ? "vendor" : "trader",
      issuedAt: new Date().toISOString(),
    } satisfies AuthSession);
    setTraderSessionCookie(user.id);
    return user;
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<User> {
    await simulateLatency(350, 600);
    if (!isBrowser()) {
      throw new Error("Profile update requires a browser session.");
    }

    const rawSession = readJsonStorage<AuthSession | null>(
      STORAGE_KEYS.SESSION,
      null
    );
    const candidate = rawSession
      ? { ...rawSession, role: rawSession.role || ("trader" as const) }
      : null;
    assertRole(candidate, ["trader"]);
    const session = candidate;

    const users = ensureSeededTraders();
    const idx = users.findIndex((u) => u.id === session.userId);
    if (idx === -1) {
      throw new Error("Account not found.");
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const normalizedPhone = normalizeIndianPhone(payload.phone);

    const duplicate = users.find(
      (u) =>
        u.id !== session.userId &&
        (u.email.toLowerCase() === normalizedEmail ||
          u.phone === normalizedPhone)
    );
    if (duplicate) {
      throw new Error(
        "Another account already uses this email or mobile number."
      );
    }

    const updated: StoredTraderRecord = {
      ...users[idx],
      businessName: payload.businessName.trim(),
      contactPerson: payload.contactPerson.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      gstin: payload.gstin?.trim().toUpperCase() || undefined,
      yardCity: payload.yardCity?.trim() || undefined,
      yardAddress: payload.yardAddress?.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    const nextUsers = [...users];
    nextUsers[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.USERS, nextUsers);

    writeJsonStorage<AuthSession>(STORAGE_KEYS.SESSION, {
      ...rawSession,
      userId: session.userId,
      email: updated.email,
      name: updated.contactPerson,
      role: "trader",
      issuedAt: rawSession?.issuedAt || updated.updatedAt,
    });

    return toPublicUser(updated);
  },
};

import type { AuthSession, User } from "@/types";
import { detectIdentifierType, normalizeIndianPhone } from "@/lib/formatters";
import {
  clearSessionCookie,
  isBrowser,
  readJsonStorage,
  removeStorageKey,
  setSessionCookie,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "./storage/localStore";

interface StoredUserRecord extends User {
  password: string;
}

export const DEMO_TRADER_USER_ID = "trader-demo-001";

export const DEMO_CREDENTIALS = {
  email: "trader@suryanexa.com",
  phone: "+91 9876543210",
  password: "Password@123",
  businessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
} as const;

const SEEDED_USERS: StoredUserRecord[] = [
  {
    id: DEMO_TRADER_USER_ID,
    businessName: DEMO_CREDENTIALS.businessName,
    contactPerson: "Rajeshwar Verma",
    email: DEMO_CREDENTIALS.email,
    phone: "9876543210",
    gstin: "09AABCS1429B1ZS",
    yardCity: "Prayagraj, Uttar Pradesh",
    yardAddress: "Plot 18, Naini Industrial Area, Prayagraj 211008",
    password: DEMO_CREDENTIALS.password,
    createdAt: "2026-11-15T09:00:00.000Z",
    updatedAt: "2026-11-15T09:00:00.000Z",
  },
];

function ensureSeededUsers(): StoredUserRecord[] {
  const existing = readJsonStorage<StoredUserRecord[]>(STORAGE_KEYS.USERS, []);
  if (existing.length > 0) {
    let migrated = false;
    const updated = existing.map((u) => {
      if (u.id === DEMO_TRADER_USER_ID && u.yardCity === "Noida, Uttar Pradesh") {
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
  writeJsonStorage(STORAGE_KEYS.USERS, SEEDED_USERS);
  return SEEDED_USERS;
}

function toPublicUser(record: StoredUserRecord): User {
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

    const users = ensureSeededUsers();
    const trimmed = payload.identifier.trim();
    const kind = detectIdentifierType(trimmed);

    const matched = users.find((u) => {
      if (kind === "email") {
        return u.email.toLowerCase() === trimmed.toLowerCase();
      }
      if (kind === "phone") {
        return u.phone === normalizeIndianPhone(trimmed);
      }
      return false;
    });

    if (!matched || matched.password !== payload.password) {
      throw new Error(
        "Invalid email/phone or password. Try the demo credentials shown below."
      );
    }

    const session: AuthSession = {
      userId: matched.id,
      email: matched.email,
      issuedAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.SESSION, session);
    setSessionCookie(matched.id);

    return toPublicUser(matched);
  },

  async signup(payload: SignupPayload): Promise<User> {
    await simulateLatency(420, 750);
    if (!isBrowser()) {
      throw new Error("Registration is only available in browser.");
    }

    const users = ensureSeededUsers();
    const normalizedEmail = payload.email.trim().toLowerCase();
    const normalizedPhone = normalizeIndianPhone(payload.phone);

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
    const newRecord: StoredUserRecord = {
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
      issuedAt: now,
    };
    writeJsonStorage(STORAGE_KEYS.SESSION, session);
    setSessionCookie(newRecord.id);

    return toPublicUser(newRecord);
  },

  async logout(): Promise<void> {
    await simulateLatency(250, 400);
    removeStorageKey(STORAGE_KEYS.SESSION);
    clearSessionCookie();
  },

  async getCurrentUser(): Promise<User | null> {
    await simulateLatency(180, 320);
    if (!isBrowser()) return null;

    const users = ensureSeededUsers();
    const session = readJsonStorage<AuthSession | null>(
      STORAGE_KEYS.SESSION,
      null
    );
    if (!session) {
      clearSessionCookie();
      return null;
    }

    const matched = users.find((u) => u.id === session.userId);
    if (!matched) {
      removeStorageKey(STORAGE_KEYS.SESSION);
      clearSessionCookie();
      return null;
    }

    setSessionCookie(matched.id);
    return toPublicUser(matched);
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<User> {
    await simulateLatency(350, 600);
    if (!isBrowser()) {
      throw new Error("Profile update requires a browser session.");
    }

    const session = readJsonStorage<AuthSession | null>(
      STORAGE_KEYS.SESSION,
      null
    );
    if (!session) {
      throw new Error("Session expired. Please sign in again.");
    }

    const users = ensureSeededUsers();
    const idx = users.findIndex((u) => u.id === session.userId);
    if (idx === -1) {
      throw new Error("Account not found.");
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const normalizedPhone = normalizeIndianPhone(payload.phone);

    const duplicate = users.find(
      (u) =>
        u.id !== session.userId &&
        (u.email.toLowerCase() === normalizedEmail || u.phone === normalizedPhone)
    );
    if (duplicate) {
      throw new Error(
        "Another account already uses this email or mobile number."
      );
    }

    const updated: StoredUserRecord = {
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
      ...session,
      email: updated.email,
    });

    return toPublicUser(updated);
  },
};

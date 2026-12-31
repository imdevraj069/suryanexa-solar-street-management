import type { VendorAccount, VendorDocumentItem, VendorSession } from "@/types";
import {
  clearVendorSessionCookie,
  isBrowser,
  removeStorageKey,
  setVendorSessionCookie,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import {
  isStaffAccountIdentifier,
  isTraderAccountIdentifier,
  matchesIdentifier,
  readVendorSessionSync,
  requireVendorSession,
  ValidationError,
} from "../shared/authShared";
import { appendAuditEntry } from "../shared/consignmentCore";
import { mediaService } from "../shared/mediaService";
import {
  ensureSeededVendors,
  ensureVendorSeeded,
  SEED_VENDORS,
  type StoredVendorRecord,
} from "./vendorSeedData";

export const DEMO_VENDOR_LOGINS = SEED_VENDORS.map((v) => ({
  id: v.id,
  vendorCode: v.vendorCode,
  company: v.company,
  contact: v.contact,
  email: v.email,
  phone: v.phone,
  password: v.password,
}));

function toPublicVendor(record: StoredVendorRecord): VendorAccount {
  const { password: _password, ...vendor } = record;
  return vendor;
}

export interface VendorLoginPayload {
  identifier: string;
  password: string;
}

export interface VendorProfileUpdatePayload {
  contact: string;
  phone: string;
  yardAddress?: string;
  yardCity?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankName?: string;
}

export const vendorAuthService = {
  async login(payload: VendorLoginPayload): Promise<VendorAccount> {
    await simulateLatency(350, 620);
    if (!isBrowser()) {
      throw new Error("Vendor authentication is only available in browser.");
    }

    ensureVendorSeeded();
    const trimmed = payload.identifier.trim();

    if (isStaffAccountIdentifier(trimmed)) {
      throw new Error("Use the staff login");
    }
    if (isTraderAccountIdentifier(trimmed)) {
      throw new Error("Use the trader login");
    }

    const vendors = ensureSeededVendors();
    const matched = vendors.find((v) => matchesIdentifier(v, trimmed));

    if (!matched) {
      throw new Error(
        "Invalid vendor email/phone or password. Vendors are onboarded by Surya Sangam."
      );
    }

    if (matched.status === "SUSPENDED") {
      throw new Error(
        "This vendor account is currently suspended by Surya Sangam. Contact your program coordinator."
      );
    }

    if (matched.password !== payload.password) {
      throw new Error("Invalid vendor email/phone or password.");
    }

    const now = new Date().toISOString();
    const nextVendors = vendors.map((v) =>
      v.id === matched.id ? { ...v, lastLoginAt: now } : v
    );
    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, nextVendors);

    const session: VendorSession = {
      userId: matched.id,
      vendorId: matched.id,
      vendorCode: matched.vendorCode,
      email: matched.email,
      name: matched.contact,
      company: matched.company,
      role: "vendor",
      issuedAt: now,
      token: `vnd-tok-${Date.now().toString(36)}`,
      mustChangePassword: Boolean(matched.mustChangePassword),
    };
    writeJsonStorage(STORAGE_KEYS.VENDOR_SESSION, session);
    setVendorSessionCookie(matched.id);

    appendAuditEntry({
      actorId: matched.id,
      actorName: matched.company,
      actorRole: "vendor",
      action: "VENDOR_LOGIN",
      entityType: "VENDOR",
      entityId: matched.id,
      summary: `${matched.company} (${matched.contact}) signed in to Vendor Portal`,
    });

    return toPublicVendor({ ...matched, lastLoginAt: now });
  },

  async logout(): Promise<void> {
    await simulateLatency(200, 350);
    const current = readVendorSessionSync();
    if (current) {
      appendAuditEntry({
        actorId: current.vendorId,
        actorName: current.company,
        actorRole: "vendor",
        action: "VENDOR_LOGOUT",
        entityType: "VENDOR",
        entityId: current.vendorId,
        summary: `${current.company} signed out of Vendor Portal`,
      });
    }
    removeStorageKey(STORAGE_KEYS.VENDOR_SESSION);
    clearVendorSessionCookie();
  },

  async getCurrentVendor(): Promise<VendorAccount | null> {
    await simulateLatency(160, 280);
    if (!isBrowser()) return null;

    ensureVendorSeeded();
    const session = readVendorSessionSync();
    if (!session) return null;

    const vendors = ensureSeededVendors();
    const matched = vendors.find(
      (v) => v.id === session.vendorId && v.status === "ACTIVE"
    );
    if (!matched) {
      removeStorageKey(STORAGE_KEYS.VENDOR_SESSION);
      clearVendorSessionCookie();
      return null;
    }

    setVendorSessionCookie(matched.id);
    return toPublicVendor(matched);
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<VendorAccount> {
    await simulateLatency(350, 600);
    const session = requireVendorSession();
    const vendors = ensureSeededVendors();
    const idx = vendors.findIndex((v) => v.id === session.vendorId);
    if (idx === -1) {
      throw new Error("Vendor account not found.");
    }

    const record = vendors[idx];
    if (record.password !== payload.currentPassword) {
      throw new ValidationError("Current password is incorrect.");
    }
    if (payload.newPassword.length < 8) {
      throw new ValidationError("New password must be at least 8 characters.");
    }
    if (payload.newPassword === payload.currentPassword) {
      throw new ValidationError(
        "New password must be different from your temporary password."
      );
    }

    const now = new Date().toISOString();
    const updated: StoredVendorRecord = {
      ...record,
      password: payload.newPassword,
      mustChangePassword: false,
      updatedAt: now,
    };
    const nextVendors = [...vendors];
    nextVendors[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, nextVendors);

    writeJsonStorage<VendorSession>(STORAGE_KEYS.VENDOR_SESSION, {
      ...session,
      mustChangePassword: false,
    });

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "VENDOR_PASSWORD_CHANGED",
      entityType: "VENDOR",
      entityId: session.vendorId,
      summary: `${session.company} updated portal password`,
    });

    return toPublicVendor(updated);
  },

  async updateProfile(
    payload: VendorProfileUpdatePayload
  ): Promise<VendorAccount> {
    await simulateLatency(350, 600);
    const session = requireVendorSession();
    const vendors = ensureSeededVendors();
    const idx = vendors.findIndex((v) => v.id === session.vendorId);
    if (idx === -1) {
      throw new Error("Vendor account not found.");
    }

    const now = new Date().toISOString();
    const current = vendors[idx];
    const updated: StoredVendorRecord = {
      ...current,
      contact: payload.contact.trim(),
      phone: payload.phone.trim(),
      yardAddress: payload.yardAddress?.trim() || undefined,
      yardCity: payload.yardCity?.trim() || undefined,
      bankAccountName: payload.bankAccountName?.trim() || undefined,
      bankAccountNumber:
        payload.bankAccountNumber !== undefined &&
        !payload.bankAccountNumber.includes("•") &&
        payload.bankAccountNumber.trim().length > 0
          ? payload.bankAccountNumber.trim()
          : current.bankAccountNumber,
      bankIfsc: payload.bankIfsc?.trim().toUpperCase() || undefined,
      bankName: payload.bankName?.trim() || undefined,
      updatedAt: now,
    };
    const nextVendors = [...vendors];
    nextVendors[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, nextVendors);

    writeJsonStorage<VendorSession>(STORAGE_KEYS.VENDOR_SESSION, {
      ...session,
      name: updated.contact,
    });

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "VENDOR_PROFILE_UPDATED",
      entityType: "VENDOR",
      entityId: session.vendorId,
      summary: `${session.company} updated yard/bank profile details`,
    });

    return toPublicVendor(updated);
  },

  async uploadDocument(
    kind: "GST_CERT" | "PAN_CARD",
    file: File
  ): Promise<VendorAccount> {
    await simulateLatency(380, 650);
    const session = requireVendorSession();

    const allowed = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
    ];
    if (!allowed.includes(file.type)) {
      throw new ValidationError("Upload a PDF, JPG, PNG, or WebP file.");
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new ValidationError("File size must not exceed 10 MB.");
    }

    const asset = await mediaService.saveBlob(file, {
      kind: "eway_bill",
      fileName: file.name,
    });

    const vendors = ensureSeededVendors();
    const idx = vendors.findIndex((v) => v.id === session.vendorId);
    if (idx === -1) throw new Error("Vendor account not found.");

    const now = new Date().toISOString();
    const newDoc: VendorDocumentItem = {
      kind,
      assetId: asset.id,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      status: "SUBMITTED",
      uploadedAt: now,
    };

    const current = vendors[idx];
    const nextDocs = [
      ...current.documents.filter((d) => d.kind !== kind),
      newDoc,
    ];
    const updated: StoredVendorRecord = {
      ...current,
      documents: nextDocs,
      updatedAt: now,
    };
    const nextVendors = [...vendors];
    nextVendors[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, nextVendors);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "VENDOR_DOCUMENT_UPLOADED",
      entityType: "VENDOR",
      entityId: session.vendorId,
      summary: `${session.company} uploaded ${kind === "GST_CERT" ? "GST Certificate" : "PAN Card"} (${file.name})`,
    });

    return toPublicVendor(updated);
  },
};

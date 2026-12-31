"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { LogOut, ShieldCheck, Upload } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useVendor } from "@/features/vendor/context/VendorContext";
import { vendorAuthService } from "@/services/vendor/vendorAuthService";

function maskAccountNumber(num?: string): string {
  if (!num) return "";
  if (num.length <= 4) return num;
  return `${"•".repeat(Math.max(4, num.length - 4))}${num.slice(-4)}`;
}

export default function VendorProfilePage() {
  const { vendor, refreshVendor, logout } = useVendor();
  const [contact, setContact] = useState(vendor?.contact || "");
  const [phone, setPhone] = useState(vendor?.phone || "");
  const [yardCity, setYardCity] = useState(vendor?.yardCity || "");
  const [yardAddress, setYardAddress] = useState(vendor?.yardAddress || "");
  const [bankAccountName, setBankAccountName] = useState(
    vendor?.bankAccountName || ""
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(
    maskAccountNumber(vendor?.bankAccountNumber)
  );
  const [bankIfsc, setBankIfsc] = useState(vendor?.bankIfsc || "");
  const [bankName, setBankName] = useState(vendor?.bankName || "");
  const [saving, setSaving] = useState(false);

  if (!vendor) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await vendorAuthService.updateProfile({
        contact,
        phone,
        yardCity,
        yardAddress,
        bankAccountName,
        bankAccountNumber,
        bankIfsc,
        bankName,
      });
      await refreshVendor();
      toast.success("Vendor profile updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleDocUpload = async (
    kind: "GST_CERT" | "PAN_CARD",
    file: File | null
  ) => {
    if (!file) return;
    try {
      await vendorAuthService.uploadDocument(kind, file);
      await refreshVendor();
      toast.success(
        `${kind === "GST_CERT" ? "GST Certificate" : "PAN Card"} uploaded for verification.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
          Company Profile
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Manage your loading yard, bank account, and compliance documents.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
          <div>
            <p className="font-display text-base font-bold text-zinc-950">
              {vendor.company}
            </p>
            <p className="text-xs text-zinc-500">
              {vendor.vendorCode} · GSTIN: {vendor.gstin} · {vendor.email}
            </p>
          </div>
          <Badge variant={vendor.status === "ACTIVE" ? "green" : "red"}>
            {vendor.status}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Primary Contact Person"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
          />
          <Input
            label="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <Input
            label="Yard / Factory City"
            value={yardCity}
            onChange={(e) => setYardCity(e.target.value)}
          />
          <Input
            label="Loading Yard Address"
            value={yardAddress}
            onChange={(e) => setYardAddress(e.target.value)}
          />
        </div>

        <div className="border-t border-zinc-100 pt-4">
          <h2 className="mb-3 font-display text-sm font-bold text-zinc-950">
            Bank Details (Account number masked)
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Account Holder Name"
              value={bankAccountName}
              onChange={(e) => setBankAccountName(e.target.value)}
            />
            <Input
              label="Account Number"
              value={bankAccountNumber}
              onChange={(e) => setBankAccountNumber(e.target.value)}
              placeholder="Enter new account number to update"
            />
            <Input
              label="IFSC Code"
              value={bankIfsc}
              onChange={(e) => setBankIfsc(e.target.value)}
            />
            <Input
              label="Bank & Branch"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Profile"}
          </Button>
        </div>
      </form>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-950">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Compliance Documents (IndexedDB)
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(["GST_CERT", "PAN_CARD"] as const).map((kind) => {
            const existing = vendor.documents.find((d) => d.kind === kind);
            const label = kind === "GST_CERT" ? "GST Certificate" : "Company PAN Card";
            return (
              <div
                key={kind}
                className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-zinc-900">{label}</p>
                  <Badge
                    variant={
                      existing?.status === "VERIFIED"
                        ? "green"
                        : existing?.status === "REJECTED"
                          ? "red"
                          : "amber"
                    }
                  >
                    {existing?.status || "PENDING"}
                  </Badge>
                </div>
                {existing && (
                  <p className="truncate text-xs text-zinc-600">
                    {existing.fileName}
                  </p>
                )}
                {existing?.rejectionReason && (
                  <p className="text-xs font-semibold text-rose-700">
                    {existing.rejectionReason}
                  </p>
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{existing ? "Replace file" : "Upload PDF / JPG"}</span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      void handleDocUpload(kind, e.target.files?.[0] ?? null)
                    }
                  />
                </label>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle footer sign-out (matches Trader/Management Settings convention) */}
      <div className="flex items-center justify-between border-t border-zinc-200/80 pt-4">
        <p className="font-sans text-xs text-zinc-500">
          Signed in as <span className="font-medium text-zinc-700">{vendor.email}</span>
        </p>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-sans text-xs font-medium text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-800 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}

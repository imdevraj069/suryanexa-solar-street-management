"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, Loader2, ShieldCheck, Upload } from "lucide-react";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";

export const DISPATCH_CHECKLIST_ITEMS = [
  {
    key: "sticker_50ah",
    label: "The 50Ah sticker must be on each box.",
  },
  {
    key: "battery_stuck",
    label: "The battery should be stuck in the box and should not be taken out easily.",
  },
  {
    key: "battery_face_upside",
    label: "The battery face must be upside while loading.",
  },
  {
    key: "branding_ongc_sunboard",
    label: "The branding plate should mention ONGC and the Sunboard material.",
  },
] as const;

export interface DispatchChecklistEntry {
  key: string;
  label: string;
  drive_file_id: string;
  image_url: string;
  uploaded_by?: string | null;
  uploaded_at?: string | null;
  admin_checked?: boolean;
  admin_note?: string;
}

interface Props {
  consignmentId: string;
  initialChecklist?: DispatchChecklistEntry[] | null;
  editable?: boolean;
  onUpdated?: () => void;
}

export function DispatchChecklistUploader({
  consignmentId,
  initialChecklist,
  editable = true,
  onUpdated,
}: Props) {
  const [entries, setEntries] = useState<Record<string, DispatchChecklistEntry>>(() => {
    const map: Record<string, DispatchChecklistEntry> = {};
    for (const row of initialChecklist ?? []) {
      if (row?.key && row?.drive_file_id) map[row.key] = row;
    }
    return map;
  });
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const uploadedCount = DISPATCH_CHECKLIST_ITEMS.filter(
    (item) => Boolean(entries[item.key]?.drive_file_id)
  ).length;

  const handleUpload = async (key: string, label: string, file: File) => {
    if (!editable || uploadingKey) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (JPG, PNG, etc.).");
      return;
    }
    setUploadingKey(key);
    try {
      const supabase = createSupabaseClient();
      const fileName = `checklist_${consignmentId}_${key}_${Date.now()}_${file.name}`;

      const { data: sessData, error: sessErr } = await supabase.functions.invoke(
        "create-upload-session",
        {
          body: {
            entityType: "consignment",
            entityId: consignmentId,
            fileName,
            mimeType: file.type || "image/jpeg",
            fileSize: file.size,
          },
        }
      );
      const uploadUrl = sessData?.uploadUrl as string | undefined;
      if (sessErr || !uploadUrl) {
        throw new Error(sessErr?.message || "Failed to start Google Drive upload");
      }

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "image/jpeg" },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Google Drive upload failed (HTTP ${putRes.status})`);
      }
      const putJson = await putRes.json().catch(() => ({}));
      const driveFileId = putJson?.id as string | undefined;
      if (!driveFileId) {
        throw new Error("Google Drive did not return a file ID");
      }

      await supabase.functions.invoke("finalize-upload", {
        body: {
          entityType: "consignment",
          entityId: consignmentId,
          driveFileId,
          fileName,
          fileSize: file.size,
          makePublic: true,
        },
      });

      const imageUrl = `https://drive.google.com/file/d/${driveFileId}/view`;
      const nextEntries: Record<string, DispatchChecklistEntry> = {
        ...entries,
        [key]: {
          key,
          label,
          drive_file_id: driveFileId,
          image_url: imageUrl,
          uploaded_at: new Date().toISOString(),
          admin_checked: false,
        },
      };

      const res = await fetch("/api/trader/consignments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_dispatch_checklist",
          consignment_id: consignmentId,
          checklist: Object.values(nextEntries),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save checklist photo");

      setEntries(nextEntries);
      toast.success("Checklist photo uploaded and saved");
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-amber-700" />
          <div>
            <h4 className="font-display text-sm font-bold text-zinc-950">
              Mandatory Pre-Dispatch Photo Checklist
            </h4>
            <p className="text-[11px] text-zinc-600">
              Upload 1 clear photo for each item. Admin will visually verify and check all 4 before approving dispatch.
            </p>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            uploadedCount === DISPATCH_CHECKLIST_ITEMS.length
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {uploadedCount} / {DISPATCH_CHECKLIST_ITEMS.length} Uploaded
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {DISPATCH_CHECKLIST_ITEMS.map((item, idx) => {
          const entry = entries[item.key];
          const isBusy = uploadingKey === item.key;
          return (
            <div
              key={item.key}
              className={`rounded-xl border p-3 text-xs space-y-2 ${
                entry?.drive_file_id
                  ? "border-emerald-200 bg-white"
                  : "border-zinc-200 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-zinc-900 leading-snug">
                  {idx + 1}. {item.label}
                </p>
                {entry?.drive_file_id && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {entry?.image_url && (
                  <a
                    href={entry.image_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    <ExternalLink className="h-3 w-3" /> View Photo
                  </a>
                )}

                {editable && (
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-semibold text-zinc-800 hover:bg-zinc-100">
                    {isBusy ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" /> Uploading...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3 w-3" />{" "}
                        {entry?.drive_file_id ? "Replace Photo" : "Upload Photo"}
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isBusy || uploadingKey !== null}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void handleUpload(item.key, item.label, f);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

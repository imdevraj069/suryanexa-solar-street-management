"use client";

import React, { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Clock,
  FileCheck2,
  IndianRupee,
} from "lucide-react";
import { toast } from "sonner";
import type { EWayBill } from "@/types";
import { INDIAN_STATES, MAX_UPLOAD_BYTES } from "@/lib/constants";
import { formatINR } from "@/lib/formatters";
import { ewayBillSchema, getEwayValidityStatus } from "@/lib/validators";
import { mediaService } from "@/services/shared/mediaService";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import {
  FileDropzone,
  type SelectedFilePreview,
} from "@/components/ui/FileDropzone";

type EWayBillFormInput = z.input<typeof ewayBillSchema>;
type EWayBillFormOutput = z.output<typeof ewayBillSchema>;

interface Step2EWayBillProps {
  value?: Partial<EWayBill>;
  onChange: (next: Partial<EWayBill>) => void;
  onBack: () => void;
  onNext: () => void;
  backLabel?: string;
  nextLabel?: string;
  canDeleteAsset?: (assetId: string) => boolean;
}

export function Step2EWayBill({
  value,
  onChange,
  onBack,
  onNext,
  backLabel = "Back to Products",
  nextLabel = "Continue to Driver",
  canDeleteAsset,
}: Step2EWayBillProps) {
  const [preview, setPreview] = useState<SelectedFilePreview | null>(null);
  const [uploading, setUploading] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<EWayBillFormInput, unknown, EWayBillFormOutput>({
    resolver: zodResolver(ewayBillSchema),
    mode: "onChange",
    defaultValues: {
      ewayBillNumber: value?.ewayBillNumber || "",
      validityDate: value?.validityDate ? value.validityDate.slice(0, 10) : "",
      fromState: value?.fromState || "",
      toState: value?.toState || "",
      invoiceValue: value?.invoiceValue,
      fileAssetId: value?.fileAssetId || "",
    },
  });

  // Restore preview URL if resuming draft with existing asset
  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;

    async function loadExistingPreview() {
      if (!value?.fileAssetId) {
        setPreview(null);
        return;
      }
      const record = await mediaService.getBlob(value.fileAssetId);
      if (!active || !record) return;
      if (record.meta.mimeType.startsWith("image/")) {
        currentUrl = URL.createObjectURL(record.blob);
      }
      setPreview({
        fileName: value.fileName || record.meta.fileName,
        mimeType: value.fileMimeType || record.meta.mimeType,
        sizeBytes: value.fileSize || record.meta.sizeBytes,
        previewUrl: currentUrl || undefined,
      });
    }

    loadExistingPreview();
    return () => {
      active = false;
      if (currentUrl) mediaService.revokeObjectUrl(currentUrl);
    };
  }, [value?.fileAssetId, value?.fileMimeType, value?.fileName, value?.fileSize]);

  // Sync form edits upward for draft autosave
  useEffect(() => {
    const sub = watch((formVals) => {
      const parsedInvoice = Number(formVals.invoiceValue);
      onChange({
        ...value,
        ewayBillNumber: (formVals.ewayBillNumber || "").replace(/\s+/g, ""),
        validityDate: formVals.validityDate || "",
        fromState: formVals.fromState || "",
        toState: formVals.toState || "",
        invoiceValue: Number.isFinite(parsedInvoice) ? parsedInvoice : undefined,
        fileAssetId: formVals.fileAssetId || value?.fileAssetId,
      });
    });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch]);

  const validityDateValue = watch("validityDate") || "";
  const validityStatus = getEwayValidityStatus(validityDateValue);
  const invoiceRaw = watch("invoiceValue");

  const handleFileSelect = async (file: File) => {
    setUploading(true);
    try {
      const previousId = value?.fileAssetId;
      const asset = await mediaService.saveBlob(file, {
        kind: "eway_bill",
        fileName: file.name,
        mimeType: file.type,
      });
      if (
        previousId &&
        previousId !== asset.id &&
        (!canDeleteAsset || canDeleteAsset(previousId))
      ) {
        void mediaService.deleteBlob(previousId);
      }
      setValue("fileAssetId", asset.id, {
        shouldValidate: true,
        shouldDirty: true,
      });
      onChange({
        ...value,
        fileAssetId: asset.id,
        fileName: asset.fileName,
        fileMimeType: asset.mimeType,
        fileSize: asset.sizeBytes,
      });
      toast.success("E-Way Bill attached");
    } catch {
      toast.error("Failed to store E-Way Bill file");
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveFile = async () => {
    const existingId = value?.fileAssetId;
    if (existingId && (!canDeleteAsset || canDeleteAsset(existingId))) {
      void mediaService.deleteBlob(existingId);
    }
    setValue("fileAssetId", "", { shouldValidate: true, shouldDirty: true });
    setPreview(null);
    onChange({
      ...value,
      fileAssetId: undefined,
      fileName: undefined,
      fileMimeType: undefined,
      fileSize: undefined,
    });
    toast.info("E-Way Bill document removed");
  };

  const stateOptions = INDIAN_STATES.map((st) => ({ value: st, label: st }));

  const onSubmit = (validated: EWayBillFormOutput) => {
    onChange({
      ...value,
      ewayBillNumber: validated.ewayBillNumber,
      validityDate: validated.validityDate,
      fromState: validated.fromState,
      toState: validated.toState,
      invoiceValue: validated.invoiceValue,
      fileAssetId: validated.fileAssetId,
    });
    onNext();
  };

  const onInvalid = () => {
    toast.error("Please complete all highlighted E-Way Bill fields");
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit, onInvalid)}
      className="space-y-5"
      noValidate
    >
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
          2. E-Way Bill &amp; Tax Document
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
          Upload the GST E-Way Bill (PDF/JPG/PNG, max 10 MB) and enter validity
          details.
        </p>
      </div>

      <FileDropzone
        label="E-Way Bill Document (PDF / JPG / PNG)"
        required
        accept=".pdf,image/jpeg,image/png"
        allowedMimeTypes={["application/pdf", "image/jpeg", "image/png"]}
        maxSizeBytes={MAX_UPLOAD_BYTES}
        value={preview}
        isBusy={uploading}
        onFileSelect={handleFileSelect}
        onRemove={handleRemoveFile}
        error={errors.fileAssetId?.message}
        hint="Accepted: PDF, JPG, or PNG up to 10 MB"
      />

      {validityStatus.isExpired && validityDateValue && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-[#FCE8E6] p-3.5 text-[#C5221F]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="font-sans text-xs sm:text-sm font-semibold">
            This E-Way Bill has expired. Expired E-Way Bills cannot proceed —
            please renew or upload an active E-Way Bill.
          </p>
        </div>
      )}

      {validityStatus.isExpiringSoon && !validityStatus.isExpired && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900"
        >
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="font-sans text-xs sm:text-sm font-medium">
            <span className="font-bold">Expiring soon:</span> Less than 24 hours
            remaining on this E-Way Bill (
            {Math.max(1, Math.round(validityStatus.hoursRemaining || 1))}h left).
            Ensure dispatch reaches gate before expiry.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="E-Way Bill Number (12 Digits)"
          required
          inputMode="numeric"
          maxLength={12}
          placeholder="e.g. 441890231456"
          className="font-mono tracking-wider"
          leftAddon={<FileCheck2 className="h-4 w-4" />}
          error={errors.ewayBillNumber?.message}
          {...register("ewayBillNumber")}
        />

        <Input
          label="Valid Until (Date)"
          required
          type="date"
          error={errors.validityDate?.message}
          {...register("validityDate")}
        />

        <Controller
          name="fromState"
          control={control}
          render={({ field }) => (
            <Select
              label="From State"
              required
              searchable
              placeholder="Select origin state"
              value={field.value}
              onChange={field.onChange}
              error={errors.fromState?.message}
              options={stateOptions}
            />
          )}
        />

        <Controller
          name="toState"
          control={control}
          render={({ field }) => (
            <Select
              label="To State"
              required
              searchable
              placeholder="Select destination state"
              value={field.value}
              onChange={field.onChange}
              error={errors.toState?.message}
              options={stateOptions}
            />
          )}
        />

        <Input
          label="Invoice Value (INR)"
          required
          type="number"
          min={1}
          step="any"
          placeholder="e.g. 450000"
          leftAddon={<IndianRupee className="h-4 w-4" />}
          hint={
            Number(invoiceRaw) > 0
              ? `Formatted: ${formatINR(Number(invoiceRaw))}`
              : undefined
          }
          error={errors.invoiceValue?.message}
          containerClassName="sm:col-span-2"
          {...register("invoiceValue")}
        />
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          {backLabel}
        </Button>

        <Button
          type="submit"
          disabled={uploading || validityStatus.isExpired}
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          {nextLabel}
        </Button>
      </div>
    </form>
  );
}

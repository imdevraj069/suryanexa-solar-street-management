"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CreditCard,
  Loader2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import type { Driver } from "@/types";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";
import { driverSchema, isDateExpired } from "@/lib/validators";
import { mediaService } from "@/services/shared/mediaService";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import {
  FileDropzone,
  type SelectedFilePreview,
} from "@/components/ui/FileDropzone";
import { CameraPhotoModal } from "./CameraPhotoModal";
import { OcrReviewModal, type OcrReviewField } from "./OcrReviewModal";
import { useDocumentOcr } from "../../hooks/useDocumentOcr";

type DriverFormInput = z.input<typeof driverSchema>;
type DriverFormOutput = z.output<typeof driverSchema>;

interface Step3DriverProps {
  value?: Partial<Driver>;
  onChange: (next: Partial<Driver>) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Step3Driver({
  value,
  onChange,
  onBack,
  onNext,
}: Step3DriverProps) {
  const [preview, setPreview] = useState<SelectedFilePreview | null>(null);
  const [dlPreview, setDlPreview] = useState<SelectedFilePreview | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dlUploading, setDlUploading] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<"driver" | "dl" | null>(null);
  const ocr = useDocumentOcr();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<DriverFormInput, unknown, DriverFormOutput>({
    resolver: zodResolver(driverSchema),
    mode: "onChange",
    defaultValues: {
      name: value?.name || "",
      phone: value?.phone || "",
      licenceNumber: value?.licenceNumber || "",
      licenceExpiryDate: value?.licenceExpiryDate || "",
      photoAssetId: value?.photoAssetId || undefined,
    },
  });

  useEffect(() => {
    let active = true;
    let url: string | null = null;

    async function loadPhoto() {
      if (!value?.photoAssetId) {
        setPreview(null);
        return;
      }
      const record = await mediaService.getBlob(value.photoAssetId);
      if (!active || !record) return;
      url = URL.createObjectURL(record.blob);
      setPreview({
        fileName: value.photoFileName || record.meta.fileName,
        mimeType: record.meta.mimeType,
        sizeBytes: record.meta.sizeBytes,
        previewUrl: url,
      });
    }

    loadPhoto();
    return () => {
      active = false;
      if (url) mediaService.revokeObjectUrl(url);
    };
  }, [value?.photoAssetId, value?.photoFileName]);

  useEffect(() => {
    const sub = watch((formVals) => {
      onChange({
        ...value,
        name: formVals.name || "",
        phone: formVals.phone || "",
        licenceNumber: (formVals.licenceNumber || "").toUpperCase(),
        licenceExpiryDate: formVals.licenceExpiryDate || "",
        photoAssetId: formVals.photoAssetId || value?.photoAssetId,
      });
    });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch]);

  const expiryValue = watch("licenceExpiryDate") || "";
  const isExpired = isDateExpired(expiryValue);

  const handlePhotoSelect = async (file: File) => {
    setUploading(true);
    try {
      const prevId = value?.photoAssetId;
      const asset = await mediaService.saveBlob(file, {
        kind: "driver_photo",
        fileName: file.name,
        mimeType: file.type,
      });
      if (prevId && prevId !== asset.id) {
        void mediaService.deleteBlob(prevId);
      }
      setValue("photoAssetId", asset.id, { shouldDirty: true });
      onChange({
        ...value,
        photoAssetId: asset.id,
        photoFileName: asset.fileName,
      });
      toast.success("Driver photo saved");
    } catch {
      toast.error("Failed to save driver photo");
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = () => {
    if (value?.photoAssetId) {
      void mediaService.deleteBlob(value.photoAssetId);
    }
    setValue("photoAssetId", undefined, { shouldDirty: true });
    setPreview(null);
    onChange({
      ...value,
      photoAssetId: undefined,
      photoFileName: undefined,
    });
  };

  const handleDlSelect = async (file: File) => {
    setDlUploading(true);
    try {
      const url = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
      setDlPreview({
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        previewUrl: url,
      });
      toast.success("Driving Licence attached");
      // Fire non-blocking OCR in parallel
      void ocr.scanFile(file, "dl");
    } catch {
      toast.error("Failed to read DL file");
    } finally {
      setDlUploading(false);
    }
  };

  const openCameraFor = (target: "driver" | "dl") => {
    if (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches) {
      const tempInput = document.createElement("input");
      tempInput.type = "file";
      tempInput.accept = "image/*";
      tempInput.capture = "environment";
      tempInput.onchange = async () => {
        const f = tempInput.files?.[0];
        if (!f) return;
        if (target === "dl") await handleDlSelect(f);
        else await handlePhotoSelect(f);
      };
      tempInput.click();
      return;
    }
    setCameraTarget(target);
  };

  const onSubmit = (validated: DriverFormOutput) => {
    onChange({
      ...value,
      name: validated.name,
      phone: validated.phone,
      licenceNumber: validated.licenceNumber,
      licenceExpiryDate: validated.licenceExpiryDate,
      photoAssetId: validated.photoAssetId,
    });
    onNext();
  };

  const onInvalid = () => {
    toast.error("Please complete all highlighted driver fields");
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit, onInvalid)}
      className="space-y-5"
      noValidate
    >
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
          3. Driver Details
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
          Verify driver identity and ensure driving licence validity prior to
          gate-out.
        </p>
      </div>

      {isExpired && expiryValue && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-[#FCE8E6] p-3.5 text-[#C5221F]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="font-sans text-xs sm:text-sm font-semibold">
            Driver&apos;s licence has expired. Assign a driver with an active
            licence to proceed.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Driver Full Name"
          required
          placeholder="e.g. Mahesh Kumar Yadav"
          leftAddon={<User className="h-4 w-4" />}
          error={errors.name?.message}
          {...register("name")}
        />

        <Input
          label="Driver Mobile Number"
          required
          type="tel"
          inputMode="numeric"
          placeholder="9876543210"
          leftAddon={
            <span className="font-mono text-xs font-bold text-zinc-600">
              +91
            </span>
          }
          error={errors.phone?.message}
          {...register("phone")}
        />

        <Input
          label="Driving Licence Number"
          required
          placeholder="e.g. UP14 20110012345"
          className="uppercase font-mono"
          leftAddon={<CreditCard className="h-4 w-4" />}
          hint="Accepts standard Indian RTO formats (e.g. UP14 20110012345)"
          error={errors.licenceNumber?.message}
          {...register("licenceNumber")}
        />

        <Input
          label="Licence Expiry Date"
          required
          type="date"
          error={errors.licenceExpiryDate?.message}
          {...register("licenceExpiryDate")}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <FileDropzone
            label="Driving Licence (DL) Photo (Optional — Auto-Fills Details)"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            allowedMimeTypes={["image/jpeg", "image/png", "image/webp", "application/pdf"]}
            maxSizeBytes={MAX_UPLOAD_BYTES}
            value={dlPreview}
            isBusy={dlUploading}
            onFileSelect={handleDlSelect}
            onRemove={() => setDlPreview(null)}
            enableCameraCapture
            onOpenCamera={() => openCameraFor("dl")}
            hint="Take a live photo or upload DL front to auto-fill Name, DL No & Expiry"
          />
          {ocr.scanning && (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-semibold text-amber-800">
              <Loader2 className="h-3 w-3 animate-spin" /> Reading DL details in background...
            </p>
          )}
        </div>

        <FileDropzone
          label="Driver Photo (Optional)"
          accept="image/jpeg,image/png,image/webp"
          allowedMimeTypes={["image/jpeg", "image/png", "image/webp"]}
          maxSizeBytes={MAX_UPLOAD_BYTES}
          value={preview}
          isBusy={uploading}
          onFileSelect={handlePhotoSelect}
          onRemove={handleRemovePhoto}
          enableCameraCapture
          onOpenCamera={() => openCameraFor("driver")}
          hint="Optional portrait photo (Camera or Upload, max 10 MB)"
        />
      </div>

      <CameraPhotoModal
        isOpen={cameraTarget !== null}
        onClose={() => setCameraTarget(null)}
        onCapture={async (file) => {
          const target = cameraTarget;
          setCameraTarget(null);
          if (target === "dl") await handleDlSelect(file);
          else await handlePhotoSelect(file);
        }}
      />

      {(() => {
        const f = ocr.result?.fields;
        const reviewFields: OcrReviewField[] = f
          ? [
              f.name ? { key: "name", label: "Driver Full Name", currentValue: String(watch("name") || ""), extractedValue: String(f.name) } : null,
              f.licenceNumber ? { key: "licenceNumber", label: "Driving Licence Number", currentValue: String(watch("licenceNumber") || ""), extractedValue: String(f.licenceNumber).toUpperCase() } : null,
              f.licenceExpiryDate ? { key: "licenceExpiryDate", label: "Licence Expiry Date", currentValue: String(watch("licenceExpiryDate") || ""), extractedValue: String(f.licenceExpiryDate) } : null,
            ].filter((x): x is OcrReviewField => x !== null)
          : [];
        return (
          <OcrReviewModal
            isOpen={Boolean(ocr.result) && reviewFields.length > 0}
            title="Driving Licence Details Detected"
            durationMs={ocr.result?.durationMs}
            fields={reviewFields}
            onClose={ocr.clearResult}
            onApply={(keys) => {
              if (!f) return;
              if (keys.includes("name") && f.name) {
                setValue("name", String(f.name), { shouldValidate: true, shouldDirty: true });
              }
              if (keys.includes("licenceNumber") && f.licenceNumber) {
                setValue("licenceNumber", String(f.licenceNumber).toUpperCase(), { shouldValidate: true, shouldDirty: true });
              }
              if (keys.includes("licenceExpiryDate") && f.licenceExpiryDate) {
                setValue("licenceExpiryDate", String(f.licenceExpiryDate), { shouldValidate: true, shouldDirty: true });
              }
              toast.success("Selected DL fields applied");
              ocr.clearResult();
            }}
          />
        );
      })()}

      <div className="flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back to E-Way Bill
        </Button>

        <Button
          type="submit"
          disabled={uploading || isExpired}
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Continue to Vehicle
        </Button>
      </div>
    </form>
  );
}

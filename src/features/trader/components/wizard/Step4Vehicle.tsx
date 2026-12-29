"use client";

import React, { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { ArrowLeft, ArrowRight, Info, Loader2, Truck } from "lucide-react";
import { toast } from "sonner";
import type { Vehicle, VehicleType } from "@/types";
import { MAX_UPLOAD_BYTES, VEHICLE_TYPES } from "@/lib/constants";
import { normalizeVehiclePlate } from "@/lib/formatters";
import { vehicleSchema } from "@/lib/validators";
import { mediaService } from "@/services/shared/mediaService";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import {
  FileDropzone,
  type SelectedFilePreview,
} from "@/components/ui/FileDropzone";
import { CameraPhotoModal } from "./CameraPhotoModal";
import { OcrReviewModal, type OcrReviewField } from "./OcrReviewModal";
import { useDocumentOcr } from "../../hooks/useDocumentOcr";

type VehicleFormInput = z.input<typeof vehicleSchema>;
type VehicleFormOutput = z.output<typeof vehicleSchema>;

interface Step4VehicleProps {
  value?: Partial<Vehicle>;
  onChange: (next: Partial<Vehicle>) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Step4Vehicle({
  value,
  onChange,
  onBack,
  onNext,
}: Step4VehicleProps) {
  const [preview, setPreview] = useState<SelectedFilePreview | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const ocr = useDocumentOcr();

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<VehicleFormInput, unknown, VehicleFormOutput>({
    resolver: zodResolver(vehicleSchema),
    mode: "onChange",
    defaultValues: {
      registrationNumber: value?.registrationNumber || "",
      vehicleType: value?.vehicleType || "Mini Truck",
      capacityTons:
        value?.capacityTons !== undefined ? String(value.capacityTons) : "",
      photoAssetId: value?.photoAssetId || "",
      externalTrackingProvider: value?.externalTrackingProvider || "",
      externalTrackingUrl: value?.externalTrackingUrl || "",
    },
  });

  useEffect(() => {
    let active = true;
    let url: string | null = null;

    async function loadVehiclePhoto() {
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

    loadVehiclePhoto();
    return () => {
      active = false;
      if (url) mediaService.revokeObjectUrl(url);
    };
  }, [value?.photoAssetId, value?.photoFileName]);

  useEffect(() => {
    const sub = watch((formVals) => {
      const cap =
        formVals.capacityTons === "" || formVals.capacityTons === undefined
          ? undefined
          : Number(formVals.capacityTons);
      onChange({
        ...value,
        registrationNumber: normalizeVehiclePlate(
          formVals.registrationNumber || ""
        ),
        vehicleType: (formVals.vehicleType as VehicleType) || "Mini Truck",
        capacityTons: cap !== undefined && Number.isFinite(cap) ? cap : undefined,
        photoAssetId: formVals.photoAssetId || value?.photoAssetId,
        externalTrackingProvider: formVals.externalTrackingProvider || undefined,
        externalTrackingUrl: formVals.externalTrackingUrl || undefined,
      });
    });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch]);

  const handlePhotoSelect = async (file: File) => {
    setPendingFile(file);
    const localUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
    setPreview({
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      previewUrl: localUrl,
    });
    toast.message("Reading vehicle number plate before uploading...");
    await ocr.scanFile(file, "vehicle_plate");
  };

  const uploadConfirmedPhoto = async (file: File) => {
    setUploading(true);
    try {
      const prevId = value?.photoAssetId;
      const asset = await mediaService.saveBlob(file, {
        kind: "vehicle_photo",
        fileName: file.name,
        mimeType: file.type,
      });
      if (prevId && prevId !== asset.id) {
        void mediaService.deleteBlob(prevId);
      }
      setValue("photoAssetId", asset.id, {
        shouldValidate: true,
        shouldDirty: true,
      });
      onChange({
        ...value,
        photoAssetId: asset.id,
        photoFileName: asset.fileName,
      });
      setPendingFile(null);
      toast.success("Vehicle photo verified & uploaded to Drive");
    } catch {
      toast.error("Failed to upload vehicle photo");
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = () => {
    if (value?.photoAssetId) {
      void mediaService.deleteBlob(value.photoAssetId);
    }
    setValue("photoAssetId", "", { shouldValidate: true, shouldDirty: true });
    setPreview(null);
    onChange({
      ...value,
      photoAssetId: undefined,
      photoFileName: undefined,
    });
  };

  const handleOpenCamera = () => {
    // On coarse-pointer mobile devices, input capture="environment" opens native rear camera smoothly;
    // on desktop or where webcam modal is preferred, open CameraPhotoModal
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: coarse)").matches
    ) {
      // Fallback via modal if user wants desktop-style camera preview or native capture
      const tempInput = document.createElement("input");
      tempInput.type = "file";
      tempInput.accept = "image/*";
      tempInput.capture = "environment";
      tempInput.onchange = async () => {
        const f = tempInput.files?.[0];
        if (f) await handlePhotoSelect(f);
      };
      tempInput.click();
      return;
    }
    setCameraModalOpen(true);
  };

  const onSubmit = (validated: VehicleFormOutput) => {
    onChange({
      ...value,
      registrationNumber: validated.registrationNumber,
      vehicleType: validated.vehicleType as VehicleType,
      capacityTons: validated.capacityTons,
      photoAssetId: validated.photoAssetId,
    });
    onNext();
  };

  const onInvalid = () => {
    toast.error("Please complete vehicle details and plate photo");
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit, onInvalid)}
      className="space-y-5"
      noValidate
    >
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
          4. Vehicle Details &amp; Plate Photo
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
          Enter the transport vehicle registration and capture a clear photo of
          the number plate.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Vehicle Registration Number"
          required
          placeholder="e.g. UP14AB1234 or 22BH1234AB"
          className="uppercase font-mono tracking-wider"
          leftAddon={<Truck className="h-4 w-4" />}
          hint="Auto-formatted uppercase (supports standard & BH plates)"
          error={errors.registrationNumber?.message}
          {...register("registrationNumber", {
            onChange: (e) => {
              e.target.value = normalizeVehiclePlate(e.target.value);
            },
          })}
        />

        <Controller
          name="vehicleType"
          control={control}
          render={({ field }) => (
            <Select
              label="Vehicle Type"
              required
              value={field.value}
              onChange={field.onChange}
              error={errors.vehicleType?.message}
              options={VEHICLE_TYPES.map((t) => ({ value: t, label: t }))}
            />
          )}
        />

        <Input
          label="Load Capacity (Tons, Optional)"
          type="number"
          step="0.5"
          min={0.5}
          placeholder="e.g. 7.5"
          error={errors.capacityTons?.message}
          containerClassName="sm:col-span-2"
          {...register("capacityTons")}
        />
      </div>

      {/* Optional External Transport Tracking Link */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
        <Input
          label="Transport Tracking Provider (Optional)"
          placeholder="e.g. Fleetx / LocoNav / Transport Portal"
          error={errors.externalTrackingProvider?.message}
          {...register("externalTrackingProvider")}
        />
        <Input
          label="Custom Tracking URL (Optional)"
          placeholder="https://track.transport-company.com/..."
          error={errors.externalTrackingUrl?.message}
          hint="If your transport company provides a live GPS link, enter it here."
          {...register("externalTrackingUrl")}
        />
      </div>

      {/* Framing Guidance Card */}
      <div className="rounded-2xl border border-[#e5e1d4] bg-[#FAF8F3] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-xs sm:text-sm font-bold text-zinc-950">
                Number plate must be readable
              </p>
              <p className="mt-0.5 font-sans text-xs text-zinc-600">
                Stand 2–3 meters behind or ahead of the vehicle so the full plate
                and tailgate are clearly visible.
              </p>
            </div>
          </div>

          {/* Example Plate Framing Mini-Illustration */}
          <div className="shrink-0 rounded-xl border-2 border-dashed border-emerald-600/50 bg-white px-4 py-2 text-center">
            <span className="inline-flex items-center gap-1 rounded bg-amber-300/90 px-2.5 py-0.5 font-mono text-xs font-extrabold tracking-widest text-zinc-950 border border-zinc-900">
              UP 14 AB 1234
            </span>
            <p className="mt-1 font-sans text-[10px] font-medium text-emerald-800">
              Example framing
            </p>
          </div>
        </div>
      </div>

      <FileDropzone
        label="Vehicle Photo (Number Plate Clearly Visible)"
        required
        accept="image/jpeg,image/png,image/webp"
        allowedMimeTypes={["image/jpeg", "image/png", "image/webp"]}
        maxSizeBytes={MAX_UPLOAD_BYTES}
        value={preview}
        isBusy={uploading}
        onFileSelect={handlePhotoSelect}
        onRemove={handleRemovePhoto}
        enableCameraCapture
        onOpenCamera={handleOpenCamera}
        error={errors.photoAssetId?.message}
        hint="Required: Take a live photo or upload JPG/PNG up to 10 MB · Auto-reads plate via OCR"
      />
      {ocr.scanning && (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-semibold text-amber-800">
          <Loader2 className="h-3 w-3 animate-spin" /> Reading number plate in background...
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back to Driver
        </Button>

        <Button
          type="submit"
          disabled={uploading}
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Continue to Loading Video
        </Button>
      </div>

      <CameraPhotoModal
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={handlePhotoSelect}
      />

      {(() => {
        const rawPlate = ocr.result?.fields?.registrationNumber;
        const normalized = rawPlate ? normalizeVehiclePlate(String(rawPlate)) : "";
        const reviewFields: OcrReviewField[] = normalized
          ? [{ key: "registrationNumber", label: "Vehicle Registration Number", currentValue: String(watch("registrationNumber") || ""), extractedValue: normalized }]
          : [];
        return (
          <OcrReviewModal
            isOpen={Boolean(ocr.result) && reviewFields.length > 0}
            title="Number Plate Detected"
            durationMs={ocr.result?.durationMs}
            fields={reviewFields}
            onClose={() => {
              setPendingFile(null);
              if (!value?.photoAssetId) setPreview(null);
              ocr.clearResult();
            }}
            onApply={async (keys) => {
              if (keys.includes("registrationNumber") && normalized) {
                setValue("registrationNumber", normalized, { shouldValidate: true, shouldDirty: true });
              }
              ocr.clearResult();
              if (pendingFile) {
                await uploadConfirmedPhoto(pendingFile);
              }
            }}
          />
        );
      })()}
    </form>
  );
}

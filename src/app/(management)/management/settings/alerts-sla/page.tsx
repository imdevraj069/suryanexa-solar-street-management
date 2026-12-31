"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  FileWarning,
  MapPin,
  Pencil,
  Plus,
  Route,
  ShieldCheck,
  Trash2,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import type { RouteTatOverride, SlaConfig } from "@/types";
import { can } from "@/lib/permissions";
import { useStaff } from "@/features/management/context/StaffContext";
import { DEFAULT_SLA_CONFIG } from "@/services/management/seedData";
import { settingsService } from "@/services/management/settingsService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { FieldWithUnit } from "@/features/management/settings/components/FieldWithUnit";
import {
  PermissionLockBadge,
  ReadOnlyField,
} from "@/features/management/settings/components/PermissionLockBadge";
import { useSettingsDirtyGuard } from "@/features/management/settings/components/SettingsDirtyContext";
import { SettingsSection } from "@/features/management/settings/components/SettingsSection";
import { UnsavedChangesBar } from "@/features/management/settings/components/UnsavedChangesBar";
import { useDirtyForm } from "@/features/management/settings/hooks/useDirtyForm";

type SlaFormValues = {
  verificationAmberHours: number;
  verificationRoseHours: number;
  defaultRouteTatHours: number;
  haltThresholdMinutes: number;
  gpsLostMinutes: number;
  routeDeviationKm: number;
  checkpointIntervalKm: number;
  defaultGeofenceMeters: number;
  ewayExpiringWarningHours: number;
  vendorResponseWindowHours: number;
  vendorUpdateIntervalHours: number;
  warrantyDocDueDays: number;
};

const SLA_LABELS: Record<keyof SlaFormValues, string> = {
  verificationAmberHours: "Verify Amber Age",
  verificationRoseHours: "Verify Rose Age",
  defaultRouteTatHours: "Default Route TAT",
  haltThresholdMinutes: "Long Halt Threshold",
  gpsLostMinutes: "GPS Lost Timeout",
  routeDeviationKm: "Route Deviation",
  checkpointIntervalKm: "Checkpoint Interval",
  defaultGeofenceMeters: "Default Geofence Radius",
  ewayExpiringWarningHours: "E-Way Expiry Warning",
  vendorResponseWindowHours: "PO Response Window",
  vendorUpdateIntervalHours: "Procurement Update Interval",
  warrantyDocDueDays: "Warranty Doc Due Window",
};

function toFormValues(sla: SlaConfig): SlaFormValues {
  return {
    verificationAmberHours: sla.verificationAmberHours,
    verificationRoseHours: sla.verificationRoseHours,
    defaultRouteTatHours: sla.defaultRouteTatHours,
    haltThresholdMinutes: sla.haltThresholdMinutes,
    gpsLostMinutes: sla.gpsLostMinutes,
    routeDeviationKm: sla.routeDeviationKm,
    checkpointIntervalKm: sla.checkpointIntervalKm,
    defaultGeofenceMeters: sla.defaultGeofenceMeters,
    ewayExpiringWarningHours:
      sla.ewayExpiringWarningHours ??
      DEFAULT_SLA_CONFIG.ewayExpiringWarningHours ??
      24,
    vendorResponseWindowHours: sla.vendorResponseWindowHours ?? 24,
    vendorUpdateIntervalHours: sla.vendorUpdateIntervalHours ?? 48,
    warrantyDocDueDays: sla.warrantyDocDueDays ?? 7,
  };
}

export default function AlertsSlaSettingsPage() {
  const staff = useStaff();
  const canEdit = can(staff.role, "settings.sla.edit");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [overrides, setOverrides] = useState<RouteTatOverride[]>([]);

  // Route override modal state
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [editingOverride, setEditingOverride] =
    useState<RouteTatOverride | null>(null);
  const [ovOrigin, setOvOrigin] = useState("");
  const [ovDestination, setOvDestination] = useState("");
  const [ovTatHours, setOvTatHours] = useState("20");
  const [savingOverride, setSavingOverride] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RouteTatOverride | null>(
    null
  );
  const [deletingOverride, setDeletingOverride] = useState(false);

  const validate = useCallback((v: SlaFormValues) => {
    const errs: Partial<Record<keyof SlaFormValues, string>> = {};
    if (v.verificationAmberHours <= 0) {
      errs.verificationAmberHours = "Must be greater than 0 hours.";
    }
    if (v.verificationRoseHours <= v.verificationAmberHours) {
      errs.verificationRoseHours =
        "Rose threshold must be strictly greater than Amber age.";
    }
    if (v.defaultRouteTatHours < 1 || v.defaultRouteTatHours > 240) {
      errs.defaultRouteTatHours = "Enter 1–240 hours.";
    }
    if (v.haltThresholdMinutes < 5 || v.haltThresholdMinutes > 720) {
      errs.haltThresholdMinutes = "Enter 5–720 minutes.";
    }
    if (v.gpsLostMinutes < 5 || v.gpsLostMinutes > 720) {
      errs.gpsLostMinutes = "Enter 5–720 minutes.";
    }
    if (v.routeDeviationKm < 0.5 || v.routeDeviationKm > 100) {
      errs.routeDeviationKm = "Enter 0.5–100 km.";
    }
    if (v.checkpointIntervalKm < 10 || v.checkpointIntervalKm > 500) {
      errs.checkpointIntervalKm = "Enter 10–500 km.";
    }
    if (v.defaultGeofenceMeters < 50 || v.defaultGeofenceMeters > 5000) {
      errs.defaultGeofenceMeters = "Enter 50–5000 meters.";
    }
    if (v.ewayExpiringWarningHours < 1 || v.ewayExpiringWarningHours > 168) {
      errs.ewayExpiringWarningHours = "Enter 1–168 hours.";
    }
    return errs;
  }, []);

  const form = useDirtyForm<SlaFormValues>({
    initialValues: toFormValues(DEFAULT_SLA_CONFIG),
    labels: SLA_LABELS,
    validate,
  });

  useSettingsDirtyGuard(canEdit && form.dirty);

  const loadData = useCallback(async () => {
    try {
      const [slaCfg, ovList] = await Promise.all([
        settingsService.getSla(),
        settingsService.listRouteOverrides(),
      ]);
      form.resetTo(toFormValues(slaCfg));
      setOverrides(ovList);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load SLA settings."
      );
    } finally {
      setLoading(false);
    }
  }, [form.resetTo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const handleSave = async () => {
    if (!canEdit || form.hasErrors) return;
    setSaving(true);
    try {
      const res = await settingsService.updateSla(form.values);
      form.commit(toFormValues(res.sla));
      toast.success("SLA rules saved and pushed to Verification & Alert Engine", {
        action: {
          label: "Undo",
          onClick: () => {
            void (async () => {
              try {
                const restored = await settingsService.updateSla(res.previous);
                form.commit(toFormValues(restored.sla));
                toast.success("Previous SLA values restored");
              } catch (e) {
                toast.error(
                  e instanceof Error ? e.message : "Failed to undo SLA change"
                );
              }
            })();
          },
        },
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save SLA rules."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetGroup = async (
    group: "verification" | "transit" | "geofence" | "documents"
  ) => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const res = await settingsService.resetSlaGroup(group);
      form.commit(toFormValues(res.sla));
      toast.success(`Reset ${group} thresholds to defaults`, {
        action:
          res.diffs.length > 0
            ? {
                label: "Undo",
                onClick: () => {
                  void (async () => {
                    const restored = await settingsService.updateSla(
                      res.previous
                    );
                    form.commit(toFormValues(restored.sla));
                    toast.success("Restored previous values");
                  })();
                },
              }
            : undefined,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSaving(false);
    }
  };

  const openOverrideModal = (ov?: RouteTatOverride) => {
    setEditingOverride(ov ?? null);
    setOvOrigin(ov?.origin ?? "");
    setOvDestination(ov?.destination ?? "");
    setOvTatHours(ov ? String(ov.tatHours) : "20");
    setOverrideModalOpen(true);
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOverride(true);
    try {
      await settingsService.saveRouteOverride({
        id: editingOverride?.id,
        origin: ovOrigin,
        destination: ovDestination,
        tatHours: Number(ovTatHours),
      });
      const list = await settingsService.listRouteOverrides();
      setOverrides(list);
      setOverrideModalOpen(false);
      toast.success(
        editingOverride ? "Route TAT override updated" : "Route TAT override added"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save route override."
      );
    } finally {
      setSavingOverride(false);
    }
  };

  const handleDeleteOverride = async () => {
    if (!deleteTarget) return;
    setDeletingOverride(true);
    try {
      await settingsService.deleteRouteOverride(deleteTarget.id);
      setOverrides((prev) => prev.filter((o) => o.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success("Route override removed");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove route override."
      );
    } finally {
      setDeletingOverride(false);
    }
  };

  const previewSamples = useMemo(() => {
    const amber = form.values.verificationAmberHours;
    const rose = form.values.verificationRoseHours;
    return [3, 5, 9].map((hrs) => {
      const variant: "green" | "amber" | "red" =
        hrs >= rose ? "red" : hrs >= amber ? "amber" : "green";
      const label =
        variant === "red"
          ? "Overdue (Rose)"
          : variant === "amber"
          ? "Warning (Amber)"
          : "On SLA";
      return { hrs, variant, label };
    });
  }, [form.values.verificationAmberHours, form.values.verificationRoseHours]);

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const defaultSla = toFormValues(DEFAULT_SLA_CONFIG);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
            Alerts &amp; Operational SLAs
          </h2>
          <p className="font-sans text-xs text-zinc-500">
            Changes update Verification Queue age badges and the Alert Engine
            immediately on save.
          </p>
        </div>
        {!canEdit && <PermissionLockBadge />}
      </div>

      {/* 1. Verification Queue */}
      <SettingsSection
        id="sla-verification"
        title="Verification Queue SLA"
        description="Controls queue age warning colours and OVERDUE_VERIFICATION alerts."
        icon={<ShieldCheck className="h-4 w-4" />}
        onResetDefaults={
          canEdit ? () => void handleResetGroup("verification") : undefined
        }
        resetDisabled={saving}
      >
        <ReadOnlyField locked={!canEdit}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldWithUnit
              label="Verify Amber Age"
              value={form.values.verificationAmberHours}
              defaultValue={defaultSla.verificationAmberHours}
              unit="hrs"
              min={1}
              max={72}
              helperText="Consignments waiting longer than this turn Amber in the queue."
              error={form.errors.verificationAmberHours}
              disabled={!canEdit}
              onChange={(val) => form.setField("verificationAmberHours", val)}
            />
            <FieldWithUnit
              label="Verify Rose Age"
              value={form.values.verificationRoseHours}
              defaultValue={defaultSla.verificationRoseHours}
              unit="hrs"
              min={2}
              max={168}
              helperText="Must exceed Amber age. Triggers CRITICAL Overdue Verification alert."
              error={form.errors.verificationRoseHours}
              disabled={!canEdit}
              onChange={(val) => form.setField("verificationRoseHours", val)}
            />
          </div>
        </ReadOnlyField>

        {/* Live age preview strip */}
        <div
          aria-live="polite"
          className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-zinc-700">
            <Clock className="h-3.5 w-3.5 text-emerald-700" />
            Live Queue Age Preview:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {previewSamples.map((s) => (
              <Badge key={s.hrs} variant={s.variant} dot>
                {s.hrs}h · {s.label}
              </Badge>
            ))}
          </div>
        </div>
      </SettingsSection>

      {/* 2. Transit & Tracking */}
      <SettingsSection
        id="sla-transit"
        title="Transit & Telemetry Rules"
        description="Thresholds evaluated by the telemetry alert engine on every GPS heartbeat."
        icon={<Truck className="h-4 w-4" />}
        onResetDefaults={
          canEdit ? () => void handleResetGroup("transit") : undefined
        }
        resetDisabled={saving}
      >
        <ReadOnlyField locked={!canEdit}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldWithUnit
              label="Default Route TAT"
              value={form.values.defaultRouteTatHours}
              defaultValue={defaultSla.defaultRouteTatHours}
              unit="hrs"
              min={1}
              max={240}
              helperText="Baseline transit window used when no route override matches."
              error={form.errors.defaultRouteTatHours}
              disabled={!canEdit}
              onChange={(val) => form.setField("defaultRouteTatHours", val)}
            />
            <FieldWithUnit
              label="Long Halt Threshold"
              value={form.values.haltThresholdMinutes}
              defaultValue={defaultSla.haltThresholdMinutes}
              unit="mins"
              min={5}
              max={720}
              step={5}
              helperText="Triggers HIGH LONG_HALT alert if a truck remains stationary."
              error={form.errors.haltThresholdMinutes}
              disabled={!canEdit}
              onChange={(val) => form.setField("haltThresholdMinutes", val)}
            />
            <FieldWithUnit
              label="GPS Lost Timeout"
              value={form.values.gpsLostMinutes}
              defaultValue={defaultSla.gpsLostMinutes}
              unit="mins"
              min={5}
              max={720}
              step={5}
              helperText="Triggers GPS_LOST alert when telemetry ping age exceeds timeout."
              error={form.errors.gpsLostMinutes}
              disabled={!canEdit}
              onChange={(val) => form.setField("gpsLostMinutes", val)}
            />
            <FieldWithUnit
              label="Route Deviation"
              value={form.values.routeDeviationKm}
              defaultValue={defaultSla.routeDeviationKm}
              unit="km"
              min={0.5}
              max={100}
              step={0.5}
              helperText="Triggers CRITICAL ROUTE_DEVIATION when off planned corridor."
              error={form.errors.routeDeviationKm}
              disabled={!canEdit}
              onChange={(val) => form.setField("routeDeviationKm", val)}
            />
            <FieldWithUnit
              label="Checkpoint Interval"
              value={form.values.checkpointIntervalKm}
              defaultValue={defaultSla.checkpointIntervalKm}
              unit="km"
              min={10}
              max={500}
              step={10}
              helperText="Spacing used to auto-generate corridor checkpoints on approval."
              error={form.errors.checkpointIntervalKm}
              disabled={!canEdit}
              onChange={(val) => form.setField("checkpointIntervalKm", val)}
            />
          </div>
        </ReadOnlyField>
      </SettingsSection>

      {/* 3. Sites & Geofence */}
      <SettingsSection
        id="sla-geofence"
        title="Sites & Geofence"
        description="Default arrival boundary radius for newly imported or created installation sites."
        icon={<MapPin className="h-4 w-4" />}
        onResetDefaults={
          canEdit ? () => void handleResetGroup("geofence") : undefined
        }
        resetDisabled={saving}
      >
        <ReadOnlyField locked={!canEdit}>
          <div className="max-w-sm">
            <FieldWithUnit
              label="Default Site Geofence Radius"
              value={form.values.defaultGeofenceMeters}
              defaultValue={defaultSla.defaultGeofenceMeters}
              unit="m"
              min={50}
              max={5000}
              step={25}
              helperText="Trucks entering within this radius auto-flag Arrived Pending OTP."
              error={form.errors.defaultGeofenceMeters}
              disabled={!canEdit}
              onChange={(val) => form.setField("defaultGeofenceMeters", val)}
            />
          </div>
        </ReadOnlyField>
      </SettingsSection>

      {/* 4. Documents */}
      <SettingsSection
        id="sla-documents"
        title="Documents & E-Way Compliance"
        description="Lead time before E-Way Bill expiry to raise EWAY_EXPIRING alerts."
        icon={<FileWarning className="h-4 w-4" />}
        onResetDefaults={
          canEdit ? () => void handleResetGroup("documents") : undefined
        }
        resetDisabled={saving}
      >
        <ReadOnlyField locked={!canEdit}>
          <div className="max-w-sm">
            <FieldWithUnit
              label="E-Way Bill Expiry Warning Window"
              value={form.values.ewayExpiringWarningHours}
              defaultValue={defaultSla.ewayExpiringWarningHours}
              unit="hrs"
              min={1}
              max={168}
              helperText="Consignments with EWB validity below this window trigger HIGH alerts."
              error={form.errors.ewayExpiringWarningHours}
              disabled={!canEdit}
              onChange={(val) => form.setField("ewayExpiringWarningHours", val)}
            />
          </div>
        </ReadOnlyField>
      </SettingsSection>

      {/* 4b. Vendor PO & Procurement SLAs */}
      <SettingsSection
        id="sla-vendor"
        title="Vendor PO & Procurement SLAs"
        description="Response, factory update, and post-delivery warranty submission windows enforced in the Vendor Portal."
        icon={<Clock className="h-4 w-4" />}
      >
        <ReadOnlyField locked={!canEdit}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FieldWithUnit
              label="PO Response Window"
              value={form.values.vendorResponseWindowHours ?? 24}
              defaultValue={defaultSla.vendorResponseWindowHours ?? 24}
              unit="hrs"
              min={4}
              max={168}
              helperText="Time given to vendor to accept, decline, or request change on an issued PO."
              disabled={!canEdit}
              onChange={(val) => form.setField("vendorResponseWindowHours", val)}
            />
            <FieldWithUnit
              label="Procurement Update Interval"
              value={form.values.vendorUpdateIntervalHours ?? 48}
              defaultValue={defaultSla.vendorUpdateIntervalHours ?? 48}
              unit="hrs"
              min={12}
              max={240}
              helperText="Flags overdue banner when no factory progress update is posted."
              disabled={!canEdit}
              onChange={(val) => form.setField("vendorUpdateIntervalHours", val)}
            />
            <FieldWithUnit
              label="Warranty Doc Due Window"
              value={form.values.warrantyDocDueDays ?? 7}
              defaultValue={defaultSla.warrantyDocDueDays ?? 7}
              unit="hrs"
              min={1}
              max={60}
              helperText="Days after delivery to upload warranty cards, test reports & serials."
              disabled={!canEdit}
              onChange={(val) => form.setField("warrantyDocDueDays", val)}
            />
          </div>
        </ReadOnlyField>
      </SettingsSection>

      {/* 5. Route TAT Overrides */}
      <SettingsSection
        id="sla-route-overrides"
        title="Route TAT Overrides"
        description="Custom corridor transit budgets that override the default route TAT."
        icon={<Route className="h-4 w-4" />}
        rightAction={
          canEdit ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openOverrideModal()}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add Route Override
            </Button>
          ) : undefined
        }
      >
        {overrides.length === 0 ? (
          <p className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-4 text-center font-sans text-xs text-zinc-500">
            No corridor overrides configured. Default route TAT (
            {form.values.defaultRouteTatHours}h) applies to all dispatches.
          </p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto rounded-2xl border border-[#ece8dc]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
                  <tr>
                    <th className="px-4 py-2.5 font-bold uppercase text-[11px]">
                      Origin Corridor
                    </th>
                    <th className="px-4 py-2.5 font-bold uppercase text-[11px]">
                      Destination
                    </th>
                    <th className="px-4 py-2.5 font-bold uppercase text-[11px] text-right">
                      TAT (hrs)
                    </th>
                    {canEdit && (
                      <th className="px-4 py-2.5 font-bold uppercase text-[11px] text-right">
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {overrides.map((ov) => (
                    <tr key={ov.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3 font-semibold text-zinc-950">
                        {ov.origin}
                      </td>
                      <td className="px-4 py-3 text-zinc-700">
                        {ov.destination}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                        {ov.tatHours} hrs
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openOverrideModal(ov)}
                              aria-label={`Edit ${ov.origin} to ${ov.destination}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(ov)}
                              aria-label={`Delete ${ov.origin} to ${ov.destination}`}
                              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <div className="sm:hidden space-y-2.5">
              {overrides.map((ov) => (
                <div
                  key={ov.id}
                  className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-sans text-xs font-bold text-zinc-950">
                        {ov.origin} → {ov.destination}
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-emerald-700">
                        TAT: {ov.tatHours} hrs
                      </p>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openOverrideModal(ov)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(ov)}
                          className="text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </SettingsSection>

      {canEdit && (
        <UnsavedChangesBar
          dirty={form.dirty}
          diffs={form.diffs}
          hasErrors={form.hasErrors}
          saving={saving}
          onDiscard={form.discard}
          onSave={handleSave}
          saveLabel="Save SLA Rules"
        />
      )}

      {/* Route Override Add/Edit Modal */}
      <Modal
        isOpen={overrideModalOpen}
        onClose={() => setOverrideModalOpen(false)}
        title={editingOverride ? "Edit Route TAT Override" : "Add Route TAT Override"}
        size="sm"
      >
        <form onSubmit={handleSaveOverride} className="space-y-4">
          <Input
            label="Origin Hub / City"
            required
            placeholder="e.g. Prayagraj Naini Depot"
            value={ovOrigin}
            onChange={(e) => setOvOrigin(e.target.value)}
          />
          <Input
            label="Destination Cluster / Site"
            required
            placeholder="e.g. Mirzapur Vindhya Corridor"
            value={ovDestination}
            onChange={(e) => setOvDestination(e.target.value)}
          />
          <Input
            label="Target TAT (hours)"
            type="number"
            min={1}
            max={240}
            required
            value={ovTatHours}
            onChange={(e) => setOvTatHours(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOverrideModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={savingOverride}
              disabled={!ovOrigin.trim() || !ovDestination.trim()}
            >
              {editingOverride ? "Update Override" : "Add Override"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteOverride}
        title="Remove Route Override?"
        description={
          deleteTarget
            ? `Remove custom ${deleteTarget.tatHours}h TAT override for ${deleteTarget.origin} → ${deleteTarget.destination}?`
            : ""
        }
        confirmLabel="Remove Override"
        isLoading={deletingOverride}
      />
    </div>
  );
}

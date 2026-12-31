"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type { SettingsBundleExport } from "@/types";
import { formatDateTime, formatFileSize } from "@/lib/formatters";
import { API_BASE_URL, DATA_SOURCE, IS_LIVE_API } from "@/lib/env";
import { can } from "@/lib/permissions";
import { useStaff } from "@/features/management/context/StaffContext";
import { settingsService } from "@/services/management/settingsService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { SettingsSection } from "@/features/management/settings/components/SettingsSection";

export default function DataEnvironmentSettingsPage() {
  const staff = useStaff();
  const isAdmin = can(staff.role, "settings.data.manage");

  const [loading, setLoading] = useState(true);
  const [env, setEnv] = useState<{
    lastResetAt: string | null;
    mgmtKeyCount: number;
    traderKeyCount: number;
    seedVersion: string;
  } | null>(null);
  const [storageEstimate, setStorageEstimate] = useState<{
    usage: number;
    quota: number;
  } | null>(null);

  const [liveApiUrl, setLiveApiUrl] = useState(
    API_BASE_URL || "Not configured"
  );
  const [testingApi, setTestingApi] = useState(false);

  // Import JSON diff preview
  const [pendingBundle, setPendingBundle] =
    useState<SettingsBundleExport | null>(null);
  const [currentBundle, setCurrentBundle] =
    useState<SettingsBundleExport | null>(null);
  const [applyingImport, setApplyingImport] = useState(false);

  // Re-seed & Reset danger zone
  const [reseeding, setReseeding] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadSummary = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    try {
      const [summary, bundle] = await Promise.all([
        settingsService.getEnvironmentSummary(),
        settingsService.exportSettingsBundle(),
      ]);
      setEnv(summary);
      setCurrentBundle(bundle);

      if (
        typeof navigator !== "undefined" &&
        navigator.storage &&
        typeof navigator.storage.estimate === "function"
      ) {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === "number" && typeof est.quota === "number") {
          setStorageEstimate({ usage: est.usage, quota: est.quota });
        }
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to inspect environment."
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadSummary(), 0);
    return () => window.clearTimeout(t);
  }, [loadSummary]);

  const handleExportJson = async () => {
    try {
      const bundle = await settingsService.exportSettingsBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `suryanexa-settings-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Exported settings JSON");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed.");
    }
  };

  const handleJsonFilePick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SettingsBundleExport;
      if (!parsed || typeof parsed !== "object" || !parsed.sla) {
        throw new Error("JSON missing required 'sla' configuration.");
      }
      setPendingBundle(parsed);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Invalid settings JSON file."
      );
    }
  };

  const handleApplyImportedBundle = async () => {
    if (!pendingBundle) return;
    setApplyingImport(true);
    try {
      await settingsService.importSettingsBundle(pendingBundle);
      setPendingBundle(null);
      await loadSummary();
      toast.success("Settings JSON imported and applied");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setApplyingImport(false);
    }
  };

  const handleReseed = async () => {
    setReseeding(true);
    try {
      const res = await settingsService.reseedMissingDemoData();
      await loadSummary();
      toast.success(
        `Non-destructive re-seed complete (${res.restoredCount} missing key(s) added)`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Re-seed failed.");
    } finally {
      setReseeding(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      await settingsService.resetDemoData();
      setResetOpen(false);
      await loadSummary();
      toast.success(
        "Management demo data reset to seed state (trader accounts & drafts preserved)"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setResetting(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xs">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
        <h2 className="mt-3 font-display text-lg font-bold text-zinc-950">
          Admin Access Required
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
          Environment controls, JSON backup/restore, and demo resets are
          restricted to Admin accounts.
        </p>
      </div>
    );
  }

  if (loading || !env) return <CardSkeleton />;

  const usagePct =
    storageEstimate && storageEstimate.quota > 0
      ? Math.min(
          100,
          Math.max(1, Math.round((storageEstimate.usage / storageEstimate.quota) * 100))
        )
      : 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
          Data &amp; Environment
        </h2>
        <p className="font-sans text-xs text-zinc-500">
          Inspect mock storage isolation, export/import SLA bundles, and reset
          console demo data.
        </p>
      </div>

      {/* Environment & Backend Switch Point */}
      <SettingsSection
        id="data-env"
        title="Data Source & Backend Switch Point"
        description="All UI reads/writes flow through typed service contracts ready for REST API swap."
        icon={<Server className="h-4 w-4" />}
        rightAction={
          <Badge variant={IS_LIVE_API ? "green" : "emerald"} dot>
            {IS_LIVE_API ? "Live REST API" : "Mock (browser storage)"}
          </Badge>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5">
            <p className="font-sans text-[11px] text-zinc-500">App Version</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-zinc-950">
              v1.0.0
            </p>
          </div>
          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5">
            <p className="font-sans text-[11px] text-zinc-500">Seed Version</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-zinc-950">
              MGMT_SEED_v{env.seedVersion}
            </p>
          </div>
          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5">
            <p className="font-sans text-[11px] text-zinc-500">Last Reset</p>
            <p className="mt-0.5 font-mono text-xs font-bold text-zinc-950">
              {env.lastResetAt ? formatDateTime(env.lastResetAt) : "Never"}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs font-bold text-zinc-700">
              {IS_LIVE_API
                ? "Live REST API (Active via NEXT_PUBLIC_DATA_SOURCE=api)"
                : "Live REST API (Switch via NEXT_PUBLIC_DATA_SOURCE=api)"}
            </span>
            <Badge variant={IS_LIVE_API ? "green" : "zinc"}>
              {DATA_SOURCE.toUpperCase()}
            </Badge>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="REST Base URL"
                disabled
                value={liveApiUrl}
                onChange={(e) => setLiveApiUrl(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              isLoading={testingApi}
              onClick={() => {
                setTestingApi(true);
                window.setTimeout(() => {
                  setTestingApi(false);
                  toast.info(
                    "Not configured — running in Mock (browser storage) mode."
                  );
                }, 350);
              }}
            >
              Test Connection
            </Button>
          </div>
        </div>
      </SettingsSection>

      {/* Export & Import Settings JSON */}
      <SettingsSection
        id="data-json"
        title="Export / Import Settings Bundle (JSON)"
        description="Portable snapshot of SLA thresholds, Route TAT overrides, and display defaults."
        icon={<Database className="h-4 w-4" />}
      >
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleExportJson}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export Settings JSON
          </Button>
          <label className="btn-press inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 font-sans text-xs font-semibold text-zinc-800 hover:bg-zinc-50">
            <Upload className="h-4 w-4 text-emerald-700" />
            <span>Import Settings JSON</span>
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => void handleJsonFilePick(e.target.files?.[0])}
            />
          </label>
        </div>

        {pendingBundle && currentBundle && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
            <p className="font-display text-xs font-bold text-zinc-950">
              Import Diff Preview (Schema v{pendingBundle.schemaVersion ?? 1})
            </p>
            <div className="space-y-1 font-mono text-[11px] text-zinc-700">
              <p>
                Verify Amber/Rose: {currentBundle.sla.verificationAmberHours}h/
                {currentBundle.sla.verificationRoseHours}h →{" "}
                <strong>
                  {pendingBundle.sla.verificationAmberHours}h/
                  {pendingBundle.sla.verificationRoseHours}h
                </strong>
              </p>
              <p>
                Long Halt / GPS Lost: {currentBundle.sla.haltThresholdMinutes}m/
                {currentBundle.sla.gpsLostMinutes}m →{" "}
                <strong>
                  {pendingBundle.sla.haltThresholdMinutes}m/
                  {pendingBundle.sla.gpsLostMinutes}m
                </strong>
              </p>
              <p>
                Route Overrides: {currentBundle.routeOverrides.length} →{" "}
                <strong>{pendingBundle.routeOverrides?.length ?? 0}</strong>
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                isLoading={applyingImport}
                onClick={handleApplyImportedBundle}
              >
                Apply Imported Settings
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPendingBundle(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </SettingsSection>

      {/* Storage Usage */}
      <SettingsSection
        id="data-storage"
        title="Browser Storage & Key Isolation"
        description="Management and Trader keys remain strictly separated under versioned namespaces."
        icon={<HardDrive className="h-4 w-4" />}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5">
            <p className="font-sans text-xs text-zinc-600">
              Management Keys (<code>suryanexa_mgmt_*</code>)
            </p>
            <p className="mt-1 font-mono text-lg font-extrabold text-zinc-950">
              {env.mgmtKeyCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5">
            <p className="font-sans text-xs text-zinc-600">
              Trader Keys (<code>suryanexa_trader_*</code>)
            </p>
            <p className="mt-1 font-mono text-lg font-extrabold text-emerald-700">
              {env.traderKeyCount}
            </p>
          </div>
        </div>

        {storageEstimate && (
          <div className="space-y-1.5">
            <div className="flex justify-between font-mono text-[11px] text-zinc-600">
              <span>Origin Storage Used</span>
              <span>
                {formatFileSize(storageEstimate.usage)} /{" "}
                {formatFileSize(storageEstimate.quota)} ({usagePct}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${usagePct}%` }}
              />
            </div>
          </div>
        )}
      </SettingsSection>

      {/* DANGER ZONE */}
      <SettingsSection
        id="data-danger"
        danger
        title="Danger Zone"
        description="Re-seed missing records safely or perform a full reset of Management Console demo data."
        icon={<AlertTriangle className="h-4 w-4" />}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#ece8dc] bg-white p-4">
          <div>
            <p className="font-display text-sm font-bold text-zinc-950">
              Re-seed Missing Demo Data
            </p>
            <p className="font-sans text-xs text-zinc-500">
              Non-destructive — initializes only missing management seed keys.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={reseeding}
            onClick={handleReseed}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Re-seed Missing
          </Button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-rose-200 bg-white p-4">
          <div>
            <p className="font-display text-sm font-bold text-rose-950">
              Reset Management Data
            </p>
            <p className="font-sans text-xs text-rose-700">
              Clears management projects, sites, alerts &amp; reviews. Never
              touches trader accounts, products, or drafts.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="danger"
            onClick={() => setResetOpen(true)}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Reset Management Data
          </Button>
        </div>
      </SettingsSection>

      <ConfirmModal
        isOpen={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleConfirmReset}
        title="Reset Management Data?"
        description="This action cannot be undone and restores management stores to initial defaults."
        confirmLabel="Reset Management Data"
        typedPhrase="RESET"
        typedPhraseLabel='Type "RESET" to confirm'
        isLoading={resetting}
      >
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs space-y-1.5">
          <p className="font-semibold text-rose-900">
            Cleared: management projects, sites, alerts, reviews, trips,
            discrepancies, and audit log.
          </p>
          <p className="font-semibold text-emerald-800">
            Never touched: trader accounts, products, drafts, and IndexedDB media.
          </p>
        </div>
      </ConfirmModal>
    </div>
  );
}

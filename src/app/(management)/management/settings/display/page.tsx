"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Monitor } from "lucide-react";
import { toast } from "sonner";
import type { DefaultLandingRoute, UserDisplayPrefs } from "@/types";
import {
  DEFAULT_DISPLAY_PREFS,
  settingsService,
} from "@/services/management/settingsService";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { useSettingsDirtyGuard } from "@/features/management/settings/components/SettingsDirtyContext";
import { SettingsSection } from "@/features/management/settings/components/SettingsSection";
import { UnsavedChangesBar } from "@/features/management/settings/components/UnsavedChangesBar";
import { useDirtyForm } from "@/features/management/settings/hooks/useDirtyForm";

export default function DisplayPrefsSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const form = useDirtyForm<UserDisplayPrefs & Record<string, unknown>>({
    initialValues: DEFAULT_DISPLAY_PREFS as UserDisplayPrefs &
      Record<string, unknown>,
    labels: {
      defaultLandingPage: "Default Landing Page",
      tableDensity: "Table Density",
      clockFormat: "Clock Format",
      dateFormat: "Date Format",
      reducedMotion: "Motion Override",
    },
  });

  useSettingsDirtyGuard(form.dirty);

  const loadPrefs = useCallback(async () => {
    try {
      const prefs = await settingsService.getPrefs();
      form.resetTo(
        prefs.display as UserDisplayPrefs & Record<string, unknown>
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load display prefs."
      );
    } finally {
      setLoading(false);
    }
  }, [form.resetTo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setTimeout(() => void loadPrefs(), 0);
    return () => window.clearTimeout(t);
  }, [loadPrefs]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await settingsService.updatePrefs({
        display: form.values,
      });
      form.commit(saved.display as UserDisplayPrefs & Record<string, unknown>);
      toast.success("Display preferences applied");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <CardSkeleton />;

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
          Display &amp; Workspace Preferences
        </h2>
        <p className="font-sans text-xs text-zinc-500">
          Personalize density, clock/date formatting (always Asia/Kolkata), and
          motion sensitivity.
        </p>
      </div>

      <SettingsSection
        id="display-workspace"
        title="Layout, Density & Time Formatting"
        description="Applied immediately to your console session."
        icon={<Monitor className="h-4 w-4" />}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Default Landing Page (after login)"
            value={form.values.defaultLandingPage}
            onChange={(v) =>
              form.setField("defaultLandingPage", v as DefaultLandingRoute)
            }
            options={[
              { value: "/management/dashboard", label: "Operations Dashboard" },
              { value: "/management/analytics", label: "Operations Analytics" },
              {
                value: "/management/verification",
                label: "Verification Queue",
              },
              { value: "/management/consignments", label: "Consignments" },
              { value: "/management/tracking", label: "Live Fleet Tracking" },
              { value: "/management/surveys", label: "Surveys & Review" },
              { value: "/management/agents", label: "Field Agents" },
              { value: "/management/driver", label: "Truck Drivers" },
              { value: "/management/clusters", label: "Location Clusters" },
            ]}
          />

          <Select
            label="Table & Card Density"
            value={form.values.tableDensity}
            onChange={(v) =>
              form.setField(
                "tableDensity",
                v as UserDisplayPrefs["tableDensity"]
              )
            }
            options={[
              { value: "comfortable", label: "Comfortable (Default)" },
              { value: "compact", label: "Compact (High-density tables)" },
            ]}
          />

          <Select
            label="Clock Format (Asia/Kolkata)"
            value={form.values.clockFormat}
            onChange={(v) =>
              form.setField("clockFormat", v as UserDisplayPrefs["clockFormat"])
            }
            options={[
              { value: "12h", label: "12-hour (3:15 PM IST)" },
              { value: "24h", label: "24-hour (15:15 IST)" },
            ]}
          />

          <Select
            label="Date Format"
            value={form.values.dateFormat}
            onChange={(v) =>
              form.setField("dateFormat", v as UserDisplayPrefs["dateFormat"])
            }
            options={[
              { value: "DD MMM YYYY", label: "13 Dec 2026" },
              { value: "YYYY-MM-DD", label: "2026-12-13 (ISO)" },
              { value: "DD/MM/YYYY", label: "13/12/2026" },
            ]}
          />

          <Select
            label="Reduced Motion"
            value={form.values.reducedMotion}
            onChange={(v) =>
              form.setField(
                "reducedMotion",
                v as UserDisplayPrefs["reducedMotion"]
              )
            }
            options={[
              { value: "system", label: "Follow OS / System preference" },
              { value: "always", label: "Always reduce animations" },
            ]}
          />
        </div>
      </SettingsSection>

      <UnsavedChangesBar
        dirty={form.dirty}
        diffs={form.diffs}
        saving={saving}
        onDiscard={form.discard}
        onSave={handleSave}
        saveLabel="Save Display Prefs"
      />
    </div>
  );
}

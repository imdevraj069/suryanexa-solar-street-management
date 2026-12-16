"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, Clock, Mail, MessageSquare, Smartphone } from "lucide-react";
import { toast } from "sonner";
import type {
  AlertTypeKey,
  NotificationChannel,
  UserNotificationPrefs,
} from "@/types";
import {
  createDefaultNotificationPrefs,
  settingsService,
} from "@/services/management/settingsService";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Toggle } from "@/components/ui/Toggle";
import { useSettingsDirtyGuard } from "@/features/management/settings/components/SettingsDirtyContext";
import { SettingsSection } from "@/features/management/settings/components/SettingsSection";
import { UnsavedChangesBar } from "@/features/management/settings/components/UnsavedChangesBar";
import { useDirtyForm } from "@/features/management/settings/hooks/useDirtyForm";

const ALERT_TYPE_META: Array<{
  key: AlertTypeKey;
  label: string;
  desc: string;
}> = [
  { key: "LONG_HALT", label: "Long Halt", desc: "Stationary truck past threshold" },
  { key: "ROUTE_DEVIATION", label: "Route Deviation", desc: "Vehicle off planned corridor" },
  { key: "GPS_LOST", label: "GPS Telemetry Lost", desc: "No ping heartbeat received" },
  { key: "DELAY_TAT", label: "TAT / ETA Delay", desc: "Trip ETA breached" },
  { key: "EWAY_EXPIRING", label: "E-Way Bill Expiring", desc: "Validity within warning window" },
  { key: "OVERDUE_VERIFICATION", label: "Overdue Verification", desc: "Queue age past Rose SLA" },
  { key: "DISCREPANCY", label: "Discrepancy Raised", desc: "Shortage/damage at unloading" },
];

const CHANNELS: Array<{
  key: NotificationChannel;
  label: string;
  simulated?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "inApp", label: "In-app", icon: Bell },
  { key: "email", label: "Email", simulated: true, icon: Mail },
  { key: "sms", label: "SMS", simulated: true, icon: Smartphone },
  { key: "whatsapp", label: "WhatsApp", simulated: true, icon: MessageSquare },
];

export default function NotificationPrefsSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const form = useDirtyForm<UserNotificationPrefs & Record<string, unknown>>({
    initialValues: createDefaultNotificationPrefs() as UserNotificationPrefs &
      Record<string, unknown>,
    labels: {
      channels: "Alert Channel Matrix",
      minSeverity: "Minimum Severity",
      quietHoursEnabled: "Quiet Hours",
      quietStartIst: "Quiet Start (IST)",
      quietEndIst: "Quiet End (IST)",
      dailyDigestEnabled: "Daily Digest",
    },
  });

  useSettingsDirtyGuard(form.dirty);

  const loadPrefs = useCallback(async () => {
    try {
      const prefs = await settingsService.getPrefs();
      form.resetTo(
        prefs.notifications as UserNotificationPrefs & Record<string, unknown>
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load notification prefs."
      );
    } finally {
      setLoading(false);
    }
  }, [form.resetTo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setTimeout(() => void loadPrefs(), 0);
    return () => window.clearTimeout(t);
  }, [loadPrefs]);

  const toggleChannel = (type: AlertTypeKey, channel: NotificationChannel) => {
    const currentChannels = form.values.channels;
    const nextChannels = {
      ...currentChannels,
      [type]: {
        ...currentChannels[type],
        [channel]: !currentChannels[type][channel],
      },
    };
    form.setField("channels", nextChannels);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await settingsService.updatePrefs({
        notifications: form.values,
      });
      form.commit(
        saved.notifications as UserNotificationPrefs & Record<string, unknown>
      );
      toast.success("Personal notification preferences saved");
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
          Personal Notification Preferences
        </h2>
        <p className="font-sans text-xs text-zinc-500">
          In-app preferences filter your header bell feed immediately. Email,
          SMS, and WhatsApp channels are simulated until backend integration.
        </p>
      </div>

      <SettingsSection
        id="notif-matrix"
        title="Alert Channels Matrix"
        description="Choose which alert types appear in your console bell and simulated external channels."
        icon={<Bell className="h-4 w-4" />}
      >
        <div className="overflow-x-auto rounded-2xl border border-[#ece8dc]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
              <tr>
                <th className="px-4 py-3 font-bold uppercase text-[11px]">
                  Alert Type
                </th>
                {CHANNELS.map((ch) => {
                  const Icon = ch.icon;
                  return (
                    <th key={ch.key} className="px-3 py-3 text-center">
                      <div className="inline-flex flex-col items-center gap-0.5">
                        <span className="inline-flex items-center gap-1 font-bold uppercase text-[11px]">
                          <Icon className="h-3.5 w-3.5" />
                          {ch.label}
                        </span>
                        {ch.simulated && (
                          <span className="font-mono text-[9px] font-normal text-amber-700">
                            Simulated
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {ALERT_TYPE_META.map((row) => (
                <tr key={row.key} className="hover:bg-zinc-50/70">
                  <td className="px-4 py-3">
                    <p className="font-display font-bold text-zinc-950">
                      {row.label}
                    </p>
                    <p className="text-[11px] text-zinc-500">{row.desc}</p>
                  </td>
                  {CHANNELS.map((ch) => {
                    const checked = form.values.channels[row.key]?.[ch.key] ?? false;
                    return (
                      <td key={ch.key} className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleChannel(row.key, ch.key)}
                          aria-label={`${row.label} via ${ch.label}`}
                          className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="font-sans text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2">
          Email, SMS, and WhatsApp toggles are stored in your profile and marked{" "}
          <strong>Simulated until backend is connected</strong>.
        </p>
      </SettingsSection>

      <SettingsSection
        id="notif-schedule"
        title="Severity Threshold & Quiet Hours (IST)"
        description="Filter lower-priority alerts and silence non-critical pings outside shift hours."
        icon={<Clock className="h-4 w-4" />}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Minimum In-App Severity"
            value={form.values.minSeverity}
            onChange={(v) =>
              form.setField(
                "minSeverity",
                v as UserNotificationPrefs["minSeverity"]
              )
            }
            options={[
              { value: "LOW", label: "All Severities (Low & above)" },
              { value: "MEDIUM", label: "Medium & above" },
              { value: "HIGH", label: "High & Critical only" },
              { value: "CRITICAL", label: "Critical only" },
            ]}
          />
          <div className="flex items-end pb-1">
            <Toggle
              checked={form.values.dailyDigestEnabled}
              onChange={(v) => form.setField("dailyDigestEnabled", v)}
              label="Daily 8:00 AM IST Operations Digest"
              description="Simulated summary email of pending queue & open claims."
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Toggle
              checked={form.values.quietHoursEnabled}
              onChange={(v) => form.setField("quietHoursEnabled", v)}
              label="Enable Quiet Hours (Asia/Kolkata)"
            />
            <Badge variant="slate" className="font-mono text-[10px]">
              IST (UTC+5:30)
            </Badge>
          </div>
          {form.values.quietHoursEnabled && (
            <div className="grid grid-cols-2 gap-3 max-w-sm">
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-zinc-700">Start (IST)</span>
                <input
                  type="time"
                  value={form.values.quietStartIst}
                  onChange={(e) =>
                    form.setField("quietStartIst", e.target.value)
                  }
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 font-mono text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-zinc-700">End (IST)</span>
                <input
                  type="time"
                  value={form.values.quietEndIst}
                  onChange={(e) => form.setField("quietEndIst", e.target.value)}
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 font-mono text-xs"
                />
              </label>
            </div>
          )}
        </div>
      </SettingsSection>

      <UnsavedChangesBar
        dirty={form.dirty}
        diffs={form.diffs}
        saving={saving}
        onDiscard={form.discard}
        onSave={handleSave}
        saveLabel="Save Notification Prefs"
      />
    </div>
  );
}

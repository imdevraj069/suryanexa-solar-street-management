"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Laptop, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import type { MockStaffSessionRecord, SecurityPolicyConfig } from "@/types";
import { formatElapsedAge } from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { useNow } from "@/hooks/useNow";
import { useStaff } from "@/features/management/context/StaffContext";
import { staffAuthService } from "@/services/management/staffAuthService";
import {
  DEFAULT_SECURITY_POLICY,
  settingsService,
} from "@/services/management/settingsService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Toggle } from "@/components/ui/Toggle";
import { FieldWithUnit } from "@/features/management/settings/components/FieldWithUnit";
import {
  PermissionLockBadge,
  ReadOnlyField,
} from "@/features/management/settings/components/PermissionLockBadge";
import { SettingsSection } from "@/features/management/settings/components/SettingsSection";
import { cn } from "@/lib/cn";

function getStrength(pwd: string): { label: string; score: number; color: string } {
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[A-Z]/.test(pwd)) score += 1;
  if (/[0-9]/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd)) score += 1;
  if (score <= 1) return { label: "Weak", score, color: "bg-rose-500" };
  if (score <= 2) return { label: "Fair", score, color: "bg-amber-500" };
  return { label: "Strong", score, color: "bg-emerald-600" };
}

export default function SecuritySettingsPage() {
  const staff = useStaff();
  const router = useRouter();
  const isAdmin = can(staff.role, "settings.security.manage");
  const nowMs = useNow(30000);

  const [loading, setLoading] = useState(true);
  const [policy, setPolicy] = useState<SecurityPolicyConfig>(
    DEFAULT_SECURITY_POLICY
  );
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [sessions, setSessions] = useState<MockStaffSessionRecord[]>([]);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Own password change
  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [pol, sessList] = await Promise.all([
        settingsService.getSecurityPolicy(),
        settingsService.listMockActiveSessions(),
      ]);
      setPolicy(pol);
      setSessions(sessList);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load security settings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const strength = useMemo(() => getStrength(newPwd), [newPwd]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd !== confirmPwd) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    setChangingPwd(true);
    try {
      await settingsService.changeOwnPassword(curPwd, newPwd);
      setCurPwd("");
      setNewPwd("");
      setConfirmPwd("");
      toast.success("Password updated successfully");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Password change failed."
      );
    } finally {
      setChangingPwd(false);
    }
  };

  const handleSavePolicy = async () => {
    if (!isAdmin) return;
    setSavingPolicy(true);
    try {
      const updated = await settingsService.updateSecurityPolicy({
        sessionTimeoutMinutes: policy.sessionTimeoutMinutes,
        requireStrongPasswords: policy.requireStrongPasswords,
      });
      setPolicy(updated);
      toast.success("Organization security policy updated");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update policy."
      );
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setRevoking(true);
    try {
      const next = await settingsService.signOutOtherSessions();
      setSessions(next);
      setRevokeOpen(false);
      toast.success("Signed out all other active sessions");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    } finally {
      setRevoking(false);
    }
  };

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await staffAuthService.logout();
      toast.success("Signed out from Management Console");
      router.replace("/management/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out");
    } finally {
      setLoggingOut(false);
    }
  };

  if (loading) return <CardSkeleton />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
          Security &amp; Active Sessions
        </h2>
        <p className="font-sans text-xs text-zinc-500">
          Demo security controls — real token revocation and password hashing
          run on the backend API in production.
        </p>
      </div>

      {/* Own Password Change */}
      <SettingsSection
        id="sec-password"
        title="Change Your Password"
        description={`Signed in as ${staff.name} (${staff.sangamId}).`}
        icon={<KeyRound className="h-4 w-4" />}
      >
        <form onSubmit={handlePasswordSubmit} className="max-w-md space-y-3.5">
          <Input
            label="Current Password"
            type="password"
            required
            value={curPwd}
            onChange={(e) => setCurPwd(e.target.value)}
          />
          <div className="space-y-1.5">
            <Input
              label="New Password"
              type="password"
              required
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
            />
            {newPwd && (
              <div className="space-y-1">
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={cn(
                        "h-1.5 rounded-full",
                        strength.score >= step ? strength.color : "bg-zinc-200"
                      )}
                    />
                  ))}
                </div>
                <p className="font-sans text-[11px] text-zinc-500">
                  Strength: <strong>{strength.label}</strong>
                </p>
              </div>
            )}
          </div>
          <Input
            label="Confirm New Password"
            type="password"
            required
            value={confirmPwd}
            onChange={(e) => setConfirmPwd(e.target.value)}
            error={
              confirmPwd && confirmPwd !== newPwd
                ? "Passwords do not match"
                : undefined
            }
          />
          <Button
            type="submit"
            size="sm"
            isLoading={changingPwd}
            disabled={!curPwd || !newPwd || newPwd !== confirmPwd}
          >
            Update Password
          </Button>
        </form>
      </SettingsSection>

      {/* Admin Security Policy */}
      <SettingsSection
        id="sec-policy"
        title="Organization Session & Password Policy"
        description="Idle staff sessions are signed out automatically after the configured timeout."
        icon={<ShieldCheck className="h-4 w-4" />}
        rightAction={!isAdmin ? <PermissionLockBadge /> : undefined}
      >
        <ReadOnlyField locked={!isAdmin}>
          <div className="space-y-4">
            <div className="max-w-sm">
              <FieldWithUnit
                label="Idle Session Timeout"
                value={policy.sessionTimeoutMinutes}
                defaultValue={DEFAULT_SECURITY_POLICY.sessionTimeoutMinutes}
                unit="mins"
                min={5}
                max={480}
                step={5}
                helperText="Client idle timer automatically signs out inactive staff sessions."
                disabled={!isAdmin}
                onChange={(val) =>
                  setPolicy((p) => ({ ...p, sessionTimeoutMinutes: val }))
                }
              />
            </div>

            <Toggle
              checked={policy.requireStrongPasswords}
              onChange={(v) =>
                isAdmin &&
                setPolicy((p) => ({ ...p, requireStrongPasswords: v }))
              }
              disabled={!isAdmin}
              label="Require strong passwords (8+ chars, uppercase + digit)"
            />

            {isAdmin && (
              <div>
                <Button
                  type="button"
                  size="sm"
                  isLoading={savingPolicy}
                  onClick={handleSavePolicy}
                >
                  Save Security Policy
                </Button>
              </div>
            )}
          </div>
        </ReadOnlyField>
      </SettingsSection>

      {/* Mock Active Sessions */}
      <SettingsSection
        id="sec-sessions"
        title="Active Sessions (Demo)"
        description="Simulated session inventory for your Surya Sangam account."
        icon={<Laptop className="h-4 w-4" />}
        rightAction={
          sessions.some((s) => !s.isCurrent) ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRevokeOpen(true)}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign out other sessions
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-2.5">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-zinc-950">
                    {s.deviceLabel}
                  </span>
                  {s.isCurrent && <Badge variant="green">Current</Badge>}
                </div>
                <p className="mt-0.5 text-zinc-500">
                  {s.location} · Last active{" "}
                  {nowMs ? formatElapsedAge(s.lastActiveAt, nowMs) : "just now"}
                </p>
              </div>
            </div>
          ))}
        </div>
      </SettingsSection>

      {/* Unobtrusive Session Sign-out Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-4 text-xs text-zinc-400">
        <span>
          Signed in as{" "}
          <span className="font-medium text-zinc-500">{staff.name}</span>{" "}
          <span className="font-mono text-[11px]">({staff.sangamId})</span>
        </span>
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-sans text-xs font-medium text-zinc-400 transition-colors hover:bg-zinc-200/50 hover:text-zinc-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </div>

      <ConfirmModal
        isOpen={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        onConfirm={handleRevokeOthers}
        title="Sign out other sessions?"
        description="Revokes all simulated secondary device sessions while keeping your current session signed in."
        confirmLabel="Sign Out Others"
        variant="danger"
        isLoading={revoking}
      />

      <ConfirmModal
        isOpen={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={handleConfirmLogout}
        title="Sign out of Management Console?"
        description="You will need your Surya Sangam ID and password to sign back in."
        confirmLabel="Sign out"
        variant="primary"
        isLoading={loggingOut}
      />
    </div>
  );
}

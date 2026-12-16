"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  KeyRound,
  MoreVertical,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import type { StaffRole, StaffUser } from "@/types";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { formatElapsedAge, formatIndianPhone } from "@/lib/formatters";
import {
  can,
  MANAGEMENT_PERMISSION_MATRIX,
  STAFF_ROLE_META,
} from "@/lib/permissions";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useNow } from "@/hooks/useNow";
import { useStaff } from "@/features/management/context/StaffContext";
import { settingsService } from "@/services/management/settingsService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { SettingsSection } from "@/features/management/settings/components/SettingsSection";
import { cn } from "@/lib/cn";

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").slice(-10))
    .refine((v) => /^[6-9]\d{9}$/.test(v), {
      message: "Enter a valid 10-digit +91 mobile number starting 6–9",
    }),
  designation: z.string().trim().min(2, "Designation is required"),
  role: z.enum(["admin", "poc", "viewer"]),
});

type InviteFormInput = z.input<typeof inviteSchema>;
type InviteFormOutput = z.output<typeof inviteSchema>;

const ROLE_FILTER_OPTIONS = [
  { value: "ALL", label: "All Roles" },
  { value: "admin", label: "Admin" },
  { value: "poc", label: "POC Verifier" },
  { value: "viewer", label: "Viewer" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "ALL", label: "All Statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "DISABLED", label: "Disabled" },
];

const ALL_ROLES: StaffRole[] = ["admin", "poc", "viewer"];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default function StaffSettingsPage() {
  const staff = useStaff();
  const isAdmin = can(staff.role, "settings.staff.manage");
  const nowMs = useNow(30000);

  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [roleFilter, setRoleFilter] = useState<"ALL" | StaffRole>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "DISABLED">(
    "ALL"
  );

  // Trigger-anchored action menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  // Invite modal + one-time credential reveal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [revealedCreds, setRevealedCreds] = useState<{
    title: string;
    sangamId: string;
    name: string;
    tempPassword: string;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  // Role change modal + permission diff confirm
  const [roleTarget, setRoleTarget] = useState<StaffUser | null>(null);
  const [nextRole, setNextRole] = useState<StaffRole>("poc");
  const [changingRole, setChangingRole] = useState(false);

  // Disable/Enable confirm modal
  const [statusTarget, setStatusTarget] = useState<StaffUser | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Reset password confirm modal
  const [resetPwdTarget, setResetPwdTarget] = useState<StaffUser | null>(null);
  const [resettingPwd, setResettingPwd] = useState(false);

  const {
    register,
    handleSubmit,
    reset: resetInviteForm,
    watch: watchInvite,
    setValue: setInviteValue,
    formState: { errors: inviteErrors, isValid: inviteValid },
  } = useForm<InviteFormInput, unknown, InviteFormOutput>({
    resolver: zodResolver(inviteSchema),
    mode: "onChange",
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      designation: "Field Verification POC",
      role: "poc",
    },
  });

  const loadUsers = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    try {
      const list = await settingsService.listStaffUsers();
      setUsers(list);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load staff accounts."
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadUsers(), 0);
    return () => window.clearTimeout(t);
  }, [loadUsers]);

  useEffect(() => {
    if (!openMenuId) return;
    const onDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenuId]);

  const activeAdminCount = useMemo(
    () => users.filter((u) => u.role === "admin" && u.active).length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.active) return false;
      if (statusFilter === "DISABLED" && u.active) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.sangamId.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.designation.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, statusFilter, debouncedSearch]);

  const roleDiffPreview = useMemo(() => {
    if (!roleTarget || nextRole === roleTarget.role) {
      return { gained: [] as string[], lost: [] as string[] };
    }
    const gained: string[] = [];
    const lost: string[] = [];
    for (const perm of MANAGEMENT_PERMISSION_MATRIX) {
      const had = can(roleTarget.role, perm.action);
      const willHave = can(nextRole, perm.action);
      if (!had && willHave) gained.push(perm.label);
      if (had && !willHave) lost.push(perm.label);
    }
    return { gained, lost };
  }, [roleTarget, nextRole]);

  const onInviteSubmit = async (data: InviteFormOutput) => {
    setInviting(true);
    try {
      const res = await settingsService.inviteStaff(data);
      setUsers((prev) => [...prev, res.user]);
      setInviteOpen(false);
      resetInviteForm();
      setRevealedCreds({
        title: "Staff Account Provisioned",
        sangamId: res.user.sangamId,
        name: res.user.name,
        tempPassword: res.tempPassword,
      });
      toast.success(`Invited ${res.user.name} (${res.user.sangamId})`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to invite staff user."
      );
    } finally {
      setInviting(false);
    }
  };

  const handleConfirmRoleChange = async () => {
    if (!roleTarget || nextRole === roleTarget.role) return;
    setChangingRole(true);
    try {
      const updated = await settingsService.updateStaffRole(
        roleTarget.id,
        nextRole
      );
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setRoleTarget(null);
      toast.success(
        `${updated.name} role changed to ${STAFF_ROLE_META[nextRole].shortLabel}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Role change failed.");
    } finally {
      setChangingRole(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget) return;
    setTogglingStatus(true);
    try {
      const updated = await settingsService.toggleStaffActive(statusTarget.id);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setStatusTarget(null);
      toast.success(
        `${updated.name} ${updated.active ? "re-enabled" : "disabled"}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status update failed.");
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    if (!resetPwdTarget) return;
    setResettingPwd(true);
    try {
      const res = await settingsService.resetStaffPassword(resetPwdTarget.id);
      setResetPwdTarget(null);
      setRevealedCreds({
        title: "Temporary Password Reset",
        sangamId: res.user.sangamId,
        name: res.user.name,
        tempPassword: res.tempPassword,
      });
      toast.success(`Temporary password issued for ${res.user.name}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Password reset failed."
      );
    } finally {
      setResettingPwd(false);
    }
  };

  const handleCopyCreds = async () => {
    if (!revealedCreds) return;
    const text = `Surya Sangam ID: ${revealedCreds.sangamId}\nTemporary Password: ${revealedCreds.tempPassword}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCred(true);
      toast.success("Credentials copied to clipboard");
      window.setTimeout(() => setCopiedCred(false), 2000);
    } catch {
      toast.error("Copy failed — select and copy manually.");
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
          Staff provisioning, role assignments, and account status controls are
          restricted to Admin accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
            Staff &amp; Role Governance
          </h2>
          <p className="font-sans text-xs text-zinc-500">
            Invite Surya Sangam officers, adjust RBAC roles safely, and inspect
            live permission rules.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => setInviteOpen(true)}
          leftIcon={<UserPlus className="h-3.5 w-3.5" />}
        >
          Invite Staff
        </Button>
      </div>

      {/* Toolbar */}
      <SearchSortBar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, Surya Sangam ID, or email..."
      >
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <Select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(v) => setRoleFilter(v as "ALL" | StaffRole)}
            options={ROLE_FILTER_OPTIONS}
            containerClassName="w-full sm:w-40"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[11rem]"
          />
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as "ALL" | "ACTIVE" | "DISABLED")}
            options={STATUS_FILTER_OPTIONS}
            containerClassName="w-full sm:w-40"
            triggerClassName="h-10 rounded-full bg-white shadow-2xs"
            menuClassName="min-w-[11rem]"
          />
        </div>
      </SearchSortBar>

      {/* Staff Directory */}
      {loading ? (
        <CardSkeleton />
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-zinc-400" />
          <p className="mt-2 font-display text-sm font-bold text-zinc-900">
            No staff accounts match your filters
          </p>
        </div>
      ) : (
        <div ref={menuContainerRef} className="space-y-3">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-visible rounded-2xl border border-[#ece8dc] bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
                <tr>
                  <th className="px-4 py-3 font-bold uppercase text-[11px]">
                    Staff Member
                  </th>
                  <th className="px-3 py-3 font-bold uppercase text-[11px]">
                    Role
                  </th>
                  <th className="px-3 py-3 font-bold uppercase text-[11px]">
                    Contact
                  </th>
                  <th className="px-3 py-3 font-bold uppercase text-[11px]">
                    Status &amp; Active
                  </th>
                  <th className="px-4 py-3 font-bold uppercase text-[11px] text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === staff.id;
                  const isLastAdmin =
                    u.role === "admin" && u.active && activeAdminCount <= 1;
                  const lockReason = isSelf
                    ? "You cannot demote or disable your own active account."
                    : isLastAdmin
                    ? "Cannot demote or disable the last active Admin."
                    : undefined;
                  const roleMeta = STAFF_ROLE_META[u.role];
                  const menuOpen = openMenuId === u.id;

                  return (
                    <tr key={u.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#16232e] font-display text-xs font-bold text-white">
                            {getInitials(u.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-xs font-bold text-zinc-950">
                                {u.name}
                              </span>
                              {isSelf && (
                                <Badge variant="slate" className="text-[10px]">
                                  You
                                </Badge>
                              )}
                            </div>
                            <p className="font-mono text-[11px] font-semibold text-emerald-700">
                              {u.sangamId}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <Badge variant={roleMeta.badgeVariant}>
                          {u.role === "poc" ? "POC Verifier" : roleMeta.shortLabel}
                        </Badge>
                        <p className="mt-1 text-[11px] text-zinc-500 max-w-[180px] truncate">
                          {u.designation}
                        </p>
                      </td>

                      <td className="px-3 py-3.5">
                        <p className="font-sans text-xs text-zinc-800">
                          {u.email}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          {formatIndianPhone(u.phone)}
                        </p>
                      </td>

                      <td className="px-3 py-3.5">
                        <Badge variant={u.active ? "green" : "red"} dot>
                          {u.active ? "Active" : "Disabled"}
                        </Badge>
                        <p className="mt-1 font-mono text-[10px] text-zinc-500">
                          {u.lastLoginAt && nowMs
                            ? `Active ${formatElapsedAge(u.lastLoginAt, nowMs)}`
                            : "Never signed in"}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="relative inline-block">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((prev) =>
                                prev === u.id ? null : u.id
                              )
                            }
                            aria-label={`Actions for ${u.name}`}
                            aria-expanded={menuOpen}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>

                          <AnimatePresence>
                            {menuOpen && (
                              <motion.div
                                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{
                                  opacity: 0,
                                  y: -4,
                                  scale: 0.97,
                                  transition: {
                                    duration: MOTION_DURATION.dropdownOut,
                                    ease: EASE_OUT,
                                  },
                                }}
                                transition={{
                                  duration: MOTION_DURATION.dropdownIn,
                                  ease: EASE_OUT,
                                }}
                                className="absolute right-0 top-full z-50 mt-1.5 w-52 overflow-hidden rounded-2xl border border-[#e5e1d4] bg-[#FAF8F3] p-1.5 text-left shadow-xl"
                              >
                                <button
                                  type="button"
                                  disabled={Boolean(lockReason)}
                                  title={lockReason}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setRoleTarget(u);
                                    setNextRole(u.role);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 font-sans text-xs font-semibold text-zinc-800 hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                                  <span>Change Role</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setResetPwdTarget(u);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 font-sans text-xs font-semibold text-zinc-800 hover:bg-white cursor-pointer"
                                >
                                  <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                                  <span>Reset Password</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(lockReason)}
                                  title={lockReason}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setStatusTarget(u);
                                  }}
                                  className={cn(
                                    "flex w-full items-center gap-2 rounded-xl px-3 py-2 font-sans text-xs font-semibold hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer",
                                    u.active ? "text-rose-600" : "text-emerald-700"
                                  )}
                                >
                                  {u.active ? (
                                    <UserX className="h-3.5 w-3.5" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {u.active ? "Disable Account" : "Enable Account"}
                                  </span>
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {filteredUsers.map((u) => {
              const isSelf = u.id === staff.id;
              const isLastAdmin =
                u.role === "admin" && u.active && activeAdminCount <= 1;
              const lockReason = isSelf
                ? "Cannot modify your own active account."
                : isLastAdmin
                ? "Cannot modify the last active Admin."
                : undefined;
              const roleMeta = STAFF_ROLE_META[u.role];

              return (
                <article
                  key={u.id}
                  className="rounded-2xl border border-[#ece8dc] bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#16232e] font-display text-xs font-bold text-white">
                        {getInitials(u.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-zinc-950">
                          {u.name} {isSelf ? "(You)" : ""}
                        </p>
                        <p className="font-mono text-[11px] font-semibold text-emerald-700">
                          {u.sangamId}
                        </p>
                      </div>
                    </div>
                    <Badge variant={u.active ? "green" : "red"} dot>
                      {u.active ? "Active" : "Disabled"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant={roleMeta.badgeVariant}>
                      {u.role === "poc" ? "POC Verifier" : roleMeta.shortLabel}
                    </Badge>
                    <span className="text-zinc-500">{u.email}</span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={Boolean(lockReason)}
                      onClick={() => {
                        setRoleTarget(u);
                        setNextRole(u.role);
                      }}
                    >
                      Change Role
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setResetPwdTarget(u)}
                    >
                      Reset Pwd
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={u.active ? "danger" : "primary"}
                      disabled={Boolean(lockReason)}
                      onClick={() => setStatusTarget(u)}
                    >
                      {u.active ? "Disable" : "Enable"}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Role Permissions Matrix (generated from can()) */}
      <SettingsSection
        id="role-permissions"
        title="Role Permissions Matrix"
        description="Generated directly from the authoritative can() RBAC policy."
        icon={<ShieldCheck className="h-4 w-4" />}
      >
        <div className="overflow-x-auto rounded-2xl border border-[#ece8dc]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#ece8dc] bg-[#FAF8F3] text-zinc-600">
              <tr>
                <th className="px-4 py-2.5 font-bold uppercase text-[11px]">
                  Capability
                </th>
                {ALL_ROLES.map((r) => (
                  <th
                    key={r}
                    className="px-3 py-2.5 text-center font-bold uppercase text-[11px]"
                  >
                    {r === "poc" ? "POC Verifier" : STAFF_ROLE_META[r].shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {MANAGEMENT_PERMISSION_MATRIX.map((entry) => (
                <tr key={entry.action} className="hover:bg-zinc-50/70">
                  <td className="px-4 py-2.5">
                    <p className="font-sans font-semibold text-zinc-900">
                      {entry.label}
                    </p>
                    <p className="font-mono text-[10px] text-zinc-400">
                      {entry.action}
                    </p>
                  </td>
                  {ALL_ROLES.map((r) => {
                    const allowed = can(r, entry.action);
                    return (
                      <td key={r} className="px-3 py-2.5 text-center">
                        {allowed ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-zinc-300">
                            —
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SettingsSection>

      {/* Invite Staff Modal */}
      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Surya Sangam Staff"
        description="Auto-generates an employee ID (SS-ADM/POC/VWR-nnn) and one-time temporary password."
        size="md"
      >
        <form onSubmit={handleSubmit(onInviteSubmit)} className="space-y-4">
          <Input
            label="Full Name"
            required
            placeholder="e.g. Meenakshi Dubey"
            error={inviteErrors.name?.message}
            {...register("name")}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Work Email"
              type="email"
              required
              placeholder="meenakshi@suryanexa.com"
              error={inviteErrors.email?.message}
              {...register("email")}
            />
            <Input
              label="Mobile (+91)"
              required
              placeholder="9876543210"
              error={inviteErrors.phone?.message}
              {...register("phone")}
            />
          </div>
          <Input
            label="Designation"
            required
            placeholder="e.g. Regional Verification POC"
            error={inviteErrors.designation?.message}
            {...register("designation")}
          />

          <div className="space-y-1.5">
            <span className="block font-sans text-xs sm:text-[13px] font-semibold text-zinc-800">
              Assigned Role
            </span>
            <div className="space-y-2">
              {ALL_ROLES.map((r) => {
                const selected = watchInvite("role") === r;
                const meta = STAFF_ROLE_META[r];
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      setInviteValue("role", r, { shouldValidate: true })
                    }
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer",
                      selected
                        ? "border-emerald-600 bg-emerald-50/60"
                        : "border-zinc-200 bg-[#FAF8F3] hover:bg-zinc-50"
                    )}
                  >
                    <Badge variant={meta.badgeVariant} className="mt-0.5 shrink-0">
                      {r === "poc" ? "POC Verifier" : meta.shortLabel}
                    </Badge>
                    <p className="font-sans text-xs text-zinc-600 leading-snug">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setInviteOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={inviting}
              disabled={!inviteValid}
            >
              Create &amp; Generate Password
            </Button>
          </div>
        </form>
      </Modal>

      {/* One-time Password Reveal Modal */}
      <Modal
        isOpen={Boolean(revealedCreds)}
        onClose={() => setRevealedCreds(null)}
        title={revealedCreds?.title || "Credentials"}
        description="Copy these credentials now. This temporary password is shown only once."
        size="sm"
      >
        {revealedCreds && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
              <p className="font-sans text-xs text-zinc-600">
                Staff Member:{" "}
                <strong className="text-zinc-950">{revealedCreds.name}</strong>
              </p>
              <p className="font-mono text-xs text-zinc-800">
                Sangam ID:{" "}
                <strong className="text-emerald-800">
                  {revealedCreds.sangamId}
                </strong>
              </p>
              <p className="font-mono text-xs text-zinc-800">
                Temp Password:{" "}
                <strong className="text-zinc-950">
                  {revealedCreds.tempPassword}
                </strong>
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleCopyCreds}
                leftIcon={
                  copiedCred ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
              >
                {copiedCred ? "Copied" : "Copy Credentials"}
              </Button>
              <Button type="button" onClick={() => setRevealedCreds(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Change Role Modal with Permission Diff */}
      <Modal
        isOpen={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title={`Change Role · ${roleTarget?.name || ""}`}
        size="md"
      >
        {roleTarget && (
          <div className="space-y-4">
            <div className="space-y-2">
              {ALL_ROLES.map((r) => {
                const selected = nextRole === r;
                const meta = STAFF_ROLE_META[r];
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setNextRole(r)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer",
                      selected
                        ? "border-emerald-600 bg-emerald-50/60"
                        : "border-zinc-200 bg-[#FAF8F3] hover:bg-zinc-50"
                    )}
                  >
                    <Badge variant={meta.badgeVariant} className="shrink-0">
                      {r === "poc" ? "POC Verifier" : meta.shortLabel}
                    </Badge>
                    <span className="font-sans text-xs text-zinc-600">
                      {meta.description}
                    </span>
                  </button>
                );
              })}
            </div>

            {nextRole !== roleTarget.role && (
              <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 space-y-2.5 text-xs">
                <p className="font-display font-bold text-zinc-950">
                  Permission Diff ({roleTarget.role.toUpperCase()} →{" "}
                  {nextRole.toUpperCase()})
                </p>
                {roleDiffPreview.gained.length > 0 && (
                  <div>
                    <p className="font-semibold text-emerald-700">
                      + Permissions Gained:
                    </p>
                    <ul className="mt-1 list-disc pl-4 text-zinc-700 space-y-0.5">
                      {roleDiffPreview.gained.map((g) => (
                        <li key={g}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {roleDiffPreview.lost.length > 0 && (
                  <div>
                    <p className="font-semibold text-rose-600">
                      − Permissions Removed:
                    </p>
                    <ul className="mt-1 list-disc pl-4 text-zinc-700 space-y-0.5">
                      {roleDiffPreview.lost.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRoleTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                isLoading={changingRole}
                disabled={nextRole === roleTarget.role}
                onClick={handleConfirmRoleChange}
              >
                Confirm Role Change
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmToggleStatus}
        title={
          statusTarget?.active
            ? `Disable ${statusTarget?.name}?`
            : `Enable ${statusTarget?.name}?`
        }
        description={
          statusTarget?.active
            ? "Disabled staff accounts are immediately blocked from signing in to the Management Console."
            : "This staff account will regain sign-in access with their current role."
        }
        confirmLabel={statusTarget?.active ? "Disable Account" : "Enable Account"}
        variant={statusTarget?.active ? "danger" : "primary"}
        isLoading={togglingStatus}
      />

      <ConfirmModal
        isOpen={Boolean(resetPwdTarget)}
        onClose={() => setResetPwdTarget(null)}
        onConfirm={handleConfirmResetPassword}
        title={`Reset Password for ${resetPwdTarget?.name}?`}
        description="Generates a new temporary password and invalidates the old password."
        confirmLabel="Issue Temporary Password"
        variant="primary"
        isLoading={resettingPwd}
      />
    </div>
  );
}

"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { STAFF_ROLE_META } from "@/lib/permissions";
import {
  SANGAM_ID_REGEX,
  staffLoginSchema,
  type StaffLoginFormValues,
} from "@/lib/validators";
import {
  DEMO_STAFF_LOGINS,
  staffAuthService,
} from "@/services/management/staffAuthService";
import { settingsService } from "@/services/management/settingsService";
import { AuthSplitShell } from "@/components/ui/AuthSplitShell";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";

function ManagementLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [contactAdminOpen, setContactAdminOpen] = useState(false);
  const [pulseSuccess, setPulseSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isValid, isSubmitting },
  } = useForm<StaffLoginFormValues>({
    resolver: zodResolver(staffLoginSchema),
    mode: "onChange",
    defaultValues: {
      sangamId: "",
      password: "",
    },
  });

  const sangamIdValue = (watch("sangamId") || "").trim().toUpperCase();
  const isValidIdFormat = SANGAM_ID_REGEX.test(sangamIdValue);

  const handleAutoFill = (
    sangamId: string,
    password: string,
    label: string
  ) => {
    setValue("sangamId", sangamId, { shouldValidate: true, shouldDirty: true });
    setValue("password", password, { shouldValidate: true, shouldDirty: true });
    setServerError(null);
    toast.info(`Filled ${label} (${sangamId})`);
  };

  const handlePasswordKeyState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const onSubmit = async (values: StaffLoginFormValues) => {
    setServerError(null);
    try {
      const staff = await staffAuthService.login(values);
      setPulseSuccess(true);
      toast.success(
        `Signed in as ${staff.name} (${STAFF_ROLE_META[staff.role].label})`
      );

      const nextPath = searchParams.get("next");
      let fallbackLanding = "/management/dashboard";
      if (!nextPath) {
        try {
          const prefs = await settingsService.getPrefs();
          fallbackLanding =
            prefs.display.defaultLandingPage || "/management/dashboard";
        } catch {
          fallbackLanding = "/management/dashboard";
        }
      }
      const safeDest =
        nextPath &&
        nextPath.startsWith("/management") &&
        nextPath !== "/management/login"
          ? nextPath
          : fallbackLanding;

      setTimeout(() => {
        router.replace(safeDest);
        router.refresh();
      }, 360);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to sign in to Management Console.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  return (
    <AuthSplitShell
      portalSubtitle="Sangam Management Console"
      headlineLine1="Verify & Monitor"
      headlineLine2="Solar Corridors"
      subheadline="Inspect dispatch proof videos, track Uttar Pradesh fleet telemetry live, approve field stages, and govern vendor escrow."
      features={[
        "Issued Surya Sangam ID role access (Admin, POC & Viewer)",
        "Split-screen yard video QA & E-Way Bill dispatch clearance",
        "Live GPS corridor tracking, geofence arrivals & SLA alerts",
      ]}
      stats={[
        { value: "12 Districts", label: "UP Coverage" },
        { value: "Live GPS", label: "Corridor Telemetry" },
        { value: "24/7", label: "SLA Monitoring" },
      ]}
      cardMaxWidthClass="max-w-[490px]"
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: MOTION_DURATION.pageIn, ease: EASE_OUT }}
        className="relative overflow-hidden rounded-3xl border border-white/40 bg-white/90 p-5 text-zinc-900 shadow-2xl backdrop-blur-xl sm:p-8"
      >
        <div
          className="pointer-events-none absolute top-0 left-1/2 h-[2px] w-40 -translate-x-1/2 bg-gradient-to-r from-transparent via-emerald-500 to-transparent"
          aria-hidden="true"
        />

        <div className="mb-5">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#16232e]/8 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#16232e]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Surya Sangam Staff Portal
          </div>
          <h1 className="font-display text-xl sm:text-[1.65rem] font-extrabold tracking-tight text-zinc-950">
            Staff Sign In
          </h1>
          <p className="mt-1.5 hidden font-sans text-xs sm:block sm:text-sm text-zinc-700 leading-relaxed">
            Sign in using your issued Surya Sangam ID and password to verify
            dispatches and monitor solar street-light sites.
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div role="alert" aria-live="polite" className="min-h-0">
            {serverError && (
              <div className="rounded-xl border border-rose-200 bg-[#FCE8E6] px-3.5 py-2.5 font-sans text-xs font-medium text-[#C5221F]">
                {serverError}
              </div>
            )}
          </div>

          <Input
            label="Surya Sangam ID"
            required
            placeholder="SS-ADM-001"
            autoComplete="username"
            className="h-12 bg-white/95 pr-11 font-mono uppercase tracking-wide placeholder:text-zinc-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500"
            leftAddon={<BadgeCheck className="h-4 w-4 text-emerald-700" />}
            rightAddon={
              isValidIdFormat ? (
                <CheckCircle2
                  className="h-4 w-4 text-emerald-600"
                  aria-label="Valid Surya Sangam ID format"
                />
              ) : null
            }
            error={errors.sangamId?.message}
            {...register("sangamId")}
          />

          <div className="space-y-2">
            <Input
              label="Password"
              required
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              autoComplete="current-password"
              onKeyDown={handlePasswordKeyState}
              onKeyUp={handlePasswordKeyState}
              className="h-12 bg-white/95 placeholder:text-zinc-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500"
              leftAddon={<KeyRound className="h-4 w-4 text-zinc-600" />}
              rightAddon={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              }
              error={errors.password?.message}
              {...register("password")}
            />

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {capsLockOn ? (
                <p
                  role="status"
                  className="flex items-center gap-1.5 font-sans text-xs font-medium text-amber-800"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  Caps Lock is on
                </p>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setContactAdminOpen(true)}
                className="font-sans text-xs font-semibold text-emerald-800 hover:text-emerald-950 hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
              >
                Forgot password? Contact admin
              </button>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={!isValid || isSubmitting}
            isLoading={isSubmitting}
            loadingText="Signing in..."
            pulseSuccess={pulseSuccess}
            rightIcon={<ArrowRight className="h-4 w-4" />}
            className="w-full bg-gradient-to-r from-emerald-700 via-emerald-600 to-emerald-700 text-white shadow-lg shadow-emerald-950/20 hover:from-emerald-800 hover:via-emerald-700 hover:to-emerald-800 disabled:bg-emerald-700/60 disabled:from-emerald-700/60 disabled:via-emerald-600/60 disabled:to-emerald-700/60 disabled:text-white/90"
          >
            Sign in to Console
          </Button>

          {/* Quick-Fill Role Demo Credentials */}
          <div className="mt-2 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3]/95 p-3 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-zinc-700">
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                Issued IDs (Auto-Fill)
              </span>
              <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 font-sans text-[10px] font-semibold text-emerald-900">
                Demo environment
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {DEMO_STAFF_LOGINS.map((acc) => {
                const meta = STAFF_ROLE_META[acc.role];
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() =>
                      handleAutoFill(
                        acc.sangamId,
                        acc.password,
                        meta.shortLabel
                      )
                    }
                    className="min-h-[52px] rounded-xl border border-[#e5e1d4] bg-white px-3 py-2.5 text-left transition-colors hover:border-emerald-500 hover:bg-emerald-50/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display text-xs font-bold text-zinc-950">
                        {meta.shortLabel}
                      </span>
                      <Badge
                        variant={meta.badgeVariant}
                        className="px-2 py-0.5 text-[10px]"
                      >
                        Fill
                      </Badge>
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] font-semibold text-emerald-800">
                      {acc.sangamId}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </motion.div>

      <Modal
        isOpen={contactAdminOpen}
        onClose={() => setContactAdminOpen(false)}
        title="Staff Password Reset"
        description="Surya Sangam staff credentials are governed centrally by your Program Administrator."
        size="sm"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 font-sans text-xs sm:text-sm text-zinc-700 leading-relaxed">
            Contact your Surya Sangam Program Admin or Regional Operations Desk
            with your assigned <span className="font-mono font-bold text-zinc-950">Surya Sangam ID</span> (e.g.{" "}
            <span className="font-mono font-semibold text-emerald-800">SS-POC-001</span>)
            to issue a temporary password reset.
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={() => setContactAdminOpen(false)}
            >
              Got it
            </Button>
          </div>
        </div>
      </Modal>
    </AuthSplitShell>
  );
}

export default function ManagementLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#04170f]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-400 border-t-transparent" />
        </div>
      }
    >
      <ManagementLoginContent />
    </Suspense>
  );
}

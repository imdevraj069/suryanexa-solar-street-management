"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  MapPinned,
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
import { AuthSplitShell } from "@/components/ui/AuthSplitShell";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

function ManagementLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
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
  const isRecognizedFormat = SANGAM_ID_REGEX.test(sangamIdValue);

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

  const onSubmit = async (values: StaffLoginFormValues) => {
    setServerError(null);
    try {
      const staff = await staffAuthService.login(values);
      setPulseSuccess(true);
      toast.success(
        `Signed in as ${staff.name} (${STAFF_ROLE_META[staff.role].label})`
      );

      const nextPath = searchParams.get("next");
      const safeDest =
        nextPath &&
        nextPath.startsWith("/management") &&
        nextPath !== "/management/login"
          ? nextPath
          : "/management/dashboard";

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
      badges={[
        {
          icon: <ShieldCheck className="h-2.5 w-2.5" />,
          label: "Issued ID Access",
        },
        {
          icon: <MapPinned className="h-2.5 w-2.5" />,
          label: "Live Corridor Telemetry",
        },
        {
          icon: <BadgeCheck className="h-2.5 w-2.5" />,
          label: "Audit Trail Enforced",
        },
      ]}
      cardMaxWidthClass="max-w-[490px]"
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: MOTION_DURATION.pageIn, ease: EASE_OUT }}
        className="relative overflow-hidden rounded-3xl border border-white/75 bg-white/90 backdrop-blur-sm sm:backdrop-blur-md p-5 sm:p-8 text-zinc-900 shadow-[0_28px_70px_rgba(0,0,0,0.45)]"
      >
        <div
          className="pointer-events-none absolute top-0 left-1/2 h-[2px] w-40 -translate-x-1/2 bg-gradient-to-r from-transparent via-emerald-500 to-transparent"
          aria-hidden="true"
        />

        <div className="mb-5">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#16232e]/5 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#16232e]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Surya Sangam Staff Portal
          </div>
          <h1 className="font-display text-xl sm:text-[1.65rem] font-extrabold tracking-tight text-zinc-950">
            Staff Sign In
          </h1>
          <p className="mt-1.5 hidden sm:block font-sans text-xs sm:text-sm text-zinc-600 leading-relaxed">
            Sign in using your issued Surya Sangam ID and password to verify
            dispatches and monitor solar street-light sites.
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div>
            <Input
              label="Surya Sangam ID"
              required
              placeholder="SS-ADM-001"
              autoComplete="username"
              className="uppercase font-mono tracking-wide pr-20"
              leftAddon={<BadgeCheck className="h-4 w-4 text-emerald-700" />}
              rightAddon={
                isRecognizedFormat ? (
                  <Badge variant="emerald" className="px-2 py-0.5 text-[10px]">
                    ID Valid
                  </Badge>
                ) : null
              }
              error={errors.sangamId?.message}
              {...register("sangamId")}
            />
          </div>

          <Input
            label="Password"
            required
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            autoComplete="current-password"
            leftAddon={<KeyRound className="h-4 w-4" />}
            rightAddon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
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

          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-[#FCE8E6] px-3.5 py-2.5 font-sans text-xs font-medium text-[#C5221F]"
            >
              {serverError}
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            disabled={!isValid}
            isLoading={isSubmitting}
            loadingText="Signing in..."
            pulseSuccess={pulseSuccess}
            rightIcon={<ArrowRight className="h-4 w-4" />}
            className="w-full"
          >
            Sign in to Console
          </Button>

          {/* Quick-Fill Role Demo Credentials */}
          <div className="mt-2 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3 sm:p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-zinc-600">
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                Issued Demo IDs (Auto-Fill)
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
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
                    className="rounded-xl border border-[#e5e1d4] bg-white p-2 sm:p-2.5 text-left transition-colors hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-[11px] sm:text-xs font-bold text-zinc-950 truncate">
                        {meta.shortLabel}
                      </span>
                      <Badge
                        variant={meta.badgeVariant}
                        className="hidden sm:inline-flex px-1.5 py-0 text-[9px]"
                      >
                        Fill
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] font-semibold text-emerald-800">
                      {acc.sangamId}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </motion.div>
    </AuthSplitShell>
  );
}

export default function ManagementLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#071311]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-400 border-t-transparent" />
        </div>
      }
    >
      <ManagementLoginContent />
    </Suspense>
  );
}

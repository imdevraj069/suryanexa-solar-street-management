"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Phone,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { loginSchema, type LoginFormValues } from "@/lib/validators";
import { detectIdentifierType } from "@/lib/formatters";
import { authService, DEMO_CREDENTIALS } from "@/services/trader/authService";
import { AuthLayout } from "@/features/trader/components/auth/AuthLayout";
import { ForgotPasswordModal } from "@/features/trader/components/auth/ForgotPasswordModal";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [pulseSuccess, setPulseSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isValid, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: "onChange",
    defaultValues: {
      identifier: "",
      password: "",
    },
  });

  const identifierValue = watch("identifier");
  const detectedType = detectIdentifierType(identifierValue || "");

  const fillDemoCredentials = () => {
    setValue("identifier", DEMO_CREDENTIALS.email, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("password", DEMO_CREDENTIALS.password, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setServerError(null);
  };

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await authService.login(values);
      setPulseSuccess(true);
      toast.success(`Welcome back, ${user.contactPerson}`);
      const nextRoute = searchParams.get("next");
      const target =
        nextRoute && nextRoute.startsWith("/trader")
          ? nextRoute
          : "/trader/dashboard";
      window.setTimeout(() => {
        router.replace(target);
        router.refresh();
      }, 320);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to sign in right now.";
      setServerError(message);
      toast.error(message);
    }
  };

  return (
    <AuthLayout
      title="Trader Sign In"
      subtitle="Sign in with your registered email or +91 mobile number."
      footer={
        <p className="font-sans text-xs sm:text-sm text-zinc-600">
          New supplier on SuryaNEXA?{" "}
          <Link
            href="/signup"
            className="font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
          >
            Create trader account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-[#FCE8E6] px-4 py-3 font-sans text-xs font-medium text-[#C5221F]"
          >
            {serverError}
          </div>
        )}

        <Input
          label="Email or Mobile Number"
          required
          type="text"
          autoComplete="username"
          placeholder="trader@company.com or 9876543210"
          error={errors.identifier?.message}
          leftAddon={
            detectedType === "phone" ? (
              <Phone className="h-4 w-4 text-emerald-700" />
            ) : (
              <Mail className="h-4 w-4" />
            )
          }
          rightAddon={
            detectedType !== "unknown" ? (
              <Badge
                variant={detectedType === "phone" ? "emerald" : "zinc"}
                className="px-2 py-0.5 text-[10px]"
              >
                {detectedType === "phone" ? "+91 Phone" : "Email"}
              </Badge>
            ) : undefined
          }
          className={detectedType !== "unknown" ? "pr-24" : ""}
          {...register("identifier")}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="sr-only">Password</span>
          </div>
          <Input
            label="Password"
            required
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            error={errors.password?.message}
            leftAddon={<KeyRound className="h-4 w-4" />}
            rightAddon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
            {...register("password")}
          />

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={fillDemoCredentials}
              title={`Demo: ${DEMO_CREDENTIALS.email} · ${DEMO_CREDENTIALS.password}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e1d4] bg-[#FAF8F3] px-3 py-1 font-sans text-xs font-semibold text-zinc-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
              <span>Fill demo</span>
            </button>

            <button
              type="button"
              onClick={() => setForgotOpen(true)}
              className="font-sans text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline underline-offset-4 cursor-pointer"
            >
              Forgot password?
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
          className="w-full"
        >
          Sign In
        </Button>
      </form>

      <ForgotPasswordModal
        isOpen={forgotOpen}
        onClose={() => setForgotOpen(false)}
      />
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#071311]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}

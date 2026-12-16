"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  FileBadge2,
  KeyRound,
  Mail,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  evaluatePasswordStrength,
  signupSchema,
  type SignupFormValues,
} from "@/lib/validators";
import { authService } from "@/services/trader/authService";
import { AuthLayout } from "@/features/trader/components/auth/AuthLayout";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export default function SignupPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pulseSuccess, setPulseSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isValid, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    mode: "onChange",
    defaultValues: {
      businessName: "",
      contactPerson: "",
      email: "",
      phone: "",
      gstin: "",
      password: "",
      confirmPassword: "",
    },
  });

  const fillDemoSignup = () => {
    const rand = String(Math.floor(1000 + Math.random() * 9000));
    setValue("businessName", "Sangam Solar Infra Pvt. Ltd.", {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("contactPerson", "Ankit Tiwari", {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("email", `trader.${rand}@sangamsolar.in`, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("phone", `983910${rand}`, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("gstin", "09AABCS9123K1ZP", {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("password", "Surya@2026", {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("confirmPassword", "Surya@2026", {
      shouldValidate: true,
      shouldDirty: true,
    });
    setServerError(null);
  };

  const passwordValue = watch("password") || "";
  const strength = evaluatePasswordStrength(passwordValue);

  const strengthColors: Record<number, string> = {
    0: "bg-zinc-200",
    1: "bg-rose-500",
    2: "bg-amber-500",
    3: "bg-emerald-500",
    4: "bg-emerald-700",
  };

  const onSubmit = async (values: SignupFormValues) => {
    setServerError(null);
    try {
      const user = await authService.signup({
        businessName: values.businessName,
        contactPerson: values.contactPerson,
        email: values.email,
        phone: values.phone,
        gstin: values.gstin,
        password: values.password,
      });
      setPulseSuccess(true);
      toast.success(`Account created for ${user.businessName}`);
      window.setTimeout(() => {
        router.replace("/trader/dashboard");
        router.refresh();
      }, 350);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to create account.";
      setServerError(message);
      toast.error(message);
    }
  };

  return (
    <AuthLayout
      title="Register Trader Account"
      subtitle="Onboard your supply firm to dispatch solar street-light consignments."
      footer={
        <p className="font-sans text-xs sm:text-sm text-zinc-600">
          Already registered?{" "}
          <Link
            href="/login"
            className="font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
          >
            Sign in instead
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
          label="Business / Firm Name"
          required
          placeholder="e.g. SunPeak Solar Traders Pvt. Ltd."
          error={errors.businessName?.message}
          leftAddon={<Building2 className="h-4 w-4" />}
          {...register("businessName")}
        />

        <Input
          label="Contact Person"
          required
          placeholder="Full name of dispatch lead"
          error={errors.contactPerson?.message}
          leftAddon={<User className="h-4 w-4" />}
          {...register("contactPerson")}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Business Email"
            required
            type="email"
            autoComplete="email"
            placeholder="dispatch@firm.com"
            error={errors.email?.message}
            leftAddon={<Mail className="h-4 w-4" />}
            {...register("email")}
          />

          <Input
            label="Mobile Number"
            required
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="9876543210"
            error={errors.phone?.message}
            leftAddon={
              <span className="font-mono text-xs font-bold text-zinc-600">
                +91
              </span>
            }
            {...register("phone")}
          />
        </div>

        <Input
          label="GSTIN (Optional)"
          placeholder="15-char GSTIN e.g. 09AABCS1429B1ZS"
          error={errors.gstin?.message}
          hint="Leave blank if registering without GSTIN."
          leftAddon={<FileBadge2 className="h-4 w-4" />}
          className="uppercase font-mono"
          maxLength={15}
          {...register("gstin")}
        />

        <div className="space-y-2">
          <Input
            label="Password"
            required
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Min 8 chars, 1 uppercase, 1 number"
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

          {/* Password Strength Meter */}
          <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-sans font-semibold text-zinc-600">
                Password strength
              </span>
              <span
                className={cn(
                  "font-sans font-bold",
                  strength.score <= 1
                    ? "text-rose-600"
                    : strength.score === 2
                    ? "text-amber-600"
                    : "text-emerald-700"
                )}
              >
                {strength.label}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((level) => (
                <div
                  key={level}
                  className={cn(
                    "h-1.5 rounded-full transition-colors duration-200",
                    strength.score >= level
                      ? strengthColors[strength.score]
                      : "bg-zinc-200"
                  )}
                />
              ))}
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-[11px] text-zinc-500">
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  strength.checks.length && "text-emerald-700 font-medium"
                )}
              >
                <Check className="h-3 w-3" /> 8+ chars
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  strength.checks.upper && "text-emerald-700 font-medium"
                )}
              >
                <Check className="h-3 w-3" /> Uppercase
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  strength.checks.numberOrSymbol &&
                    "text-emerald-700 font-medium"
                )}
              >
                <Check className="h-3 w-3" /> Number / symbol
              </span>
            </div>
          </div>
        </div>

        <Input
          label="Confirm Password"
          required
          type={showConfirm ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Re-enter password"
          error={errors.confirmPassword?.message}
          leftAddon={<KeyRound className="h-4 w-4" />}
          rightAddon={
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm ? "Hide confirm password" : "Show confirm password"
              }
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          }
          {...register("confirmPassword")}
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={fillDemoSignup}
            title="Populate sample registration details"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e1d4] bg-[#FAF8F3] px-3 py-1 font-sans text-xs font-semibold text-zinc-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
            <span>Fill demo</span>
          </button>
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
          Create Trader Account
        </Button>
      </form>
    </AuthLayout>
  );
}

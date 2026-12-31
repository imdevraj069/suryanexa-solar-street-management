"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthSplitShell } from "@/components/ui/AuthSplitShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { vendorAuthService } from "@/services/vendor/vendorAuthService";

export default function VendorLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError("Enter your registered email or mobile number and password.");
      return;
    }
    setSubmitting(true);
    try {
      const account = await vendorAuthService.login({ identifier, password });
      toast.success(`Welcome back, ${account.company}`);
      if (account.mustChangePassword) {
        router.replace("/vendor/change-password");
      } else {
        router.replace("/vendor/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      portalSubtitle="VENDOR PORTAL"
      headlineLine1="Fulfil Purchase Orders"
      headlineLine2="With Full Traceability"
      subheadline="Accept issued POs, sign supply agreements, log factory updates, dispatch with video proof, and manage warranty handovers."
      features={[
        "Accept, decline, or request changes on Purchase Orders",
        "Digital supply agreement signing with instant PDF copy",
        "Append-only factory progress updates & SLA tracking",
        "Shared 5-step loading video proof dispatch wizard",
      ]}
      stats={[
        { value: "PO-Linked", label: "Fulfilment" },
        { value: "180s", label: "Video Proof" },
        { value: "Scoped", label: "Vendor Isolation" },
      ]}
    >
      <div className="rounded-3xl border border-white/40 bg-white/90 p-6 text-zinc-900 shadow-2xl backdrop-blur-xl sm:p-8">
        <div className="mb-5">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950">
            Vendor Sign In
          </h2>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            Sign in with your Surya Sangam-registered email or mobile number.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Registered Email or Mobile Number"
            placeholder="vendor1@suryanexa-demo.com or 9839200001"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username"
            className="h-12 bg-white"
            required
          />

          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="h-12 bg-white"
            required
            rightAddon={
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
          />

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 font-sans text-xs font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting}
            leftIcon={
              submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : undefined
            }
          >
            {submitting ? "Signing in..." : "Sign in to Vendor Portal"}
          </Button>
        </form>

        <p className="mt-4 text-center font-sans text-[11px] text-zinc-500">
          Need access? Vendor accounts are provisioned by Surya Sangam admins.
        </p>
      </div>
    </AuthSplitShell>
  );
}

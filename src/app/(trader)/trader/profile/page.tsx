"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, CheckCircle2, LogOut, MapPin, Save } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@/types";
import { profileSchema, type ProfileFormValues } from "@/lib/validators";
import { authService } from "@/services/trader/authService";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";

export default function TraderProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [pulseSuccess, setPulseSuccess] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isValid, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    mode: "onChange",
  });

  useEffect(() => {
    let active = true;
    authService.getCurrentUser().then((current) => {
      if (!active) return;
      if (current) {
        setUser(current);
        reset({
          businessName: current.businessName,
          contactPerson: current.contactPerson,
          email: current.email,
          phone: current.phone,
          gstin: current.gstin || "",
          yardCity: current.yardCity || "",
          yardAddress: current.yardAddress || "",
        });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [reset]);

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      const updated = await authService.updateProfile(values);
      setUser(updated);
      reset({
        businessName: updated.businessName,
        contactPerson: updated.contactPerson,
        email: updated.email,
        phone: updated.phone,
        gstin: updated.gstin || "",
        yardCity: updated.yardCity || "",
        yardAddress: updated.yardAddress || "",
      });
      setPulseSuccess(true);
      window.setTimeout(() => setPulseSuccess(false), 700);
      window.dispatchEvent(new Event("suryanexa:profile-updated"));
      toast.success("Trader profile updated");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save profile"
      );
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await authService.logout();
      toast.success("Signed out of SuryaNEXA");
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Profile &amp; Yard Settings
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            Manage your business identity, dispatch yard location, and GSTIN details.
          </p>
        </div>
        <Badge variant="green" dot>
          Active Trader
        </Badge>
      </div>

      <div className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-8 shadow-xl shadow-zinc-950/5">
        <div className="mb-6 flex items-center gap-3 border-b border-zinc-200/80 pb-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200/70">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-zinc-950 truncate">
              {user?.businessName}
            </p>
            <p className="font-mono text-xs text-zinc-500">
              Account ID: {user?.id}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Business Name"
              required
              error={errors.businessName?.message}
              {...register("businessName")}
            />
            <Input
              label="Contact Person"
              required
              error={errors.contactPerson?.message}
              {...register("contactPerson")}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Email"
              required
              type="email"
              error={errors.email?.message}
              {...register("email")}
            />
            <Input
              label="Mobile Number"
              required
              type="tel"
              inputMode="numeric"
              leftAddon={
                <span className="font-mono text-xs font-bold text-zinc-600">
                  +91
                </span>
              }
              error={errors.phone?.message}
              {...register("phone")}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="GSTIN"
              placeholder="15-character GSTIN"
              className="uppercase font-mono"
              maxLength={15}
              error={errors.gstin?.message}
              {...register("gstin")}
            />
            <Input
              label="Loading Yard City / State"
              placeholder="e.g. Prayagraj, Uttar Pradesh"
              leftAddon={<MapPin className="h-4 w-4" />}
              error={errors.yardCity?.message}
              {...register("yardCity")}
            />
          </div>

          <Input
            label="Loading Yard Address"
            placeholder="Warehouse / yard street address"
            error={errors.yardAddress?.message}
            {...register("yardAddress")}
          />

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-zinc-200/80">
            <span className="inline-flex items-center gap-1.5 font-sans text-xs text-zinc-500">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Changes save to local trader registry via authService
            </span>

            <Button
              type="submit"
              disabled={!isDirty || !isValid || isSubmitting}
              isLoading={isSubmitting}
              loadingText="Saving..."
              pulseSuccess={pulseSuccess}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Changes
            </Button>
          </div>
        </form>
      </div>

      {/* Subtle Sign Out Row */}
      <div className="flex items-center justify-between gap-3 px-1 pt-1">
        <span className="truncate font-sans text-xs text-zinc-500">
          Signed in as <span className="font-medium text-zinc-700">{user?.email}</span>
        </span>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={handleLogout}
          isLoading={isLoggingOut}
          loadingText="Signing out..."
          leftIcon={<LogOut className="h-3.5 w-3.5" />}
          className="shrink-0 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800"
        >
          Logout
        </Button>
      </div>
    </div>
  );
}

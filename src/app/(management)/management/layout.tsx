"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { StaffUser } from "@/types";
import { staffAuthService } from "@/services/management/staffAuthService";
import { settingsService } from "@/services/management/settingsService";
import { verificationService } from "@/services/management/verificationService";
import { discrepancyService } from "@/services/management/discrepancyService";
import { StaffProvider } from "@/features/management/context/StaffContext";
import { ManagementPillSidebar } from "@/features/management/components/ManagementPillSidebar";
import { ManagementMobileDrawer } from "@/features/management/components/ManagementMobileDrawer";
import { ManagementHeader } from "@/features/management/components/ManagementHeader";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";

export default function ManagementLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [staff, setStaff] = useState<StaffUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [verificationCount, setVerificationCount] = useState(0);
  const [openDiscrepancyCount, setOpenDiscrepancyCount] = useState(0);

  const refreshBadgeCounts = useCallback(async () => {
    try {
      const [queueRes, discs] = await Promise.all([
        verificationService.getPendingQueue(),
        discrepancyService.list(),
      ]);
      setVerificationCount(queueRes.items.length);
      setOpenDiscrepancyCount(
        discs.filter((d) => d.status !== "RESOLVED").length
      );
    } catch {
      // ignore if session clearing
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      try {
        const current = await staffAuthService.getCurrentStaff();
        if (!active) return;
        if (!current) {
          router.replace("/management/login");
          return;
        }
        setStaff(current);
        void refreshBadgeCounts();
      } catch {
        if (active) router.replace("/management/login");
      } finally {
        if (active) setCheckingAuth(false);
      }
    }

    void verifySession();

    const handleSync = () => {
      void refreshBadgeCounts();
    };
    window.addEventListener("suryanexa:consignments-updated", handleSync);
    window.addEventListener("suryanexa:alerts-updated", handleSync);
    window.addEventListener("storage", handleSync);

    return () => {
      active = false;
      window.removeEventListener("suryanexa:consignments-updated", handleSync);
      window.removeEventListener("suryanexa:alerts-updated", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [router, refreshBadgeCounts]);

  // Apply Display Preferences (density + reduced motion) & Idle Timeout Policy
  useEffect(() => {
    if (!staff) return;
    let idleTimer: number | null = null;
    let timeoutMs = 60 * 60 * 1000;

    const applyDisplayPrefs = async () => {
      try {
        const prefs = await settingsService.getPrefs();
        document.documentElement.dataset.density = prefs.display.tableDensity;
        document.documentElement.dataset.reducedMotion =
          prefs.display.reducedMotion;
      } catch {
        // ignore
      }
    };

    const resetIdleTimer = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        void (async () => {
          await staffAuthService.logout();
          toast.warning("Signed out due to session inactivity timeout.");
          router.replace("/management/login");
        })();
      }, timeoutMs);
    };

    const loadSecurityPolicy = async () => {
      try {
        const policy = await settingsService.getSecurityPolicy();
        timeoutMs = Math.max(5, policy.sessionTimeoutMinutes) * 60 * 1000;
        resetIdleTimer();
      } catch {
        resetIdleTimer();
      }
    };

    void applyDisplayPrefs();
    void loadSecurityPolicy();

    const onPrefsUpdated = () => void applyDisplayPrefs();
    const onSecUpdated = () => void loadSecurityPolicy();
    window.addEventListener("suryanexa:prefs-updated", onPrefsUpdated);
    window.addEventListener("suryanexa:security-updated", onSecUpdated);
    window.addEventListener("pointerdown", resetIdleTimer, { passive: true });
    window.addEventListener("keydown", resetIdleTimer, { passive: true });

    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      window.removeEventListener("suryanexa:prefs-updated", onPrefsUpdated);
      window.removeEventListener("suryanexa:security-updated", onSecUpdated);
      window.removeEventListener("pointerdown", resetIdleTimer);
      window.removeEventListener("keydown", resetIdleTimer);
    };
  }, [staff, router]);

  if (checkingAuth || !staff) {
    return (
      <div className="min-h-screen bg-[#ECEFF0] p-4 sm:p-8">
        <div className="mx-auto max-w-7xl space-y-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-10 w-52 rounded-full" />
            <Skeleton className="h-9 w-40 rounded-full" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <CardSkeleton />
        </div>
      </div>
    );
  }

  return (
    <StaffProvider staff={staff}>
      <div className="min-h-screen bg-[#ECEFF0] text-zinc-900">
        <ManagementPillSidebar
          role={staff.role}
          verificationCount={verificationCount}
          openDiscrepanciesCount={openDiscrepancyCount}
        />

        <ManagementMobileDrawer
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          staff={staff}
          verificationCount={verificationCount}
          openDiscrepanciesCount={openDiscrepancyCount}
        />

        <ManagementHeader
          staff={staff}
          openDiscrepanciesCount={openDiscrepancyCount}
          onOpenMobileDrawer={() => setDrawerOpen(true)}
        />

        <main className="mx-auto w-full max-w-7xl px-2 pt-4 pb-12 sm:px-5 lg:pl-[5.5rem] lg:pr-5">
          {children}
        </main>
      </div>
    </StaffProvider>
  );
}

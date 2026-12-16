"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@/types";
import { authService } from "@/services/trader/authService";
import { FloatingPillSidebar } from "@/features/trader/components/FloatingPillSidebar";
import { MobileBottomNav } from "@/features/trader/components/MobileBottomNav";
import { TraderHeader } from "@/features/trader/components/TraderHeader";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";

export default function TraderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      try {
        const currentUser = await authService.getCurrentUser();
        if (!active) return;
        if (!currentUser) {
          router.replace("/login");
          return;
        }
        setUser(currentUser);
      } catch {
        if (active) router.replace("/login");
      } finally {
        if (active) setCheckingAuth(false);
      }
    }

    verifySession();

    const handleProfileUpdated = () => {
      verifySession();
    };
    window.addEventListener("suryanexa:profile-updated", handleProfileUpdated);
    return () => {
      active = false;
      window.removeEventListener(
        "suryanexa:profile-updated",
        handleProfileUpdated
      );
    };
  }, [router]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#ECEFF0] p-3.5 sm:p-5 lg:pl-[86px] lg:pr-6">
        <div className="w-full space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-10 w-44" />
            <Skeleton className="h-10 w-36 rounded-full" />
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
    <div className="flex min-h-screen bg-[#ECEFF0] text-zinc-900">
      <FloatingPillSidebar />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[74px]">
        <TraderHeader user={user} />

        <main className="w-full flex-1 px-3.5 pt-4 pb-24 sm:px-5 sm:pt-5 lg:pl-3 lg:pr-6 lg:pb-6">
          {children}
        </main>
      </div>

      <MobileBottomNav />
    </div>
  );
}

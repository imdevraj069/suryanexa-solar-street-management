"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { VendorFloatingSidebar } from "@/features/vendor/components/VendorFloatingSidebar";
import {
  VendorHeader,
  type VendorShellUser,
} from "@/features/vendor/components/VendorHeader";
import { VendorMobileNav } from "@/features/vendor/components/VendorMobileNav";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";

export default function VendorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<VendorShellUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let active = true;

    async function verifyVendorSession() {
      try {
        const supabase = createClient();
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        if (!active) return;
        if (!authUser) {
          router.replace("/login");
          return;
        }

        const [{ data: profile }, { data: member }] = await Promise.all([
          supabase
            .from("profiles")
            .select("full_name, email")
            .eq("id", authUser.id)
            .maybeSingle(),
          supabase
            .from("organization_members")
            .select("org_role, organizations!inner(id, name, type)")
            .eq("user_id", authUser.id)
            .eq("status", "active")
            .maybeSingle(),
        ]);

        if (!active) return;

        const orgRaw = member?.organizations;
        const org = Array.isArray(orgRaw) ? orgRaw[0] : orgRaw;

        if (!org || (org as { type?: string }).type !== "vendor") {
          router.replace("/login");
          return;
        }

        setUser({
          id: authUser.id,
          email: profile?.email || authUser.email || "",
          fullName: profile?.full_name || authUser.email || "Vendor User",
          organizationName:
            (org as { name?: string }).name || "Vendor Organization",
          orgRole:
            (member?.org_role as "owner" | "manager" | "staff") || "staff",
        });
      } catch {
        if (active) router.replace("/login");
      } finally {
        if (active) setCheckingAuth(false);
      }
    }

    void verifyVendorSession();

    return () => {
      active = false;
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
      <VendorFloatingSidebar />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[74px]">
        <VendorHeader user={user} />

        <main className="w-full flex-1 px-3.5 pt-4 pb-24 sm:px-5 sm:pt-5 lg:pl-3 lg:pr-6 lg:pb-6">
          {children}
        </main>
      </div>

      <VendorMobileNav />
    </div>
  );
}

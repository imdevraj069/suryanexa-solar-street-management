"use client";

import React, { useState } from "react";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { VendorProvider, useVendor } from "../context/VendorContext";
import { VendorHeader } from "./VendorHeader";
import { VendorPillSidebar } from "./VendorPillSidebar";
import { VendorMobileDrawer } from "./VendorMobileDrawer";

function VendorShellInner({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { loading, vendor } = useVendor();

  if (loading || !vendor) {
    return (
      <div className="min-h-screen bg-[#ECEFF0] p-4 sm:p-8">
        <div className="mx-auto max-w-7xl space-y-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-10 w-48 rounded-full" />
            <Skeleton className="h-9 w-36 rounded-full" />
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
    <div className="min-h-screen bg-[#ECEFF0] text-zinc-900">
      <VendorPillSidebar />

      <VendorMobileDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <VendorHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />

      <main className="mx-auto w-full max-w-7xl px-3 pt-4 pb-12 sm:px-5 lg:pl-[5.5rem] lg:pr-5">
        {children}
      </main>
    </div>
  );
}

export function VendorShell({ children }: { children: React.ReactNode }) {
  return (
    <VendorProvider>
      <VendorShellInner>{children}</VendorShellInner>
    </VendorProvider>
  );
}

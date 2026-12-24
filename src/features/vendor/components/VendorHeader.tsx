"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, PackageCheck, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";

export interface VendorShellUser {
  id: string;
  email: string;
  fullName: string;
  organizationName: string;
  orgRole: "owner" | "manager" | "staff";
}

interface VendorHeaderProps {
  user: VendorShellUser | null;
}

export function VendorHeader({ user }: VendorHeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-zinc-200/70 bg-[#ECEFF0]/90 px-3.5 py-3 backdrop-blur-md sm:px-5 lg:pl-3 lg:pr-6">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16232e] text-sky-400 font-display text-sm font-bold shadow-xs">
          VN
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold text-zinc-950 truncate">
              {user?.organizationName || "Vendor Operations Portal"}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-800">
              <ShieldCheck className="h-3 w-3" />
              {user?.orgRole || "vendor"}
            </span>
          </div>
          <p className="font-sans text-[11px] text-zinc-500 truncate">
            {user?.fullName || user?.email || "SuryaNexa Vendor Hub"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link href="/vendor/receipts">
          <Button
            type="button"
            size="sm"
            variant="primary"
            className="bg-[#16232e] hover:bg-[#1e2f3d] text-white"
            leftIcon={<PackageCheck className="h-3.5 w-3.5 text-sky-400" />}
          >
            <span className="hidden sm:inline">Record Receipt</span>
            <span className="sm:hidden">Receipt</span>
          </Button>
        </Link>
        <Button
          type="button"
          size="sm"
          variant="outline"
          isLoading={signingOut}
          loadingText="Signing out..."
          onClick={() => void handleSignOut()}
          leftIcon={<LogOut className="h-3.5 w-3.5" />}
        >
          <span className="hidden sm:inline">Sign Out</span>
        </Button>
      </div>
    </header>
  );
}

import React from "react";
import Link from "next/link";
import { PackageX } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function VendorNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
        <PackageX className="h-6 w-6" />
      </div>
      <h2 className="font-display text-xl font-bold text-zinc-950">
        Page not found
      </h2>
      <p className="mt-2 text-sm text-zinc-600">
        This vendor portal route does not exist or belongs to another account.
      </p>
      <Link href="/vendor/dashboard" className="mt-6">
        <Button type="button">Go to Dashboard</Button>
      </Link>
    </div>
  );
}

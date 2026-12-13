import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function TraderNotFound() {
  return (
    <div className="mx-auto max-w-xl py-10">
      <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <Compass className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-zinc-950">
          Trader Page Not Found
        </h1>
        <p className="mt-1.5 font-sans text-xs sm:text-sm text-zinc-600">
          The requested trader portal screen does not exist or has moved.
        </p>
        <div className="mt-6">
          <Link href="/trader/dashboard">
            <Button type="button">Return to Trader Dashboard</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

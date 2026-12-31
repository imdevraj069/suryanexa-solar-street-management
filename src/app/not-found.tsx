import React from "react";
import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function RootNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#ECEFF0] px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#ece8dc] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <Compass className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-zinc-950">
          Page not found
        </h1>
        <p className="mt-1.5 font-sans text-xs sm:text-sm text-zinc-600">
          The page you requested does not exist or may have moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/login">
            <Button type="button">Trader Login</Button>
          </Link>
          <Link href="/management/login">
            <Button type="button" variant="outline">
              Management Console
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}

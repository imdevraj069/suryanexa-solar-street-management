"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, LogOut, Mail, ShieldCheck, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

export default function VendorProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<{
    fullName: string;
    email: string;
    phone: string;
    orgName: string;
    orgRole: string;
    projectCount: number;
  } | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }

      const [{ data: prof }, { data: mem }] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name, email, phone")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("organization_members")
          .select("organization_id, org_role, organizations!inner(name)")
          .eq("user_id", user.id)
          .eq("status", "active")
          .maybeSingle(),
      ]);

      let projectCount = 0;
      if (mem?.organization_id) {
        const { count } = await supabase
          .from("supply_packages")
          .select("id", { count: "exact", head: true })
          .eq("vendor_org_id", mem.organization_id);
        projectCount = count ?? 0;
      }

      const orgRaw = mem?.organizations;
      const org = Array.isArray(orgRaw) ? orgRaw[0] : orgRaw;

      setProfile({
        fullName: prof?.full_name || user.email || "Vendor User",
        email: prof?.email || user.email || "",
        phone: prof?.phone || "—",
        orgName: (org as { name?: string })?.name || "Vendor Organization",
        orgRole: (mem?.org_role as string) || "staff",
        projectCount,
      });
      setLoading(false);
    }
    void load();
  }, [router]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (loading || !profile) {
    return <CardSkeleton />;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#16232e] text-sky-400">
              <User className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-zinc-950">
                {profile.fullName}
              </h1>
              <p className="text-xs text-zinc-500">{profile.email}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleSignOut()}
            leftIcon={<LogOut className="h-3.5 w-3.5" />}
          >
            Sign Out
          </Button>
        </div>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
              <Building2 className="h-3.5 w-3.5 text-sky-600" /> Organization
            </dt>
            <dd className="mt-1 font-display font-bold text-zinc-900">
              {profile.orgName}
            </dd>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-600" /> Role
            </dt>
            <dd className="mt-1 font-display font-bold uppercase text-zinc-900">
              {profile.orgRole}
            </dd>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
              <Mail className="h-3.5 w-3.5 text-sky-600" /> Phone
            </dt>
            <dd className="mt-1 font-mono font-semibold text-zinc-900">
              {profile.phone}
            </dd>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4">
            <dt className="text-xs font-semibold text-zinc-500">
              Assigned Supply Packages
            </dt>
            <dd className="mt-1 font-display text-lg font-bold text-zinc-900">
              {profile.projectCount}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

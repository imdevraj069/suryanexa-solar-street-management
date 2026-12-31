import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAMES } from "@/lib/constants";

export default async function HomePage() {
  const cookieStore = await cookies();
  const mgmt = cookieStore.get(SESSION_COOKIE_NAMES.MANAGEMENT)?.value;
  if (mgmt && /^mgmt:(admin|poc|viewer):.+/.test(decodeURIComponent(mgmt))) {
    redirect("/management/dashboard");
  }
  const vendor = cookieStore.get(SESSION_COOKIE_NAMES.VENDOR)?.value;
  if (vendor && /^vendor:.+/.test(decodeURIComponent(vendor))) {
    redirect("/vendor/dashboard");
  }
  const trader = cookieStore.get(SESSION_COOKIE_NAMES.TRADER)?.value;
  if (trader && !trader.startsWith("mgmt:") && !trader.startsWith("vendor:")) {
    redirect("/trader/dashboard");
  }
  redirect("/login");
}

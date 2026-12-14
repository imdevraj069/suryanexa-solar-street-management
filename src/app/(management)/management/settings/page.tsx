import { redirect } from "next/navigation";

export default function ManagementSettingsIndexPage() {
  redirect("/management/settings/alerts-sla");
}

import type { AppNotification } from "@/types";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import { requireStaffSession } from "../shared/authShared";

function mapNotification(r: Record<string, unknown>): AppNotification {
  return {
    id: r.id as string,
    audience: "MANAGEMENT",
    severity: "info",
    title: (r.title as string) || "",
    message: (r.body as string) || "",
    read: Boolean(r.read_at),
    createdAt: (r.created_at as string) || new Date().toISOString(),
  };
}

export const notificationService = {
  async list(): Promise<AppNotification[]> {
    requireStaffSession();
    const supabase = createSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(`Failed to load notifications: ${error.message}`);
    return (data ?? []).map((r) => mapNotification(r as Record<string, unknown>));
  },

  async getUnreadCount(): Promise<number> {
    requireStaffSession();
    const supabase = createSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 0;
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (error) throw new Error(`Failed to count unread notifications: ${error.message}`);
    return count ?? 0;
  },

  async markRead(notificationId: string): Promise<void> {
    requireStaffSession();
    const supabase = createSupabaseClient();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId);
    if (error) throw new Error(error.message);
  },

  async markAllRead(): Promise<void> {
    requireStaffSession();
    const supabase = createSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (error) throw new Error(error.message);
  },
};

import type { AuditLogEntry } from "@/types";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";

export interface AuditFilterOptions {
  actor?: string;
  entityType?: string;
  action?: string;
  fromDate?: string;
  toDate?: string;
}

function mapAuditRow(r: Record<string, unknown>): AuditLogEntry {
  const meta = (r.metadata as Record<string, unknown>) || {};
  return {
    id: r.id as string,
    actorId: (r.actor_id as string) || "",
    actorName: (meta.actor_name as string) || (r.actor_id as string) || "System",
    actorRole: "admin",
    action: (r.action as string) || "",
    entityType: (r.entity_type as AuditLogEntry["entityType"]) || "CONSIGNMENT",
    entityId: (r.entity_id as string) || "",
    summary: (meta.reason as string) || `${r.action} on ${r.entity_type}`,
    timestamp: (r.created_at as string) || new Date().toISOString(),
  };
}

export const auditService = {
  async list(filters: AuditFilterOptions = {}): Promise<AuditLogEntry[]> {
    requireStaffPermission("audit:view");
    const supabase = createSupabaseClient();
    let query = supabase
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (filters.entityType && filters.entityType !== "ALL") {
      query = query.eq("entity_type", filters.entityType);
    }
    if (filters.fromDate) {
      query = query.gte("created_at", filters.fromDate);
    }
    if (filters.toDate) {
      query = query.lte("created_at", `${filters.toDate}T23:59:59Z`);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Failed to load audit logs: ${error.message}`);

    let logs = (data ?? []).map((r) => mapAuditRow(r as Record<string, unknown>));
    if (filters.actor?.trim()) {
      const q = filters.actor.trim().toLowerCase();
      logs = logs.filter((l) => l.actorId.toLowerCase().includes(q) || l.actorName.toLowerCase().includes(q));
    }
    if (filters.action && filters.action !== "ALL") {
      logs = logs.filter((l) => l.action.includes(filters.action!));
    }
    return logs;
  },

  async listByEntity(entityId: string): Promise<AuditLogEntry[]> {
    requireStaffSession();
    const supabase = createSupabaseClient();
    const { data, error } = await supabase
      .from("audit_logs")
      .select("*")
      .eq("entity_id", entityId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to load entity audit logs: ${error.message}`);
    return (data ?? []).map((r) => mapAuditRow(r as Record<string, unknown>));
  },
};

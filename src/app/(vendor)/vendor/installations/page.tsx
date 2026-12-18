"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Eye,
  Plus,
  RefreshCw,
  Sliders,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface DefRow {
  id: string;
  project_id: string;
  stage_code: string;
  stage_name: string;
  sequence_order: number;
  required_fields: Array<{ key: string; label: string; type: string; required: boolean }>;
  checklist_items: string[];
  required_photos: number;
  require_video: boolean;
  require_gps: boolean;
}

interface SiteRow {
  id: string;
  pole_id: string;
  village_name: string | null;
}

interface MemberRow {
  user_id: string;
  org_role: string;
  profiles: { full_name: string | null; email: string | null } | null;
}

interface TaskRow {
  id: string;
  stage_name: string;
  pole_sequence: number;
  status: string;
  completed_at: string | null;
  form_responses: Record<string, unknown> | null;
  checklist_responses: unknown[] | null;
  surveys: { pole_id: string; village_name: string | null } | null;
  installation_evidence: Array<{ id: string; drive_file_id: string | null; remarks: string | null }>;
}

interface InstallationsPayload {
  projects: Array<{ id: string; name: string; code: string }>;
  definitions: DefRow[];
  sites: SiteRow[];
  members: MemberRow[];
  tasks: TaskRow[];
}

export default function VendorInstallationsPage() {
  const [data, setData] = useState<InstallationsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Stage Definition Form
  const [projectId, setProjectId] = useState("");
  const [stageName, setStageName] = useState("");
  const [stageCode, setStageCode] = useState("");
  const [seqOrder, setSeqOrder] = useState(1);
  const [fieldsCsv, setFieldsCsv] = useState("Pole Height (m), Pit Depth (cm)");
  const [checklistCsv, setChecklistCsv] = useState("Concrete cured, Earthing tested");
  const [reqPhotos, setReqPhotos] = useState(1);
  const [reqVideo, setReqVideo] = useState(false);
  const [reqGps, setReqGps] = useState(true);

  // Task Assignment Form
  const [defId, setDefId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [poleSeq, setPoleSeq] = useState(1);
  const [assigneeId, setAssigneeId] = useState("");
  const [selectedTask, setSelectedTask] = useState<TaskRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/vendor/installations", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load installations");
      setData(json as InstallationsPayload);
      if (json.projects?.[0]?.id) setProjectId((p) => p || json.projects[0].id);
      if (json.definitions?.[0]?.id) setDefId((d) => d || json.definitions[0].id);
      if (json.sites?.[0]?.id) setSiteId((s) => s || json.sites[0].id);
      if (json.members?.[0]?.user_id) setAssigneeId((a) => a || json.members[0].user_id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load installations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateDefinition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setBusy(true);
    try {
      const required_fields = fieldsCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((label) => ({
          key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
          label,
          type: "text" as const,
          required: true,
        }));
      const checklist_items = checklistCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/vendor/installations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_definition",
          project_id: projectId,
          stage_code:
            stageCode || stageName.toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
          stage_name: stageName,
          sequence_order: seqOrder,
          required_fields,
          checklist_items,
          required_photos: reqPhotos,
          require_video: reqVideo,
          require_gps: reqGps,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save stage definition");
      toast.success("Dynamic installation stage created");
      setStageName("");
      setStageCode("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save stage");
    } finally {
      setBusy(false);
    }
  };

  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defId || !siteId || !assigneeId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/vendor/installations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_task",
          definition_id: defId,
          survey_id: siteId,
          pole_sequence: poleSeq,
          assigned_to: assigneeId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to assign task");
      toast.success("Dynamic installation task assigned to Installer");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign task");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white p-6 rounded-3xl border border-zinc-200/90 shadow-sm">
        <div>
          <p className="font-sans text-xs font-semibold uppercase tracking-wider text-sky-700">
            Field Execution &amp; Evidence
          </p>
          <h1 className="font-display text-2xl font-bold text-zinc-900">
            Dynamic Installation Stages &amp; Non-Blocking Execution
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Configure stage fields, checklists, and media rules. Installers complete stages directly without waiting for routine approval.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadData}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Refresh
        </Button>
      </div>

        {/* 1. Configure Dynamic Stage Definition */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Configure Installation Stage Definition
            </h2>
          </div>

          <form onSubmit={handleCreateDefinition} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="">Select Project...</option>
              {(data?.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Stage Name (e.g. Pole Erection)"
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-zinc-600">
              Stage Order #
              <input
                type="number"
                min={1}
                placeholder="e.g. 1"
                value={seqOrder}
                onChange={(e) => setSeqOrder(Number(e.target.value) || 1)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-normal text-zinc-900"
              />
            </label>
            <input
              placeholder="Required Fields (comma-separated)"
              value={fieldsCsv}
              onChange={(e) => setFieldsCsv(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              placeholder="Checklist Items (comma-separated)"
              value={checklistCsv}
              onChange={(e) => setChecklistCsv(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="flex flex-wrap items-center gap-4 text-xs sm:col-span-2">
              <label className="flex items-center gap-1.5">
                Photos:
                <input
                  type="number"
                  min={0}
                  value={reqPhotos}
                  onChange={(e) => setReqPhotos(Number(e.target.value) || 0)}
                  className="w-14 rounded-lg border border-slate-300 px-2 py-1"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={reqVideo}
                  onChange={(e) => setReqVideo(e.target.checked)}
                />
                Require Video
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={reqGps}
                  onChange={(e) => setReqGps(e.target.checked)}
                />
                Require GPS
              </label>
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={busy} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                Save Stage Definition
              </Button>
            </div>
          </form>

          {(data?.definitions ?? []).length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(data?.definitions ?? []).map((d) => (
                <div key={d.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="font-bold text-slate-900">
                    #{d.sequence_order} {d.stage_name} ({d.stage_code})
                  </div>
                  <div className="text-slate-600 mt-1">
                    Fields: {d.required_fields.map((f) => f.label).join(", ") || "None"} · Checklist:{" "}
                    {d.checklist_items.length} · Photos: {d.required_photos}
                    {d.require_video ? " · Video" : ""}
                    {d.require_gps ? " · GPS" : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Assign Dynamic Task to Installer */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-sky-600" />
            <h2 className="text-lg font-bold text-slate-900">Assign Stage Task to Installer</h2>
          </div>

          <form onSubmit={handleAssignTask} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <select
              required
              value={defId}
              onChange={(e) => setDefId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="">Select Stage Definition...</option>
              {(data?.definitions ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  #{d.sequence_order} {d.stage_name}
                </option>
              ))}
            </select>
            <select
              required
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="">Select Approved Site...</option>
              {(data?.sites ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.pole_id} ({s.village_name || "Site"})
                </option>
              ))}
            </select>
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-zinc-600">
              Pole Sequence #
              <input
                type="number"
                min={1}
                placeholder="e.g. 1"
                value={poleSeq}
                onChange={(e) => setPoleSeq(Number(e.target.value) || 1)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-normal text-zinc-900"
              />
            </label>
            <select
              required
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="">Select Installer...</option>
              {(data?.members ?? []).map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.profiles?.full_name || m.profiles?.email}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" disabled={busy}>
              Assign Task
            </Button>
          </form>
        </section>

        {/* 3. Live Installation Monitoring */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Live Installation Progress ({data?.tasks.length ?? 0})
            </h2>
          </div>

          <div className="space-y-2">
            {(data?.tasks ?? []).map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200 p-3.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {t.surveys?.pole_id || "Site"} · Pole #{t.pole_sequence} · {t.stage_name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        t.status === "completed" || t.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="text-slate-500 mt-0.5">
                    Evidence files: {t.installation_evidence?.length ?? 0}
                    {t.completed_at ? ` · Completed ${new Date(t.completed_at).toLocaleString()}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {t.status === "completed" && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="h-4 w-4" /> Progressed without blocking
                    </span>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedTask(t)}
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                  >
                    View Submission
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {selectedTask && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {selectedTask.surveys?.pole_id || "Site"} · Pole #{selectedTask.pole_sequence}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedTask.stage_name} · Status: {selectedTask.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTask(null)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {selectedTask.form_responses &&
                Object.keys(selectedTask.form_responses).length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Submitted Form Fields
                    </h4>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {Object.entries(selectedTask.form_responses).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-4 px-3 py-2 text-xs">
                          <span className="font-semibold text-slate-700">{k}</span>
                          <span className="text-slate-900 text-right">{String(v ?? "—")}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {Array.isArray(selectedTask.checklist_responses) &&
                selectedTask.checklist_responses.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Checklist Results
                    </h4>
                    <ul className="space-y-1.5 rounded-xl border border-slate-200 p-3 text-xs">
                      {selectedTask.checklist_responses.map((entry, idx) => {
                        const row = entry as { item?: string; checked?: boolean };
                        return (
                          <li key={idx} className="flex items-center justify-between gap-2">
                            <span className="text-slate-800">{row.item || `Item ${idx + 1}`}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                row.checked
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {row.checked ? "Checked" : "Unchecked"}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Uploaded Evidence ({selectedTask.installation_evidence?.length ?? 0})
                </h4>
                {(selectedTask.installation_evidence?.length ?? 0) === 0 ? (
                  <p className="text-xs text-slate-500">No evidence uploaded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedTask.installation_evidence.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl border border-slate-200 p-3 text-xs space-y-1"
                      >
                        {ev.remarks && <p className="text-slate-800">{ev.remarks}</p>}
                        {ev.drive_file_id && (
                          <a
                            href={`https://drive.google.com/file/d/${ev.drive_file_id}/view`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Open Drive File
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
  );
}

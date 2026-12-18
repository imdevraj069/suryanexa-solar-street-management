"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  PackageCheck,
  Plus,
  RotateCcw,
  Square,
  Truck,
  Upload,
  UserCheck,
  Video,
} from "lucide-react";
import { VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from "@/lib/constants";
import { formatTimer } from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { useMediaRecorder } from "@/features/trader/hooks/useMediaRecorder";
import { Button } from "@/components/ui/Button";

export interface LoadingTaskItem {
  id: string;
  consignment_id: string;
  assigned_to: string | null;
  title: string;
  status: string;
  loaded_qty: number | null;
  drive_file_id: string | null;
  remarks: string | null;
  vehicle_label: string | null;
  trip_id: string | null;
  consignment_item_id: string | null;
}

export interface ShipmentTripRow {
  id: string;
  shipment_number?: number | null;
  vehicle_number: string;
  vehicle_label: string | null;
  status: string;
  driver_id: string | null;
  loading_video_drive_id?: string | null;
  driver?: { full_name: string | null; email: string | null } | null;
  trip_item_allocations: Array<{
    id: string;
    consignment_item_id: string;
    allocated_qty: number;
    loaded_qty: number;
  }>;
}

export interface ConsignmentItemMapRow {
  id: string;
  item_name: string;
  unit: string;
  requested_qty: number;
  loaded_qty: number;
}

export interface OrgMemberOption {
  user_id: string;
  org_role: "owner" | "manager" | "staff";
  profiles: { id: string; full_name: string | null; email: string | null } | null;
}

interface ShipmentLoadingBoardProps {
  consignmentId: string;
  consignmentNumber: string;
  consignmentStatus: string;
  trips: ShipmentTripRow[];
  items: ConsignmentItemMapRow[];
  tasks: LoadingTaskItem[];
  members: OrgMemberOption[];
  currentUserId: string;
  orgRole: "owner" | "manager" | "staff";
  projectManagerId?: string | null;
  onUpdated: () => void;
}

const IS_DEV = process.env.NODE_ENV === "development";

export function ShipmentLoadingBoard({
  consignmentId,
  consignmentNumber,
  consignmentStatus,
  trips,
  items,
  tasks,
  members,
  currentUserId,
  orgRole,
  projectManagerId,
  onUpdated,
}: ShipmentLoadingBoardProps) {
  const canDelegate =
    orgRole === "owner" || orgRole === "manager" || projectManagerId === currentUserId;
  const isStaffOnly = orgRole === "staff" && projectManagerId !== currentUserId;
  const isEditableStatus = ["in_progress", "resubmission_requested"].includes(consignmentStatus);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [activeTask, setActiveTask] = useState<LoadingTaskItem | null>(null);
  const [qtyByItem, setQtyByItem] = useState<Record<string, number>>({});
  const [checkedByItem, setCheckedByItem] = useState<Record<string, boolean>>({});
  const [remarks, setRemarks] = useState("");
  const [uploadedDriveId, setUploadedDriveId] = useState<string | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // Add extra task under a shipment
  const [newTaskTripId, setNewTaskTripId] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskAssignee, setNewTaskAssignee] = useState("");

  const {
    videoPreviewRef,
    status: recStatus,
    elapsedSeconds,
    recordedBlob,
    recordedUrl,
    meetsMinimumDuration,
    initCamera,
    startRecording,
    stopRecording,
    retake,
    stopStream,
  } = useMediaRecorder();

  useEffect(() => {
    if (!activeTask) {
      stopStream();
      return;
    }
    const trip = trips.find((t) => t.id === activeTask.trip_id);
    const allocs = trip?.trip_item_allocations ?? [];
    const nextQty: Record<string, number> = {};
    const nextChk: Record<string, boolean> = {};

    if (allocs.length > 0) {
      for (const al of allocs) {
        if (activeTask.consignment_item_id && activeTask.consignment_item_id !== al.consignment_item_id) {
          continue;
        }
        nextQty[al.consignment_item_id] = al.loaded_qty > 0 ? al.loaded_qty : al.allocated_qty;
        nextChk[al.consignment_item_id] = true;
      }
    } else {
      for (const it of items) {
        nextQty[it.id] = it.loaded_qty > 0 ? it.loaded_qty : it.requested_qty;
        nextChk[it.id] = true;
      }
    }
    setQtyByItem(nextQty);
    setCheckedByItem(nextChk);
    setRemarks(activeTask.remarks || "");
    setUploadedDriveId(activeTask.drive_file_id || null);
    if (!activeTask.drive_file_id) {
      void initCamera("environment");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTask?.id]);

  const membersMap = new Map<string, OrgMemberOption>();
  for (const m of members) membersMap.set(m.user_id, m);

  const itemsMap = new Map<string, ConsignmentItemMapRow>();
  for (const it of items) itemsMap.set(it.id, it);

  const handleAssignTask = async (taskId: string, assignedTo: string | null) => {
    setBusyKey(`assign-${taskId}`);
    try {
      const res = await fetch("/api/trader/loading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_loading_task",
          task_id: taskId,
          assigned_to: assignedTo,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to assign task");
      toast.success("Loading task assigned");
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign task");
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateExtraTask = async (trip: ShipmentTripRow) => {
    if (!newTaskAssignee || !newTaskTitle.trim()) return;
    setBusyKey(`add-${trip.id}`);
    try {
      const res = await fetch("/api/trader/loading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_loading_task",
          consignment_id: consignmentId,
          trip_id: trip.id,
          vehicle_label: `${trip.vehicle_label || `Shipment #${trip.shipment_number ?? 1}`} (${trip.vehicle_number})`,
          assigned_to: newTaskAssignee,
          title: newTaskTitle.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create task");
      toast.success("Loading task created");
      setNewTaskTripId(null);
      setNewTaskTitle("");
      setNewTaskAssignee("");
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadRecordedBlob = async (blobToUpload: Blob, fileName: string, mimeType: string) => {
    setUploadingVideo(true);
    try {
      const asset = await mediaService.saveBlob(blobToUpload, {
        kind: "loading_video",
        fileName,
        mimeType,
        durationSeconds: elapsedSeconds || undefined,
      });
      setUploadedDriveId(asset.id);
      stopStream();
      toast.success("Loading video uploaded to Google Drive");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Video upload failed");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSubmitTaskEvidence = async () => {
    if (!activeTask) return;
    if (!uploadedDriveId) {
      toast.error("Record and upload the loading video before completing this task.");
      return;
    }
    if (!remarks.trim()) {
      toast.error("Enter loading remarks / verification notes.");
      return;
    }
    const unchecked = Object.entries(checkedByItem).filter(([, v]) => !v);
    if (unchecked.length > 0) {
      toast.error("Verify and check every item in this shipment before submitting.");
      return;
    }

    setBusyKey(`submit-${activeTask.id}`);
    try {
      const itemsPayload = Object.entries(qtyByItem).map(([consignment_item_id, loaded_qty]) => ({
        consignment_item_id,
        loaded_qty: Math.max(0, Number(loaded_qty) || 0),
      }));

      const res = await fetch("/api/trader/loading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_loading_task_evidence",
          task_id: activeTask.id,
          video_drive_id: uploadedDriveId,
          remarks: remarks.trim(),
          items: itemsPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit loading evidence");
      toast.success("Loading quantities and video verified!");
      setActiveTask(null);
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setBusyKey(null);
    }
  };

  const sortedTrips = [...trips].sort(
    (a, b) => (a.shipment_number ?? 1) - (b.shipment_number ?? 1)
  );

  return (
    <div className="space-y-4">
      {sortedTrips.map((trip) => {
        const tripTasks = tasks.filter((t) => t.trip_id === trip.id);
        const visibleTasks = isStaffOnly
          ? tripTasks.filter((t) => t.assigned_to === currentUserId || !t.assigned_to)
          : tripTasks;

        return (
          <div
            key={trip.id}
            className="rounded-2xl border border-zinc-200 bg-zinc-50/50 p-4 space-y-3"
          >
            {/* Shipment Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Truck className="h-4 w-4 text-emerald-600" />
                  <span className="font-display text-sm font-bold text-zinc-950">
                    {trip.vehicle_label || `Shipment #${trip.shipment_number ?? 1}`}
                  </span>
                  <span className="rounded-md bg-white border border-zinc-200 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800">
                    {trip.vehicle_number}
                  </span>
                  <span className="text-xs text-zinc-500">
                    Driver: <b>{trip.driver?.full_name || trip.driver?.email || "Assigned"}</b>
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {trip.trip_item_allocations.map((al) => {
                    const it = itemsMap.get(al.consignment_item_id);
                    return (
                      <span
                        key={al.id}
                        className="rounded-lg bg-white border border-zinc-200 px-2.5 py-0.5 text-[11px] text-zinc-700"
                      >
                        {it?.item_name || "Item"}: <b>{al.loaded_qty}</b> / {al.allocated_qty}{" "}
                        {it?.unit || "Nos"}
                      </span>
                    );
                  })}
                </div>
              </div>

              {canDelegate && isEditableStatus && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setNewTaskTripId(newTaskTripId === trip.id ? null : trip.id)
                  }
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add Task
                </Button>
              )}
            </div>

            {newTaskTripId === trip.id && (
              <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder={`Task for ${trip.vehicle_number} (${consignmentNumber})`}
                  className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  value={newTaskAssignee}
                  onChange={(e) => setNewTaskAssignee(e.target.value)}
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Select Employee...</option>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.profiles?.full_name || m.profiles?.email} ({m.org_role})
                    </option>
                  ))}
                </select>
                <div className="flex gap-2 justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setNewTaskTripId(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyKey === `add-${trip.id}` || !newTaskAssignee || !newTaskTitle.trim()}
                    onClick={() => void handleCreateExtraTask(trip)}
                  >
                    Assign
                  </Button>
                </div>
              </div>
            )}

            {/* Tasks under this Shipment */}
            {visibleTasks.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No loading tasks visible for your account on this shipment.
              </p>
            ) : (
              <div className="space-y-2">
                {visibleTasks.map((t) => {
                  const assignee = t.assigned_to ? membersMap.get(t.assigned_to) : null;
                  const isDone = ["loaded", "verified"].includes(t.status);
                  const canExecute =
                    isEditableStatus &&
                    (canDelegate || !t.assigned_to || t.assigned_to === currentUserId);

                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl border p-3.5 bg-white space-y-2 ${
                        isDone ? "border-emerald-200" : "border-zinc-200"
                      }`}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            {isDone ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            ) : (
                              <PackageCheck className="h-4 w-4 text-amber-600 shrink-0" />
                            )}
                            <span className="text-sm font-bold text-zinc-900">{t.title}</span>
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-700">
                              {t.status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-zinc-500">
                            Assigned:{" "}
                            <b>
                              {assignee?.profiles?.full_name ||
                                assignee?.profiles?.email ||
                                "Any team member"}
                            </b>
                            {t.remarks ? ` · Remarks: ${t.remarks}` : ""}
                          </p>
                          {t.drive_file_id && (
                            <a
                              href={`https://drive.google.com/file/d/${t.drive_file_id}/view`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                            >
                              <Video className="h-3.5 w-3.5" /> View Uploaded Loading Video{" "}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {canDelegate && isEditableStatus && (
                            <div className="flex items-center gap-1.5">
                              <UserCheck className="h-3.5 w-3.5 text-zinc-400" />
                              <select
                                disabled={busyKey === `assign-${t.id}`}
                                value={t.assigned_to || ""}
                                onChange={(e) =>
                                  void handleAssignTask(t.id, e.target.value || null)
                                }
                                className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs"
                              >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                  <option key={m.user_id} value={m.user_id}>
                                    {m.profiles?.full_name || m.profiles?.email} ({m.org_role})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {canExecute && (
                            <Button
                              type="button"
                              size="sm"
                              variant={activeTask?.id === t.id ? "outline" : "secondary"}
                              onClick={() =>
                                setActiveTask(activeTask?.id === t.id ? null : t)
                              }
                              leftIcon={<Camera className="h-3.5 w-3.5" />}
                            >
                              {activeTask?.id === t.id
                                ? "Close"
                                : isDone
                                ? "Re-record / Edit"
                                : "Load, Check & Record Video"}
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Inline Active Task Execution Panel */}
                      {activeTask?.id === t.id && (
                        <div className="mt-3 border-t border-zinc-100 pt-4 space-y-4">
                          {/* Step A: Item Match & Quantity Cross-Check */}
                          <div className="space-y-2">
                            <p className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                              1. Check &amp; Match Allocated Items for {trip.vehicle_number}
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {Object.keys(qtyByItem).map((itemId) => {
                                const it = itemsMap.get(itemId);
                                const alloc = trip.trip_item_allocations.find(
                                  (a) => a.consignment_item_id === itemId
                                );
                                const expected = alloc?.allocated_qty ?? it?.requested_qty ?? 0;
                                return (
                                  <div
                                    key={itemId}
                                    className="flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-xs"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checkedByItem[itemId] ?? false}
                                      onChange={(e) =>
                                        setCheckedByItem((p) => ({
                                          ...p,
                                          [itemId]: e.target.checked,
                                        }))
                                      }
                                      className="h-4 w-4 accent-emerald-600"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="font-semibold text-zinc-900 truncate">
                                        {it?.item_name || itemId}
                                      </div>
                                      <div className="text-[11px] text-zinc-500">
                                        Allocated: {expected} {it?.unit || "Nos"}
                                      </div>
                                    </div>
                                    <input
                                      type="number"
                                      min={0}
                                      value={qtyByItem[itemId] ?? 0}
                                      onChange={(e) =>
                                        setQtyByItem((p) => ({
                                          ...p,
                                          [itemId]: Math.max(0, Number(e.target.value) || 0),
                                        }))
                                      }
                                      className="w-20 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-semibold text-right"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Step B: Video Capture or Upload */}
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                                2. Loading Video Proof ({VIDEO_MIN_SECONDS}s – {VIDEO_MAX_SECONDS}s)
                              </p>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                                <Upload className="h-3.5 w-3.5" />
                                Upload Video File Instead
                                <input
                                  type="file"
                                  accept="video/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      void handleUploadRecordedBlob(
                                        f,
                                        f.name,
                                        f.type || "video/mp4"
                                      );
                                    }
                                  }}
                                />
                              </label>
                            </div>

                            {uploadedDriveId ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                                <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                  Video uploaded to Google Drive ({uploadedDriveId.slice(0, 12)}…)
                                </div>
                                <div className="flex gap-2">
                                  <a
                                    href={`https://drive.google.com/file/d/${uploadedDriveId}/view`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-indigo-600 font-semibold hover:underline"
                                  >
                                    Open in Drive <ExternalLink className="h-3 w-3" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setUploadedDriveId(null);
                                      void initCamera("environment");
                                    }}
                                    className="text-zinc-600 font-semibold hover:underline"
                                  >
                                    Re-record
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="rounded-xl border border-zinc-200 bg-zinc-950 p-3 space-y-2.5 text-white">
                                <div className="relative aspect-video max-h-64 w-full overflow-hidden rounded-lg bg-black flex items-center justify-center">
                                  {recStatus === "recorded" && recordedUrl ? (
                                    <video
                                      src={recordedUrl}
                                      controls
                                      className="h-full w-full object-contain"
                                    />
                                  ) : (
                                    <video
                                      ref={videoPreviewRef}
                                      autoPlay
                                      muted
                                      playsInline
                                      className="h-full w-full object-cover"
                                    />
                                  )}
                                  {recStatus === "recording" && (
                                    <div className="absolute top-3 left-3 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold">
                                      REC {formatTimer(elapsedSeconds)}
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-xs text-zinc-300">
                                    {recStatus === "recording"
                                      ? `Minimum ${VIDEO_MIN_SECONDS}s required (${elapsedSeconds}s elapsed)`
                                      : recStatus === "recorded"
                                      ? `Recorded ${formatTimer(elapsedSeconds)}`
                                      : "Camera preview ready"}
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {(recStatus === "ready" || recStatus === "initializing") && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={recStatus !== "ready"}
                                        onClick={() => startRecording()}
                                        leftIcon={<Video className="h-3.5 w-3.5" />}
                                      >
                                        Start Recording
                                      </Button>
                                    )}
                                    {recStatus === "recording" && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="danger"
                                        onClick={() => stopRecording()}
                                        leftIcon={<Square className="h-3.5 w-3.5" />}
                                      >
                                        Stop Recording
                                      </Button>
                                    )}
                                    {recStatus === "recorded" && recordedBlob && (
                                      <>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          onClick={() => {
                                            retake();
                                            void initCamera("environment");
                                          }}
                                          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                                        >
                                          Retake
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          isLoading={uploadingVideo}
                                          loadingText="Uploading..."
                                          disabled={!meetsMinimumDuration && !IS_DEV}
                                          onClick={() =>
                                            void handleUploadRecordedBlob(
                                              recordedBlob,
                                              `loading_${consignmentNumber}_sh${trip.shipment_number ?? 1}_${Date.now()}.webm`,
                                              recordedBlob.type || "video/webm"
                                            )
                                          }
                                        >
                                          Upload Video to Drive
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Step C: Remarks & Final Save */}
                          <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                              3. Loading Remarks *
                            </label>
                            <textarea
                              rows={2}
                              value={remarks}
                              onChange={(e) => setRemarks(e.target.value)}
                              placeholder="Note truck condition, seal number, or any item discrepancy..."
                              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>

                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setActiveTask(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              isLoading={busyKey === `submit-${t.id}`}
                              loadingText="Saving..."
                              onClick={() => void handleSubmitTaskEvidence()}
                              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            >
                              Complete &amp; Save Loading Proof
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

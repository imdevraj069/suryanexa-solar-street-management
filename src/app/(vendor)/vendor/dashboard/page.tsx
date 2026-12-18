'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Wrench, CheckCircle2, PackageCheck, MapPin, Truck, Users, ExternalLink, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

interface ProjectRow { id: string; name: string; code: string; }
interface SiteRow { id: string; pole_id: string; village_name: string | null; }
interface MemberRow { user_id: string; org_role: string; profiles: { full_name: string | null; email: string | null } | null; }
interface TaskRow {
  id: string;
  stage_name: string;
  pole_sequence: number;
  status: string;
  survey_id: string;
  assigned_to: string | null;
  installation_evidence?: { id: string; drive_file_id: string | null; remarks: string | null }[];
}
interface ConsignmentItemRow { id: string; item_name: string; requested_qty: number; loaded_qty: number | null; }
interface TripAllocationRow { consignment_item_id: string; allocated_qty: number; loaded_qty: number | null; }
interface TripRow {
  id: string;
  shipment_number: number | null;
  vehicle_number: string;
  vehicle_label: string | null;
  status: string;
  trip_item_allocations?: TripAllocationRow[];
}
interface ConsignmentRow {
  id: string;
  consignment_number: string;
  vehicle_number: string | null;
  status: string;
  consignment_items?: ConsignmentItemRow[];
  trips?: TripRow[];
}
interface DiscrepancyRow {
  id: string;
  item_name: string;
  expected_qty: number;
  received_qty: number;
  shortage_qty: number;
  damage_qty: number;
  status: string;
}

export default function VendorDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [consignments, setConsignments] = useState<ConsignmentRow[]>([]);
  const [discrepancies, setDiscrepancies] = useState<DiscrepancyRow[]>([]);
  const [selectedSite, setSelectedSite] = useState('');
  const [selectedInstaller, setSelectedInstaller] = useState('');
  const [stageName, setStageName] = useState('Foundation Excavation');
  const [poleSeq, setPoleSeq] = useState(1);

  // Item-wise receipt modal state (no silent 1-click auto-fill)
  const [receiptTarget, setReceiptTarget] = useState<ConsignmentRow | null>(null);
  const [receiptQtyMap, setReceiptQtyMap] = useState<Record<string, { received: number; damaged: number }>>({});
  const [receiptNotes, setReceiptNotes] = useState('');
  const [submittingReceipt, setSubmittingReceipt] = useState(false);

  async function loadData() {
    setLoading(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data: memberships } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .eq('status', 'active');

    const orgIds = (memberships ?? []).map((m) => m.organization_id as string);
    if (orgIds.length > 0) {
      const [{ data: parts }, { data: orgMembers }, { data: pkgs }] = await Promise.all([
        supabase.from('project_participants').select('projects(id, name, code)').in('organization_id', orgIds),
        supabase.from('organization_members').select('user_id, org_role, profiles(full_name, email)').in('organization_id', orgIds).eq('status', 'active'),
        supabase.from('supply_packages').select('id').in('vendor_org_id', orgIds),
      ]);

      setMembers((orgMembers as unknown as MemberRow[]) ?? []);

      const projList = (parts ?? [])
        .map((p) => p.projects as unknown as ProjectRow | null)
        .filter((x): x is ProjectRow => x !== null);
      setProjects(projList);

      const projIds = projList.map((p) => p.id);
      if (projIds.length > 0) {
        const { data: approvedSites } = await supabase
          .from('surveys')
          .select('id, pole_id, village_name')
          .in('project_id', projIds)
          .eq('review_status', 'approved');
        const siteList = (approvedSites as SiteRow[]) ?? [];
        setSites(siteList);
        if (siteList.length > 0 && !selectedSite) setSelectedSite(siteList[0].id);

        const siteIds = siteList.map((s) => s.id);
        if (siteIds.length > 0) {
          const { data: taskRows } = await supabase
            .from('installation_tasks')
            .select('id, stage_name, pole_sequence, status, survey_id, assigned_to, installation_evidence(id, drive_file_id, remarks)')
            .in('survey_id', siteIds)
            .order('created_at', { ascending: false });
          setTasks((taskRows as unknown as TaskRow[]) ?? []);
        }
      }

      const pkgIds = (pkgs ?? []).map((p) => p.id as string);
      if (pkgIds.length > 0) {
        const { data: consRows } = await supabase
          .from('consignments')
          .select('id, consignment_number, vehicle_number, status, consignment_items(id, item_name, requested_qty, loaded_qty), trips(id, shipment_number, vehicle_number, vehicle_label, status, trip_item_allocations(consignment_item_id, allocated_qty, loaded_qty))')
          .in('supply_package_id', pkgIds)
          .order('created_at', { ascending: false });
        const cList = (consRows as unknown as ConsignmentRow[]) ?? [];
        setConsignments(cList);

        const cIds = cList.map((c) => c.id);
        if (cIds.length > 0) {
          const { data: discRows } = await supabase
            .from('discrepancies')
            .select('id, item_name, expected_qty, received_qty, shortage_qty, damage_qty, status')
            .in('consignment_id', cIds)
            .order('created_at', { ascending: false });
          setDiscrepancies((discRows as unknown as DiscrepancyRow[]) ?? []);
        }
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

  function openReceiptModal(c: ConsignmentRow, trip?: TripRow) {
    const initial: Record<string, { received: number; damaged: number }> = {};
    const targetItems = trip && (trip.trip_item_allocations?.length ?? 0) > 0
      ? (c.consignment_items ?? []).filter((it) =>
          trip.trip_item_allocations!.some((al) => al.consignment_item_id === it.id)
        )
      : (c.consignment_items ?? []);

    for (const it of targetItems) {
      initial[it.id] = { received: 0, damaged: 0 };
    }
    setReceiptQtyMap(initial);
    setReceiptNotes('');
    setReceiptTarget({ ...c, consignment_items: targetItems, selectedTripId: trip?.id } as ConsignmentRow & { selectedTripId?: string });
  }

  async function submitItemWiseReceipt() {
    if (!receiptTarget) return;
    const items = receiptTarget.consignment_items ?? [];
    if (items.length === 0) {
      toast.error('Consignment has no line items to reconcile.');
      return;
    }
    for (const it of items) {
      const entry = receiptQtyMap[it.id];
      if (!entry || entry.received < 0 || entry.damaged < 0) {
        toast.error(`Enter valid non-negative quantities for ${it.item_name}`);
        return;
      }
    }

    setSubmittingReceipt(true);
    const supabase = createClient();
    const selectedTripId = (receiptTarget as ConsignmentRow & { selectedTripId?: string }).selectedTripId ?? null;
    const { error } = await supabase.rpc('submit_delivery_receipt', {
      p_consignment_id: receiptTarget.id,
      p_items: items.map((it) => ({
        consignment_item_id: it.id,
        received_qty: receiptQtyMap[it.id].received,
        damage_qty: receiptQtyMap[it.id].damaged,
      })),
      p_notes: receiptNotes.trim() || 'Physical unloading receipt submitted by Vendor',
      p_idempotency_key: `vendor-receipt-${receiptTarget.id}-${selectedTripId ?? 'all'}-${Date.now()}`,
      p_evidence_drive_id: null,
      p_trip_id: selectedTripId,
    });
    setSubmittingReceipt(false);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Delivery receipt submitted for ${receiptTarget.consignment_number}`);
    setReceiptTarget(null);
    void loadData();
  }

  async function assignTask() {
    if (!selectedSite) { toast.error('Select an approved site first'); return; }
    const supabase = createClient();
    const { error } = await supabase.from('installation_tasks').insert({
      survey_id: selectedSite,
      stage_name: stageName,
      pole_sequence: poleSeq,
      assigned_to: selectedInstaller || null,
      status: 'not_started',
    });
    if (error) { toast.error(error.message); return; }
    toast.success('Installation task assigned');
    void loadData();
  }

  async function reviewTask(taskId: string, decision: 'approved' | 'rework_required') {
    const supabase = createClient();
    const { error } = await supabase.rpc('review_installation_task', {
      p_task_id: taskId,
      p_decision: decision,
      p_notes: decision === 'approved' ? 'Verified by Vendor Supervisor' : 'Rework requested',
    });
    if (error) { toast.error(error.message); return; }
    toast.success(`Task marked ${decision.replace('_', ' ')}`);
    void loadData();
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-10 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vendor Operations Portal</h1>
          <p className="text-sm text-slate-500">Incoming deliveries, item-wise reconciliation, installation allocation &amp; evidence review</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => router.push('/vendor/warehouse')} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700">
            Warehouse &amp; Clusters
          </button>
          <button onClick={() => router.push('/vendor/installations')} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">
            Dynamic Installations
          </button>
          <button onClick={() => void loadData()} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium">
            Refresh
          </button>
          <button
            onClick={async () => {
              const sb = createClient();
              await sb.auth.signOut();
              router.replace('/login');
            }}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 bg-white rounded-xl border border-slate-200 text-sm text-slate-500">Loading Vendor workspace...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 text-slate-500 text-xs uppercase font-semibold"><MapPin className="w-4 h-4" /> Projects</div>
              <div className="text-2xl font-bold mt-1">{projects.length}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 text-slate-500 text-xs uppercase font-semibold"><Truck className="w-4 h-4" /> Consignments</div>
              <div className="text-2xl font-bold mt-1">{consignments.length}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 text-slate-500 text-xs uppercase font-semibold"><Wrench className="w-4 h-4" /> Install Tasks</div>
              <div className="text-2xl font-bold mt-1">{tasks.length}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 text-slate-500 text-xs uppercase font-semibold"><Users className="w-4 h-4" /> Team</div>
              <div className="text-2xl font-bold mt-1">{members.length}</div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2"><PackageCheck className="w-4 h-4" /> Incoming Consignments &amp; Item-Wise Delivery Receipts</h2>
            {consignments.length === 0 ? (
              <p className="text-sm text-slate-500">No incoming consignments assigned yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {consignments.map((c) => {
                  const receivableTrips = (c.trips ?? []).filter((t) =>
                    ['assigned', 'active', 'completed'].includes(t.status)
                  );
                  return (
                    <div key={c.id} className="py-3 space-y-2 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="font-semibold text-slate-900">{c.consignment_number}</span>
                          <span className="text-slate-500 ml-2">Vehicle: {c.vehicle_number || 'Pending'} · Status: {c.status} · Shipments: {c.trips?.length ?? 0}</span>
                        </div>
                        {receivableTrips.length === 0 && ['cleared', 'in_transit', 'partially_received'].includes(c.status) && (
                          <button onClick={() => openReceiptModal(c)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium">
                            Inspect &amp; Record Receipt
                          </button>
                        )}
                      </div>
                      {receivableTrips.length > 0 && ['cleared', 'in_transit', 'partially_received'].includes(c.status) && (
                        <div className="pl-3 border-l-2 border-slate-200 space-y-1.5">
                          {receivableTrips.map((tr) => (
                            <div key={tr.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-slate-700">
                                <b>{tr.vehicle_label || `Shipment #${tr.shipment_number ?? 1}`}</b> · {tr.vehicle_number} · Status: <b>{tr.status}</b>
                              </span>
                              {tr.status !== 'completed' ? (
                                <button onClick={() => openReceiptModal(c, tr)} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium">
                                  Record Receipt (Shipment #{tr.shipment_number ?? 1})
                                </button>
                              ) : (
                                <span className="text-emerald-700 font-semibold">Received ✓</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {discrepancies.length > 0 && (
            <div className="bg-white p-6 rounded-xl border border-amber-200 space-y-3">
              <h2 className="font-semibold text-amber-900 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Open Discrepancies ({discrepancies.length})</h2>
              <div className="divide-y divide-slate-100 text-sm">
                {discrepancies.map((d) => (
                  <div key={d.id} className="py-2 flex flex-wrap justify-between gap-2">
                    <span className="font-medium text-slate-900">{d.item_name}</span>
                    <span className="text-slate-600">Expected {d.expected_qty} · Received {d.received_qty} · Shortage {d.shortage_qty} · Damaged {d.damage_qty} · <b>{d.status}</b></span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2"><Wrench className="w-4 h-4" /> Assign Installation Task</h2>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <select value={selectedSite} onChange={(e) => setSelectedSite(e.target.value)} className="border rounded-lg px-3 py-2 text-sm">
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.pole_id} ({s.village_name || 'Site'})</option>
                ))}
              </select>
              <select value={stageName} onChange={(e) => setStageName(e.target.value)} className="border rounded-lg px-3 py-2 text-sm">
                <option>Foundation Excavation</option>
                <option>Concrete Foundation</option>
                <option>Pole Erection</option>
                <option>Panel &amp; Battery Mounting</option>
                <option>Luminaire &amp; Wiring</option>
                <option>Dusk-to-Dawn Commissioning</option>
              </select>
              <input type="number" min={1} value={poleSeq} onChange={(e) => setPoleSeq(Number(e.target.value) || 1)} className="border rounded-lg px-3 py-2 text-sm" placeholder="Pole #" />
              <select value={selectedInstaller} onChange={(e) => setSelectedInstaller(e.target.value)} className="border rounded-lg px-3 py-2 text-sm">
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.profiles?.full_name || m.profiles?.email || m.user_id}</option>
                ))}
              </select>
              <button onClick={() => void assignTask()} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">
                Assign Task
              </button>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Installation Tasks &amp; Evidence Review</h2>
            {tasks.length === 0 ? (
              <p className="text-sm text-slate-500">No installation tasks yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-semibold text-slate-900">{t.stage_name}</span>
                      <span className="text-slate-500 ml-2">Pole #{t.pole_sequence} · {t.status}</span>
                      {t.installation_evidence?.[0]?.drive_file_id && (
                        <a
                          href={`https://drive.google.com/file/d/${t.installation_evidence[0].drive_file_id}/view`}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-3 inline-flex items-center gap-1 text-indigo-600 text-xs underline"
                        >
                          View Evidence <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {t.status === 'submitted_for_review' && (
                      <div className="flex gap-2">
                        <button onClick={() => void reviewTask(t.id, 'approved')} className="px-3 py-1 rounded bg-emerald-600 text-white text-xs">Approve</button>
                        <button onClick={() => void reviewTask(t.id, 'rework_required')} className="px-3 py-1 rounded bg-amber-600 text-white text-xs">Request Rework</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {receiptTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Record Physical Delivery Receipt · {receiptTarget.consignment_number}</h3>
            <p className="text-xs text-slate-500">Enter actual physically counted received and damaged quantities for each item.</p>
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {(receiptTarget.consignment_items ?? []).map((it) => (
                <div key={it.id} className="p-3 rounded-lg border border-slate-200 space-y-2">
                  <div className="text-sm font-semibold text-slate-900">{it.item_name} <span className="text-xs font-normal text-slate-500">(Expected: {it.loaded_qty || it.requested_qty})</span></div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs text-slate-600">
                      Received Qty
                      <input
                        type="number"
                        min={0}
                        value={receiptQtyMap[it.id]?.received ?? 0}
                        onChange={(e) => setReceiptQtyMap((prev) => ({ ...prev, [it.id]: { ...prev[it.id], received: Math.max(0, Number(e.target.value)) } }))}
                        className="mt-1 w-full border rounded px-2 py-1 text-sm"
                      />
                    </label>
                    <label className="text-xs text-slate-600">
                      Damaged Qty
                      <input
                        type="number"
                        min={0}
                        value={receiptQtyMap[it.id]?.damaged ?? 0}
                        onChange={(e) => setReceiptQtyMap((prev) => ({ ...prev, [it.id]: { ...prev[it.id], damaged: Math.max(0, Number(e.target.value)) } }))}
                        className="mt-1 w-full border rounded px-2 py-1 text-sm"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <textarea
              value={receiptNotes}
              onChange={(e) => setReceiptNotes(e.target.value)}
              placeholder="Unloading remarks / discrepancy notes..."
              rows={2}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setReceiptTarget(null)} className="px-4 py-2 rounded-lg border text-sm">Cancel</button>
              <button disabled={submittingReceipt} onClick={() => void submitItemWiseReceipt()} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium">
                {submittingReceipt ? 'Submitting...' : 'Submit Physical Receipt'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

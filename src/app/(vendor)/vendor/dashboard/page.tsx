'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { Wrench, CheckCircle2, PackageCheck, MapPin, Truck, Users, ExternalLink } from 'lucide-react';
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
interface ConsignmentRow {
  id: string;
  consignment_number: string;
  vehicle_number: string | null;
  status: string;
  consignment_items?: { id: string; item_name: string; requested_qty: number; loaded_qty: number | null }[];
}

export default function VendorDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [consignments, setConsignments] = useState<ConsignmentRow[]>([]);
  const [selectedSite, setSelectedSite] = useState('');
  const [selectedInstaller, setSelectedInstaller] = useState('');
  const [stageName, setStageName] = useState('Foundation Excavation');
  const [poleSeq, setPoleSeq] = useState(1);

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
          .select('id, consignment_number, vehicle_number, status, consignment_items(id, item_name, requested_qty, loaded_qty)')
          .in('supply_package_id', pkgIds)
          .order('created_at', { ascending: false });
        setConsignments((consRows as unknown as ConsignmentRow[]) ?? []);
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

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

  async function confirmReceipt(c: ConsignmentRow) {
    const supabase = createClient();
    const items = (c.consignment_items ?? []).map((it) => ({
      consignment_item_id: it.id,
      received_qty: it.loaded_qty ?? it.requested_qty,
      damage_qty: 0,
    }));
    const { error } = await supabase.rpc('submit_delivery_receipt', {
      p_consignment_id: c.id,
      p_items: items,
      p_notes: 'Confirmed via Vendor Portal',
      p_idempotency_key: `vendor-receipt-${c.id}`,
    });
    if (error) { toast.error(error.message); return; }
    toast.success(`Delivery receipt submitted for ${c.consignment_number}`);
    void loadData();
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-10 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vendor Operations Portal</h1>
          <p className="text-sm text-slate-500">Incoming deliveries, installation allocation, evidence review, and team oversight</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void loadData()} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium">
            Refresh
          </button>
          <button
            onClick={async () => {
              const sb = createClient();
              await sb.auth.signOut();
              router.replace("/login");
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
            <h2 className="font-semibold text-slate-900 flex items-center gap-2"><PackageCheck className="w-4 h-4" /> Incoming Consignments & Delivery Receipts</h2>
            {consignments.length === 0 ? (
              <p className="text-sm text-slate-500">No incoming consignments assigned yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {consignments.map((c) => (
                  <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-semibold text-slate-900">{c.consignment_number}</span>
                      <span className="text-slate-500 ml-2">Vehicle: {c.vehicle_number || 'Pending'} · Status: {c.status}</span>
                    </div>
                    {['cleared', 'in_transit'].includes(c.status) && (
                      <button onClick={() => void confirmReceipt(c)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium">
                        Confirm Delivery Receipt
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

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
            <h2 className="font-semibold text-slate-900 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Installation Tasks & Evidence Review</h2>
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
    </div>
  );
}

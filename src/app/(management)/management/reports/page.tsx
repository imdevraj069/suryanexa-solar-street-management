"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { exportTabularReportPdf } from "@/features/management/utils/pdfExport";
import { downloadCsvFile } from "@/lib/formatters";
import { installationService } from "@/services/management/installationService";
import {
  reportService,
  type PrebuiltReportType,
} from "@/services/management/reportService";
import type { Project } from "@/types";

const REPORT_CARDS: Array<{
  type: PrebuiltReportType;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    type: "CONSIGNMENT_REGISTER",
    label: "Consignment Register",
    description: "End-to-end log of verified, active, and completed dispatches.",
    icon: FileSpreadsheet,
  },
  {
    type: "DELAYED_SHIPMENTS",
    label: "Delayed Shipments",
    description: "In-transit trucks exceeding contracted route TAT or halted.",
    icon: Clock,
  },
  {
    type: "DISCREPANCY_SUMMARY",
    label: "Discrepancy Summary",
    description: "Shortage, damage, and resolution turnaround log.",
    icon: AlertTriangle,
  },
  {
    type: "VENDOR_SCORECARDS",
    label: "Vendor Scorecards",
    description: "On-time dispatch, resubmission rate, and verification speed.",
    icon: BarChart3,
  },
  {
    type: "INSTALLATION_PROGRESS",
    label: "Installation Progress",
    description: "Site-wise pole installation %, current stage, and QC status.",
    icon: MapPin,
  },
  {
    type: "AUDIT_LOG",
    label: "Audit Log Export",
    description: "Latest system governance events across staff and field ops.",
    icon: History,
  },
];

export default function ReportsPage() {
  const [selectedType, setSelectedType] =
    useState<PrebuiltReportType>("CONSIGNMENT_REGISTER");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<{
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }>({ title: "Consignment Register", headers: [], rows: [] });

  const loadProjects = useCallback(async () => {
    try {
      const list = await installationService.listProjects();
      setProjects(list);
    } catch {
      // Ignore silent filter preload error
    }
  }, []);

  const runReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await reportService.generateReport(selectedType, {
        projectId: projectId === "ALL" ? undefined : projectId,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setReport(data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate report."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedType, projectId, fromDate, toDate]);

  useEffect(() => {
    const t1 = window.setTimeout(() => void loadProjects(), 0);
    const t2 = window.setTimeout(() => void runReport(), 0);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [loadProjects, runReport]);

  const projectOptions = [
    { value: "ALL", label: "All Projects" },
    ...projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })),
  ];

  const handleExportCsv = () => {
    downloadCsvFile(
      `SuryaNEXA-${selectedType.toLowerCase()}.csv`,
      report.headers,
      report.rows
    );
    toast.success(`Downloaded CSV (${report.rows.length} rows).`);
  };

  const handleExportPdf = () => {
    exportTabularReportPdf({
      title: report.title,
      headers: report.headers,
      rows: report.rows,
      filename: `SuryaNEXA-${selectedType.toLowerCase()}.pdf`,
    });
    toast.success("Downloaded PDF report.");
  };

  return (
    <div className="space-y-5">
      <ManagementBreadcrumbs
        items={[
          { label: "Dashboard", href: "/management/dashboard" },
          { label: "Reports & Exports" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Operational Reports & Exports
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            Prebuilt audit-ready MIS packs with project/date scoping, CSV dump,
            and formatted PDF export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleExportCsv}
            disabled={loading || report.rows.length === 0}
          >
            Export CSV
          </Button>
          <Button
            type="button"
            leftIcon={<FileText className="h-4 w-4" />}
            onClick={handleExportPdf}
            disabled={loading || report.rows.length === 0}
          >
            Export PDF
          </Button>
        </div>
      </div>

      {/* Report Selector Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {REPORT_CARDS.map((card) => {
          const Icon = card.icon;
          const active = selectedType === card.type;
          return (
            <button
              key={card.type}
              type="button"
              onClick={() => setSelectedType(card.type)}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                active
                  ? "border-emerald-600 bg-emerald-50/70 shadow-sm ring-1 ring-emerald-600/20"
                  : "border-[#ece8dc] bg-white hover:border-zinc-300 shadow-xs"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${
                    active
                      ? "bg-emerald-700 text-white"
                      : "bg-[#FAF8F3] text-zinc-700"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                {active && <Badge variant="emerald">Selected</Badge>}
              </div>
              <h2 className="mt-3 font-display text-sm font-bold text-zinc-950">
                {card.label}
              </h2>
              <p className="mt-1 font-sans text-xs text-zinc-500 leading-relaxed">
                {card.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-3 items-end">
          <Select
            label="Project Scope"
            value={projectId}
            onChange={setProjectId}
            options={projectOptions}
          />
          <label className="space-y-1.5 font-sans text-xs font-semibold text-zinc-800">
            <span>From Date</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-10 sm:h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs sm:text-sm text-zinc-800 focus:border-emerald-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5 font-sans text-xs font-semibold text-zinc-800">
            <span>To Date</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-10 sm:h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs sm:text-sm text-zinc-800 focus:border-emerald-500 focus:outline-none"
            />
          </label>
        </div>
      </div>

      {/* Preview Table */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="rounded-2xl border border-[#ece8dc] bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-zinc-950">
              {report.title}
            </h2>
            <Badge variant="slate">{report.rows.length} rows</Badge>
          </div>

          {report.rows.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF8F3] p-6 text-center font-sans text-sm text-zinc-500">
              No records match the current report filters.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 font-sans text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      {report.headers.map((h) => (
                        <th key={h} className="py-3 pr-4 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 font-sans text-xs sm:text-[13px]">
                    {report.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-zinc-50/70">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-3 pr-4 ${
                              cIdx === 0
                                ? "font-semibold text-zinc-950 whitespace-nowrap"
                                : "text-zinc-700"
                            }`}
                          >
                            {String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="space-y-3 lg:hidden">
                {report.rows.map((row, rIdx) => (
                  <div
                    key={rIdx}
                    className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-1.5"
                  >
                    {row.map((cell, cIdx) => (
                      <div
                        key={cIdx}
                        className="flex items-start justify-between gap-3 text-xs"
                      >
                        <span className="font-semibold text-zinc-500 shrink-0">
                          {report.headers[cIdx]}
                        </span>
                        <span className="text-right font-medium text-zinc-900">
                          {String(cell)}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

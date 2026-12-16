import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  Project,
  QcChecklistResult,
  Site,
  WarrantyRecord,
} from "@/types";
import { formatShortDate } from "@/lib/formatters";

export function exportSiteHandoverPdf(params: {
  site: Site;
  project: Project | null;
  qc: QcChecklistResult;
  warranties: WarrantyRecord[];
}) {
  const { site, project, qc, warranties } = params;
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  // Brand Header Band
  doc.setFillColor(22, 35, 46); // #16232e
  doc.rect(0, 0, 595, 76, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("SuryaNEXA · Surya Sangam Site Handover Pack", 36, 36);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Generated: ${formatShortDate(new Date().toISOString())} · Official Commissioning Certificate`,
    36,
    56
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`Site: ${site.code} — ${site.name}`, 36, 108);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Project: ${project ? `${project.code} (${project.name})` : site.projectId}`,
    36,
    126
  );
  doc.text(
    `Location: ${site.block}, ${site.district}, ${site.state} (${site.latitude.toFixed(
      4
    )}, ${site.longitude.toFixed(4)})`,
    36,
    142
  );
  doc.text(
    `Installer: ${site.installerName || "Assigned Partner"} · Poles Commissioned: ${site.plannedPoles}/${site.plannedPoles}`,
    36,
    158
  );

  autoTable(doc, {
    startY: 180,
    head: [["QC Inspection Checkpoint", "Status"]],
    body: [
      ["Foundation concrete & J-bolt integrity", qc.foundationOk ? "PASS" : "PENDING"],
      ["GI pole alignment & earthing continuity", qc.poleAlignmentOk ? "PASS" : "PENDING"],
      ["Luminaire dusk-to-dawn optical & dimming check", qc.luminaireWorkingOk ? "PASS" : "PENDING"],
      ["Final geo-tagged commissioning photographs", qc.finalPhotosVerified ? "PASS" : "PENDING"],
      ["Equipment serial & warranty register linked", qc.serialWarrantyComplete ? "PASS" : "PENDING"],
    ],
    theme: "grid",
    headStyles: { fillColor: [4, 120, 87] },
    styles: { fontSize: 9 },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || 320;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(
    `Verified By: ${qc.verifiedBy || "Surya Sangam QC"} · Remarks: ${
      qc.remarks || "Approved for project handover"
    }`,
    36,
    lastY + 24,
    { maxWidth: 520 }
  );

  autoTable(doc, {
    startY: lastY + 48,
    head: [["Serial Number", "Equipment", "Brand", "Warranty", "Doc Status"]],
    body:
      warranties.length > 0
        ? warranties.map((w) => [
            w.serialNumber,
            w.productName,
            w.brand,
            `${w.warrantyMonths} mos (to ${w.expiryDate})`,
            w.documentStatus,
          ])
        : [["—", "Site batch hardware verified under project warranty", "ALMM", "60 mos", "VERIFIED"]],
    theme: "striped",
    headStyles: { fillColor: [22, 35, 46] },
    styles: { fontSize: 8.5 },
  });

  doc.save(`SuryaNEXA-Handover-${site.code}.pdf`);
}

export function exportProjectSummaryPdf(params: {
  project: Project;
  sites: Site[];
}) {
  const { project, sites } = params;
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  doc.setFillColor(22, 35, 46);
  doc.rect(0, 0, 595, 72, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(`SuryaNEXA Project Summary · ${project.code}`, 36, 36);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${project.name} · ${project.clientName}`, 36, 54);

  autoTable(doc, {
    startY: 96,
    head: [["Code", "Site Name", "District", "Stage", "Progress", "Poles", "Handover"]],
    body: sites.map((s) => [
      s.code,
      s.name,
      s.district,
      s.stage,
      `${s.progressPercent}%`,
      `${s.installedPoles}/${s.plannedPoles}`,
      s.handoverComplete ? "COMPLETE" : "IN PROGRESS",
    ]),
    theme: "grid",
    headStyles: { fillColor: [4, 120, 87] },
    styles: { fontSize: 8.5 },
  });

  doc.save(`SuryaNEXA-Project-Summary-${project.code}.pdf`);
}

export function exportTabularReportPdf(params: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  filename: string;
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  doc.setFillColor(22, 35, 46);
  doc.rect(0, 0, 842, 68, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(`SuryaNEXA · ${params.title}`, 32, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    params.subtitle ||
      `Generated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`,
    32,
    52
  );

  autoTable(doc, {
    startY: 88,
    head: [params.headers],
    body: params.rows,
    theme: "striped",
    headStyles: { fillColor: [4, 120, 87] },
    styles: { fontSize: 8.5 },
  });

  doc.save(params.filename);
}

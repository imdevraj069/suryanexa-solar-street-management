import type { AgreementTemplate, PurchaseOrder, SignedAgreement } from "@/types";
import { formatDateTime } from "@/lib/formatters";

export async function downloadSignedAgreementPdf(
  po: PurchaseOrder,
  template: AgreementTemplate,
  signed: SignedAgreement
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;

  let y = 56;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(6, 78, 59);
  doc.text("SuryaNEXA — Vendor Supply Agreement", margin, y);
  y += 20;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(82, 82, 91);
  doc.text(
    `PO Reference: ${po.id}  |  Project: ${po.projectName}  |  Template v${template.version}`,
    margin,
    y
  );
  y += 24;

  doc.setDrawColor(212, 212, 216);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(24, 24, 27);
  doc.text(template.title, margin, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(39, 39, 42);
  const lines = doc.splitTextToSize(template.bodyText, maxWidth);
  for (const line of lines) {
    if (y > 760) {
      doc.addPage();
      y = 56;
    }
    doc.text(line, margin, y);
    y += 14;
  }

  y += 20;
  if (y > 700) {
    doc.addPage();
    y = 56;
  }
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(margin, y, maxWidth, 92, 8, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(6, 78, 59);
  doc.text("Digital Execution Record", margin + 16, y + 24);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(`Supplier: ${signed.vendorCompany}`, margin + 16, y + 44);
  doc.text(`Signed By: ${signed.typedSignatureName}`, margin + 16, y + 60);
  doc.text(
    `Timestamp (IST): ${formatDateTime(signed.acceptedAt)}  |  Source IP: ${signed.acceptedFromIp}`,
    margin + 16,
    y + 76
  );

  doc.save(`${po.id}-Agreement-v${template.version}.pdf`);
}

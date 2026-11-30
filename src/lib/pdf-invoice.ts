import type { BookingRecord } from "@/types";
import { CONTACT_INFO } from "@/lib/feature-flags";

function escapePdfText(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/₹/g, "INR ")
    .replace(/[^\x20-\x7E]/g, " ");
}

function formatInrAscii(amount: number): string {
  return `INR ${amount.toLocaleString("en-IN")}`;
}

/**
 * Generates a valid, dependency-free PDF 1.4 Indian GST Tax Invoice
 * featuring Company GSTIN, SAC 998552, CGST (2.5%), SGST (2.5%), and Int'l TCS.
 */
export function generateGstInvoicePdf(booking: BookingRecord): Buffer {
  const cgst = booking.cgstAmount ?? Math.floor(booking.gstAmount / 2);
  const sgst = booking.sgstAmount ?? booking.gstAmount - cgst;
  const taxable = booking.baseAmount - (booking.b2bDiscount || 0);

  const lines: Array<{ text: string; size?: number; bold?: boolean; y: number }> = [
    { text: "VOYAGO HOLIDAYS — TAX INVOICE (INDIAN GST / CGST / SGST)", size: 15, bold: true, y: 790 },
    { text: `${CONTACT_INFO.legalEntityName} | ${CONTACT_INFO.city}`, size: 9.5, y: 772 },
    { text: `Supplier GSTIN: ${CONTACT_INFO.companyGstin}   |   SAC Code: ${CONTACT_INFO.sacCode} (Tour Operator Services)`, size: 9.5, bold: true, y: 756 },
    { text: `Place of Supply: ${CONTACT_INFO.placeOfSupply}   |   Support: ${CONTACT_INFO.supportEmail}   |   Toll-Free: ${CONTACT_INFO.tollFree}`, size: 8.5, y: 742 },
    { text: "----------------------------------------------------------------------------------------------------", size: 9, y: 728 },
    { text: `Invoice / Booking Ref: ${booking.bookingRef}`, size: 11, bold: true, y: 708 },
    { text: `Invoice Date: ${new Date(booking.createdAt).toLocaleDateString("en-IN")}    |    Customer Type: ${booking.customerType}`, size: 10, y: 692 },
    { text: `Booking Status: ${booking.bookingStatus}    |    Payment Mode: ${booking.paymentMethod}`, size: 10, y: 676 },
    { text: "BILL TO (CUSTOMER DETAILS):", size: 10.5, bold: true, y: 648 },
    { text: `Name: ${booking.contactName}`, size: 10, y: 632 },
    { text: `Email: ${booking.contactEmail}    |    Phone: ${booking.contactPhone}`, size: 10, y: 616 },
  ];

  let cursorY = 600;
  if (booking.companyName || booking.gstin) {
    lines.push({
      text: `Buyer Company: ${booking.companyName || "N/A"}    |    Buyer GSTIN: ${booking.gstin || "N/A"}`,
      size: 10,
      y: cursorY,
    });
    cursorY -= 16;
  }
  if (booking.panNumber) {
    lines.push({
      text: `Traveler PAN (Overseas Tour TCS — Form 27D): ${booking.panNumber}`,
      size: 10,
      y: cursorY,
    });
    cursorY -= 16;
  }

  cursorY -= 10;
  lines.push({ text: "PACKAGE & TRAVEL SCHEDULE:", size: 10.5, bold: true, y: cursorY });
  cursorY -= 16;
  lines.push({ text: `Package: ${booking.packageTitle}`, size: 10, y: cursorY });
  cursorY -= 16;
  lines.push({
    text: `Scope: ${booking.scope}   |   Cohort: ${booking.cohort}   |   Travel Date: ${booking.departureDate}   |   Travelers: ${booking.travelerCount}`,
    size: 9.5,
    y: cursorY,
  });

  cursorY -= 24;
  lines.push({ text: "INDIAN GST TAX BREAKDOWN (SAC 998552 — INR):", size: 10.5, bold: true, y: cursorY });
  cursorY -= 13;
  lines.push({ text: "----------------------------------------------------------------------------------------------------", size: 9, y: cursorY });
  cursorY -= 18;
  lines.push({ text: `Base Package Fare (${booking.travelerCount} pax)                :  ${formatInrAscii(booking.baseAmount)}`, size: 10, y: cursorY });
  cursorY -= 16;
  if (booking.b2bDiscount > 0) {
    lines.push({ text: `Less: B2B Corporate Group Discount          : -${formatInrAscii(booking.b2bDiscount)}`, size: 10, y: cursorY });
    cursorY -= 16;
  }
  lines.push({ text: `Taxable Value (Tour Operator Services)      :  ${formatInrAscii(taxable)}`, size: 10, bold: true, y: cursorY });
  cursorY -= 16;
  lines.push({ text: `Add: CGST @ 2.5% (Central GST)              :  ${formatInrAscii(cgst)}`, size: 10, y: cursorY });
  cursorY -= 16;
  lines.push({ text: `Add: SGST @ 2.5% (Tamil Nadu State GST)     :  ${formatInrAscii(sgst)}`, size: 10, y: cursorY });
  cursorY -= 16;
  lines.push({ text: `Total GST (5.0% = CGST 2.5% + SGST 2.5%)    :  ${formatInrAscii(booking.gstAmount)}`, size: 10, bold: true, y: cursorY });
  cursorY -= 16;
  if (booking.tcsAmount > 0) {
    lines.push({ text: `Add: Overseas Tour TCS @ 5% (Form 27D)      :  ${formatInrAscii(booking.tcsAmount)}`, size: 10, y: cursorY });
    cursorY -= 16;
  }
  lines.push({ text: "----------------------------------------------------------------------------------------------------", size: 9, y: cursorY });
  cursorY -= 20;
  lines.push({ text: `GRAND TOTAL PAYABLE / PAID (INR)            :  ${formatInrAscii(booking.grandTotal)}`, size: 12, bold: true, y: cursorY });

  cursorY -= 32;
  lines.push({ text: "DECLARATION & COMPLIANCE NOTES:", size: 10, bold: true, y: cursorY });
  cursorY -= 14;
  lines.push({ text: `1. Supplier GSTIN ${CONTACT_INFO.companyGstin} is a placeholder registration for educational demonstration.`, size: 8.5, y: cursorY });
  cursorY -= 13;
  lines.push({ text: "2. Tax charged under Tour Operator Services (SAC 998552) @ 5% GST split equally into CGST 2.5% & SGST 2.5%.", size: 8.5, y: cursorY });
  cursorY -= 13;
  lines.push({ text: "3. Girls-only & Boys-only trips require Government ID verification within 24 hours of booking.", size: 8.5, y: cursorY });
  cursorY -= 13;
  lines.push({ text: `4. ${CONTACT_INFO.educationalNotice}`, size: 8.5, y: cursorY });

  const streamOps = [
    "BT",
    ...lines.map((line) => {
      const font = line.bold ? "/F2" : "/F1";
      const size = line.size ?? 10;
      return `${font} ${size} Tf 1 0 0 1 48 ${line.y} Tm (${escapePdfText(line.text)}) Tj`;
    }),
    "ET",
  ].join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamOps, "utf8")} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}

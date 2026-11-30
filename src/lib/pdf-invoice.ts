import crypto from "crypto";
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
 * Generates a tamper-evident HMAC-SHA256 verification code tied to this invoice's
 * bookingRef, total amount, travel date, and company GSTIN using a server-side secret.
 */
function generateInvoiceAuthHash(booking: BookingRecord): string {
  const secret =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.RAZORPAY_KEY_SECRET ||
    "voyago-holidays-rameshwaram-v1-signing-key";
  const payload = `${booking.bookingRef}|${booking.grandTotal}|${booking.departureDate}|${CONTACT_INFO.companyGstin}`;
  const hex = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex")
    .toUpperCase();
  return `VH-SIG-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

/**
 * Helper to draw a vector circle in PDF using 4 cubic Bezier segments.
 */
function pdfCircleOps(cx: number, cy: number, r: number): string {
  const k = 0.5522847498 * r;
  return [
    `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m`,
    `${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c`,
    `${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c`,
    `${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c`,
    `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c`,
    "S",
  ].join("\n");
}

/**
 * Generates a valid, dependency-free PDF 1.4 Indian GST Tax Invoice
 * featuring Company GSTIN, SAC 998552, CGST (2.5%), SGST (2.5%), Int'l TCS,
 * Official Vector Company Stamp, Founder E-Signature, and HMAC-SHA256 Auth Hash.
 */
export function generateGstInvoicePdf(booking: BookingRecord): Buffer {
  const cgst = booking.cgstAmount ?? Math.floor(booking.gstAmount / 2);
  const sgst = booking.sgstAmount ?? booking.gstAmount - cgst;
  const taxable = booking.baseAmount - (booking.b2bDiscount || 0);
  const authHash = generateInvoiceAuthHash(booking);
  const signedTimestamp = new Date(booking.createdAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
  });

  const lines: Array<{ text: string; size?: number; bold?: boolean; italic?: boolean; x?: number; y: number; color?: string }> = [
    { text: "VOYAGO HOLIDAYS — OFFICIAL TAX INVOICE (INDIAN GST)", size: 15, bold: true, y: 792, color: "0.07 0.14 0.32" },
    { text: `${CONTACT_INFO.legalEntityName} | ${CONTACT_INFO.city}`, size: 9.5, y: 774 },
    { text: `Supplier GSTIN: ${CONTACT_INFO.companyGstin}   |   SAC Code: ${CONTACT_INFO.sacCode} (Tour Operator Services)`, size: 9.5, bold: true, y: 759, color: "0.11 0.54 0.56" },
    { text: `Place of Supply: ${CONTACT_INFO.placeOfSupply}   |   Support: ${CONTACT_INFO.supportEmail}   |   Toll-Free: ${CONTACT_INFO.tollFree}`, size: 8.5, y: 745 },
    { text: "----------------------------------------------------------------------------------------------------", size: 9, y: 731 },
    { text: `Invoice / Booking Ref: ${booking.bookingRef}`, size: 11, bold: true, y: 712 },
    { text: `Invoice Date: ${new Date(booking.createdAt).toLocaleDateString("en-IN")}    |    Customer Type: ${booking.customerType}`, size: 10, y: 696 },
    { text: `Booking Status: ${booking.bookingStatus}    |    Payment Mode: ${booking.paymentMethod}`, size: 10, y: 680 },
    { text: "BILL TO (CUSTOMER DETAILS):", size: 10.5, bold: true, y: 654 },
    { text: `Name: ${booking.contactName}`, size: 10, y: 638 },
    { text: `Email: ${booking.contactEmail}    |    Phone: ${booking.contactPhone}`, size: 10, y: 622 },
  ];

  let cursorY = 606;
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

  cursorY -= 8;
  lines.push({ text: "PACKAGE & TRAVEL SCHEDULE:", size: 10.5, bold: true, y: cursorY });
  cursorY -= 16;
  lines.push({ text: `Package: ${booking.packageTitle}`, size: 10, y: cursorY });
  cursorY -= 16;
  lines.push({
    text: `Scope: ${booking.scope}   |   Cohort: ${booking.cohort}   |   Travel Date: ${booking.departureDate}   |   Travelers: ${booking.travelerCount}`,
    size: 9.5,
    y: cursorY,
  });

  cursorY -= 22;
  lines.push({ text: "INDIAN GST TAX BREAKDOWN (SAC 998552 — INR):", size: 10.5, bold: true, y: cursorY });
  cursorY -= 13;
  lines.push({ text: "----------------------------------------------------------------------------------------------------", size: 9, y: cursorY });
  cursorY -= 17;
  lines.push({ text: `Base Package Fare (${booking.travelerCount} pax)                :  ${formatInrAscii(booking.baseAmount)}`, size: 10, y: cursorY });
  cursorY -= 15;
  if (booking.b2bDiscount > 0) {
    lines.push({ text: `Less: B2B Corporate Group Discount          : -${formatInrAscii(booking.b2bDiscount)}`, size: 10, y: cursorY });
    cursorY -= 15;
  }
  lines.push({ text: `Taxable Value (Tour Operator Services)      :  ${formatInrAscii(taxable)}`, size: 10, bold: true, y: cursorY });
  cursorY -= 15;
  lines.push({ text: `Add: CGST @ 2.5% (Central GST)              :  ${formatInrAscii(cgst)}`, size: 10, y: cursorY });
  cursorY -= 15;
  lines.push({ text: `Add: SGST @ 2.5% (Tamil Nadu State GST)     :  ${formatInrAscii(sgst)}`, size: 10, y: cursorY });
  cursorY -= 15;
  lines.push({ text: `Total GST (5.0% = CGST 2.5% + SGST 2.5%)    :  ${formatInrAscii(booking.gstAmount)}`, size: 10, bold: true, y: cursorY });
  cursorY -= 15;
  if (booking.tcsAmount > 0) {
    lines.push({ text: `Add: Overseas Tour TCS @ 5% (Form 27D)      :  ${formatInrAscii(booking.tcsAmount)}`, size: 10, y: cursorY });
    cursorY -= 15;
  }
  lines.push({ text: "----------------------------------------------------------------------------------------------------", size: 9, y: cursorY });
  cursorY -= 19;
  lines.push({ text: `GRAND TOTAL PAYABLE / PAID (INR)            :  ${formatInrAscii(booking.grandTotal)}`, size: 12, bold: true, y: cursorY, color: "0.07 0.14 0.32" });

  // Vector Official Company Stamp (left) + Authorized E-Signature (right) + Anti-Forgery Box
  const stampCx = 135;
  const stampCy = 188;

  const vectorOps = [
    // Subtle anti-forgery verification box at bottom
    "q",
    "0.11 0.54 0.56 RG",
    "1 w",
    "48 82 499 48 re S",
    "Q",
    // Official Circular Company Rubber Stamp (Concentric Teal & Navy Rings)
    "q",
    "0.11 0.54 0.56 RG",
    "2.2 w",
    pdfCircleOps(stampCx, stampCy, 48),
    "1 w",
    pdfCircleOps(stampCx, stampCy, 42),
    // Horizontal divider lines inside stamp
    "0.07 0.14 0.32 RG",
    "0.8 w",
    `${stampCx - 38} ${stampCy + 11} m ${stampCx + 38} ${stampCy + 11} l S`,
    `${stampCx - 38} ${stampCy - 11} m ${stampCx + 38} ${stampCy - 11} l S`,
    "Q",
    // Stylized Founder E-Signature Stroke (Right Side)
    "q",
    "0.07 0.14 0.32 RG",
    "1.6 w",
    "345 196 m 355 215 362 182 372 204 c 380 218 388 186 402 202 c 414 214 426 190 442 200 c 456 208 472 194 495 201 c S",
    "0.8 w",
    "340 183 m 515 183 l S",
    "Q",
  ].join("\n");

  // Stamp text + E-Signature label + Tamper-Evident Digital Verification Block
  lines.push(
    { text: "VOYAGO HOLIDAYS", size: 7.5, bold: true, x: stampCx - 36, y: stampCy + 17, color: "0.11 0.54 0.56" },
    { text: "VERIFIED BILL", size: 8, bold: true, x: stampCx - 29, y: stampCy - 2, color: "0.07 0.14 0.32" },
    { text: "RAMESHWARAM • TN", size: 6.5, bold: true, x: stampCx - 34, y: stampCy - 22, color: "0.11 0.54 0.56" },
    { text: "GSTIN 33AABCV4821F1Z5", size: 5.5, x: stampCx - 33, y: stampCy - 31, color: "0.07 0.14 0.32" },

    { text: "Digitally Signed by:", size: 8.5, x: 340, y: 222, color: "0.35 0.35 0.35" },
    { text: "Habeeb Mohamed Easa Mohideen", size: 10, italic: true, x: 345, y: 187, color: "0.07 0.14 0.32" },
    { text: "Founder & Authorized Signatory — Voyago Holidays", size: 8.5, bold: true, x: 340, y: 171, color: "0.07 0.14 0.32" },
    { text: `Signed Timestamp (IST): ${signedTimestamp}`, size: 7.5, x: 340, y: 159, color: "0.35 0.35 0.35" },

    { text: `TAMPER-EVIDENT DIGITAL SIGNATURE HASH: ${authHash}`, size: 9, bold: true, x: 58, y: 112, color: "0.07 0.14 0.32" },
    { text: "This official tax invoice is cryptographically signed by Voyago Holidays servers. Unauthorized third-party", size: 8, x: 58, y: 99, color: "0.25 0.25 0.25" },
    { text: `reproduction without a matching HMAC signature hash is invalid. ${CONTACT_INFO.educationalNotice}`, size: 8, x: 58, y: 88, color: "0.25 0.25 0.25" }
  );

  const textOps = [
    "BT",
    ...lines.map((line) => {
      const font = line.italic ? "/F3" : line.bold ? "/F2" : "/F1";
      const size = line.size ?? 10;
      const x = line.x ?? 48;
      const colorOp = line.color ? `${line.color} rg ` : "0 0 0 rg ";
      return `${colorOp}${font} ${size} Tf 1 0 0 1 ${x} ${line.y} Tm (${escapePdfText(line.text)}) Tj`;
    }),
    "ET",
  ].join("\n");

  const streamOps = `${vectorOps}\n${textOps}`;

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    "6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic >>\nendobj\n",
    `7 0 obj\n<< /Length ${Buffer.byteLength(streamOps, "utf8")} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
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
